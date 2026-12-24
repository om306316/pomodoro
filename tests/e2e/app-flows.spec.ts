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

/** Gap between the phase tabs and the ring's top "0" label at its highest float. */
function topMarkerClearance(page: Page, scope: string) {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope)!;
    const tabs = root
      .querySelector('[role="radiogroup"][aria-label="Timer phase"]')!
      .getBoundingClientRect();
    const zero = [...root.querySelectorAll<HTMLElement>(".orbital-mark")].find(
      (mark) => mark.textContent?.trim() === "0",
    )!;
    zero.style.animation = "none";
    const top = zero.getBoundingClientRect().top - 3; // the float lifts it 3px
    zero.style.animation = "";
    return { gap: top - tabs.bottom, halo: getComputedStyle(zero, "::before").content };
  }, scope);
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
  const timerClearance = await topMarkerClearance(page, 'section[aria-label="Timer"]');
  expect(timerClearance.gap, "timer: 0 label clears the tabs").toBeGreaterThanOrEqual(8);
  expect(timerClearance.halo, "timer: no dark halo behind minute labels").toBe("none");
  await expect(page.getByTestId("timer-cat")).toBeInViewport({ ratio: 1 });

  await entry.click();
  const focus = page.locator("[data-focus-mode]");
  await expect(focus.locator(".timer-primary")).toBeInViewport({ ratio: 1 });
  await expect(focus.getByTestId("timer-cat")).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => focus.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(0);
  const focusClearance = await topMarkerClearance(page, "[data-focus-mode]");
  expect(focusClearance.gap, "focus: 0 label clears the tabs").toBeGreaterThanOrEqual(8);
  expect(focusClearance.halo, "focus: no dark halo behind minute labels").toBe("none");

  // Page titles sit on the aurora with a crisp hairline edge, not a blurred dark patch.
  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await page.goto("/dashboard/");
  const heading = page.locator("main h1").first();
  await expect(heading).toBeVisible();
  expect(
    await heading.evaluate(
      (el) => getComputedStyle(el.parentElement!, "::before").content,
    ),
  ).toBe("none");
  expect(pageErrors).toEqual([]);
});

test("opens focus mode in browser fullscreen without disturbing the timer", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  const isFullscreen = () => page.evaluate(() => document.fullscreenElement !== null);

  // Opened directly (no click to carry the gesture): no fullscreen, no error.
  await page.goto("/focus/");
  const focus = page.locator("[data-focus-mode]");
  await expect(
    focus.getByRole("button", { name: "Fullscreen", exact: true }),
  ).toBeVisible();
  expect(await isFullscreen()).toBe(false);
  await expect(page.getByText("Fullscreen isn’t available right now")).toHaveCount(0);
  await focus.getByRole("button", { name: "Exit focus mode" }).click();

  // The Timer's Focus mode click opens Focus Mode already in fullscreen.
  await expect(page).toHaveURL(/\/timer\/$/);
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  await expect(page).toHaveURL(/\/focus\/$/);
  await expect.poll(isFullscreen).toBe(true);
  const primary = focus.locator(".timer-primary");
  await expect(primary).toHaveAttribute("data-state", "running");
  // In fullscreen the header offers one exit: Exit focus mode leaves both.
  await expect(focus.getByRole("button", { name: "Exit focus mode" })).toBeVisible();
  await expect(focus.getByRole("button", { name: /fullscreen/i })).toHaveCount(0);
  await expect(focus.locator("header button")).toHaveCount(1);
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
  await expect(focus.getByRole("button", { name: /fullscreen/i })).toHaveCount(0);
  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(page).toHaveURL(/\/timer\/$/);
  await expect.poll(isFullscreen).toBe(false);
  await expect(page.locator(".timer-primary")).toHaveAttribute("data-state", "running");

  // The single exit keeps a paused session paused too.
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.locator(".timer-primary")).toHaveAttribute("data-state", "paused");
  const pausedAt = await page
    .locator("[data-countdown]")
    .first()
    .getAttribute("data-countdown");
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  await expect.poll(isFullscreen).toBe(true);
  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(page).toHaveURL(/\/timer\/$/);
  await expect.poll(isFullscreen).toBe(false);
  await expect(page.locator(".timer-primary")).toHaveAttribute("data-state", "paused");
  await expect(page.locator("[data-countdown]").first()).toHaveAttribute(
    "data-countdown",
    pausedAt!,
  );
  expect(pageErrors).toEqual([]);
});

