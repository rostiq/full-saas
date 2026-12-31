import { useEffect, useState,useCallback } from 'react';
import { applyPreferences, persistPreferences, type Locale, type Preferences, type Theme } from './preferences';

export function usePreferences(initial: Preferences) {
  const [preferences, setPreferences] = useState(initial);
  useEffect(() => {
    applyPreferences(preferences);
    persistPreferences(preferences);
    if (preferences.theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    function handleChange() { applyPreferences(preferences); }
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [preferences]);

  function setLocale(locale: Locale) { setPreferences(current => ({ ...current, locale })); }
  function setTheme(theme: Theme) { setPreferences(current => ({ ...current, theme })); }
  const adoptPreferences=useCallback((value:Preferences)=>setPreferences(current=>current.locale===value.locale&&current.theme===value.theme?current:value),[]);
  return { preferences, setLocale, setTheme,adoptPreferences };
}
