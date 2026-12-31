import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Button,Notice,TextField } from '@full-saas/ui';
import type { AuthMessages } from './messages';
import type { Failure } from './api';
import { confirmFactor,disableFactor,readFactorStatus,setupFactor,type Enrollment,type FactorStatus } from './factor-api';

type State={kind:'loading'}|{kind:'unavailable'}|{kind:'ready';status:FactorStatus};
function FactorCode({copy}:{copy:AuthMessages}){
  return <TextField id="settings-factor-code" name="code" label={copy.factorCode} required autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}"/>;
}
function EnrollmentDetails({value,copy}:{value:Enrollment;copy:AuthMessages}){
  const secret=new URL(value.totpURI).searchParams.get('secret')??'';
  return <div className="grid gap-3">
    <p>{copy.factorScan}</p>
    <a className="font-semibold text-action" href={value.totpURI}>{copy.factorOpenApp}</a>
    <p className="font-semibold">{copy.factorSecret}</p><code className="break-all select-all">{secret}</code>
    <p className="font-semibold">{copy.factorBackupTitle}</p><p className="text-subtle">{copy.factorBackupHint}</p>
    <ul className="grid gap-1 font-mono sm:grid-cols-2">{value.backupCodes.map(code=><li className="select-all" key={code}>{code}</li>)}</ul>
  </div>;
}
function useFactorEditor(){
  const [state,setState]=useState<State>({kind:'loading'});
  const [enrollment,setEnrollment]=useState<Enrollment|null>(null);
  const [error,setError]=useState<Failure|null>(null);
  const [success,setSuccess]=useState(false);
  const [busy,setBusy]=useState(false);
  const locked=useRef(false);
  useEffect(()=>{
    let live=true;
    void readFactorStatus().then(result=>{if(live)setState(result.ok?{kind:'ready',status:result.data}:{kind:'unavailable'})});
    return()=>{live=false};
  },[]);
  const enabled=state.kind==='ready'&&state.status.enabled;
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(locked.current)return;
    const form=event.currentTarget,data=new FormData(form);
    const password=String(data.get('password')??''),code=String(data.get('code')??'').trim();
    locked.current=true;setBusy(true);setError(null);setSuccess(false);
    try{
      if(!enabled&&!enrollment){
        const result=await setupFactor(password);
        if(!result.ok){setError(result.reason);return}
        form.reset();setEnrollment(result.data);return;
      }
      const result=enabled?await disableFactor(password,code):await confirmFactor(code);
      if(!result.ok){setError(result.reason);return}
      form.reset();setEnrollment(null);setSuccess(true);setState({kind:'ready',status:{available:true,enabled:result.data.enabled}});
    }finally{locked.current=false;setBusy(false)}
  }
  function cancel(){setEnrollment(null);setError(null)}
  return {state,enrollment,error,success,busy,enabled,submit,cancel};
}
type Editor=ReturnType<typeof useFactorEditor>;
function FactorEditor({copy,editor}:{copy:AuthMessages;editor:Editor}){
  const {enrollment,error,success,busy,enabled,submit,cancel}=editor;
  const label=enabled?copy.factorDisable:enrollment?copy.factorVerify:copy.factorSetup;
  return <section className="mt-6 border-t border-line pt-5" aria-labelledby="factor-heading">
    <h2 className="text-xl font-semibold" id="factor-heading">{copy.factorTitle}</h2>
    <p className="mt-2 text-subtle">{enabled?copy.factorEnabled:copy.factorDisabled}</p>
    {enrollment&&<div className="mt-4"><EnrollmentDetails value={enrollment} copy={copy}/></div>}
    <form className="mt-4 grid max-w-md gap-4" aria-label={copy.factorTitle} onSubmit={event=>void submit(event)}>
      {!enrollment&&<TextField id="settings-factor-password" name="password" label={copy.password} type="password" autoComplete="current-password" required minLength={12} maxLength={128}/>}
      {(enrollment||enabled)&&<FactorCode copy={copy}/>}
      {error&&<Notice tone="negative">{copy[error]}</Notice>}
      {success&&<Notice tone="positive">{copy.factorSaved}</Notice>}
      <Button type="submit" disabled={busy}>{busy?copy.busy:label}</Button>
      {enrollment&&<Button type="button" variant="secondary" disabled={busy} onClick={cancel}>{copy.factorCancel}</Button>}
    </form>
  </section>;
}
export function FactorSettings({copy}:{copy:AuthMessages}){
  const editor=useFactorEditor(),{state}=editor;
  if(state.kind==='loading')return <p className="mt-4 text-subtle" role="status">{copy.busy}</p>;
  if(state.kind==='unavailable'||!state.status.available)return <p className="mt-4 text-subtle">{copy.factorUnavailable}</p>;
  return <FactorEditor copy={copy} editor={editor}/>;
}
