import { useRef,useState,type FormEvent } from 'react';
import { Button,Card } from '@full-saas/ui';
import { submitAuth } from './api';
import type { AuthMode } from './location';
import type { AuthMessages } from './messages';

type Props={mode:AuthMode;copy:AuthMessages;initialToken:string|null};
const inputClass='mt-1 w-full rounded-control border border-line bg-canvas px-3 py-2.5 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action';
function Field({name,label,type='text',maxLength,autoComplete,minLength,hint}:{name:string;label:string;type?:string;maxLength:number;autoComplete:string;minLength?:number;hint?:string}){
  return <div><label htmlFor={'auth-'+name} className="block text-sm font-semibold">{label}</label>
    <input id={'auth-'+name} name={name} type={type} required maxLength={maxLength} minLength={minLength}
      autoComplete={autoComplete} aria-describedby={hint?'auth-'+name+'-hint':undefined} className={inputClass}/>
    {hint&&<p id={'auth-'+name+'-hint'} className="mt-1 text-sm text-subtle">{hint}</p>}</div>;
}
function Fields({mode,copy}:{mode:AuthMode;copy:AuthMessages}){
  return <>
    {mode==='register'&&<Field name="name" maxLength={80} label={copy.name} autoComplete="name"/>}
    {mode!=='reset'&&<Field name="email" maxLength={320} type="email" label={copy.email} autoComplete="email"/>}
    {mode!=='forgot'&&<Field name="password" type="password" maxLength={128} minLength={12} label={mode==='reset'?copy.newPassword:copy.password}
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
    {error&&<p role="alert" className="rounded-control bg-negative-soft p-3 text-negative">{copy[error]}</p>}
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
    {showSuccess&&<p role="status" className="mt-4 rounded-control bg-positive-soft p-3 text-positive">{copy[success]}</p>}
    {unavailableReset&&<p role="alert" className="mt-4 text-negative">{copy.resetMissing}</p>}
    {showForm&&<AuthForm mode={mode} copy={copy} busy={busy} error={error} submit={event=>void submit(event)}/>}
    <AuthLinks mode={mode} copy={copy}/>
  </Card>;
}
