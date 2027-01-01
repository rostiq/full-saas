import { useCallback,useEffect,type ReactNode } from 'react';
import { ArrowUpRight,Layers3 } from 'lucide-react';
import { brand,Card,Notice,LoadingState,ErrorState,ProblemState } from '@full-saas/ui';
import { AuthPanel } from '../features/auth/AuthPanel';
import { AuthNavigation } from '../features/auth/AuthNavigation';
import { authMessages,type AuthMessages } from '../features/auth/messages';
import type { InitialAuthLocation } from '../features/auth/location';
import { useIdentity,type IdentityState } from '../features/auth/useIdentity';
import { WorkspaceShell } from '../features/workspace/WorkspaceShell';
import type { WorkspaceRoute } from '../features/workspace/location';
import { AdminPanel } from '../features/admin/AdminPanel';
import { AuditPanel } from '../features/admin/AuditPanel';
import { ProfilePanel } from '../features/profile/ProfilePanel';
import type { Profile } from '@full-saas/contracts';
import { PreferenceControls } from '../features/preferences/PreferenceControls';
import { messages,type Messages } from '../features/preferences/messages';
import { usePreferences } from '../features/preferences/usePreferences';
import type { Locale,Preferences } from '../features/preferences/preferences';
import { enabledPolicies,policyText,type PublicRoute } from '../features/public/policies';
import { PolicyPage } from '../features/public/PolicyPage';

function PublicHome({locale,authCopy,notice}:{locale:Locale;authCopy:AuthMessages;notice:InitialAuthLocation['notice']}){
  return <section className="mx-auto w-full max-w-lg py-16 text-center sm:py-24">
    {notice&&<Notice className="mb-5">{authCopy[notice]}</Notice>}
    <h1 className="break-words text-4xl font-bold tracking-tight text-action sm:text-5xl">{brand.name}</h1>
    <p className="mt-4 text-lg text-subtle">{brand.publicDescription[locale]}</p>
  </section>;
}
function publicContent(route:PublicRoute,locale:Locale,copy:Messages,authCopy:AuthMessages,notice:InitialAuthLocation['notice']){
  if(route==='home')return <PublicHome locale={locale} authCopy={authCopy} notice={notice}/>;
  if(route==='notFound')return <ProblemState code={404} title={copy.notFound}/>;
  return <PolicyPage kind={route} content={policyText(route,locale)} copy={copy}/>;
}
function SiteFooter({locale,copy}:{locale:Locale;copy:Messages}){
  const policies=enabledPolicies(locale);
  if(!brand.showCredit&&policies.length===0)return null;
  return <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-4 px-5 pb-6 text-sm text-subtle">
    {brand.showCredit&&<p>{copy.builtWith} <a className="font-semibold text-action" href="https://github.com/rostiq/full-saas#cli">FullSaaS</a></p>}
    {policies.length>0&&<nav aria-label={copy.policies} className="flex flex-wrap gap-3">{policies.map(kind=><a key={kind} className="font-semibold text-action" href={'/'+kind}>{copy[kind]}</a>)}</nav>}
  </footer>;
}
type WorkspaceContentProps={state:Extract<IdentityState,{kind:'verified'}>;copy:Messages;authCopy:AuthMessages;refresh:()=>void;route:Exclude<WorkspaceRoute,'audit'>;preferences:Preferences;onSaved:(profile:Profile)=>void};
function restrictedAdmin(canAdmin:boolean,copy:Messages,content:ReactNode):ReactNode{
  return canAdmin?content:<ProblemState code={403} title={copy.accessDenied}/>;
}
function workspaceContent({state,copy,authCopy,refresh,route,preferences,onSaved}:WorkspaceContentProps):ReactNode{
  switch(route){
    case 'dashboard':return undefined;
    case 'notFound':return <ProblemState code={404} title={copy.notFound}/>;
    case 'admin':return restrictedAdmin(state.canAdmin,copy,<AdminPanel ownId={state.user.id} copy={copy} authCopy={authCopy} onDenied={refresh}/>);
    default:return <ProfilePanel mode={route} copy={copy} authCopy={authCopy} preferences={preferences} onSaved={onSaved} onDenied={refresh}/>;
  }
}
function ProtectedWorkspace({state,copy,authCopy,refresh,route,preferences,onSaved}:{state:IdentityState;copy:Messages;authCopy:AuthMessages;refresh:()=>void;route:WorkspaceRoute;preferences:Preferences;onSaved:(profile:Profile)=>void}){
  if(state.kind==='verified'&&state.health){
    const content=route==='audit'?restrictedAdmin(state.canAdmin,copy,<AuditPanel copy={copy} locale={preferences.locale} onDenied={refresh}/>):workspaceContent({state,copy,authCopy,refresh,route,preferences,onSaved});
    return <WorkspaceShell copy={copy} health={state.health} onRefresh={refresh} route={route} content={content} canAdmin={state.canAdmin}/>;
  }
  if(state.kind==='loading')return <LoadingState label={copy.checking} skeleton/>;
  if(state.kind==='anonymous')return <Card className="mx-auto max-w-md">
    <h1 className="text-2xl font-semibold">{copy.signInRequired}</h1><p className="mt-3 text-subtle">{copy.privateDescription}</p>
    <a className="mt-4 inline-block font-semibold text-action" href="/login">{authCopy.login}</a>
  </Card>;
  return <ErrorState message={authCopy.unavailable} retryLabel={copy.refresh} onRetry={refresh}/>;
}

