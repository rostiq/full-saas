import { useCallback,useEffect,useRef,useState,type FormEvent } from 'react';
import { Button,Card,Notice,LoadingState } from '@full-saas/ui';
import type { AiStatus,AiAnswer } from '@full-saas/contracts';
import { aiLimits } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readAiStatus,submitAiPrompt } from '../auth/api';

type State={kind:'loading'}|{kind:'error'}|{kind:'ready';data:AiStatus};
function useAiStatus(onDenied:()=>void){
  const [state,setState]=useState<State>({kind:'loading'});
  const generation=useRef({id:0});
  const refresh=useCallback(async()=>{
    const id=++generation.current.id,result=await readAiStatus();
    if(generation.current.id!==id)return;
    if(result.ok)setState({kind:'ready',data:result.data});
    else{setState({kind:'error'});if(result.reason==='credentials')onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void refresh();return()=>{tracker.id++}},[refresh]);
  return {state,refresh};
}
function PromptForm({copy,disabled,onSubmit,busy}:{copy:Messages;disabled:boolean;onSubmit:(event:FormEvent<HTMLFormElement>)=>void;busy:boolean}){
  return <form className="mt-4 grid gap-3" onSubmit={onSubmit}>
    <label className="font-semibold" htmlFor="local-ai-prompt">{copy.aiPrompt}</label>
    <textarea id="local-ai-prompt" name="prompt" required maxLength={aiLimits.promptChars} rows={5} disabled={disabled}
      className="w-full rounded-control border border-line bg-surface px-3 py-2 text-ink outline-none focus-visible:ring-2 focus-visible:ring-action" aria-describedby="local-ai-hint"/>
    <p id="local-ai-hint" className="text-sm text-subtle">{copy.aiPromptHint}</p>
    <Button type="submit" disabled={disabled}>{busy?copy.checking:copy.aiGenerate}</Button>
  </form>;
}
function AiReady({copy,data,refresh,onDenied}:{copy:Messages;data:AiStatus;refresh:()=>Promise<void>;onDenied:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(false),[answer,setAnswer]=useState<AiAnswer|null>(null);
  const locked=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(locked.current)return;
    const form=event.currentTarget,prompt=String(new FormData(form).get('prompt')??'').trim();
    locked.current=true;setBusy(true);setError(false);setAnswer(null);
    try{
      const result=await submitAiPrompt(prompt);
      if(result.ok){setAnswer(result.data);form.reset()}
      else{setError(true);if(result.reason==='credentials')onDenied()}
      await refresh();
    }finally{locked.current=false;setBusy(false)}
  }
  const disabled=busy||data.busy||data.remaining===0||!data.configured;
  return <>
    <p className="mt-4 text-subtle">{copy.aiPrivacy}</p>
    {!data.configured?<Notice tone="neutral" className="mt-4">{copy.aiDisabled}</Notice>:<>
      <p className="mt-3 font-semibold">{copy.aiModel}: <span className="break-all">{data.model}</span></p>
      <p className="mt-2 text-subtle">{copy.aiRemaining}: {data.remaining}</p>
      {data.busy&&<Notice tone="neutral" className="mt-3">{copy.aiBusy}</Notice>}
      <PromptForm copy={copy} disabled={disabled} busy={busy} onSubmit={event=>void submit(event)}/>
    </>}
    {error&&<Notice className="mt-3" tone="negative">{copy.aiFailure}</Notice>}
    {answer&&<section className="mt-5 border-t border-line pt-4" aria-labelledby="ai-answer-heading">
      <h2 className="font-semibold" id="ai-answer-heading">{copy.aiAnswer}</h2>
      <p className="mt-2 whitespace-pre-wrap break-words">{answer.text}</p>
      <p className="mt-3 text-sm text-subtle">{copy.aiTokenUsage}: {answer.promptTokens} / {answer.outputTokens}</p>
    </section>}
    <Button className="mt-4" variant="secondary" disabled={busy} onClick={()=>void refresh()}>{copy.refresh}</Button>
  </>;
}
export function AiPanel({copy,onDenied}:{copy:Messages;onDenied:()=>void}){
  const {state,refresh}=useAiStatus(onDenied);
  return <Card aria-labelledby="ai-heading">
    <h1 className="text-2xl font-bold" id="ai-heading">{copy.ai}</h1>
    {state.kind==='loading'&&<LoadingState label={copy.checking} skeleton/>}
    {state.kind==='error'&&<><Notice tone="negative">{copy.aiFailure}</Notice><Button variant="secondary" onClick={()=>void refresh()}>{copy.refresh}</Button></>}
    {state.kind==='ready'&&<AiReady copy={copy} data={state.data} refresh={refresh} onDenied={onDenied}/>}
  </Card>;
}
