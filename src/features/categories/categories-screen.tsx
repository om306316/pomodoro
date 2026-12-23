"use client";

import { FolderTree, LayoutTemplate, Plus } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { staggerChildren } from "@/lib/motion";
import { useCategories } from "./categories-provider";
import { CategoryCard } from "./category-card";
import { CategoryFormDialog, type CategoryFormMode } from "./category-form-dialog";
import { CategoryGlyph } from "./category-glyph";
import type { CategoryHandlers } from "./category-menu";
import { DeleteCategoryDialog } from "./delete-category-dialog";
import { CATEGORY_TEMPLATES, type CategoryTemplate } from "./templates";
import { countNodes, withoutInactive } from "./tree";
import type { Category } from "./types";

const fail = (title: string) => (error: unknown) =>
  toast.error(title, { description: error instanceof Error ? error.message : undefined });

export function CategoriesScreen() {
  const { tree, categories, loading, error, actions } = useCategories();
  const [form, setForm] = useState<CategoryFormMode | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hideInactiveRaw, setHideInactive] = useLocalStorage(
    "focusflow.categories.hideInactive",
    "0",
  );
  const hideInactive = hideInactiveRaw === "1";

  const live = useMemo(
    () => categories.filter((category) => !category.deletedAt),
    [categories],
  );
  const inactiveCount = live.filter((category) => !category.isActive).length;
  const visible = hideInactive && inactiveCount ? withoutInactive(tree) : tree;

  const handlers = useMemo<CategoryHandlers>(
    () => ({
      edit: (category) => setForm({ kind: "edit", category }),
      addChild: (parentId) => {
        setForm({ kind: "create", parentId });
        // Show the new subcategory where it lands.
        const root = live.find((category) => category.id === parentId);
        setExpandedId(root?.ancestorIds[0] ?? parentId);
      },
      setActive: (category, isActive) => {
        actions
          .setActive(category.id, isActive)
          .catch(fail("Couldn't update the category"));
        toast(
          isActive ? `“${category.name}” is active` : `“${category.name}” is inactive`,
          {
            description: isActive
              ? "It's available in the timer again."
              : "It's hidden from the timer. Its history is kept.",
          },
        );
      },
      remove: (category) => setDeleting(category),
    }),
    [actions, live],
  );

  const startFromTemplate = (template: CategoryTemplate) => {
    actions
      .applyTemplate(template)
      .then((rootId) => setExpandedId(rootId))
      .catch(fail("Couldn't add the template"));
  };

  const roots = tree.length;
  const subs = countNodes(tree) - roots;

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize what you study. Nest topics up to four levels deep, set targets and start a focus session from any of them."
        actions={
          live.length > 0 && (
            <>
              {inactiveCount > 0 && (
                <label className="glass flex h-9 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[13px] font-medium">
                  Hide inactive
                  <Switch
                    size="sm"
                    checked={hideInactive}
                    onCheckedChange={(checked) => setHideInactive(checked ? "1" : "0")}
                  />
                </label>
              )}
              <Button
                size="lg"
                className="h-9"
                onClick={() => setForm({ kind: "create", parentId: null })}
              >
                <Plus />
                New category
              </Button>
            </>
          )
        }
      />

      {error ? (
        <ErrorState
          title="Couldn't load your categories"
          description={error.message}
          onRetry={() => window.location.reload()}
        />
      ) : loading ? (
        <CategoriesSkeleton />
      ) : live.length === 0 ? (
        <EmptyCategories
          onCreate={() => setForm({ kind: "create", parentId: null })}
          onTemplate={startFromTemplate}
        />
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {roots} categories and {subs} subcategories
          </p>
          <LayoutGroup>
            <motion.ul
              variants={staggerChildren(0.05)}
              initial="hidden"
              animate="show"
              className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              {visible.map((node) => (
                <CategoryCard
                  key={node.id}
                  node={node}
                  expanded={expandedId === node.id}
                  onToggle={() =>
                    setExpandedId((current) => (current === node.id ? null : node.id))
                  }
                  handlers={handlers}
                />
              ))}
            </motion.ul>
          </LayoutGroup>
          {visible.length === 0 && (
            <EmptyState
              compact
              icon={FolderTree}
              title="Every category is inactive"
              description="Turn off “Hide inactive” to see and reactivate them."
            />
          )}
        </>
      )}

      <CategoryFormDialog mode={form} onClose={() => setForm(null)} />
      <DeleteCategoryDialog category={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function CategoriesSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      aria-busy="true"
      aria-label="Loading categories"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="glass grid gap-4 rounded-[20px] p-5">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-12 rounded-2xl" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function EmptyCategories({
  onCreate,
  onTemplate,
}: {
  onCreate: () => void;
  onTemplate: (template: CategoryTemplate) => void;
}) {
  return (
    <div className="grid gap-8">
      <EmptyState
        icon={FolderTree}
        title="Map what you study"
        description="Create a category for each subject, nest topics up to four levels deep, and start focus sessions from any of them."
        action={
          <Button size="lg" className="h-10 px-4" onClick={onCreate}>
            <Plus />
            Create a category
          </Button>
        }
      />
      <section aria-labelledby="category-templates" className="grid gap-3">
        <div className="aurora-scrim flex items-center gap-2 justify-self-start">
          <LayoutTemplate className="size-4 text-brand" aria-hidden="true" />
          <h2 id="category-templates" className="text-sm font-semibold">
            Or start from a template
          </h2>
        </div>
        <ul className="grid gap-3 md:grid-cols-3">
          {CATEGORY_TEMPLATES.map((template) => (
            <li key={template.id} className="glass flex flex-col gap-3 rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <CategoryGlyph icon={template.root.icon} color={template.root.color} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{template.title}</p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {template.summary}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => onTemplate(template)}
              >
                Use template
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
