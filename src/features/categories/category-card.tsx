"use client";

import { format } from "date-fns";
import { ChevronDown, FolderPlus, FolderTree, Pencil, Play, Target } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, type CSSProperties } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { TiltSurface } from "@/components/motion/tilt-surface";
import { Magnet } from "@/components/reactbits/magnet";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import type { CategoryStats } from "@/features/stats/summaries";
import { timerHref } from "@/features/timer/links";
import { fromDateKey } from "@/lib/dates";
import { formatDuration, formatHours } from "@/lib/format";
import { EASE_OUT_SOFT, fadeUp, springs } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useCategories, useCategoryStats } from "./categories-provider";
import { CategoryGlyph } from "./category-glyph";
import { CategoryMenu, type CategoryHandlers } from "./category-menu";
import { countNodes, isSelectable } from "./tree";
import { MAX_ANCESTORS, type CategoryNode, type TargetPeriod } from "./types";

const PERIOD_WORD: Record<TargetPeriod, string> = {
  day: "today",
  week: "this week",
  month: "this month",
};

const PERIOD_UNIT: Record<TargetPeriod, string> = {
  day: "day",
  week: "week",
  month: "month",
};

/** A top-level category: glass card that tilts, lights up and expands in place. */
export function CategoryCard({
  node,
  expanded,
  onToggle,
  handlers,
}: {
  node: CategoryNode;
  expanded: boolean;
  onToggle: () => void;
  handlers: CategoryHandlers;
}) {
  const stats = useCategoryStats(node);
  const detailsId = useId();
  const ref = useRef<HTMLLIElement>(null);
  const motionLevel = useEffectiveMotion();
  const subcategories = countNodes(node.children);

  useEffect(() => {
    if (!expanded) return;
    // Bring the expanded card into view once the layout animation has settled.
    const timer = window.setTimeout(
      () =>
        ref.current?.scrollIntoView({
          block: "nearest",
          behavior: motionLevel === "full" ? "smooth" : "auto",
        }),
      motionLevel === "full" ? 380 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [expanded, motionLevel]);

  return (
    <motion.li
      ref={ref}
      variants={fadeUp}
      className={cn(
        "relative min-w-0 scroll-mt-28 list-none",
        expanded && "z-10 sm:col-span-full",
      )}
    >
      <TiltSurface
        layout
        transition={springs.smooth}
        maxTilt={expanded ? 0 : 5}
        data-category-card={node.id}
        data-expanded={expanded}
        className="glass cat-border h-full"
        style={
          {
            borderRadius: 20,
            "--cat": node.color,
            "--tilt-color": node.color,
            // An expanded card is a reading surface: denser than ordinary glass so
            // long text stays at AA over the brightest aurora frames.
            ...(expanded && {
              "--glass-bg": "color-mix(in oklch, var(--card) 94%, transparent)",
            }),
          } as CSSProperties
        }
      >
        <SpotlightCard
          spotlightColor={node.color}
          intensity={0.12}
          borderGlow={0.5}
          className="h-full rounded-[inherit]"
        >
          <motion.div layout="position" className="relative p-5">
            <div className="flex items-start gap-3.5">
              <CategoryGlyph
                icon={node.icon}
                color={node.color}
                size="lg"
                muted={!node.isActive}
              />
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="text-[16px] leading-snug font-semibold tracking-tight">
                  <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={expanded}
                    aria-controls={detailsId}
                    className="text-left outline-none after:absolute after:inset-0 after:rounded-t-[20px] after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                  >
                    {node.name}
                  </button>
                </h3>
                {(node.description || subcategories === 0) && (
                  <p
                    className={cn(
                      "mt-1 text-[13px] text-muted-foreground",
                      !expanded && "line-clamp-2",
                    )}
                  >
                    {node.description || "No subcategories yet"}
                  </p>
                )}
              </div>
              <div className="relative z-10 -mt-1 -mr-1 flex items-center gap-0.5">
                <StartFocusIcon node={node} />
                <CategoryMenu category={node} handlers={handlers} />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12.5px] text-muted-foreground">
              {!node.isActive && <Badge variant="outline">Inactive</Badge>}
              {subcategories > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <FolderTree className="size-3.5" aria-hidden="true" />
                  {subcategories} subcategor{subcategories === 1 ? "y" : "ies"}
                </span>
              )}
              {node.targetHours !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <Target className="size-3.5" aria-hidden="true" />
                  {formatHours(node.targetHours)} / {PERIOD_UNIT[node.targetPeriod]}
                </span>
              )}
              <span className="tabular ml-auto">
                {stats.totalMs > 0
                  ? `${formatDuration(stats.weekMs)} this week`
                  : "No focus time yet"}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 transition-transform duration-300",
                  expanded && "rotate-180",
                )}
              />
            </div>
            {stats.target && !expanded && <TargetBar stats={stats} className="mt-3" />}
          </motion.div>

          {expanded && (
            <CategoryDetails
              id={detailsId}
              node={node}
              stats={stats}
              handlers={handlers}
            />
          )}
        </SpotlightCard>
      </TiltSurface>
    </motion.li>
  );
}

