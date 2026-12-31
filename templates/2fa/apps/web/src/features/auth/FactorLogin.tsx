import { useRef,useState,type FormEvent } from 'react';
import { Button,Notice,TextField } from '@full-saas/ui';
import type { AuthMessages } from './messages';
import type { Failure } from './api';
import { verifyFactor } from './factor-api';

export function FactorLogin({copy,onCancel}:{copy:AuthMessages;onCancel:()=>void}){
  const [method,setMethod]=useState<'totp'|'backup'>('totp');
  const [error,setError]=useState<Failure|null>(null);
  const [busy,setBusy]=useState(false);
  const locked=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(locked.current)return;
    const form=event.currentTarget,code=String(new FormData(form).get('code')??'').trim();
    locked.current=true;setBusy(true);setError(null);
    try{
      const result=await verifyFactor(method,code);
      if(!result.ok){setError(result.reason);return}
      form.reset();window.location.assign('/app');
    }finally{locked.current=false;setBusy(false)}
  }
  function switchMethod(){setMethod(method==='totp'?'backup':'totp');setError(null)}
  return <form className="mt-5 grid gap-4" aria-label={copy.factorTitle} onSubmit={event=>void submit(event)}>
    <p className="text-subtle">{copy.factorPrompt}</p>
    <TextField key={method} id="factor-code" name="code" label={method==='totp'?copy.factorCode:copy.factorBackup} required
      autoComplete="one-time-code" inputMode={method==='totp'?'numeric':'text'} maxLength={method==='totp'?6:64} pattern={method==='totp'?'[0-9]{6}':undefined}/>
    {error&&<Notice tone="negative">{copy[error]}</Notice>}
    <Button type="submit" disabled={busy}>{busy?copy.busy:copy.factorVerify}</Button>
    <Button type="button" variant="secondary" disabled={busy} onClick={switchMethod}>{method==='totp'?copy.factorUseBackup:copy.factorUseApp}</Button>
    <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>{copy.factorRestart}</Button>
  </form>;
}
