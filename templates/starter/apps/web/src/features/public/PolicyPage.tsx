import { Card,ProblemState } from '@full-saas/ui';
import type { Messages } from '../preferences/messages';
import type { PolicyKind } from './policies';
export function PolicyPage({kind,content,copy}:{kind:PolicyKind;content:string|null;copy:Messages}){
  if(content===null)return <ProblemState code={404} title={copy.notFound}/>;
  return <Card className="mx-auto max-w-2xl"><article aria-labelledby="policy-heading">
    <h1 id="policy-heading" className="mb-4 text-3xl font-bold">{copy[kind]}</h1>
    <p className="whitespace-pre-wrap break-words text-ink">{content}</p>
  </article></Card>;
}
