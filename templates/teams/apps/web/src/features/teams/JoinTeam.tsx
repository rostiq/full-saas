import { useRef,useState,type FormEvent } from 'react';
import { Button,TextField,Notice } from '@full-saas/ui';
import { teamTokenSchema } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { acceptTeamInvite } from '../auth/api';

export function JoinTeam({copy,onJoined}:{copy:Messages;onJoined:(tenantId:string)=>void}){
  const [failed,setFailed]=useState(false),[busy,setBusy]=useState(false),lock=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;
    const form=event.currentTarget,raw=new FormData(form).get('token');
    const token=teamTokenSchema.safeParse(typeof raw==='string'?raw.trim():raw);
    if(!token.success){setFailed(true);return}
    lock.current=true;setFailed(false);setBusy(true);
    try{
      const result=await acceptTeamInvite({token:token.data});
      if(result.ok){form.reset();onJoined(result.data.tenantId)}else setFailed(true);
    }finally{lock.current=false;setBusy(false)}
  }
  return <form className="mt-4 grid gap-3 rounded-control border border-line p-3" onSubmit={event=>void submit(event)}>
    <h2 className="font-semibold">{copy.teamJoin}</h2>
    <TextField id="team-join-token" name="token" label={copy.teamToken} type="password" autoComplete="off" required maxLength={47}/>
    {failed&&<Notice tone="negative">{copy.teamFailure}</Notice>}
    <Button type="submit" disabled={busy} variant="secondary">{copy.teamAccept}</Button>
  </form>;
}
