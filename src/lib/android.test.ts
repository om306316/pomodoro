import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  for (const edge of ["top", "right", "bottom", "left"]) {
    document.documentElement.style.removeProperty(`--safe-${edge}`);
  }
});

it("updates CSS and portaled menus from the latest Android physical insets", async () => {
  vi.stubEnv("NEXT_PUBLIC_ANDROID", "true");
  vi.stubGlobal("devicePixelRatio", 2.5);
  const port = { postMessage: vi.fn(), onmessage: vi.fn() };
  vi.stubGlobal("FocusFlowAndroid", port);
  const { androidRequest, useAndroidInsets } = await import("./android");
  const { result } = renderHook(useAndroidInsets);
  const request = androidRequest({ action: "systemBars", light: true });
  const { id } = JSON.parse(port.postMessage.mock.calls[0][0]);
  function send(value: object) {
    act(() => {
      port.onmessage(new MessageEvent("message", { data: JSON.stringify(value) }));
    });
  }
  send({ insets: { top: 91, right: 0, bottom: 60, left: 0 } });
  send({ id, value: "" });
  await request;
  expect(result.current).toEqual({ top: 37, right: 0, bottom: 24, left: 0 });
  const style = document.documentElement.style;
  expect(style.getPropertyValue("--safe-top")).toBe("37px");

  send({ insets: { top: 0, right: 0, bottom: 0, left: 125 } });
  expect(result.current).toEqual({ top: 0, right: 0, bottom: 0, left: 50 });
  expect(style.getPropertyValue("--safe-bottom")).toBe("0px");
  expect(style.getPropertyValue("--safe-left")).toBe("50px");
});

it("routes a notification or widget tap without swallowing an outstanding request", async () => {
  vi.stubEnv("NEXT_PUBLIC_ANDROID", "true");
  const port = { postMessage: vi.fn(), onmessage: vi.fn() };
  vi.stubGlobal("FocusFlowAndroid", port);
  const { androidRequest, OPEN_TIMER_EVENT, TIMER_CHANGED_EVENT } =
    await import("./android");
  const open = vi.fn();
  const changed = vi.fn();
  window.addEventListener(TIMER_CHANGED_EVENT, changed, { once: true });
  window.addEventListener(OPEN_TIMER_EVENT, open, { once: true });
  const request = androidRequest({ action: "permission", running: true });
  const { id } = JSON.parse(port.postMessage.mock.calls[0][0]);
  port.onmessage(
    new MessageEvent("message", { data: JSON.stringify({ timerChanged: true }) }),
  );
  expect(changed).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  port.onmessage(
    new MessageEvent("message", { data: JSON.stringify({ openTimer: true }) }),
  );
  expect(open).toHaveBeenCalledOnce();
  port.onmessage(
    new MessageEvent("message", { data: JSON.stringify({ id, value: "granted" }) }),
  );
  await expect(request).resolves.toBe("granted");
});
