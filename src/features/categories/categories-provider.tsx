"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useUser } from "@/features/auth/auth-provider";
import { useSettings } from "@/features/settings/settings-provider";
import { categoryStats, type CategoryStats } from "@/features/stats/summaries";
import { useSummaries } from "@/features/stats/summaries-provider";
import { requireFirebase } from "@/lib/firebase/client";
import * as repo from "./repository";
import type { CategoryTemplate } from "./templates";
import { buildTree, deletionSet, indexById } from "./tree";
import type { Category, CategoryDraft, CategoryNode } from "./types";

interface CategoriesContextValue {
  /** Every category, including soft-deleted ones (needed to name past sessions). */
  categories: Category[];
  byId: ReadonlyMap<string, Category>;
  /** Live categories as a tree. */
  tree: CategoryNode[];
  loading: boolean;
  error: Error | null;
  actions: CategoryActions;
}

export interface CategoryActions {
  create: (draft: CategoryDraft) => { id: string; done: Promise<string> };
  update: (id: string, draft: CategoryDraft) => Promise<void>;
  setActive: (id: string, isActive: boolean) => Promise<void>;
  /** Soft-deletes a category and its subtree; returns the affected ids for undo. */
  remove: (id: string) => { ids: string[]; done: Promise<void> };
  restore: (ids: readonly string[]) => Promise<void>;
  applyTemplate: (template: CategoryTemplate) => Promise<string>;
}

const CategoriesContext = createContext<CategoriesContextValue | null>(null);

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // Actions read the latest list without being recreated on every snapshot.
  const latest = useRef(categories);
  useEffect(() => {
    latest.current = categories;
  }, [categories]);

  useEffect(() => {
    const { db } = requireFirebase();
    return repo.subscribeCategories(
      db,
      user.uid,
      (next, fromCache) => {
        setCategories(next);
        setError(null);
        // An empty cached snapshot on first load may just mean "not synced yet".
        setLoading((wasLoading) => wasLoading && fromCache && next.length === 0);
      },
      (err) => {
        setError(err);
        setLoading(false);
      },
    );
  }, [user.uid]);

  const create = useCallback<CategoryActions["create"]>(
    (draft) => {
      const { db } = requireFirebase();
      const id = repo.newCategoryId(db, user.uid);
      return { id, done: repo.createCategory(db, user.uid, latest.current, draft, id) };
    },
    [user.uid],
  );

  const actions = useMemo<CategoryActions>(() => {
    const db = () => requireFirebase().db;
    return {
      create,
      update: (id, draft) =>
        repo.updateCategory(db(), user.uid, latest.current, id, draft),
      setActive: (id, isActive) => repo.setCategoryActive(db(), user.uid, id, isActive),
      remove: (id) => {
        const ids = deletionSet(latest.current, id);
        return { ids, done: repo.softDeleteCategories(db(), user.uid, ids) };
      },
      restore: (ids) => repo.restoreCategories(db(), user.uid, ids),
      applyTemplate: (template) =>
        repo.applyTemplate(db(), user.uid, latest.current, template),
    };
  }, [create, user.uid]);

  const value = useMemo<CategoriesContextValue>(
    () => ({
      categories,
      byId: indexById(categories),
      tree: buildTree(categories),
      loading,
      error,
      actions,
    }),
    [categories, loading, error, actions],
  );

  return (
    <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>
  );
}

export function useCategories(): CategoriesContextValue {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error("useCategories must be used inside <CategoriesProvider>");
  return ctx;
}

/** Real focus-time statistics for a category, from the daily summaries. */
export function useCategoryStats(category: Category): CategoryStats {
  const { summaries } = useSummaries();
  const { settings } = useSettings();
  const weekStartsOn = settings.productivity.weekStartsOn;
  return useMemo(
    () =>
      categoryStats(
        summaries,
        category.id,
        { hours: category.targetHours, period: category.targetPeriod },
        new Date(),
        weekStartsOn,
      ),
    [summaries, category.id, category.targetHours, category.targetPeriod, weekStartsOn],
  );
}
