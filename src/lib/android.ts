export const isAndroid = process.env.NEXT_PUBLIC_ANDROID === "true";

type Request =
  | { action: "signIn" | "signOut" | "permission" | "requestPermission" }
  | { action: "fullscreen"; active: boolean }
  | { action: "save"; filename: string; content: string }
  | { action: "notify"; title: string; body?: string; tag?: string };

interface AndroidPort {
  postMessage(message: string): void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
}

declare global {
  interface Window {
    FocusFlowAndroid?: AndroidPort;
  }
}

export class AndroidError extends Error {}

let nextId = 0;
const pending = new Map<number, (value: string, error?: string) => void>();

export function androidRequest(request: Request): Promise<string> {
  return new Promise((resolve, reject) => {
    const port = isAndroid && window.FocusFlowAndroid;
    if (!port)
      throw new AndroidError("Update Android System WebView and restart FocusFlow.");

    const id = ++nextId;
    port.onmessage = (event) => {
      const response: { id: number; value: string; error?: string } = JSON.parse(
        event.data,
      );
      pending.get(response.id)?.(response.value, response.error);
    };
    const timeout = window.setTimeout(() => {
      pending.delete(id);
      reject(new AndroidError("The Android request timed out. Please try again."));
    }, 300_000);
    pending.set(id, (value, error) => {
      pending.delete(id);
      window.clearTimeout(timeout);
      if (error) reject(new AndroidError(error));
      else resolve(value);
    });
    port.postMessage(JSON.stringify({ ...request, id }));
  });
}
