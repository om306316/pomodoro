"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCategories } from "./categories-provider";
import { liveDescendants } from "./tree";
import type { Category } from "./types";

export function DeleteCategoryDialog({
  category,
  onClose,
}: {
  category: Category | null;
  onClose: () => void;
}) {
  const { categories, actions } = useCategories();
  // Keep the last category on screen while the dialog animates out.
  const [shown, setShown] = useState(category);
  if (category && category !== shown) setShown(category);

  const descendants = shown ? liveDescendants(categories, shown.id) : [];
  const preview = descendants
    .slice(0, 4)
    .map((descendant) => descendant.name)
    .join(", ");

  const confirm = () => {
    if (!shown) return;
    const { ids, done } = actions.remove(shown.id);
    toast(`Deleted “${shown.name}”`, {
      description:
        ids.length > 1
          ? `Along with ${ids.length - 1} subcategor${ids.length === 2 ? "y" : "ies"}. Session history is unchanged.`
          : "Session history is unchanged.",
      action: {
        label: "Undo",
        onClick: () =>
          void actions
            .restore(ids)
            .catch(() => toast.error("Couldn't restore the category")),
      },
    });
    done.catch((error: unknown) =>
      toast.error("Couldn't delete the category", {
        description: error instanceof Error ? error.message : undefined,
      }),
    );
    onClose();
  };

  return (
    <AlertDialog open={category !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{shown?.name}”?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2">
              {descendants.length > 0 && (
                <p>
                  This also removes its {descendants.length} subcategor
                  {descendants.length === 1 ? "y" : "ies"} ({preview}
                  {descendants.length > 4 ? ", …" : ""}).
                </p>
              )}
              <p>
                It disappears from your category list and the timer. Sessions you already
                recorded keep their time and category name, so your history, heatmap and
                analytics stay exactly as they are.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={confirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
