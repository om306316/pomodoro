import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type DocumentData,
  type Firestore,
  type FirestoreError,
} from "firebase/firestore";
import { planTemplate, type CategoryTemplate } from "./templates";
import {
  ancestorsForParent,
  checkParent,
  indexById,
  nextOrder,
  normalizeDraft,
  PARENT_CHECK_MESSAGES,
  planMove,
  validateDraft,
} from "./tree";
import {
  TARGET_PERIODS,
  type Category,
  type CategoryDraft,
  type TargetPeriod,
} from "./types";

/*
 * Firestore access for users/{uid}/categories. Functions take the Firestore
 * instance explicitly so the same code runs in the app and against the
 * emulator in tests. Every multi-document change is a single batch.
 */

export class CategoryValidationError extends Error {}

export function categoriesCollection(db: Firestore, uid: string) {
  return collection(db, "users", uid, "categories");
}

export function newCategoryId(db: Firestore, uid: string): string {
  return doc(categoriesCollection(db, uid)).id;
}

const toDate = (value: unknown): Date | null =>
  value instanceof Timestamp ? value.toDate() : value instanceof Date ? value : null;

/** Defensive parse: unexpected values fall back instead of breaking the UI. */
export function parseCategory(id: string, data: DocumentData): Category {
  const str = (value: unknown, fallback: string) =>
    typeof value === "string" ? value : fallback;
  return {
    id,
    name: str(data.name, "Untitled"),
    description: str(data.description, ""),
    color: /^#[0-9a-f]{6}$/i.test(str(data.color, "")) ? data.color : "#8b5cf6",
    icon: str(data.icon, "folder"),
    parentId: typeof data.parentId === "string" ? data.parentId : null,
    ancestorIds: Array.isArray(data.ancestorIds)
      ? data.ancestorIds.filter((value: unknown) => typeof value === "string")
      : [],
    order: typeof data.order === "number" ? data.order : 0,
    targetHours: typeof data.targetHours === "number" ? data.targetHours : null,
    targetPeriod: TARGET_PERIODS.includes(data.targetPeriod)
      ? (data.targetPeriod as TargetPeriod)
      : "week",
    isActive: data.isActive !== false,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    deletedAt: toDate(data.deletedAt),
  };
}

/** Listens to every category, including soft-deleted ones (they name history). */
export function subscribeCategories(
  db: Firestore,
  uid: string,
  onData: (categories: Category[], fromCache: boolean) => void,
  onError: (error: FirestoreError) => void,
) {
  return onSnapshot(
    categoriesCollection(db, uid),
    // Metadata changes too, so "cached and empty" resolves once the server answers.
    { includeMetadataChanges: true },
    (snapshot) =>
      onData(
        snapshot.docs.map((snap) =>
          parseCategory(snap.id, snap.data({ serverTimestamps: "estimate" })),
        ),
        snapshot.metadata.fromCache,
      ),
    onError,
  );
}

function checkedDraft(draft: CategoryDraft): CategoryDraft {
  const normalized = normalizeDraft(draft);
  const errors = Object.values(validateDraft(normalized));
  if (errors.length) throw new CategoryValidationError(errors[0]);
  return normalized;
}

function editableFields(draft: CategoryDraft) {
  return {
    name: draft.name,
    description: draft.description,
    color: draft.color,
    icon: draft.icon,
    targetHours: draft.targetHours,
    targetPeriod: draft.targetPeriod,
    isActive: draft.isActive,
  };
}

/** Creates a category; returns its id. Pass `id` to choose it up front. */
export async function createCategory(
  db: Firestore,
  uid: string,
  categories: readonly Category[],
  draft: CategoryDraft,
  id: string = newCategoryId(db, uid),
): Promise<string> {
  const clean = checkedDraft(draft);
  const check = checkParent(categories, null, clean.parentId);
  if (!check.ok) throw new CategoryValidationError(PARENT_CHECK_MESSAGES[check.reason]);
  const batch = writeBatch(db);
  batch.set(doc(categoriesCollection(db, uid), id), {
    ...editableFields(clean),
    parentId: clean.parentId,
    ancestorIds: ancestorsForParent(indexById(categories), clean.parentId)!,
    order: nextOrder(categories, clean.parentId),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    deletedAt: null,
  });
  await batch.commit();
  return id;
}

/**
 * Saves the form. When the parent changes, the category and its whole live
 * subtree get their new paths in the same batch.
 */
export async function updateCategory(
  db: Firestore,
  uid: string,
  categories: readonly Category[],
  id: string,
  draft: CategoryDraft,
): Promise<void> {
  const clean = checkedDraft(draft);
  const current = categories.find((category) => category.id === id);
  if (!current) throw new CategoryValidationError("This category no longer exists.");
  const col = categoriesCollection(db, uid);
  const batch = writeBatch(db);
  if (clean.parentId === current.parentId) {
    batch.update(doc(col, id), {
      ...editableFields(clean),
      updatedAt: serverTimestamp(),
    });
  } else {
    let moves;
    try {
      moves = planMove(categories, id, clean.parentId);
    } catch (error) {
      throw new CategoryValidationError((error as Error).message);
    }
    for (const move of moves) {
      batch.update(
        doc(col, move.id),
        move.id === id
          ? {
              ...editableFields(clean),
              parentId: move.parentId,
              ancestorIds: move.ancestorIds,
              order: nextOrder(categories, clean.parentId),
              updatedAt: serverTimestamp(),
            }
          : { ancestorIds: move.ancestorIds, updatedAt: serverTimestamp() },
      );
    }
  }
  await batch.commit();
}

export async function setCategoryActive(
  db: Firestore,
  uid: string,
  id: string,
  isActive: boolean,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(categoriesCollection(db, uid), id), {
    isActive,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

/** Soft-deletes the given categories (see `deletionSet`). Sessions are untouched. */
export async function softDeleteCategories(
  db: Firestore,
  uid: string,
  ids: readonly string[],
): Promise<void> {
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.update(doc(categoriesCollection(db, uid), id), {
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

/** Undo for `softDeleteCategories`. */
export async function restoreCategories(
  db: Firestore,
  uid: string,
  ids: readonly string[],
): Promise<void> {
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.update(doc(categoriesCollection(db, uid), id), {
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

/** Creates a starter structure in one batch; returns the new root id. */
export async function applyTemplate(
  db: Firestore,
  uid: string,
  categories: readonly Category[],
  template: CategoryTemplate,
): Promise<string> {
  const planned = planTemplate(template, categories, () => newCategoryId(db, uid));
  const batch = writeBatch(db);
  for (const item of planned) {
    batch.set(doc(categoriesCollection(db, uid), item.id), {
      ...editableFields(checkedDraft(item.draft)),
      parentId: item.draft.parentId,
      ancestorIds: item.ancestorIds,
      order: item.order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      deletedAt: null,
    });
  }
  await batch.commit();
  return planned[0].id;
}
