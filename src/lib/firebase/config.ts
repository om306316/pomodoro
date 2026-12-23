import type { FirebaseOptions } from "firebase/app";

/**
 * Firebase web configuration from NEXT_PUBLIC_* variables (inlined at build time).
 * These values identify the project; they are not secrets — access is enforced by
 * Firebase Auth + Firestore security rules. Never put service-account keys here.
 */
export const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const useFirebaseEmulators =
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

export const emulatorHosts = {
  auth: process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL || "http://127.0.0.1:9099",
  firestoreHost: process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST || "127.0.0.1",
  firestorePort: Number(process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT || 8080),
};

const REQUIRED_KEYS = ["apiKey", "authDomain", "projectId", "appId"] as const;

/** Missing required config keys (empty when Firebase is fully configured). */
export function missingFirebaseConfig(): string[] {
  if (useFirebaseEmulators && firebaseConfig.projectId) return [];
  return REQUIRED_KEYS.filter((key) => !firebaseConfig[key]);
}

export const isFirebaseConfigured = missingFirebaseConfig().length === 0;
