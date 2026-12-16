/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __ICON_REVISION__: string;

declare module 'virtual:firebase-client-config' {
  export interface FirebaseClientConfig {
    projectId: string;
    appId: string;
    apiKey: string;
    authDomain: string;
    firestoreDatabaseId: string;
    storageBucket?: string;
    messagingSenderId?: string;
    oAuthClientId?: string;
  }

  const firebaseClientConfig: FirebaseClientConfig;
  export default firebaseClientConfig;
}
