import { describe, expect, it } from "vitest";
import { planTemplate, CATEGORY_TEMPLATES } from "./templates";
import {
  buildTree,
  checkParent,
  countNodes,
  deletionSet,
  flattenTree,
  indexById,
  isSelectable,
  nextOrder,
  normalizeDraft,
  pathTo,
  planMove,
  subtreeHeight,
  validateDraft,
  withoutInactive,
} from "./tree";
import type { Category, CategoryDraft } from "./types";

/** Builds a flat category list from `id: parentId` pairs (parents first). */
function categories(
  spec: [id: string, parentId: string | null, overrides?: Partial<Category>][],
): Category[] {
  const list: Category[] = [];
  spec.forEach(([id, parentId, overrides], index) => {
    const parent = list.find((category) => category.id === parentId);
    list.push({
      id,
      name: id,
      description: "",
      color: "#8b5cf6",
      icon: "brain",
      parentId,
      ancestorIds: parent ? [...parent.ancestorIds, parent.id] : [],
      order: index,
      targetHours: null,
      targetPeriod: "week",
      isActive: true,
      createdAt: new Date(2026, 0, 1, 0, index),
      updatedAt: null,
      deletedAt: null,
      ...overrides,
    });
  });
  return list;
}

// Company Preparation › Amazon/Google › DSA/LLD, plus a separate root.
const company = () =>
  categories([
    ["company", null],
    ["amazon", "company"],
    ["google", "company"],
    ["amazon-dsa", "amazon"],
    ["amazon-lld", "amazon"],
    ["google-dsa", "google"],
    ["math", null],
  ]);

const draft = (overrides: Partial<CategoryDraft> = {}): CategoryDraft => ({
  name: "DSA",
  description: "",
  color: "#8B5CF6",
  icon: "brain",
  parentId: null,
  targetHours: null,
  targetPeriod: "week",
  isActive: true,
  ...overrides,
});

describe("buildTree", () => {
  it("nests categories under their parents in sibling order", () => {
    const list = company();
    list.find((category) => category.id === "amazon")!.order = 5;
    const tree = buildTree(list);
    expect(tree.map((node) => node.id)).toEqual(["company", "math"]);
    expect(tree[0].children.map((node) => node.id)).toEqual(["google", "amazon"]);
    expect(tree[0].children[1].children.map((node) => [node.id, node.depth])).toEqual([
      ["amazon-dsa", 2],
      ["amazon-lld", 2],
    ]);
    expect(countNodes(tree)).toBe(7);
    expect(flattenTree(tree).map((node) => node.id)).toEqual([
      "company",
      "google",
      "google-dsa",
      "amazon",
      "amazon-dsa",
      "amazon-lld",
      "math",
    ]);
  });

  it("drops soft-deleted categories together with their subtree", () => {
    const list = company().map((category) =>
      category.id === "amazon" ? { ...category, deletedAt: new Date() } : category,
    );
    const ids = flattenTree(buildTree(list)).map((node) => node.id);
    expect(ids).toEqual(["company", "google", "google-dsa", "math"]);
  });

  it("can hide inactive categories and their subtrees", () => {
    const list = company().map((category) =>
      category.id === "google" ? { ...category, isActive: false } : category,
    );
    const ids = flattenTree(withoutInactive(buildTree(list))).map((node) => node.id);
    expect(ids).toEqual(["company", "amazon", "amazon-dsa", "amazon-lld", "math"]);
  });
});

