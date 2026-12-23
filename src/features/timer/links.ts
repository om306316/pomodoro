/**
 * Link into the Focus Timer with a category preselected. The timer reads the
 * `category` query parameter (Phase 4) and then clears it from the URL.
 */
export function timerHref(categoryId?: string | null): string {
  return categoryId ? `/timer/?category=${encodeURIComponent(categoryId)}` : "/timer/";
}

export const TIMER_CATEGORY_PARAM = "category";
