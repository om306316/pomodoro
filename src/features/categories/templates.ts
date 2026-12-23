import { nextOrder } from "./tree";
import type { Category, CategoryDraft } from "./types";

/*
 * Optional starter structures offered on the empty Categories page. Applying
 * one creates ordinary categories the user can edit or delete; nothing is
 * created without an explicit click (DECISIONS.md D-022).
 */

export interface TemplateNode {
  name: string;
  icon: string;
  color: string;
  description?: string;
  targetHours?: number;
  children?: TemplateNode[];
}

export interface CategoryTemplate {
  id: string;
  title: string;
  summary: string;
  root: TemplateNode;
}

const interviewTracks = (color: string): TemplateNode[] => [
  { name: "DSA", icon: "brain", color },
  { name: "LLD", icon: "layers", color },
  { name: "HLD", icon: "network", color },
];

export const CATEGORY_TEMPLATES: CategoryTemplate[] = [
  {
    id: "company-prep",
    title: "Company preparation",
    summary: "Amazon, Google and Microsoft, each with DSA, LLD and HLD",
    root: {
      name: "Company Preparation",
      icon: "briefcase",
      color: "#8b5cf6",
      description: "Interview preparation by company and track.",
      children: [
        {
          name: "Amazon",
          icon: "building",
          color: "#f59e0b",
          children: interviewTracks("#f59e0b"),
        },
        {
          name: "Google",
          icon: "building",
          color: "#3b82f6",
          children: interviewTracks("#3b82f6"),
        },
        {
          name: "Microsoft",
          icon: "building",
          color: "#06b6d4",
          children: interviewTracks("#06b6d4"),
        },
      ],
    },
  },
  {
    id: "university",
    title: "University semester",
    summary: "Mathematics, Computer Science and Physics with topics",
    root: {
      name: "University",
      icon: "graduation-cap",
      color: "#6366f1",
      children: [
        {
          name: "Mathematics",
          icon: "sigma",
          color: "#6366f1",
          children: [
            { name: "Linear Algebra", icon: "sigma", color: "#6366f1" },
            { name: "Calculus", icon: "chart-line", color: "#6366f1" },
          ],
        },
        {
          name: "Computer Science",
          icon: "cpu",
          color: "#0ea5e9",
          children: [
            { name: "Operating Systems", icon: "terminal", color: "#0ea5e9" },
            { name: "Databases", icon: "database", color: "#0ea5e9" },
          ],
        },
        { name: "Physics", icon: "atom", color: "#14b8a6" },
      ],
    },
  },
  {
    id: "language",
    title: "Learning a language",
    summary: "Vocabulary, grammar, listening and speaking",
    root: {
      name: "Language Learning",
      icon: "languages",
      color: "#10b981",
      children: [
        { name: "Vocabulary", icon: "book-open", color: "#10b981" },
        { name: "Grammar", icon: "pen-tool", color: "#10b981" },
        { name: "Listening", icon: "music", color: "#10b981" },
        { name: "Speaking", icon: "mic", color: "#10b981" },
      ],
    },
  },
];

export interface PlannedCategory {
  id: string;
  draft: CategoryDraft;
  ancestorIds: string[];
  order: number;
}

/** Flattens a template into category documents (parents before children). */
export function planTemplate(
  template: CategoryTemplate,
  existing: readonly Category[],
  makeId: () => string,
): PlannedCategory[] {
  const planned: PlannedCategory[] = [];
  const visit = (
    node: TemplateNode,
    parentId: string | null,
    ancestorIds: string[],
    order: number,
  ) => {
    const id = makeId();
    planned.push({
      id,
      ancestorIds,
      order,
      draft: {
        name: node.name,
        description: node.description ?? "",
        color: node.color,
        icon: node.icon,
        parentId,
        targetHours: node.targetHours ?? null,
        targetPeriod: "week",
        isActive: true,
      },
    });
    node.children?.forEach((child, index) =>
      visit(child, id, [...ancestorIds, id], index),
    );
  };
  visit(template.root, null, [], nextOrder(existing, null));
  return planned;
}
