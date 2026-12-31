import { useRef,useState,type FormEvent } from 'react';
import { Button,Card,TextField,Notice } from '@full-saas/ui';
import { submitAuth } from './api';
import type { AuthMode } from './location';
import type { AuthMessages } from './messages';

type Props={mode:AuthMode;copy:AuthMessages;initialToken:string|null};
function Fields({mode,copy}:{mode:AuthMode;copy:AuthMessages}){
  return <>
    {mode==='register'&&<TextField id="auth-name" name="name" required maxLength={80} label={copy.name} autoComplete="name"/>}
    {mode!=='reset'&&<TextField id="auth-email" name="email" required maxLength={320} type="email" label={copy.email} autoComplete="email"/>}
    {mode!=='forgot'&&<TextField id="auth-password" name="password" required type="password" maxLength={128} minLength={12} label={mode==='reset'?copy.newPassword:copy.password}
      autoComplete={mode==='login'?'current-password':'new-password'} hint={copy.passwordHint}/>}
  </>;
}
const headingKeys={login:'login',register:'register',forgot:'forgot',reset:'reset'} as const;
const successKeys={login:null,register:'registerAccepted',forgot:'recoveryAccepted',reset:'resetComplete'} as const;
function AuthLinks({mode,copy}:{mode:AuthMode;copy:AuthMessages}){
  const showForgot=mode==='login'||mode==='reset';
  return <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold text-action">
    {mode!=='login'&&<a href="/login">{copy.login}</a>}
    {mode==='login'&&<a href="/register">{copy.register}</a>}
    {showForgot&&<a href="/forgot-password">{copy.forgot}</a>}
    <a href="/">{copy.home}</a>
  </div>;
}
function AuthForm({mode,copy,busy,error,submit}:{mode:AuthMode;copy:AuthMessages;busy:boolean;error:keyof AuthMessages|null;submit:(event:FormEvent<HTMLFormElement>)=>void}){
  const label=mode==='forgot'?copy.requestReset:copy[headingKeys[mode]];
  return <form className="mt-5 grid gap-4" onSubmit={submit}>
    <Fields copy={copy} mode={mode}/>
    {error&&<Notice tone="negative">{copy[error]}</Notice>}
    <Button type="submit" disabled={busy}>{busy?copy.busy:label}</Button>
  </form>;
}

export function AuthPanel({mode,copy,initialToken}:Props){
  const [token,setToken]=useState(initialToken);
  const [error,setError]=useState<keyof AuthMessages|null>(null);
  const [done,setDone]=useState(false);
  const [busy,setBusy]=useState(false);
  const locked=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(locked.current)return;
    const form=event.currentTarget;
    locked.current=true;setBusy(true);setError(null);
    try{
      const result=await submitAuth(mode,new FormData(form),token);
      if(!result.ok){setError(result.reason);return}
      form.reset();setToken(null);setDone(true);
      if(mode==='login')window.location.assign('/app');
    }finally{locked.current=false;setBusy(false)}
  }
  const unavailableReset=mode==='reset'&&!token&&!done;
  const success=successKeys[mode];
  const showForm=!done&&!unavailableReset;
  const showSuccess=done&&success!==null;
  return <Card className="mx-auto max-w-md" aria-labelledby="auth-heading">
    <h1 className="text-2xl font-bold" id="auth-heading">{copy[headingKeys[mode]]}</h1>
    {showSuccess&&<Notice tone="positive" className="mt-4">{copy[success]}</Notice>}
    {unavailableReset&&<Notice tone="negative" className="mt-4">{copy.resetMissing}</Notice>}
    {showForm&&<AuthForm mode={mode} copy={copy} busy={busy} error={error} submit={event=>void submit(event)}/>}
    <AuthLinks mode={mode} copy={copy}/>
  </Card>;
}
