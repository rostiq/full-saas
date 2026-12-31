export const locales = ['en', 'uk'] as const;
export const themes = ['light', 'dark', 'system'] as const;
export type Locale = typeof locales[number];
export type Theme = typeof themes[number];
export type Preferences = { locale: Locale; theme: Theme };
export const preferenceKey = 'full-saas.preferences';
export const defaultPreferences: Preferences = { locale: 'en', theme: 'system' };

export function isLocale(value: unknown): value is Locale {
  return locales.some(locale => locale === value);
}
export function isTheme(value: unknown): value is Theme {
  return themes.some(theme => theme === value);
}
export function parsePreferences(raw: string | null): Preferences {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!value || typeof value !== 'object') return defaultPreferences;
    const locale = 'locale' in value && isLocale(value.locale) ? value.locale : defaultPreferences.locale;
    const theme = 'theme' in value && isTheme(value.theme) ? value.theme : defaultPreferences.theme;
    return { locale, theme };
  } catch { return defaultPreferences; }
}
export function readPreferences(): Preferences {
  try { return parsePreferences(localStorage.getItem(preferenceKey)); }
  catch { return defaultPreferences; }
}
export function persistPreferences(value: Preferences): void {
  try { localStorage.setItem(preferenceKey, JSON.stringify(value)); }
  catch { /* Preferences still apply for the current session if storage is denied. */ }
}
export function applyPreferences(value: Preferences): void {
  document.documentElement.lang = value.locale;
  const dark = value.theme === 'dark' || (value.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
