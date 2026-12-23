export const TARGET_PERIODS = ["day", "week", "month"] as const;
export type TargetPeriod = (typeof TARGET_PERIODS)[number];

/** Maximum nesting: a top-level category plus three levels of subcategories. */
export const MAX_DEPTH = 4;
/** `ancestorIds` never holds more than this many ids (enforced by the rules too). */
export const MAX_ANCESTORS = MAX_DEPTH - 1;

export const CATEGORY_LIMITS = {
  name: 60,
  description: 500,
  targetHours: 1000,
} as const;

/** A category document as the app uses it (Firestore timestamps become Dates). */
export interface Category {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  parentId: string | null;
  /** Root → parent. Its length is the depth (0 for top-level categories). */
  ancestorIds: string[];
  order: number;
  targetHours: number | null;
  targetPeriod: TargetPeriod;
  isActive: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  /** Soft delete: the category leaves the tree and pickers but still names history. */
  deletedAt: Date | null;
}

/** The fields a user edits in the category form. */
export interface CategoryDraft {
  name: string;
  description: string;
  color: string;
  icon: string;
  parentId: string | null;
  targetHours: number | null;
  targetPeriod: TargetPeriod;
  isActive: boolean;
}

export interface CategoryNode extends Category {
  /** 0 for top-level categories. */
  depth: number;
  children: CategoryNode[];
}
