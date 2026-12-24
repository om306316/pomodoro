import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    __focusflowTestSignIn?: (sub: string, name?: string) => Promise<void>;
  }
}

async function signInWithEmulator(page: Page): Promise<string> {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => typeof window.__focusflowTestSignIn === "function"))
    .toBe(true);
  const uniqueId = `e2e-${crypto.randomUUID()}`;
  await page.evaluate(
    async ({ sub, name }) => window.__focusflowTestSignIn?.(sub, name),
    { sub: uniqueId, name: "FocusFlow E2E Learner" },
  );
  return uniqueId;
}

test("saves today's private journal entry and restores it after reload", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  const uniqueId = await signInWithEmulator(page);
  await page.goto("/journal/");

  await expect(page.getByRole("heading", { name: "Daily journal" })).toBeVisible();
  const learned = page.getByRole("textbox", { name: "What did you learn?" });
  const reflection = `Emulator-backed journal check ${uniqueId}`;
  await learned.fill(reflection);
  await page.getByRole("button", { name: "Save entry" }).click();

  await expect(page.getByText("Journal entry saved")).toBeVisible();
  await expect(page.getByText("Saved reflection", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Daily journal" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What did you learn?" })).toHaveValue(
    reflection,
  );

  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(390);
  expect(pageErrors).toEqual([]);
});

test("keeps every signed-in route usable at a mobile viewport", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await signInWithEmulator(page);
  for (const route of [
    "/dashboard/",
    "/timer/",
    "/focus/",
    "/categories/",
    "/heatmap/",
    "/analytics/",
    "/reports/",
    "/history/",
    "/journal/",
    "/settings/",
  ]) {
    await page.goto(route);
    await expect(page.locator("main").last()).toBeVisible();
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(documentWidth, `${route} horizontal overflow`).toBeLessThanOrEqual(390);
  }
  expect(pageErrors).toEqual([]);
});

test("starts, pauses and resumes the timer without mobile overflow", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await signInWithEmulator(page);
  await page.goto("/timer/");

  const primary = page.locator(".timer-primary");
  await expect(primary).toHaveAttribute("data-state", "idle");
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(primary).toHaveAttribute("data-state", "running");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(primary).toHaveAttribute("data-state", "paused");
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(primary).toHaveAttribute("data-state", "running");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(primary).toHaveAttribute("data-state", "paused");

  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(390);
  expect(pageErrors).toEqual([]);
});
