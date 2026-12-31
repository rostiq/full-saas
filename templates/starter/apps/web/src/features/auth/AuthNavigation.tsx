import { Button } from '@full-saas/ui';
import type { AuthMessages } from './messages';
import type { IdentityState } from './useIdentity';

interface Props {copy:AuthMessages;state:IdentityState;onLogout:()=>void}
export function AuthNavigation({copy,state,onLogout}:Props){
  let content;
  if(state.kind==='loading')content=<span aria-busy="true" className="text-subtle">{copy.busy}</span>;
  else if(state.kind==='verified')content=<details className="relative">
    <summary className="cursor-pointer rounded-control border border-line px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-action">
      <span className="inline-block max-w-36 truncate align-middle">{state.user.name}</span><span className="sr-only"> {copy.navigation}</span>
    </summary>
    <div className="absolute right-0 z-20 mt-2 grid w-60 max-w-[calc(100vw-2rem)] gap-3 rounded-panel border border-line bg-surface p-4 shadow-sm">
      <p className="break-all text-subtle">{state.user.email}</p>
      <a className="font-semibold text-action" href="/app">{copy.workspace}</a>
      <Button variant="secondary" onClick={onLogout}>{copy.logout}</Button>
    </div>
  </details>;
  else content=<><a className="inline-flex min-h-11 items-center rounded-control border border-line px-3 font-semibold text-action hover:bg-muted" href="/login">{copy.login}</a><a className="inline-flex min-h-11 items-center rounded-control bg-action px-3 font-semibold text-action-foreground hover:bg-action-hover" href="/register">{copy.register}</a></>;
  return <nav aria-label={copy.navigation} className="flex max-w-full flex-wrap items-center gap-3 text-sm">{content}</nav>;
}
