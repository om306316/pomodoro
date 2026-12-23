"use client";

import { Check, Pipette } from "lucide-react";
import {
  useId,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  DEFAULT_CATEGORY_COLOR,
  DEFAULT_CATEGORY_ICON,
} from "./appearance";
import { useCategories } from "./categories-provider";
import { CategoryGlyph } from "./category-glyph";
import {
  checkParent,
  flattenTree,
  normalizeDraft,
  PARENT_CHECK_MESSAGES,
  pathTo,
  validateDraft,
  type DraftErrors,
} from "./tree";
import {
  CATEGORY_LIMITS,
  type Category,
  type CategoryDraft,
  type TargetPeriod,
} from "./types";

export type CategoryFormMode =
  { kind: "create"; parentId: string | null } | { kind: "edit"; category: Category };

const ROOT = "__root__";

const PERIOD_LABELS: Record<TargetPeriod, string> = {
  day: "per day",
  week: "per week",
  month: "per month",
};

export function CategoryFormDialog({
  mode,
  onClose,
}: {
  mode: CategoryFormMode | null;
  onClose: () => void;
}) {
  // Keep rendering the last form while the dialog animates out.
  const [shown, setShown] = useState(mode);
  if (mode && mode !== shown) setShown(mode);

  return (
    <Dialog open={mode !== null} onOpenChange={(open) => !open && onClose()}>
      {shown && (
        <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
          <CategoryForm
            key={shown.kind === "edit" ? shown.category.id : `new:${shown.parentId}`}
            mode={shown}
            onDone={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function initialDraft(
  mode: CategoryFormMode,
  byId: ReadonlyMap<string, Category>,
): CategoryDraft {
  if (mode.kind === "edit") {
    const {
      name,
      description,
      color,
      icon,
      parentId,
      targetHours,
      targetPeriod,
      isActive,
    } = mode.category;
    return {
      name,
      description,
      color,
      icon,
      parentId,
      targetHours,
      targetPeriod,
      isActive,
    };
  }
  const parent = mode.parentId ? byId.get(mode.parentId) : undefined;
  return {
    name: "",
    description: "",
    color: parent?.color ?? DEFAULT_CATEGORY_COLOR,
    icon: DEFAULT_CATEGORY_ICON,
    parentId: mode.parentId,
    targetHours: null,
    targetPeriod: parent?.targetPeriod ?? "week",
    isActive: true,
  };
}

function CategoryForm({ mode, onDone }: { mode: CategoryFormMode; onDone: () => void }) {
  const { categories, byId, tree, actions } = useCategories();
  const editingId = mode.kind === "edit" ? mode.category.id : null;
  const [draft, setDraft] = useState(() => initialDraft(mode, byId));
  const [hasTarget, setHasTarget] = useState(draft.targetHours !== null);
  const [targetText, setTargetText] = useState(
    draft.targetHours === null ? "" : String(draft.targetHours),
  );
  const [errors, setErrors] = useState<DraftErrors>({});
  const ids = useId();
  const field = (name: keyof CategoryDraft) => `${ids}-${name}`;

  const set = <K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const parentPath = draft.parentId ? pathTo(byId, draft.parentId) : [];
  const parentOptions = flattenTree(tree)
    .filter(
      (node) =>
        node.id !== editingId && !(editingId && node.ancestorIds.includes(editingId)),
    )
    .map((node) => ({ node, check: checkParent(categories, editingId, node.id) }));
  const isPreset = CATEGORY_COLORS.some((color) => color.value === draft.color);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const target = hasTarget ? Number(targetText.replace(",", ".")) : null;
    const clean = normalizeDraft({ ...draft, targetHours: target });
    const nextErrors = validateDraft(clean);
    if (hasTarget && !targetText.trim())
      nextErrors.targetHours = "Enter a number of hours.";
    const check = checkParent(categories, editingId, clean.parentId);
    if (!check.ok) nextErrors.parentId = PARENT_CHECK_MESSAGES[check.reason];
    const firstInvalid = (Object.keys(nextErrors) as (keyof CategoryDraft)[]).find(
      (key) => nextErrors[key],
    );
    if (firstInvalid) {
      setErrors(nextErrors);
      document.getElementById(field(firstInvalid))?.focus();
      return;
    }
    const fail = (error: unknown) =>
      toast.error("Couldn't save the category", {
        description: error instanceof Error ? error.message : undefined,
      });
    if (mode.kind === "create") actions.create(clean).done.catch(fail);
    else actions.update(mode.category.id, clean).catch(fail);
    onDone();
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      style={{ "--cat": draft.color } as CSSProperties}
      className="flex flex-col"
    >
      <DialogHeader className="gap-4 border-b border-border p-5 pr-12">
        <DialogTitle className="text-base">
          {mode.kind === "edit"
            ? "Edit category"
            : draft.parentId
              ? "New subcategory"
              : "New category"}
        </DialogTitle>
        <div className="flex items-center gap-3.5">
          <CategoryGlyph
            icon={draft.icon}
            color={draft.color}
            size="lg"
            muted={!draft.isActive}
          />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">
              {draft.name.trim() || "Untitled category"}
            </p>
            <DialogDescription className="truncate text-[13px]">
              {parentPath.length
                ? parentPath.map((category) => category.name).join(" › ")
                : "Top-level category"}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="grid gap-5 p-5">
        <Field label="Name" htmlFor={field("name")} error={errors.name}>
          <Input
            id={field("name")}
            value={draft.name}
            maxLength={CATEGORY_LIMITS.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="e.g. Data Structures"
            autoComplete="off"
            autoFocus
            aria-invalid={!!errors.name}
          />
        </Field>

        <Field
          label="Description"
          optional
          htmlFor={field("description")}
          error={errors.description}
          hint={`${draft.description.length}/${CATEGORY_LIMITS.description}`}
        >
          <Textarea
            id={field("description")}
            value={draft.description}
            maxLength={CATEGORY_LIMITS.description}
            onChange={(event) => set("description", event.target.value)}
            rows={2}
            placeholder="What this covers, resources, goals…"
            aria-invalid={!!errors.description}
          />
        </Field>

        <Field label="Parent" htmlFor={field("parentId")} error={errors.parentId}>
          <Select
            value={draft.parentId ?? ROOT}
            onValueChange={(value) => set("parentId", value === ROOT ? null : value)}
          >
            <SelectTrigger
              id={field("parentId")}
              className="w-full"
              aria-invalid={!!errors.parentId}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              <SelectItem value={ROOT}>None (top level)</SelectItem>
              {parentOptions.map(({ node, check }) => (
                <SelectItem key={node.id} value={node.id} disabled={!check.ok}>
                  <span style={{ paddingLeft: node.depth * 14 }} className="truncate">
                    {node.depth > 0 && <span className="text-subtle-foreground">└ </span>}
                    {node.name}
                    {!check.ok && check.reason === "too-deep" && (
                      <span className="text-subtle-foreground"> · max depth</span>
                    )}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Color</legend>
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORY_COLORS.map((color) => {
              const selected = color.value === draft.color;
              return (
                <button
                  key={color.value}
                  type="button"
                  aria-label={color.name}
                  aria-pressed={selected}
                  onClick={() => set("color", color.value)}
                  className={cn(
                    "grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-popover transition-transform hover:scale-110",
                    selected && "ring-2 ring-foreground/70",
                  )}
                  style={{ backgroundColor: color.value }}
                >
                  {selected && (
                    <Check className="size-3.5 text-white" aria-hidden="true" />
                  )}
                </button>
              );
            })}
            <label
              className={cn(
                "relative grid size-7 cursor-pointer place-items-center rounded-full bg-[conic-gradient(#f43f5e,#f59e0b,#84cc16,#06b6d4,#6366f1,#d946ef,#f43f5e)] ring-offset-2 ring-offset-popover transition-transform focus-within:ring-2 focus-within:ring-ring hover:scale-110",
                !isPreset && "ring-2 ring-foreground/70",
              )}
              title="Custom color"
            >
              <span
                className="grid size-5 place-items-center rounded-full"
                style={{ backgroundColor: isPreset ? "var(--popover)" : draft.color }}
              >
                <Pipette
                  className={cn("size-3", isPreset ? "text-foreground" : "text-white")}
                  aria-hidden="true"
                />
              </span>
              <input
                type="color"
                value={draft.color}
                onChange={(event) => set("color", event.target.value)}
                aria-label="Custom color"
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Icon</legend>
          <div
            role="radiogroup"
            aria-label="Icon"
            className="grid grid-cols-8 gap-1 rounded-xl border border-border bg-surface-1 p-1.5 sm:grid-cols-12"
            onKeyDown={(event) => {
              const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
              const delta = keys[event.key];
              if (!delta) return;
              event.preventDefault();
              const index = CATEGORY_ICONS.findIndex((entry) => entry.key === draft.icon);
              const next =
                CATEGORY_ICONS[
                  (index + delta + CATEGORY_ICONS.length) % CATEGORY_ICONS.length
                ];
              set("icon", next.key);
              (
                event.currentTarget.querySelector(
                  `[data-icon="${next.key}"]`,
                ) as HTMLElement | null
              )?.focus();
            }}
          >
            {CATEGORY_ICONS.map(({ key, label, Icon }) => {
              const selected = key === draft.icon;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={label}
                  title={label}
                  data-icon={key}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => set("icon", key)}
                  className={cn(
                    "grid aspect-square place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground",
                    selected && "cat-glyph text-foreground",
                  )}
                >
                  <Icon
                    className={cn("size-4", selected && "cat-ink")}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-3 rounded-xl border border-border bg-surface-1 p-3.5">
          <ToggleRow
            id={`${ids}-has-target`}
            label="Study target"
            description="Track progress toward a number of hours."
            checked={hasTarget}
            onChange={(checked) => {
              setHasTarget(checked);
              setErrors((prev) => ({ ...prev, targetHours: undefined }));
            }}
          />
          {hasTarget && (
            <div className="grid gap-1.5">
              <div className="flex items-center gap-2">
                <Input
                  id={field("targetHours")}
                  inputMode="decimal"
                  value={targetText}
                  onChange={(event) => {
                    setTargetText(event.target.value);
                    setErrors((prev) => ({ ...prev, targetHours: undefined }));
                  }}
                  placeholder="10"
                  className="w-24"
                  aria-label="Target hours"
                  aria-invalid={!!errors.targetHours}
                  aria-describedby={
                    errors.targetHours ? `${field("targetHours")}-error` : undefined
                  }
                />
                <span className="text-sm text-muted-foreground">hours</span>
                <Select
                  value={draft.targetPeriod}
                  onValueChange={(value) => set("targetPeriod", value as TargetPeriod)}
                >
                  <SelectTrigger className="w-32" aria-label="Target period">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {(Object.keys(PERIOD_LABELS) as TargetPeriod[]).map((period) => (
                      <SelectItem key={period} value={period}>
                        {PERIOD_LABELS[period]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {errors.targetHours && (
                <p
                  id={`${field("targetHours")}-error`}
                  className="text-[13px] text-destructive"
                >
                  {errors.targetHours}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface-1 p-3.5">
          <ToggleRow
            id={field("isActive")}
            label="Active"
            description="Inactive categories are hidden from the timer but keep their history."
            checked={draft.isActive}
            onChange={(checked) => set("isActive", checked)}
          />
        </div>
      </div>

      <DialogFooter className="border-t border-border p-4">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">
          {mode.kind === "edit" ? "Save changes" : "Create category"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  optional = false,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
          {optional && (
            <span className="font-normal text-subtle-foreground"> · optional</span>
          )}
        </label>
        {hint && <span className="text-xs text-subtle-foreground tabular">{hint}</span>}
      </div>
      {children}
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
