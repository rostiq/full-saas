import { useId,useRef,useState,type FormEvent } from 'react';
import { Button,Card,ConfirmDialog,EmptyState,ErrorState,LoadingState,Notice,TextField } from '@full-saas/ui';
import { storageMaxBytes,storageMaxFiles,type StorageFile } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { useStorage } from './useStorage';

function FileItem({file,copy,busy,onRemove}:{file:StorageFile;copy:Messages;busy:boolean;onRemove:(file:StorageFile)=>void}){
  function remove(){onRemove(file)}
  return <li><Card>
    <p className="break-all font-semibold">{file.name}</p>
    <p className="mt-1 text-sm text-subtle">{file.size} {copy.fileBytes}</p>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <a className="font-semibold text-action" href={'/api/app/storage/file/'+file.id} aria-label={copy.downloadFile+' '+file.name}>{copy.downloadFile}</a>
      <Button variant="secondary" disabled={busy} onClick={remove} aria-label={copy.removeFile+' '+file.name}>{copy.removeFile}</Button>
    </div>
  </Card></li>;
}
export function StoragePanel({copy,onDenied}:{copy:Messages;onDenied:()=>void}){
  const {state,busy,failure,refresh,upload,remove}=useStorage(onDenied);
  const fileInput=useRef<HTMLInputElement>(null),fallbackFocus=useRef<HTMLButtonElement>(null);
  const inputId=useId();
  const [selected,setSelected]=useState<StorageFile|null>(null);
  const [invalid,setInvalid]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const file=fileInput.current?.files?.[0];
    setInvalid(!file||file.size<1||file.size>storageMaxBytes);
    if(file&&file.size>0&&file.size<=storageMaxBytes&&await upload(file)&&fileInput.current)fileInput.current.value='';
  }
  function close(){if(!busy)setSelected(null)}
  async function confirm(){if(selected&&await remove(selected.id))setSelected(null)}
  function retry(){void refresh()}
  function submitForm(event:FormEvent<HTMLFormElement>){void submit(event)}
  function confirmRemove(){void confirm()}
  const full=state.kind==='ready'&&state.files.length>=storageMaxFiles;
  return <section className="min-w-0 space-y-4">
    <h1 className="text-3xl font-bold tracking-tight">{copy.storage}</h1>
    <Card><form className="space-y-3" onSubmit={submitForm}>
      <TextField id={inputId} type="file" label={copy.chooseFile} hint={copy.storageHint} ref={fileInput} error={invalid?copy.invalidFile:undefined} disabled={busy||full}/>
      <Button ref={fallbackFocus} type="submit" disabled={busy||full}>{copy.uploadFile}</Button>
    </form></Card>
    {failure&&<Notice tone="negative">{copy.storageFailure}</Notice>}
    {full&&<Notice>{copy.storageFull}</Notice>}
    {state.kind==='loading'&&<LoadingState label={copy.checking} skeleton/>}
    {state.kind==='unavailable'&&<ErrorState message={copy.serviceError} retryLabel={copy.refresh} onRetry={retry}/>}
    {state.kind==='ready'&&(state.files.length===0?<EmptyState>{copy.noFiles}</EmptyState>:
      <ul className="space-y-3">{state.files.map(file=><FileItem key={file.id} file={file} copy={copy} busy={busy} onRemove={setSelected}/>)}</ul>)}
    <ConfirmDialog open={selected!==null} title={copy.removeFileTitle} description={copy.removeFileDetail+(selected?' '+selected.name:'')} closeLabel={copy.closeDialog} cancelLabel={copy.cancel} confirmLabel={copy.removeFile} onDismiss={close} onConfirm={confirmRemove} busy={busy} destructive fallbackFocus={fallbackFocus}/>
  </section>;
}
