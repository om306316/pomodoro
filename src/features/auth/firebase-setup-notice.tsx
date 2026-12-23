import { KeyRound } from "lucide-react";
import { missingFirebaseConfig } from "@/lib/firebase/config";

const STEPS = [
  "Create a Firebase project and add a Web app (Project settings → Your apps).",
  "Enable Authentication → Sign-in method → Google, and create a Cloud Firestore database.",
  "Copy .env.example to .env.local and fill in the NEXT_PUBLIC_FIREBASE_* values.",
  "Restart the dev server (or rebuild) so the values are picked up.",
];

/** Shown instead of the app when Firebase environment variables are missing. */
export function FirebaseSetupNotice() {
  const missing = missingFirebaseConfig();
  return (
    <div className="glass mx-auto w-full max-w-xl rounded-2xl p-6 text-left md:p-8">
      <div className="mb-4 flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl border border-border-strong bg-surface-2">
          <KeyRound className="size-[18px] text-brand" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Connect Firebase to start
          </h2>
          <p className="text-sm text-muted-foreground">
            FocusFlow stores your data in your own Firebase project.
          </p>
        </div>
      </div>
      <ol className="space-y-2.5 text-sm text-muted-foreground">
        {STEPS.map((step, index) => (
          <li key={step} className="flex gap-3">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-foreground tabular">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {missing.length > 0 && (
        <p className="mt-5 rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-xs text-muted-foreground">
          Missing:{" "}
          {missing.map((key) => `NEXT_PUBLIC_FIREBASE_${toEnvSuffix(key)}`).join(", ")}
        </p>
      )}
      <p className="mt-4 text-xs text-subtle-foreground">
        No Firebase project yet? Run the local emulators instead — see “Local development”
        in the README. Emulator data stays on this machine and is clearly labelled in the
        app.
      </p>
    </div>
  );
}

function toEnvSuffix(key: string) {
  return key.replace(/([A-Z])/g, "_$1").toUpperCase();
}
