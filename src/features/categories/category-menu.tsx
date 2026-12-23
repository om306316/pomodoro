"use client";

import { Ellipsis, FolderPlus, Pencil, Power, PowerOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { MAX_ANCESTORS, type Category } from "./types";

export interface CategoryHandlers {
  edit: (category: Category) => void;
  addChild: (parentId: string) => void;
  setActive: (category: Category, isActive: boolean) => void;
  remove: (category: Category) => void;
}

export function CategoryMenu({
  category,
  handlers,
  className,
}: {
  category: Category;
  handlers: CategoryHandlers;
  className?: string;
}) {
  const canNest = category.ancestorIds.length < MAX_ANCESTORS;
  return (
    // Non-modal so the dialogs opened from it get focus cleanly.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn("text-muted-foreground", className)}
          aria-label={`Actions for ${category.name}`}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => handlers.edit(category)}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canNest}
          onSelect={() => handlers.addChild(category.id)}
        >
          <FolderPlus />
          {canNest ? "Add subcategory" : "Maximum depth reached"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => handlers.setActive(category, !category.isActive)}
        >
          {category.isActive ? <PowerOff /> : <Power />}
          {category.isActive ? "Deactivate" : "Activate"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => handlers.remove(category)}
        >
          <Trash2 />
          Delete…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
