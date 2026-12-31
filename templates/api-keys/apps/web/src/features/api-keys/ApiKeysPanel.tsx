import { useId,useRef,useState,type FormEvent } from 'react';
import { Button,Card,ConfirmDialog,EmptyState,ErrorState,LoadingState,Notice,TextField } from '@full-saas/ui';
import { apiKeyLabelSchema,apiKeyMaxRetained,type ApiKeyMetadata,type ApiKeyIssue,type Locale } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { useApiKeys,type ApiKeysState } from './useApiKeys';

function keyStatus(copy:Messages,status:ApiKeyMetadata['status']){
  const labels={active:copy.active,revoked:copy.keyRevoked,expired:copy.keyExpired,invalidated:copy.keyInvalidated};
  return labels[status];
}
function KeyItem({item,copy,locale,busy,onRevoke}:{item:ApiKeyMetadata;copy:Messages;locale:Locale;busy:boolean;onRevoke:(key:ApiKeyMetadata)=>void}){
  function revoke(){onRevoke(item)}
  const expiration=new Intl.DateTimeFormat(locale==='uk'?'uk-UA':'en-US',{dateStyle:'medium'}).format(item.expiresAt);
  return <li><Card>
    <h2 className="break-words font-semibold">{item.label}</h2>
    <p className="mt-1 text-sm text-subtle">{item.id.slice(0,8)} · {item.scope} · {keyStatus(copy,item.status)}</p>
    <p className="mt-1 text-sm text-subtle">{copy.keyExpires}: {expiration}</p>
    {item.revokedAt===null&&<Button className="mt-3" variant="secondary" disabled={busy} onClick={revoke} aria-label={copy.revokeKey+' '+item.label}>{copy.revokeKey}</Button>}
  </Card></li>;
}
function IssuedKey({issued,copy,onDismiss}:{issued:ApiKeyIssue;copy:Messages;onDismiss:()=>void}){
  const id=useId(),[copied,setCopied]=useState(false);
  async function copyToken(){
    try{await navigator.clipboard.writeText(issued.token);setCopied(true)}
    catch{setCopied(false)}
  }
  function onCopy(){void copyToken()}
  return <Card className="space-y-3">
    <h2 className="font-semibold">{copy.keyCreated}</h2>
    <Notice>{copy.keyOnce}</Notice>
    <TextField id={id} label={copy.keyToken} value={issued.token} readOnly autoComplete="off"/>
    <div className="flex flex-wrap gap-2">
      <Button onClick={onCopy}>{copy.copyKey}</Button>
      <Button variant="secondary" onClick={onDismiss}>{copy.dismissKey}</Button>
    </div>
    {copied&&<Notice tone="positive">{copy.keyCopied}</Notice>}
  </Card>;
}
function KeyDirectory({state,copy,locale,busy,onRevoke,onRetry}:{state:ApiKeysState;copy:Messages;locale:Locale;busy:boolean;onRevoke:(key:ApiKeyMetadata)=>void;onRetry:()=>void}){
  if(state.kind==='loading')return <LoadingState label={copy.checking} skeleton/>;
  if(state.kind==='unavailable')return <ErrorState message={copy.serviceError} retryLabel={copy.refresh} onRetry={onRetry}/>;
  return state.keys.length===0?<EmptyState>{copy.noKeys}</EmptyState>:
    <ul className="space-y-3">{state.keys.map(key=><KeyItem key={key.id} item={key} copy={copy} locale={locale} busy={busy} onRevoke={onRevoke}/>)}</ul>;
}
export function ApiKeysPanel({copy,locale,onDenied}:{copy:Messages;locale:Locale;onDenied:()=>void}){
  const {state,busy,failure,issued,refresh,issue,revoke,dismiss}=useApiKeys(onDenied);
  const [label,setLabel]=useState(''),[invalid,setInvalid]=useState(false),[selected,setSelected]=useState<ApiKeyMetadata|null>(null);
  const inputId=useId(),fallback=useRef<HTMLButtonElement>(null);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const parsed=apiKeyLabelSchema.safeParse(label.trim().normalize('NFC'));
    setInvalid(!parsed.success);
    if(parsed.success&&await issue(parsed.data))setLabel('');
  }
  function submitForm(event:FormEvent<HTMLFormElement>){void submit(event)}
  function close(){if(!busy)setSelected(null)}
  async function confirm(){if(selected&&await revoke(selected.id))setSelected(null)}
  function confirmRevoke(){void confirm()}
  function retry(){void refresh()}
  const full=state.kind==='ready'&&state.keys.length>=apiKeyMaxRetained;
  const blocked=busy||full||issued!==null;
  return <section className="min-w-0 space-y-4">
    <h1 className="text-3xl font-bold tracking-tight">{copy.apiKeys}</h1>
    <p className="text-subtle">{copy.keyHint}</p>
    {!!issued&&<IssuedKey issued={issued} copy={copy} onDismiss={dismiss}/>}
    <Card><form className="space-y-3" onSubmit={submitForm}>
      <TextField id={inputId} label={copy.keyLabel} value={label} maxLength={40} onChange={event=>setLabel(event.target.value)} error={invalid?copy.keyLabelInvalid:undefined} disabled={blocked}/>
      <Button ref={fallback} type="submit" disabled={blocked}>{copy.createKey}</Button>
    </form></Card>
    {failure&&<Notice tone="negative">{copy.keyFailure}</Notice>}
    {full&&<Notice>{copy.keyHistoryFull}</Notice>}
    <KeyDirectory state={state} copy={copy} locale={locale} busy={busy||issued!==null} onRevoke={setSelected} onRetry={retry}/>
    <ConfirmDialog open={selected!==null} title={copy.revokeKeyTitle} description={copy.revokeKeyDetail+(selected?' '+selected.label:'')} closeLabel={copy.closeDialog} cancelLabel={copy.cancel} confirmLabel={copy.revokeKey} onDismiss={close} onConfirm={confirmRevoke} busy={busy} destructive fallbackFocus={fallback}/>
  </section>;
}
