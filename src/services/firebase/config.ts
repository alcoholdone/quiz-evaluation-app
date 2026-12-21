export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

const DEFAULT_PROJECT_CONFIG: FirebaseWebConfig = {
  apiKey: 'AIzaSyA6HluvWKezq0QJcGATsAkkioZOWY-lOY8',
  authDomain: 'quiz-evaluation-app.firebaseapp.com',
  projectId: 'quiz-evaluation-app',
  storageBucket: 'quiz-evaluation-app.firebasestorage.app',
  messagingSenderId: '642874051095',
  appId: '1:642874051095:web:9a93999ee7a2a1fc87ea52',
  measurementId: 'G-HFP22V29WK',
};

export function getFirebaseWebConfig(): FirebaseWebConfig {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || DEFAULT_PROJECT_CONFIG.apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || DEFAULT_PROJECT_CONFIG.authDomain,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || DEFAULT_PROJECT_CONFIG.projectId,
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || DEFAULT_PROJECT_CONFIG.storageBucket,
    messagingSenderId:
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || DEFAULT_PROJECT_CONFIG.messagingSenderId,
    appId: import.meta.env.VITE_FIREBASE_APP_ID || DEFAULT_PROJECT_CONFIG.appId,
    measurementId:
      import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || DEFAULT_PROJECT_CONFIG.measurementId,
  };
}

export function getRecaptchaSiteKey(): string | undefined {
  const key = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  return typeof key === 'string' && key.trim().length > 0 ? key.trim() : undefined;
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseWebConfig();
  return Boolean(cfg.apiKey && cfg.projectId && !cfg.apiKey.startsWith('PASTE_'));
}
