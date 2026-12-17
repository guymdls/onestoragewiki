/**
 * Single source of truth for the app's identity.
 * Imported by the React app (TopBar title, document.title) and by
 * vite.config.ts (index.html <title>, meta tags, theme pre-paint script).
 * Keep this file free of browser-only APIs so it can be evaluated in Node.
 */
export const APP_NAME = 'OneStorageWiki';

export const APP_TAGLINE =
  'Interactive isometric atlas of storage architectures and protocol flows, with step-by-step state visualizations and spec citations.';

/** Link back to the portfolio hub that hosts this project. */
export const HOME_HREF = 'https://guymdls.github.io/';
export const HOME_LABEL = 'Hub';

/** localStorage key used to persist the user's explicit theme choice. */
export const THEME_STORAGE_KEY = 'onestoragewiki:theme';