export function App({initialPreferences,authLocation,workspace,publicRoute}:{initialPreferences:Preferences;authLocation:InitialAuthLocation;workspace:WorkspaceRoute|null;publicRoute:PublicRoute}){
  const {preferences,setLocale,setTheme,adoptPreferences}=usePreferences(initialPreferences);
  const copy=messages[preferences.locale],authCopy=authMessages[preferences.locale];
  const {state,refresh,logout,applyProfile}=useIdentity(workspace!==null);
  const saved=state.kind==='verified'?state.preferences:null;
  useEffect(()=>{if(saved)adoptPreferences(saved)},[saved,adoptPreferences]);
  const onRefresh=useCallback(()=>{void refresh()},[refresh]);
  function onSaved(profile:Profile){applyProfile(profile);if(profile.preferences)adoptPreferences(profile.preferences)}
  function onLogout(){void logout()}
  const isPublicHome=workspace===null&&!authLocation.mode&&publicRoute==='home';
  let content;
  if(workspace)content=<ProtectedWorkspace state={state} copy={copy} authCopy={authCopy} refresh={onRefresh} route={workspace} preferences={preferences} onSaved={onSaved}/>;
  else if(authLocation.mode)content=<AuthPanel mode={authLocation.mode} copy={authCopy} initialToken={authLocation.resetToken}/>;
  else content=publicContent(publicRoute,preferences.locale,copy,authCopy,authLocation.notice);
  return <div className={isPublicHome?"flex min-h-dvh flex-col bg-surface":undefined}>
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-control focus:bg-surface focus:p-3">{copy.skip}</a>
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="shrink-0 rounded-control bg-action p-2 text-action-foreground">{brand.logo?<img src={brand.logo} alt="" className="size-5 object-contain"/>:<Layers3 size={20} aria-hidden="true"/>}</div>
          <a href="/" className="truncate font-semibold text-action">{brand.name}</a>
        </div>
        <PreferenceControls copy={copy} preferences={preferences} onLocale={setLocale} onTheme={setTheme}/>
        <AuthNavigation copy={authCopy} state={state} onLogout={onLogout}/>
        {!isPublicHome&&<a className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-action" href="/api/openapi.json">{copy.apiContract}<ArrowUpRight size={14} aria-hidden="true"/></a>}
      </div>
    </header>
    <main id="main" className={isPublicHome?"mx-auto grid w-full max-w-6xl flex-1 place-items-center px-5":"mx-auto max-w-6xl px-5 py-10 sm:py-16"}>{content}</main>
    <SiteFooter locale={preferences.locale} copy={copy}/>
  </div>;
}
