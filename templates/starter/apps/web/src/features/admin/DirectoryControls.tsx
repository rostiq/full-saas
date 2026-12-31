import { useState,type FormEvent,type ChangeEvent } from 'react';
import { Button,Select,TextField,DataTable,DataPagination,type DataColumn } from '@full-saas/ui';
import { accountRoles,accountStates,defaultDirectoryQuery,type AdminDirectoryQuery,type AdminUser } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import type { AuthMessages } from '../auth/messages';

export type DirectoryFiltersInput=Pick<AdminDirectoryQuery,'search'|'role'|'state'>;
type Sort=AdminDirectoryQuery['sort'];
const initialFilters:DirectoryFiltersInput={search:defaultDirectoryQuery.search,role:null,state:null};
export function DirectoryFilters({copy,onApply}:{copy:Messages;onApply:(filters:DirectoryFiltersInput)=>void}){
  const [draft,setDraft]=useState(initialFilters);
  function search(event:ChangeEvent<HTMLInputElement>){setDraft(current=>({...current,search:event.target.value}))}
  function role(event:ChangeEvent<HTMLSelectElement>){
    const value=accountRoles.find(item=>item===event.target.value)??null;
    setDraft(current=>({...current,role:value}));
  }
  function state(event:ChangeEvent<HTMLSelectElement>){
    const value=accountStates.find(item=>item===event.target.value)??null;
    setDraft(current=>({...current,state:value}));
  }
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();onApply({...draft,search:draft.search.trim()})}
  function reset(){setDraft(initialFilters);onApply(initialFilters)}
  const roles=accountRoles.map(item=><option key={item} value={item}>{copy[item]}</option>);
  const states=accountStates.map(item=><option key={item} value={item}>{copy[item]}</option>);
  return <form onSubmit={submit} className="grid gap-3 min-w-0 sm:grid-cols-2">
    <div className="sm:col-span-2"><TextField id="directory-search" label={copy.searchUsers} type="search" value={draft.search} onChange={search} maxLength={80}/></div>
    <div className="min-w-0"><label htmlFor="directory-role" className="block text-sm font-semibold">{copy.accountRole}</label><Select id="directory-role" className="w-full mt-1" value={draft.role??''} onChange={role}><option value="">{copy.allRoles}</option>{roles}</Select></div>
    <div className="min-w-0"><label htmlFor="directory-state" className="block text-sm font-semibold">{copy.accountState}</label><Select id="directory-state" className="w-full mt-1" value={draft.state??''} onChange={state}><option value="">{copy.allStates}</option>{states}</Select></div>
    <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit">{copy.applyFilters}</Button><Button variant="secondary" onClick={reset}>{copy.clearFilters}</Button></div>
  </form>;
}
interface TableProps{rows:AdminUser[];query:AdminDirectoryQuery;ownId:string;copy:Messages;authCopy:AuthMessages;onSort:(sort:Sort)=>void;onSelect:(id:string)=>void}
const userKey=(row:AdminUser)=>row.id;
export function DirectoryTable({rows,query,ownId,copy,authCopy,onSort,onSelect}:TableProps){
  function actions(row:AdminUser){
    function manage(){onSelect(row.id)}
    const label=copy.manage+' — '+row.email;
    return row.id===ownId?<span className="text-subtle">{copy.selfAccount}</span>:<Button variant="secondary" aria-label={label} onClick={manage}>{copy.manage}</Button>;
  }
  function emailCell(row:AdminUser){return <div className="break-all">{row.email}{!row.emailVerified&&<p className="text-subtle text-xs">{copy.unverified}</p>}</div>}
  const columns:DataColumn<AdminUser,Sort>[]=[
    {id:'name',label:authCopy.name,sort:'name',cell:row=><span className="break-words font-semibold">{row.name}</span>},
    {id:'email',label:authCopy.email,sort:'email',cell:emailCell},
    {id:'role',label:copy.accountRole,cell:row=>copy[row.role]},
    {id:'state',label:copy.accountState,cell:row=>copy[row.state]},
    {id:'actions',label:copy.actions,cell:actions},
  ];
  const sort={key:query.sort,direction:query.direction};
  return <DataTable caption={copy.directoryCaption} rows={rows} columns={columns} rowKey={userKey} sort={sort} onSort={onSort}/>;
}
export function DirectoryPagination({copy,page,canNext,canPrevious,onFirst,onPrevious,onNext}:{copy:Messages;page:number;canNext:boolean;canPrevious:boolean;onFirst:()=>void;onPrevious:()=>void;onNext:()=>void}){
  const label=copy.page+' '+page;
  return <DataPagination label={copy.pagination} pageLabel={label} firstLabel={copy.firstPage} previousLabel={copy.previousPage} nextLabel={copy.nextPage}
    canPrevious={canPrevious} canNext={canNext} onFirst={onFirst} onPrevious={onPrevious} onNext={onNext}/>;
}
