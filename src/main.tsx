import { createRoot } from 'react-dom/client';
import { signOut } from 'firebase/auth';
import App from './App.tsx';
import { AppUpdateToast } from './components/AppUpdateToast.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { auth } from './lib/firebase.ts';
import { reconcileBootVersionAndCleanStaleCaches } from './lib/pwaCacheReset.ts';
import { APP_VERSION_TAG } from './shared/appVersion.ts';
import './index.css';

void reconcileBootVersionAndCleanStaleCaches(APP_VERSION_TAG);

async function handleEmergencyLogout(): Promise<void> {
  try {
    window.localStorage.removeItem('hcn_demo_session_v1');
  } catch {
    // ignore storage errors
  }
  try {
    await signOut(auth);
  } catch {
    // ignore signOut errors
  }
  if (typeof window !== 'undefined') {
    window.location.href = '/';
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary scope="app" onLogout={handleEmergencyLogout}>
    <App />
    <AppUpdateToast />
  </ErrorBoundary>
);