test("covers the app in focus mode and keeps its dialogs on top", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  await page.goto("/timer/");
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.goto("/focus/");
  const focus = page.locator("[data-focus-mode]");
  const shell = page.locator("[data-app-shell]");
  await expect(focus.locator(".timer-primary")).toHaveAttribute("data-state", "running");

  // Nothing of the app shows or takes focus underneath, not even the mini timer.
  await expect(page.locator(".mini-timer")).toHaveCount(0);
  await expect(shell).toHaveAttribute("inert", "");
  await expect(shell).toBeHidden();

  // Switching phase mid-session asks first; the dialog is topmost and usable.
  await focus.getByRole("radio", { name: "Short break" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  const dialogOnTop = await dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    return hit !== null && element.contains(hit);
  });
  expect(dialogOnTop).toBe(true);
  await dialog.getByRole("button", { name: "Keep going" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(focus.locator(".timer-primary")).toHaveAttribute("data-state", "running");

  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(page).toHaveURL(/\/timer\/$/);
  await expect(shell).not.toHaveAttribute("inert");
  await expect(shell).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("keeps one 3D hourglass across the Timer, Focus Mode and return visits", async ({
  page,
}) => {
  // Headless browsers render WebGL in software: keep the 3D scene on demand
  // (Reduced intensity, about one frame a second) and allow for slow frames.
  test.setTimeout(90_000);
  const slow = { timeout: 15_000 };
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  await page.goto("/settings/");
  await page
    .getByRole("radiogroup", { name: "3D effects" })
    .getByRole("radio", { name: "3D", exact: true })
    .click();
  await page
    .getByRole("radiogroup", { name: "Animation intensity" })
    .getByRole("radio", { name: "Reduced" })
    .click();
  const nav = page.locator("aside");
  await nav.getByRole("link", { name: "Focus Timer", exact: true }).click();
  const timer = page.locator('section[aria-label="Timer"]');
  await expect(timer.locator('[data-scene-painted="true"] canvas')).toHaveCount(1, {
    timeout: 30_000,
  });
  // Tag the canvas: the same element (and WebGL context) must come back.
  await timer.locator("canvas[data-engine]").evaluate((canvas) => {
    canvas.dataset.e2e = "hourglass";
  });
  const hourglass = 'canvas[data-engine][data-e2e="hourglass"]';
  await page.getByRole("button", { name: "Start focus" }).click();

  // Focus Mode shows the ready scene at once instead of building another.
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  const focus = page.locator("[data-focus-mode]");
  await expect(focus.locator(`[data-scene-painted="true"] ${hourglass}`)).toHaveCount(
    1,
    slow,
  );
  await expect(page.locator("canvas[data-engine]")).toHaveCount(1);
  await focus.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(timer.locator(`[data-scene-painted="true"] ${hourglass}`)).toHaveCount(
    1,
    slow,
  );

  // Parked off the page while another view shows: nothing is drawn.
  await nav.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("canvas[data-engine]")).toHaveCount(0, slow);
  const drawn = () =>
    page.evaluate(
      () =>
        (window as unknown as { __focusflowHourglass?: { frames: number } })
          .__focusflowHourglass?.frames,
    );
  const parkedAt = await drawn();
  await page.waitForTimeout(1200);
  expect(await drawn()).toBe(parkedAt);

  await nav.getByRole("link", { name: "Focus Timer", exact: true }).click();
  await expect(timer.locator(`[data-scene-painted="true"] ${hourglass}`)).toHaveCount(
    1,
    slow,
  );
  await expect.poll(drawn, slow).toBeGreaterThan(parkedAt!);
  await expect(page.locator(".timer-primary")).toHaveAttribute("data-state", "running");
  expect(pageErrors).toEqual([]);
  // Park the scene again so the software renderer is idle for teardown.
  await nav.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("canvas[data-engine]")).toHaveCount(0, slow);
});

test("reaches every page from the mobile menu", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 360, height: 740 });
  await signInWithEmulator(page);
  await page.goto("/dashboard/");
  const open = page.getByRole("button", { name: "Open menu" });
  await open.click();
  const menu = page.getByRole("dialog", { name: "FocusFlow menu" });
  await expect(menu).toBeVisible();
  for (const name of [
    "Dashboard",
    "Focus Timer",
    "Categories",
    "Heatmap",
    "Analytics",
    "Weekly Report",
    "Session History",
    "Daily Journal",
    "Settings",
  ]) {
    await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(menu.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  await menu.getByRole("link", { name: "Weekly Report" }).click();
  await expect(page).toHaveURL(/\/reports\/$/);
  await expect(menu).toBeHidden();

  await open.click();
  await expect(menu.getByRole("link", { name: "Weekly Report" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();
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

test("runs the progress cat with the timer and rests it at the finish", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1280, height: 720 });
  await signInWithEmulator(page);
  await page.goto("/timer/");
  const timer = page.locator('section[aria-label="Timer"]');
  const cat = page.getByTestId("timer-cat");
  const progress = () =>
    cat.evaluate((el) => Number((el as HTMLElement).style.getPropertyValue("--cat-p")));
  const edges = () =>
    cat.evaluate((el) => {
      const track = el.getBoundingClientRect();
      const runner = el.querySelector(".timer-cat-runner")!.getBoundingClientRect();
      return { left: runner.left - track.left, right: track.right - runner.right };
    });

  await expect(cat).toHaveAttribute("data-pose", "idle");
  expect(await progress()).toBe(0);
  expect((await edges()).left).toBeCloseTo(0, 0);

  await page.getByRole("radio", { name: "Custom" }).click();
  const minutes = page.getByLabel("Custom focus minutes");
  await minutes.fill("1");
  await minutes.press("Enter");
  await timer.getByRole("button", { name: "Start focus" }).click();
  await expect(cat).toHaveAttribute("data-pose", "run");
  await expect.poll(progress).toBeGreaterThan(0.02);

  await timer.getByRole("button", { name: "Pause" }).click();
  await expect(cat).toHaveAttribute("data-pose", "pause");
  const figures = () =>
    cat.evaluate((el) => {
      const opacity = (selector: string) =>
        Number(getComputedStyle(el.querySelector(selector)!).opacity);
      return {
        sit: opacity(".timer-cat-sit"),
        stride: opacity(".timer-cat-stride"),
        gait: getComputedStyle(el.querySelector(".timer-cat-leg")!).animationName,
      };
    });
  await expect.poll(figures, { message: "paused cat sits still" }).toEqual({
    sit: 1,
    stride: 0,
    gait: "none",
  });
  const paused = await progress();
  const pausedLeft = (await edges()).left;
  await page.waitForTimeout(1200);
  expect(await progress(), "paused cat holds its place").toBe(paused);
  expect((await edges()).left).toBe(pausedLeft);
  await timer.getByRole("button", { name: "Resume" }).click();
  await expect(cat).toHaveAttribute("data-pose", "run");
  await expect.poll(figures).toMatchObject({ sit: 0, stride: 1 });
  await expect.poll(progress).toBeGreaterThan(paused);
  expect(await progress(), "resumes from the same spot").toBeLessThan(paused + 0.05);

  // Move the persisted start back so the phase ends in a few seconds; the
  // reload also exercises recovery from the stored timestamps.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) =>
      k.startsWith("focusflow.timer.v1."),
    )!;
    const state = JSON.parse(localStorage.getItem(key)!);
    state.segmentStartedAt -= 55_000;
    state.startedAt -= 55_000;
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await expect.poll(progress).toBeGreaterThan(0.9);
  await expect(cat).toHaveAttribute("data-pose", "rest", { timeout: 15_000 });
  expect(await progress()).toBe(1);
  expect((await edges()).right, "finished cat reaches the end").toBeCloseTo(0, 0);
  await expect(cat).toBeInViewport({ ratio: 1 });

  // A skipped phase is not shown as finished: the next phase starts at the left.
  await timer.locator(".timer-primary").click();
  await timer.getByRole("button", { name: "Skip break" }).click();
  await expect(cat).toHaveAttribute("data-pose", "idle");
  expect(await progress()).toBe(0);
  expect(pageErrors).toEqual([]);
});