describe("nesting rules", () => {
  it("measures subtree height and paths", () => {
    const list = company();
    expect(subtreeHeight(list, "company")).toBe(2);
    expect(subtreeHeight(list, "amazon-dsa")).toBe(0);
    expect(pathTo(indexById(list), "amazon-dsa").map((category) => category.id)).toEqual([
      "company",
      "amazon",
      "amazon-dsa",
    ]);
  });

  it("allows up to four levels and rejects a fifth", () => {
    const list = categories([
      ["a", null],
      ["b", "a"],
      ["c", "b"],
      ["d", "c"],
    ]);
    expect(checkParent(list, null, "c")).toEqual({ ok: true });
    expect(checkParent(list, null, "d")).toEqual({ ok: false, reason: "too-deep" });
  });

  it("rejects cycles, missing parents and moves that would exceed the depth", () => {
    const list = company();
    expect(checkParent(list, "amazon", "amazon")).toMatchObject({ reason: "self" });
    expect(checkParent(list, "company", "amazon-dsa")).toMatchObject({
      reason: "descendant",
    });
    expect(checkParent(list, null, "nope")).toMatchObject({ reason: "missing" });
    // amazon has one level below it: under amazon-dsa (depth 2) it would reach depth 4.
    expect(checkParent(list, "amazon", "google-dsa")).toMatchObject({
      reason: "too-deep",
    });
    expect(checkParent(list, "amazon", "math")).toEqual({ ok: true });
  });

  it("plans a move that rewrites the whole subtree's path", () => {
    const list = company();
    const updates = planMove(list, "amazon", "math");
    expect(updates).toEqual(
      expect.arrayContaining([
        { id: "amazon", parentId: "math", ancestorIds: ["math"] },
        { id: "amazon-dsa", parentId: "amazon", ancestorIds: ["math", "amazon"] },
        { id: "amazon-lld", parentId: "amazon", ancestorIds: ["math", "amazon"] },
      ]),
    );
    expect(updates).toHaveLength(3);
    expect(planMove(list, "amazon", null)[1].ancestorIds).toEqual(["amazon"]);
    expect(() => planMove(list, "company", "amazon")).toThrow(/own subcategories/);
  });
});

describe("delete, order and selection", () => {
  it("deletes a category with its live subtree only", () => {
    const list = company().map((category) =>
      category.id === "amazon-lld" ? { ...category, deletedAt: new Date() } : category,
    );
    expect(deletionSet(list, "amazon").sort()).toEqual(["amazon", "amazon-dsa"]);
    expect(deletionSet(list, "math")).toEqual(["math"]);
  });

  it("appends new siblings at the end", () => {
    const list = company();
    expect(nextOrder(list, "amazon")).toBe(5);
    expect(nextOrder(list, "amazon-dsa")).toBe(0);
  });

  it("only offers live, active categories with active ancestors", () => {
    const list = company().map((category) =>
      category.id === "amazon" ? { ...category, isActive: false } : category,
    );
    const byId = indexById(list);
    expect(isSelectable(byId, "google-dsa")).toBe(true);
    expect(isSelectable(byId, "amazon")).toBe(false);
    expect(isSelectable(byId, "amazon-dsa")).toBe(false);
  });
});

describe("draft validation", () => {
  it("normalizes text, color and target", () => {
    expect(
      normalizeDraft(draft({ name: "  System   Design ", targetHours: 1.234567 })),
    ).toMatchObject({ name: "System Design", color: "#8b5cf6", targetHours: 1.23 });
  });

  it("reports invalid fields", () => {
    expect(validateDraft(normalizeDraft(draft()))).toEqual({});
    expect(
      validateDraft(
        normalizeDraft(
          draft({
            name: " ",
            color: "purple",
            targetHours: 0,
            description: "x".repeat(501),
          }),
        ),
      ),
    ).toEqual({
      name: expect.any(String),
      color: expect.any(String),
      targetHours: expect.any(String),
      description: expect.any(String),
    });
    expect(validateDraft(draft({ name: "x".repeat(61) })).name).toMatch(/60/);
    expect(validateDraft(draft({ targetHours: 1001 })).targetHours).toBeDefined();
  });
});

describe("templates", () => {
  it("plans valid nested categories with consistent paths", () => {
    let next = 0;
    const template = CATEGORY_TEMPLATES.find((entry) => entry.id === "company-prep")!;
    const planned = planTemplate(template, company(), () => `t${next++}`);
    expect(planned).toHaveLength(13);
    expect(planned[0]).toMatchObject({ id: "t0", ancestorIds: [], order: 7 });
    const byId = new Map(planned.map((item) => [item.id, item]));
    for (const item of planned) {
      expect(validateDraft(normalizeDraft(item.draft))).toEqual({});
      const parent = item.draft.parentId ? byId.get(item.draft.parentId) : null;
      expect(item.ancestorIds).toEqual(parent ? [...parent.ancestorIds, parent.id] : []);
      expect(item.ancestorIds.length).toBeLessThanOrEqual(3);
    }
  });
});