function StartFocusIcon({ node }: { node: CategoryNode }) {
  const { byId } = useCategories();
  const selectable = isSelectable(byId, node.id);
  const label = selectable
    ? `Start focus on ${node.name}`
    : `${node.name} is inactive. Activate it to start a session.`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {selectable ? (
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
          >
            <Link href={timerHref(node.id)} aria-label={label}>
              <Play />
            </Link>
          </Button>
        ) : (
          <span tabIndex={0} aria-label={label} className="inline-flex">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled
              aria-hidden="true"
              tabIndex={-1}
            >
              <Play />
            </Button>
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function TargetBar({ stats, className }: { stats: CategoryStats; className?: string }) {
  const target = stats.target!;
  const percent = Math.round(target.ratio * 100);
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between text-[12px] text-muted-foreground">
        <span>
          {formatDuration(target.doneMs)} of {formatDuration(target.targetMs)}{" "}
          {PERIOD_WORD[target.period]}
        </span>
        <span className="tabular">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`Target progress ${PERIOD_WORD[target.period]}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-surface-3"
      >
        <motion.div
          className="cat-bar h-full rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.9, ease: EASE_OUT_SOFT }}
        />
      </div>
    </div>
  );
}

function CategoryDetails({
  id,
  node,
  stats,
  handlers,
}: {
  id: string;
  node: CategoryNode;
  stats: CategoryStats;
  handlers: CategoryHandlers;
}) {
  const { byId } = useCategories();
  const selectable = isSelectable(byId, node.id);
  const canNest = node.ancestorIds.length < MAX_ANCESTORS;

  return (
    <motion.div
      id={id}
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1, duration: 0.4, ease: EASE_OUT_SOFT }}
      className="relative border-t border-border px-5 pt-5 pb-5"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          aria-label={`${node.name} statistics`}
          className="grid content-start gap-4"
        >
          <dl className="grid grid-cols-2 gap-2.5">
            <StatTile label="Today" ms={stats.todayMs} />
            <StatTile label="This week" ms={stats.weekMs} />
            <StatTile label="This month" ms={stats.monthMs} />
            <StatTile label="All time" ms={stats.totalMs} />
          </dl>
          {stats.target && <TargetBar stats={stats} />}
          <p className="text-[12.5px] text-muted-foreground">
            {stats.lastActive
              ? `Last studied ${format(fromDateKey(stats.lastActive), "EEE d MMM yyyy")} · ${stats.activeDays} active day${stats.activeDays === 1 ? "" : "s"}`
              : `No focus time recorded for ${node.name} yet. These numbers fill in as you complete sessions.`}
          </p>
          {node.createdAt && (
            <p className="text-[12px] text-subtle-foreground">
              Created {format(node.createdAt, "d MMM yyyy")}
            </p>
          )}
        </section>

        <section aria-labelledby={`${id}-subs`} className="grid content-start gap-2">
          <div className="flex items-center justify-between gap-2">
            <h4 id={`${id}-subs`} className="text-sm font-semibold">
              Subcategories
            </h4>
            {canNest && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handlers.addChild(node.id)}
              >
                <FolderPlus />
                Add
              </Button>
            )}
          </div>
          {node.children.length > 0 ? (
            <SubcategoryList nodes={node.children} handlers={handlers} />
          ) : (
            <p className="rounded-xl border border-dashed border-border-strong px-4 py-5 text-center text-[13px] text-muted-foreground">
              Break {node.name} into topics, for example by company, course or skill.
            </p>
          )}
        </section>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {selectable ? (
          <Magnet magnetStrength={6} maxOffset={6}>
            <Button asChild size="lg" className="h-10 gap-2 px-4 text-[14px]">
              <Link href={timerHref(node.id)}>
                <Play className="size-4 fill-current" />
                Start focus
              </Link>
            </Button>
          </Magnet>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            {node.name} is inactive. Activate it to start sessions.
          </p>
        )}
        <Button
          variant="outline"
          size="lg"
          className="h-10"
          onClick={() => handlers.edit(node)}
        >
          <Pencil />
          Edit
        </Button>
      </div>
    </motion.div>
  );
}

function StatTile({ label, ms }: { label: string; ms: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface-1/70 px-3.5 py-3">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tracking-tight">
        <AnimatedNumber value={ms} format={formatDuration} duration={0.9} />
      </dd>
    </div>
  );
}

function SubcategoryList({
  nodes,
  handlers,
}: {
  nodes: CategoryNode[];
  handlers: CategoryHandlers;
}) {
  return (
    <ul className="grid gap-1">
      {nodes.map((child) => (
        <SubcategoryItem key={child.id} node={child} handlers={handlers} />
      ))}
    </ul>
  );
}

function SubcategoryItem({
  node,
  handlers,
}: {
  node: CategoryNode;
  handlers: CategoryHandlers;
}) {
  const stats = useCategoryStats(node);
  const { byId } = useCategories();
  const selectable = isSelectable(byId, node.id);
  const meta = [
    stats.totalMs > 0 ? `${formatDuration(stats.weekMs)} this week` : null,
    node.targetHours !== null
      ? `target ${formatHours(node.targetHours)} / ${PERIOD_UNIT[node.targetPeriod]}`
      : null,
  ].filter(Boolean);

  return (
    <li data-category-row={node.id} style={{ "--cat": node.color } as CSSProperties}>
      <div className="group/row flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-surface-2/70">
        <CategoryGlyph
          icon={node.icon}
          color={node.color}
          size="sm"
          muted={!node.isActive}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{node.name}</p>
          {meta.length > 0 && (
            <p className="truncate text-[12px] text-muted-foreground">
              {meta.join(" · ")}
            </p>
          )}
          {stats.target && (
            <div className="mt-1 h-1 max-w-48 overflow-hidden rounded-full bg-surface-3">
              <div
                className="cat-bar h-full rounded-full"
                style={{ width: `${Math.round(stats.target.ratio * 100)}%` }}
              />
            </div>
          )}
        </div>
        {!node.isActive && <Badge variant="outline">Inactive</Badge>}
        {selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
              >
                <Link
                  href={timerHref(node.id)}
                  aria-label={`Start focus on ${node.name}`}
                >
                  <Play />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Start focus</TooltipContent>
          </Tooltip>
        )}
        <CategoryMenu category={node} handlers={handlers} />
      </div>
      {node.children.length > 0 && (
        <div className="ml-[13px] border-l border-border-strong pl-3">
          <SubcategoryList nodes={node.children} handlers={handlers} />
        </div>
      )}
    </li>
  );
}
