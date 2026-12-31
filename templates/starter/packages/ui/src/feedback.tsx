import type { ReactNode,RefObject } from 'react';
import { Button } from './button';
import { Card } from './card';
type Tone='positive'|'negative'|'neutral';
const tones:Record<Tone,string>={positive:'bg-positive-soft text-positive',negative:'bg-negative-soft text-negative',neutral:'bg-muted text-ink'};
export function Notice({children,tone='neutral',className=''}:{children:ReactNode;tone?:Tone;className?:string}){
  const role=tone==='negative'?'alert':'status';
  return <p role={role} className={'break-words rounded-control p-3 '+tones[tone]+' '+className}>{children}</p>;
}
export function LoadingState({label,skeleton=false}:{label:string;skeleton?:boolean}){
  return <div className="grid gap-3"><p role="status" className="text-subtle">{label}</p>
    {skeleton&&<div aria-hidden="true" className="grid gap-2 motion-safe:animate-pulse">
      <div className="h-5 w-3/5 rounded-control bg-muted"/><div className="h-5 w-4/5 rounded-control bg-muted"/>
    </div>}
  </div>;
}
export function EmptyState({children}:{children:ReactNode}){
  return <Card><p className="break-words text-sm text-subtle">{children}</p></Card>;
}
export function ErrorState({message,retryLabel,onRetry}:{message:string;retryLabel?:string;onRetry?:()=>void}){
  return <Card><Notice tone="negative">{message}</Notice>
    {retryLabel&&onRetry&&<Button className="mt-3" variant="secondary" onClick={onRetry}>{retryLabel}</Button>}</Card>;
}
export function ProblemState({title,description,action,code}:{title:string;description?:string;action?:ReactNode;code?:403|404|500}){
  return <Card className="max-w-xl">{code&&<p className="text-sm font-semibold text-subtle">{code}</p>}<h1 className="break-words text-2xl font-bold">{title}</h1>
    {description&&<p className="mt-3 break-words text-subtle">{description}</p>}{action&&<div className="mt-4">{action}</div>}</Card>;
}

/** Non-blocking, dismissible feedback; no timer that could hide an unread result. */
export function Toast({children,dismissLabel,onDismiss,tone='positive',returnFocus}:{children:ReactNode;dismissLabel:string;onDismiss:()=>void;tone?:Tone;returnFocus?:RefObject<HTMLElement|null>}){
  function dismiss(){onDismiss();returnFocus?.current?.focus()}
  return <div className="pointer-events-none fixed bottom-4 start-4 end-4 z-40 flex items-center gap-2 rounded-panel border border-line bg-surface p-2 shadow-lg sm:start-auto sm:max-w-sm">
    <Notice tone={tone} className="min-w-0 flex-1">{children}</Notice>
    <Button variant="secondary" className="pointer-events-auto" aria-label={dismissLabel} onClick={dismiss}><span aria-hidden="true">×</span></Button>
  </div>;
}
