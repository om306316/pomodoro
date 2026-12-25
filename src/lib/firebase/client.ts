import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { isAndroid } from "@/lib/android";
import {
  emulatorHosts,
  firebaseConfig,
  isFirebaseConfigured,
  useFirebaseEmulators,
} from "./config";

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let services: FirebaseServices | null = null;

function supportsIndexedDb() {
  try {
    return typeof indexedDB !== "undefined";
  } catch {
    return false;
  }
}

/**
 * Lazily initializes Firebase in the browser. Returns null during prerendering
 * or when Firebase is not configured (the UI then shows setup instructions).
 */
export function getFirebase(): FirebaseServices | null {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  if (services) return services;

  const config = useFirebaseEmulators
    ? { apiKey: "demo-key", authDomain: "localhost", ...stripEmpty(firebaseConfig) }
    : firebaseConfig;
  const app = getApps()[0] ?? initializeApp(config);

  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    ...(!isAndroid && { popupRedirectResolver: browserPopupRedirectResolver }),
  });

  // Persistent, multi-tab IndexedDB cache: offline reads + queued writes.
  const db = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: supportsIndexedDb()
      ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      : memoryLocalCache(),
  });

  if (useFirebaseEmulators) {
    connectAuthEmulator(auth, emulatorHosts.auth, { disableWarnings: true });
    connectFirestoreEmulator(
      db,
      emulatorHosts.firestoreHost,
      emulatorHosts.firestorePort,
    );
  }

  services = { app, auth, db };
  return services;
}

function stripEmpty<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined && value !== ""),
  ) as Partial<T>;
}

/** Throws when called without Firebase; for code paths that require a signed-in user. */
export function requireFirebase(): FirebaseServices {
  const fb = getFirebase();
  if (!fb) throw new Error("Firebase is not configured");
  return fb;
}
