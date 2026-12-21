import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { getFirebaseWebConfig, getRecaptchaSiteKey } from './config';

export interface FirebaseClientBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  authMod: typeof import('firebase/auth');
  firestoreMod: typeof import('firebase/firestore');
}

let cachedBundlePromise: Promise<FirebaseClientBundle> | null = null;
let cachedBundle: FirebaseClientBundle | null = null;

/**
 * Returns the already-initialized Firebase bundle synchronously, or null if not ready yet.
 * Lets click handlers call signInWithPopup() within the same user gesture (iPad Safari safe).
 */
export function getCachedFirebaseClient(): FirebaseClientBundle | null {
  return cachedBundle;
}

/**
 * Begins loading the Firebase SDK chunks in the background without blocking initial render.
 */
export function preloadFirebaseClient(): void {
  void getFirebaseClient().catch(() => undefined);
}

/**
 * Lazily initializes Firebase v12 modular SDK with Firestore persistent offline cache.
 * Zero Firebase bytes are loaded until the user signs in or resumes an existing session.
 */
export function getFirebaseClient(): Promise<FirebaseClientBundle> {
  if (cachedBundlePromise) return cachedBundlePromise;

  cachedBundlePromise = (async () => {
    const [appMod, authMod, firestoreMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ]);

    const config = getFirebaseWebConfig();
    const app = appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(config);

    // Optional App Check (activated when VITE_RECAPTCHA_SITE_KEY is configured).
    const siteKey = getRecaptchaSiteKey();
    if (siteKey && typeof window !== 'undefined') {
      try {
        const appCheckMod = await import('firebase/app-check');
        appCheckMod.initializeAppCheck(app, {
          provider: new appCheckMod.ReCaptchaEnterpriseProvider(siteKey),
          isTokenAutoRefreshEnabled: true,
        });
      } catch {
        // Continue gracefully if App Check cannot initialize in local/dev environments.
      }
    }

    const auth = authMod.getAuth(app);

    let db: Firestore;
    try {
      db = firestoreMod.initializeFirestore(app, {
        localCache: firestoreMod.persistentLocalCache({
          tabManager: firestoreMod.persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = firestoreMod.getFirestore(app);
    }

    const bundle: FirebaseClientBundle = { app, auth, db, authMod, firestoreMod };
    cachedBundle = bundle;
    return bundle;
  })();

  return cachedBundlePromise;
}
