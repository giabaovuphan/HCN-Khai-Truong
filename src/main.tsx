import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppUpdateToast } from './components/AppUpdateToast.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { reconcileBootVersionAndCleanStaleCaches } from './lib/pwaCacheReset.ts';
import { APP_VERSION_TAG } from './shared/appVersion.ts';
import './index.css';

void reconcileBootVersionAndCleanStaleCaches(APP_VERSION_TAG);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary scope="app">
    <App />
    <AppUpdateToast />
  </ErrorBoundary>
);
