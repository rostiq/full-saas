import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';
import { Card,Button } from '@full-saas/ui';
import { profileUpdateSchema,type Profile,type Preferences,type Locale,type Theme } from '@full-saas/contracts';
import { readProfile,saveProfile,type Failure } from '../auth/api';
import type { AuthMessages } from '../auth/messages';
import type { Messages } from '../preferences/messages';
import { PreferenceControls } from '../preferences/PreferenceControls';

type Mode='profile'|'settings'|'security';
interface Props{mode:Mode;copy:Messages;authCopy:AuthMessages;preferences:Preferences;onSaved:(profile:Profile)=>void;onDenied:()=>void}
type State={kind:'loading'}|{kind:'error';reason:Failure}|{kind:'ready';profile:Profile};
const inputClass='mt-1 w-full rounded-control border border-line bg-canvas px-3 py-2.5 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action';
function initials(name:string){
  return name.trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]??'').join('').toLocaleUpperCase()||'?';
}
function ProfileEditor({mode,copy,authCopy,preferences,onSaved,onDenied,profile,reload}:Props&{profile:Profile;reload:()=>void}){
  const [name,setName]=useState(profile.user.name),[draft,setDraft]=useState(profile.preferences??preferences);
  const [revision,setRevision]=useState(profile.revision),[busy,setBusy]=useState(false);
  const [error,setError]=useState<Failure|null>(null),[saved,setSaved]=useState(false);
  const inFlight=useRef(false);
  function locale(value:Locale){setDraft(current=>({...current,locale:value}));setSaved(false)}
  function theme(value:Theme){setDraft(current=>({...current,theme:value}));setSaved(false)}
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(inFlight.current)return;
    const parsed=profileUpdateSchema.safeParse({name,...draft,expectedRevision:revision});
    if(!parsed.success){setError('invalid');return}
    inFlight.current=true;setBusy(true);setError(null);setSaved(false);
    try{
      const result=await saveProfile(parsed.data);
      if(!result.ok){setError(result.reason);if(result.reason==='credentials')onDenied();return}
      setRevision(result.data.revision);setName(result.data.user.name);setSaved(true);onSaved(result.data);
    }catch{setError('unavailable')}
    finally{inFlight.current=false;setBusy(false)}
  }
  function handleSubmit(event:FormEvent<HTMLFormElement>){void submit(event)}
  function changeName(event:ChangeEvent<HTMLInputElement>){setName(event.target.value);setSaved(false)}
  const avatar=initials(name);
  const heading=mode==='profile'?copy.profileTitle:copy.settings;
  return <Card aria-labelledby="profile-editor-heading">
    <h1 id="profile-editor-heading" className="text-2xl font-bold">{heading}</h1>
    <form onSubmit={handleSubmit} aria-labelledby="profile-editor-heading" className="mt-5 grid max-w-lg gap-4">
      {mode==='profile'?<>
        <div className="flex items-center gap-3"><span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-action font-semibold text-action-foreground">{avatar}</span>
        <div className="min-w-0"><p className="break-words font-semibold">{name}</p><p className="break-all text-sm text-subtle">{profile.user.email}</p></div></div>
        <div><label htmlFor="profile-name" className="block text-sm font-semibold">{authCopy.name}</label>
          <input id="profile-name" className={inputClass} value={name} onChange={changeName} required maxLength={80} autoComplete="name"/></div>
        <div><p className="font-semibold">{copy.verifiedEmail}</p><p className="break-all text-subtle">{profile.user.email}</p></div>
      </>:<PreferenceControls copy={copy} preferences={draft} onLocale={locale} onTheme={theme}/>}
      {saved&&<p role="status" className="rounded-control bg-positive-soft p-3 text-positive">{copy.saved}</p>}
      {error&&<p role="alert" className="rounded-control bg-negative-soft p-3 text-negative">{authCopy[error]}</p>}
      {error==='conflict'&&<Button variant="secondary" onClick={reload}>{copy.refresh}</Button>}
      <Button type="submit" disabled={busy}>{busy?authCopy.busy:copy.save}</Button>
    </form>
  </Card>;
}
function SecurityPanel({profile,copy,authCopy}:{profile:Profile;copy:Messages;authCopy:AuthMessages}){
  return <Card aria-labelledby="security-heading">
    <h1 className="text-2xl font-bold" id="security-heading">{copy.security}</h1>
    <p className="mt-4 font-semibold">{copy.verifiedEmail}</p><p className="break-all text-subtle">{profile.user.email}</p>
    <p className="mt-4 text-subtle">{copy.securityDetails}</p><a className="mt-3 inline-block font-semibold text-action" href="/forgot-password">{authCopy.forgot}</a>
  </Card>;
}
export function ProfilePanel(props:Props){
  const {onDenied}=props;
  const [state,setState]=useState<State>({kind:'loading'});
  const generation=useRef({id:0});
  const load=useCallback(async()=>{
    const id=++generation.current.id;setState({kind:'loading'});
    const result=await readProfile();if(generation.current.id!==id)return;
    if(result.ok)setState({kind:'ready',profile:result.data});
    else{setState({kind:'error',reason:result.reason});if(result.reason==='credentials')onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void load();return ()=>{tracker.id++}},[load]);
  function reload(){void load()}
  if(state.kind==='loading')return <p role="status">{props.copy.checking}</p>;
  if(state.kind==='error')return <Card><p role="alert" className="text-negative">{props.authCopy[state.reason]}</p><Button className="mt-3" variant="secondary" onClick={reload}>{props.copy.refresh}</Button></Card>;
  return props.mode==='security'?<SecurityPanel profile={state.profile} copy={props.copy} authCopy={props.authCopy}/>:<ProfileEditor {...props} profile={state.profile} reload={reload}/>;
}
