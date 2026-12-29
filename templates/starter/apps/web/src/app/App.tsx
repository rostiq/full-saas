import { ArrowUpRight, Layers3 } from 'lucide-react';
import { Card } from '@full-saas/ui';
import { SystemStatus } from '../features/status/SystemStatus';

export function App() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-control focus:bg-surface focus:p-3">Skip to content</a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0 rounded-control bg-action p-2 text-action-foreground"><Layers3 size={20} aria-hidden="true" /></div>
            <span className="truncate font-semibold">__PROJECT_NAME__</span>
          </div>
          <a className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-action" href="/api/openapi.json">API contract <ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:py-16">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your workspace</h1>
          <p className="mt-2 max-w-2xl text-subtle">Monitor your starter application and check that your API and database are connected.</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <SystemStatus />
          <Card aria-labelledby="next-heading">
            <h2 id="next-heading" className="text-lg font-semibold">Next steps</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-subtle">
              <li>Define your first user journey.</li>
              <li>Reuse the shared UI and add your feature.</li>
              <li>Run the quality gates before opening a PR.</li>
            </ol>
          </Card>
        </div>
      </main>
    </>
  );
}
