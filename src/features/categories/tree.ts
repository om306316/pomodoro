import {
  CATEGORY_LIMITS,
  MAX_ANCESTORS,
  TARGET_PERIODS,
  type Category,
  type CategoryDraft,
  type CategoryNode,
} from "./types";

/*
 * Pure category-tree logic. Categories are stored flat (adjacency list plus a
 * denormalized `ancestorIds` path) and the tree is built on the client.
 */

export const isLive = (category: Category) => category.deletedAt === null;

const timeOf = (date: Date | null) => date?.getTime() ?? Number.MAX_SAFE_INTEGER;

/** Sibling order: explicit order, then creation time, then name. */
export function compareCategories(a: Category, b: Category): number {
  return (
    a.order - b.order ||
    timeOf(a.createdAt) - timeOf(b.createdAt) ||
    a.name.localeCompare(b.name)
  );
}

export function indexById(categories: readonly Category[]): Map<string, Category> {
  return new Map(categories.map((category) => [category.id, category]));
}

/**
 * Builds the visible tree from live categories. A node is shown only when its
 * parent is shown, so a subtree disappears with its deleted ancestor.
 */
export function buildTree(categories: readonly Category[]): CategoryNode[] {
  const childrenOf = new Map<string | null, Category[]>();
  for (const category of categories) {
    if (!isLive(category)) continue;
    const siblings = childrenOf.get(category.parentId) ?? [];
    siblings.push(category);
    childrenOf.set(category.parentId, siblings);
  }
  const build = (parentId: string | null, depth: number): CategoryNode[] =>
    (childrenOf.get(parentId) ?? []).sort(compareCategories).map((category) => ({
      ...category,
      depth,
      children: depth < MAX_ANCESTORS ? build(category.id, depth + 1) : [],
    }));
  return build(null, 0);
}

/** Depth-first, pre-order list of the tree (for pickers and selects). */
export function flattenTree(nodes: readonly CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

export function countNodes(nodes: readonly CategoryNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countNodes(node.children), 0);
}

/** The tree without inactive categories (and therefore without their subtrees). */
export function withoutInactive(nodes: readonly CategoryNode[]): CategoryNode[] {
  return nodes
    .filter((node) => node.isActive)
    .map((node) => ({ ...node, children: withoutInactive(node.children) }));
}

/** Live descendants of a category, in no particular order. */
export function liveDescendants(categories: readonly Category[], id: string): Category[] {
  return categories.filter(
    (category) => isLive(category) && category.ancestorIds.includes(id),
  );
}

/** How many levels exist below a category (0 for a leaf). */
export function subtreeHeight(categories: readonly Category[], id: string): number {
  const node = categories.find((category) => category.id === id);
  if (!node) return 0;
  const base = node.ancestorIds.length;
  return liveDescendants(categories, id).reduce(
    (height, descendant) => Math.max(height, descendant.ancestorIds.length - base),
    0,
  );
}

/** Root → category, skipping ancestors that no longer exist. */
export function pathTo(byId: ReadonlyMap<string, Category>, id: string): Category[] {
  const node = byId.get(id);
  if (!node) return [];
  return [...node.ancestorIds.flatMap((ancestorId) => byId.get(ancestorId) ?? []), node];
}

/** The `ancestorIds` a child of `parentId` gets, or null when the parent is unusable. */
export function ancestorsForParent(
  byId: ReadonlyMap<string, Category>,
  parentId: string | null,
): string[] | null {
  if (parentId === null) return [];
  const parent = byId.get(parentId);
  if (!parent || !isLive(parent)) return null;
  return [...parent.ancestorIds, parent.id];
}

export type ParentCheck =
  { ok: true } | { ok: false; reason: "missing" | "self" | "descendant" | "too-deep" };

/**
 * Whether `parentId` is a valid parent for category `id` (or for a new
 * category when `id` is null): it must exist, must not create a cycle, and the
 * whole moved subtree must stay within the depth limit.
 */
export function checkParent(
  categories: readonly Category[],
  id: string | null,
  parentId: string | null,
): ParentCheck {
  if (parentId === null) {
    return id === null || subtreeHeight(categories, id) <= MAX_ANCESTORS
      ? { ok: true }
      : { ok: false, reason: "too-deep" };
  }
  if (id !== null && parentId === id) return { ok: false, reason: "self" };
  const parent = categories.find((category) => category.id === parentId);
  if (!parent || !isLive(parent)) return { ok: false, reason: "missing" };
  if (id !== null && parent.ancestorIds.includes(id)) {
    return { ok: false, reason: "descendant" };
  }
  const depth = parent.ancestorIds.length + 1;
  const height = id === null ? 0 : subtreeHeight(categories, id);
  return depth + height <= MAX_ANCESTORS
    ? { ok: true }
    : { ok: false, reason: "too-deep" };
}

