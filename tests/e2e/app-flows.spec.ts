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

test("fits the timer and focus mode in a laptop viewport", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  await page.goto("/timer/");
  await expect(page.locator(".timer-primary")).toBeInViewport({ ratio: 1 });

  const entry = page.getByRole("button", { name: "Focus mode", exact: true });
  const box = await entry.boundingBox();
  expect(box?.y ?? Infinity, "focus mode entry is at the top").toBeLessThan(120);
  expect(
    (box?.x ?? 0) + (box?.width ?? 0),
    "focus mode entry is at the right",
  ).toBeGreaterThan(1280 * 0.85);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
    .toBeLessThanOrEqual(720);

  await entry.click();
  const focus = page.locator("[data-focus-mode]");
  await expect(focus.locator(".timer-primary")).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => focus.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(0);
  expect(pageErrors).toEqual([]);
});

test("toggles browser fullscreen in focus mode without disturbing the timer", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  await page.goto("/focus/");
  const focus = page.locator("[data-focus-mode]");
  const primary = focus.locator(".timer-primary");
  await focus.getByRole("button", { name: "Start focus" }).click();
  await expect(primary).toHaveAttribute("data-state", "running");
  const isFullscreen = () => page.evaluate(() => document.fullscreenElement !== null);

  await focus.getByRole("button", { name: "Fullscreen", exact: true }).click();
  await expect.poll(isFullscreen).toBe(true);
  await expect(focus.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();
  await expect(primary).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => focus.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(0);

  // Esc while fullscreen only leaves fullscreen, never focus mode.
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await expect.poll(isFullscreen).toBe(false);
  await expect(page).toHaveURL(/\/focus\/$/);
  await expect(
    focus.getByRole("button", { name: "Fullscreen", exact: true }),
  ).toBeVisible();

  await page.keyboard.press("f");
  await expect.poll(isFullscreen).toBe(true);
  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(page).toHaveURL(/\/timer\/$/);
  await expect.poll(isFullscreen).toBe(false);
  await expect(page.locator(".timer-primary")).toHaveAttribute("data-state", "running");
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
