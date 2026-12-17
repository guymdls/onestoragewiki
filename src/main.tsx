import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './lib/ErrorBoundary';
import { startUrlSync } from './lib/urlState';
import { watchSystemTheme, applyDocumentTheme } from './lib/theme';
import { useAtlasStore } from './store/atlasStore';
import { APP_NAME } from './config/app';
import './index.css';

document.title = APP_NAME;

// Restore deep-link state from the URL hash before the first render, then keep it in sync.
try {
  startUrlSync();
} catch (err) {
  console.warn('[url] failed to restore state from link; starting fresh', err);
}

// Visitors without an explicit theme choice follow live OS theme changes.
watchSystemTheme((theme) => {
  applyDocumentTheme(theme);
  useAtlasStore.setState({ theme });
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
