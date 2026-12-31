import { useRef,useState,type FormEvent } from 'react';
import { Button,TextField,Notice } from '@full-saas/ui';
import { teamEmailSchema } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { createTeamInvite } from '../auth/api';

export function TeamInviteForm({tenantId,copy,onCreated}:{tenantId:string;copy:Messages;onCreated:()=>void}){
  const [failed,setFailed]=useState(false),[busy,setBusy]=useState(false),[token,setToken]=useState<string|null>(null),[copied,setCopied]=useState(false);
  const lock=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current||token)return;
    const form=event.currentTarget,raw=new FormData(form).get('email');
    const email=teamEmailSchema.safeParse(typeof raw==='string'?raw.trim().toLowerCase():raw);
    if(!email.success){setFailed(true);return}
    lock.current=true;setFailed(false);setBusy(true);setCopied(false);
    try{
      const result=await createTeamInvite({tenantId,email:email.data});
      if(result.ok){setToken(result.data.token);form.reset();onCreated()}else setFailed(true);
    }finally{lock.current=false;setBusy(false)}
  }
  async function copyToken(){
    if(!token)return;
    try{await navigator.clipboard.writeText(token);setCopied(true)}catch{setCopied(false)}
  }
  function dismiss(){setToken(null);setCopied(false)}
  return <div>
    <form className="mt-4 grid gap-3" onSubmit={event=>void submit(event)}>
      <TextField id="team-invite-email" name="email" label={copy.teamInviteEmail} type="email" required maxLength={320}/>
      {failed&&<Notice tone="negative">{copy.teamFailure}</Notice>}
      <Button type="submit" disabled={busy||token!==null}>{copy.teamInviteCreate}</Button>
    </form>
    {token&&<div className="mt-4 grid gap-3 rounded-control border border-line p-3">
      <Notice>{copy.teamTokenOnce}</Notice>
      <label htmlFor="team-created-token">{copy.teamToken}</label>
      <input id="team-created-token" readOnly value={token} className="w-full rounded-control border border-line bg-surface p-2 font-mono text-sm" onFocus={event=>event.currentTarget.select()}/>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={()=>void copyToken()}>{copy.teamCopy}</Button>
        <Button variant="secondary" onClick={dismiss}>{copy.teamDismiss}</Button>
      </div>
      {copied&&<Notice tone="positive">{copy.teamCopied}</Notice>}
    </div>}
  </div>;
}