export const PARENT_CHECK_MESSAGES: Record<
  Exclude<ParentCheck, { ok: true }>["reason"],
  string
> = {
  missing: "That parent category no longer exists.",
  self: "A category can't be placed inside itself.",
  descendant: "A category can't be placed inside one of its own subcategories.",
  "too-deep": "Categories can be nested at most four levels deep.",
};

export interface PathUpdate {
  id: string;
  parentId: string | null;
  ancestorIds: string[];
}

/**
 * The path rewrites needed to move `id` (and its live subtree) under
 * `parentId`. Throws when the move is invalid.
 */
export function planMove(
  categories: readonly Category[],
  id: string,
  parentId: string | null,
): PathUpdate[] {
  const byId = indexById(categories);
  const node = byId.get(id);
  if (!node) throw new Error("Category not found");
  const check = checkParent(categories, id, parentId);
  if (!check.ok) throw new Error(PARENT_CHECK_MESSAGES[check.reason]);
  const nextAncestors = ancestorsForParent(byId, parentId)!;
  const oldDepth = node.ancestorIds.length;
  return [
    { id, parentId, ancestorIds: nextAncestors },
    ...liveDescendants(categories, id).map((descendant) => ({
      id: descendant.id,
      parentId: descendant.parentId,
      ancestorIds: [...nextAncestors, id, ...descendant.ancestorIds.slice(oldDepth + 1)],
    })),
  ];
}

/** Ids soft-deleted together when a category is deleted: itself and its live subtree. */
export function deletionSet(categories: readonly Category[], id: string): string[] {
  return [id, ...liveDescendants(categories, id).map((category) => category.id)];
}

/** Order value that appends a new child at the end of `parentId`'s children. */
export function nextOrder(
  categories: readonly Category[],
  parentId: string | null,
): number {
  return categories.reduce(
    (next, category) =>
      isLive(category) && category.parentId === parentId
        ? Math.max(next, category.order + 1)
        : next,
    0,
  );
}

/** Usable for new sessions: live, active, and every ancestor live and active. */
export function isSelectable(byId: ReadonlyMap<string, Category>, id: string): boolean {
  const path = pathTo(byId, id);
  const node = byId.get(id);
  return (
    !!node &&
    path.length === node.ancestorIds.length + 1 &&
    path.every((category) => isLive(category) && category.isActive)
  );
}

export type DraftErrors = Partial<Record<keyof CategoryDraft, string>>;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Trims text, normalizes the color and rounds the target. */
export function normalizeDraft(draft: CategoryDraft): CategoryDraft {
  const target = draft.targetHours;
  return {
    ...draft,
    name: draft.name.trim().replace(/\s+/g, " "),
    description: draft.description.trim(),
    color: draft.color.toLowerCase(),
    targetHours:
      target === null || !Number.isFinite(target) ? null : Math.round(target * 100) / 100,
  };
}

/** Field errors for a (normalized) draft; empty when the draft is valid. */
export function validateDraft(draft: CategoryDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name) errors.name = "Give the category a name.";
  else if (draft.name.length > CATEGORY_LIMITS.name) {
    errors.name = `Keep the name under ${CATEGORY_LIMITS.name} characters.`;
  }
  if (draft.description.length > CATEGORY_LIMITS.description) {
    errors.description = `Keep the description under ${CATEGORY_LIMITS.description} characters.`;
  }
  if (!HEX_COLOR.test(draft.color)) errors.color = "Choose a color.";
  if (!draft.icon || draft.icon.length > 40) errors.icon = "Choose an icon.";
  if (
    draft.targetHours !== null &&
    !(draft.targetHours > 0 && draft.targetHours <= CATEGORY_LIMITS.targetHours)
  ) {
    errors.targetHours = `Use a target between 0 and ${CATEGORY_LIMITS.targetHours} hours.`;
  }
  if (!TARGET_PERIODS.includes(draft.targetPeriod)) {
    errors.targetPeriod = "Choose a period.";
  }
  return errors;
}
