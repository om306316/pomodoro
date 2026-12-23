import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { getDocs, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyTemplate,
  categoriesCollection,
  CategoryValidationError,
  createCategory,
  parseCategory,
  restoreCategories,
  setCategoryActive,
  softDeleteCategories,
  updateCategory,
} from "../../src/features/categories/repository";
import { CATEGORY_TEMPLATES } from "../../src/features/categories/templates";
import { buildTree, deletionSet, flattenTree } from "../../src/features/categories/tree";
import type { Category, CategoryDraft } from "../../src/features/categories/types";

// Category CRUD through the real repository code and the real security rules.

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-focusflow-categories",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const db = (uid: string) =>
  env.authenticatedContext(uid).firestore() as unknown as Firestore;

async function load(firestore: Firestore, uid = "alice"): Promise<Category[]> {
  const snapshot = await getDocs(categoriesCollection(firestore, uid));
  return snapshot.docs.map((snap) => parseCategory(snap.id, snap.data()));
}

const find = (list: Category[], id: string) =>
  list.find((category) => category.id === id)!;

const draft = (overrides: Partial<CategoryDraft> = {}): CategoryDraft => ({
  name: "Category",
  description: "",
  color: "#8b5cf6",
  icon: "brain",
  parentId: null,
  targetHours: null,
  targetPeriod: "week",
  isActive: true,
  ...overrides,
});

/** Creates Company › Amazon › DSA plus a separate Math root. */
async function seedCompany(firestore: Firestore) {
  const company = await createCategory(
    firestore,
    "alice",
    [],
    draft({ name: "Company" }),
  );
  const amazon = await createCategory(
    firestore,
    "alice",
    await load(firestore),
    draft({ name: "Amazon", parentId: company }),
  );
  const dsa = await createCategory(
    firestore,
    "alice",
    await load(firestore),
    draft({ name: "DSA", parentId: amazon, targetHours: 5 }),
  );
  const math = await createCategory(
    firestore,
    "alice",
    await load(firestore),
    draft({ name: "Math" }),
  );
  return { company, amazon, dsa, math };
}

describe("category repository (emulator + rules)", () => {
  it("creates nested categories with paths, order and server timestamps", async () => {
    const alice = db("alice");
    const { company, amazon, dsa, math } = await seedCompany(alice);
    const all = await load(alice);
    expect(find(all, dsa)).toMatchObject({
      name: "DSA",
      parentId: amazon,
      ancestorIds: [company, amazon],
      targetHours: 5,
      deletedAt: null,
    });
    expect(find(all, dsa).createdAt).toBeInstanceOf(Date);
    expect(find(all, math).order).toBe(1);
    expect(flattenTree(buildTree(all)).map((node) => node.name)).toEqual([
      "Company",
      "Amazon",
      "DSA",
      "Math",
    ]);
  });

  it("edits fields and moves a whole subtree in one batch", async () => {
    const alice = db("alice");
    const { company, amazon, dsa, math } = await seedCompany(alice);
    const before = await load(alice);
    await updateCategory(alice, "alice", before, amazon, {
      ...draft({ name: "Amazon SDE", color: "#F59E0B", icon: "building" }),
      parentId: math,
    });
    const after = await load(alice);
    expect(find(after, amazon)).toMatchObject({
      name: "Amazon SDE",
      color: "#f59e0b",
      parentId: math,
      ancestorIds: [math],
    });
    expect(find(after, dsa).ancestorIds).toEqual([math, amazon]);
    expect(find(after, company).ancestorIds).toEqual([]);
  });

  it("refuses a fifth level and cycles before writing anything", async () => {
    const alice = db("alice");
    const { company, dsa } = await seedCompany(alice);
    const level4 = await createCategory(
      alice,
      "alice",
      await load(alice),
      draft({ name: "Arrays", parentId: dsa }),
    );
    const all = await load(alice);
    await expect(
      createCategory(alice, "alice", all, draft({ name: "Too deep", parentId: level4 })),
    ).rejects.toBeInstanceOf(CategoryValidationError);
    await expect(
      updateCategory(
        alice,
        "alice",
        all,
        company,
        draft({ name: "Company", parentId: dsa }),
      ),
    ).rejects.toThrow(/own subcategories/);
    expect(await load(alice)).toHaveLength(all.length);
  });

  it("soft-deletes a subtree, keeps the documents and can restore them", async () => {
    const alice = db("alice");
    const { company, amazon, dsa } = await seedCompany(alice);
    const ids = deletionSet(await load(alice), amazon);
    expect(ids.sort()).toEqual([amazon, dsa].sort());
    await softDeleteCategories(alice, "alice", ids);
    let all = await load(alice);
    expect(all).toHaveLength(4);
    expect(find(all, dsa).deletedAt).toBeInstanceOf(Date);
    expect(flattenTree(buildTree(all)).map((node) => node.id)).not.toContain(dsa);
    expect(find(all, company).deletedAt).toBeNull();
    await restoreCategories(alice, "alice", ids);
    all = await load(alice);
    expect(find(all, amazon).deletedAt).toBeNull();
    expect(find(all, dsa).deletedAt).toBeNull();
  });

  it("toggles the active flag", async () => {
    const alice = db("alice");
    const { math } = await seedCompany(alice);
    await setCategoryActive(alice, "alice", math, false);
    expect(find(await load(alice), math).isActive).toBe(false);
  });

  it("applies a template as valid nested categories", async () => {
    const alice = db("alice");
    const template = CATEGORY_TEMPLATES.find((entry) => entry.id === "company-prep")!;
    const rootId = await applyTemplate(alice, "alice", [], template);
    const all = await load(alice);
    expect(all).toHaveLength(13);
    const tree = buildTree(all);
    expect(tree.map((node) => node.id)).toEqual([rootId]);
    expect(tree[0].children.map((node) => node.name)).toEqual([
      "Amazon",
      "Google",
      "Microsoft",
    ]);
    expect(tree[0].children[0].children.map((node) => node.name)).toEqual([
      "DSA",
      "LLD",
      "HLD",
    ]);
  });

  it("cannot write into another user's categories", async () => {
    await expect(
      createCategory(db("bob"), "alice", [], draft({ name: "Intruder" })),
    ).rejects.toMatchObject({ code: "permission-denied" });
  });
});
