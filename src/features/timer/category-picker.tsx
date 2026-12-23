"use client";

import { Tag } from "lucide-react";
import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/features/categories/categories-provider";
import { CategoryGlyph } from "@/features/categories/category-glyph";
import { flattenTree, isSelectable, pathTo } from "@/features/categories/tree";
import type { Category } from "@/features/categories/types";
import { cn } from "@/lib/utils";

const NONE = "__none";

/** Path names for a category id ("Company Prep › Amazon › DSA"); null if unknown. */
export function useCategoryPath(categoryId: string | null): Category[] | null {
  const { byId } = useCategories();
  return useMemo(() => {
    if (!categoryId) return null;
    const path = pathTo(byId, categoryId);
    return path.length ? path : null;
  }, [byId, categoryId]);
}

export function CategoryPicker({
  value,
  onChange,
  disabled,
  className,
}: {
  value: string | null;
  onChange: (categoryId: string | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { tree, byId, loading } = useCategories();
  const options = useMemo(
    () => flattenTree(tree).filter((node) => isSelectable(byId, node.id)),
    [tree, byId],
  );
  const path = useCategoryPath(value);
  const selected = path?.at(-1);

  return (
    <Select
      value={value ?? NONE}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
      disabled={disabled || loading}
    >
      <SelectTrigger
        className={cn(
          "h-auto min-h-12 w-full gap-3 rounded-xl px-3 py-2 text-left",
          className,
        )}
        aria-label="Category for this session"
      >
        <SelectValue placeholder="No category">
          {selected ? (
            <span className="flex min-w-0 items-center gap-3">
              <CategoryGlyph icon={selected.icon} color={selected.color} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {selected.name}
                </span>
                {path && path.length > 1 && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {path
                      .slice(0, -1)
                      .map((c) => c.name)
                      .join(" › ")}
                  </span>
                )}
              </span>
            </span>
          ) : (
            <span className="flex items-center gap-3 text-muted-foreground">
              <span className="grid size-7 place-items-center rounded-lg border border-dashed border-border">
                <Tag className="size-3.5" />
              </span>
              No category
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        position="popper"
        className="max-h-80 w-(--radix-select-trigger-width)"
      >
        <SelectItem value={NONE}>
          <span className="text-muted-foreground">No category</span>
        </SelectItem>
        {options.length > 0 && <SelectSeparator />}
        {options.map((node) => (
          <SelectItem key={node.id} value={node.id} className="py-1.5">
            <span
              className="flex items-center gap-2"
              style={{ paddingLeft: node.depth * 14 }}
            >
              <CategoryGlyph icon={node.icon} color={node.color} size="sm" />
              <span className="truncate">{node.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
