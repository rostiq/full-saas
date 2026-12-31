import { useEffect,useId,useRef,type ReactNode,type RefObject,type SyntheticEvent } from 'react';
import { Button } from './button';

type DialogProps={open:boolean;onDismiss:()=>void;title:string;closeLabel:string;description?:string;children:ReactNode;id?:string;variant?:'modal'|'drawer';busy?:boolean;initialFocus?:RefObject<HTMLElement|null>;fallbackFocus?:RefObject<HTMLElement|null>;returnFocus?:RefObject<HTMLElement|null>};
const variants={modal:'m-auto w-[min(32rem,calc(100%_-_2rem))] max-h-[calc(100%_-_2rem)] overflow-y-auto rounded-panel border p-5',drawer:'m-0 h-full max-h-none w-[min(18rem,100%)] max-w-none overflow-y-auto border-r p-5'};
/** Native top-layer modal provides focus trapping and background inertness. */
export function Dialog({open,onDismiss,title,description,closeLabel,children,id,variant='modal',busy=false,initialFocus,fallbackFocus,returnFocus}:DialogProps){
  const dialog=useRef<HTMLDialogElement>(null);
  const previous=useRef<HTMLElement|null>(null);
  const titleId=useId(),descriptionId=useId();
  useEffect(()=>{
    const element=dialog.current;
    if(!element)return;
    if(open&&!element.open){
      previous.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
      element.showModal();initialFocus?.current?.focus();
    }else if(!open&&element.open)element.close();
  },[open,initialFocus]);
  function close(){if(!busy)dialog.current?.close()}
  function cancel(event:SyntheticEvent<HTMLDialogElement>){if(busy)event.preventDefault()}
  function closed(){
    const target=returnFocus?.current??previous.current;
    if(target?.isConnected&&target!==document.body&&!target.matches(':disabled'))target.focus();
    else if(fallbackFocus?.current?.isConnected)fallbackFocus.current.focus();
    previous.current=null;onDismiss();
  }
  const classes=variants[variant]+' border-line bg-surface text-ink backdrop:bg-black/50';
  return <dialog ref={dialog} id={id} onClose={closed} onCancel={cancel} aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined} className={classes}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <h2 id={titleId} className="min-w-0 break-words font-semibold">{title}</h2>
      <Button variant="secondary" onClick={close} disabled={busy} aria-label={closeLabel}><span aria-hidden="true">×</span></Button>
    </div>
    {description&&<p id={descriptionId} className="mb-4 break-words text-subtle">{description}</p>}
    {children}
  </dialog>;
}
type ConfirmProps=Omit<DialogProps,'children'|'variant'|'initialFocus'>&{confirmLabel:string;cancelLabel:string;onConfirm:()=>void;destructive?:boolean};
export function ConfirmDialog({confirmLabel,cancelLabel,onConfirm,onDismiss,busy=false,destructive=false,...props}:ConfirmProps){
  const cancel=useRef<HTMLButtonElement>(null);
  return <Dialog {...props} onDismiss={onDismiss} busy={busy} initialFocus={cancel}>
    <div className="flex flex-wrap justify-end gap-2">
      <Button ref={cancel} variant="secondary" disabled={busy} onClick={onDismiss}>{cancelLabel}</Button>
      <Button variant={destructive?'danger':'primary'} disabled={busy} onClick={onConfirm}>{confirmLabel}</Button>
    </div>
  </Dialog>;
}
