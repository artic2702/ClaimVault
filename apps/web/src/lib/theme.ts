export type Theme = 'system' | 'light' | 'dark';

const KEY = 'theme';
const CHANGED = 'themechange';

/**
 * Runs in <head> before anything is painted, so a page never flashes in the
 * wrong theme. It sets <html data-theme>, then keeps it right when the device
 * setting, another tab or the Appearance setting changes.
 */
export const THEME_SCRIPT = `(() => {
  const device = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    let saved = null;
    try { saved = localStorage.getItem('${KEY}'); } catch {}
    const dark = saved ? saved === 'dark' : device.matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  };
  apply();
  device.addEventListener('change', apply);
  addEventListener('storage', apply);
  addEventListener('${CHANGED}', apply);
})()`;

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function onThemeChange(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export function setTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked, so the device setting stays in charge.
  }
  window.dispatchEvent(new Event(CHANGED));
}
