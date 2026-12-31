import { ArrowUpRight, Layers3 } from 'lucide-react';
import { brand, Card } from '@full-saas/ui';
import { AuthPanel } from '../features/auth/AuthPanel';
import { AuthNavigation } from '../features/auth/AuthNavigation';
import { authMessages } from '../features/auth/messages';
import type { InitialAuthLocation } from '../features/auth/location';
import { SystemStatus } from '../features/status/SystemStatus';
import { PreferenceControls } from '../features/preferences/PreferenceControls';
import { messages } from '../features/preferences/messages';
import { usePreferences } from '../features/preferences/usePreferences';
import type { Preferences } from '../features/preferences/preferences';

export function App({ initialPreferences,authLocation }: { initialPreferences: Preferences;authLocation:InitialAuthLocation }) {
  const { preferences, setLocale, setTheme } = usePreferences(initialPreferences);
  const copy = messages[preferences.locale];
  const authCopy=authMessages[preferences.locale];
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-control focus:bg-surface focus:p-3">{copy.skip}</a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0 rounded-control bg-action p-2 text-action-foreground">{brand.logo ? <img src={brand.logo} alt="" className="size-5 object-contain" /> : <Layers3 size={20} aria-hidden="true" />}</div>
            <span className="truncate font-semibold text-action">{brand.name}</span>
          </div>
          <PreferenceControls copy={copy} preferences={preferences} onLocale={setLocale} onTheme={setTheme} />
          <AuthNavigation copy={authCopy} />
          <a className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-action" href="/api/openapi.json">{copy.apiContract} <ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:py-16">
        {authLocation.mode?<AuthPanel mode={authLocation.mode} copy={authCopy} initialToken={authLocation.resetToken}/>:<>
        {authLocation.notice&&<p role="status" className="mb-5 rounded-control bg-surface p-3 text-ink">{authCopy[authLocation.notice]}</p>}
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{copy.workspace}</h1>
          <p className="mt-2 max-w-2xl text-subtle">{copy.intro}</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <SystemStatus copy={copy} />
          <Card aria-labelledby="next-heading">
            <h2 id="next-heading" className="text-lg font-semibold">{copy.next}</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-subtle">
              <li>{copy.journey}</li>
              <li>{copy.reuse}</li>
              <li>{copy.quality}</li>
            </ol>
          </Card>
        </div>
        </>}
      </main>
      {brand.showCredit && <footer className="mx-auto max-w-6xl px-5 pb-6 text-sm text-subtle">{copy.builtWith} <a className="font-semibold text-action" href="https://github.com/rostiq/full-saas">FullSaaS</a></footer>}
    </>
  );
}
