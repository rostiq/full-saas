import type { ChangeEvent } from 'react';
import { Select } from '@full-saas/ui';
import { languageNames, themeLabel, type Messages } from './messages';
import { isLocale, isTheme, locales, themes, type Locale, type Preferences, type Theme } from './preferences';

type Props = { copy: Messages; preferences: Preferences; onLocale: (locale: Locale) => void; onTheme: (theme: Theme) => void };

export function PreferenceControls({ copy, preferences, onLocale, onTheme }: Props) {
  function handleLocale(event: ChangeEvent<HTMLSelectElement>) {
    if (isLocale(event.target.value)) onLocale(event.target.value);
  }
  function handleTheme(event: ChangeEvent<HTMLSelectElement>) {
    if (isTheme(event.target.value)) onTheme(event.target.value);
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Select aria-label={copy.language} value={preferences.locale} onChange={handleLocale}>
        {locales.map(locale => <option key={locale} value={locale} lang={locale}>{languageNames[locale]}</option>)}
      </Select>
      <Select aria-label={copy.theme} value={preferences.theme} onChange={handleTheme}>
        {themes.map(theme => <option key={theme} value={theme}>{themeLabel(copy, theme)}</option>)}
      </Select>
    </div>
  );
}
