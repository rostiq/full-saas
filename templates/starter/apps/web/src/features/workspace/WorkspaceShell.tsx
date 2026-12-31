import { useEffect,useRef,useState,type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { Button,Card,EmptyState,Dialog } from '@full-saas/ui';
import type { Health } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { StatusCard } from '../status/SystemStatus';
import { workspaceLinks,type WorkspaceRoute } from './location';

function Navigation({copy,route,canAdmin,onNavigate}:{copy:Messages;route:WorkspaceRoute;canAdmin:boolean;onNavigate?:()=>void}){
  const links=workspaceLinks.filter(item=>item.route!=='admin'||canAdmin);
  return <nav aria-label={copy.dashboardNav}>
    {links.map(item=><a key={item.route} href={item.path} aria-current={route===item.route?'page':undefined} onClick={onNavigate}
      className={'block rounded-control px-4 py-3 font-semibold '+(route===item.route?'bg-muted text-action':'text-ink hover:bg-muted')}>{copy[item.label]}</a>)}
  </nav>;
}
function MobileNavigation({copy,route,canAdmin}:{copy:Messages;route:WorkspaceRoute;canAdmin:boolean}){
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  function openDrawer(){setOpen(true)}
  function closeDrawer(){setOpen(false)}
  useEffect(()=>{
    const wide=window.matchMedia('(min-width: 48rem)');
    function resize(){if(wide.matches)closeDrawer()}
    wide.addEventListener('change',resize);
    return ()=>wide.removeEventListener('change',resize);
  },[]);
  return <div className="md:hidden">
    <Button ref={trigger} variant="secondary" onClick={openDrawer} aria-expanded={open} aria-controls="workspace-drawer"><Menu size={18} aria-hidden="true"/>{copy.openMenu}</Button>
    <Dialog open={open} onDismiss={closeDrawer} title={copy.dashboardNav} closeLabel={copy.closeMenu} variant="drawer" id="workspace-drawer" returnFocus={trigger}>
      <Navigation copy={copy} route={route} canAdmin={canAdmin} onNavigate={closeDrawer}/>
    </Dialog>
  </div>;
}
export function WorkspaceShell({copy,health,onRefresh,route,content,canAdmin}:{copy:Messages;health:Health;onRefresh:()=>void;route:WorkspaceRoute;content?:ReactNode;canAdmin:boolean}){
  return <div className="grid min-w-0 gap-5 md:grid-cols-[14rem_minmax(0,1fr)]">
    <aside className="hidden md:block"><Card><Navigation copy={copy} route={route} canAdmin={canAdmin}/></Card></aside>
    <section className="min-w-0">
      <MobileNavigation copy={copy} route={route} canAdmin={canAdmin}/>
      {content?<div className="mt-4 md:mt-0">{content}</div>:<>
      <h1 className="mb-2 mt-4 text-3xl font-bold tracking-tight md:mt-0">{copy.workspace}</h1>
      <p className="mb-5 max-w-2xl text-subtle">{copy.intro}</p>
      <div className="grid gap-5">
        <StatusCard copy={copy} health={health} loading={false} error={false} onRefresh={onRefresh}/>
        <EmptyState>{copy.emptyActivity}</EmptyState>
      </div></>}
    </section>
  </div>;
}
