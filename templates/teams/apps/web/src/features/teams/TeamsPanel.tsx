import { useEffect,useState } from 'react';
import { Button,Dialog,LoadingState,ErrorState,Notice,EmptyState } from '@full-saas/ui';
import type { TeamDirectory,TeamInvite,TeamMember } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readTeam,removeTeamMember,revokeTeamInvite } from '../auth/api';
import { TeamInviteForm } from './TeamInviteForm';

type State={kind:'loading'}|{kind:'error'}|{kind:'ready';data:TeamDirectory};
type Decision={kind:'member';member:TeamMember;operationId:string}|{kind:'invite';invite:TeamInvite};
function MemberList({members,copy,choose}:{members:TeamMember[];copy:Messages;choose:(member:TeamMember)=>void}){
  return <section className="mt-5">
    <h3 className="font-semibold">{copy.teamMembers}</h3>
    <ul className="mt-2 grid gap-2">{members.map(member=><li key={member.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line p-3">
      <div className="min-w-0 break-words"><p>{member.name}</p><p className="text-sm text-subtle">{member.email} · {member.role==='owner'?copy.tenantOwner:copy.tenantMember} · {member.state==='active'?copy.active:copy.teamRemoved}</p></div>
      {member.role==='member'&&member.state==='active'&&<Button variant="secondary" aria-label={copy.teamRemove+' '+member.email} onClick={()=>choose(member)}>{copy.teamRemove}</Button>}
    </li>)}</ul>
  </section>;
}
function InviteList({invites,copy,choose}:{invites:TeamInvite[];copy:Messages;choose:(invite:TeamInvite)=>void}){
  const labels={pending:copy.teamPending,accepted:copy.teamAccepted,revoked:copy.teamRevoked,expired:copy.teamExpired};
  return <section className="mt-5">
    <h3 className="font-semibold">{copy.teamInvites}</h3>
    {invites.length===0?<EmptyState>{copy.teamNoInvites}</EmptyState>:<ul className="mt-2 grid gap-2">
      {invites.map(invite=><li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line p-3">
        <p className="min-w-0 break-words">{invite.email} · {labels[invite.status]}</p>
        {invite.status==='pending'&&<Button variant="secondary" aria-label={copy.teamRevoke+' '+invite.email} onClick={()=>choose(invite)}>{copy.teamRevoke}</Button>}
      </li>)}
    </ul>}
  </section>;
}
function Confirmation({decision,copy,busy,failed,onConfirm,onCancel}:{decision:Decision|null;copy:Messages;busy:boolean;failed:boolean;onConfirm:()=>void;onCancel:()=>void}){
  const email=decision?.kind==='member'?decision.member.email:decision?.invite.email;
  return <Dialog open={decision!==null} onDismiss={onCancel} title={copy.teamConfirmTitle} closeLabel={copy.closeDialog}>
    <p>{email}</p><p className="mt-2 text-sm text-subtle">{copy.teamConfirmDetail}</p>
    {failed&&<Notice tone="negative">{copy.teamFailure}</Notice>}
    <div className="mt-4 flex flex-wrap gap-2">
      <Button disabled={busy} onClick={onConfirm}>{copy.teamConfirm}</Button>
      <Button variant="secondary" disabled={busy} onClick={onCancel}>{copy.cancel}</Button>
    </div>
  </Dialog>;
}
export function TeamsPanel({tenantId,copy}:{tenantId:string;copy:Messages}){
  const [state,setState]=useState<State>({kind:'loading'}),[version,setVersion]=useState(0);
  const [decision,setDecision]=useState<Decision|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    void readTeam(tenantId).then(result=>{if(active)setState(result.ok?{kind:'ready',data:result.data}:{kind:'error'})});
    return ()=>{active=false};
  },[tenantId,version]);
  function refresh(){setVersion(v=>v+1)}
  function chooseMember(member:TeamMember){setFailed(false);setDecision({kind:'member',member,operationId:crypto.randomUUID()})}
  function chooseInvite(invite:TeamInvite){setFailed(false);setDecision({kind:'invite',invite})}
  function cancel(){if(!busy){setDecision(null);setFailed(false)}}
  async function confirm(){
    if(!decision||busy)return;
    setBusy(true);setFailed(false);
    try{
      const result=decision.kind==='member'?await removeTeamMember({tenantId,userId:decision.member.userId,expectedRevision:decision.member.revision,operationId:decision.operationId}):
        await revokeTeamInvite({tenantId,inviteId:decision.invite.id});
      if(result.ok){setDecision(null);refresh()}else setFailed(true);
    }finally{setBusy(false)}
  }
  return <section className="mt-6 border-t border-line pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">{copy.teamManagement}</h2><Button variant="secondary" onClick={refresh}>{copy.teamRefresh}</Button></div>
    <p className="mt-2 text-sm text-subtle">{copy.teamHint}</p>
    <TeamInviteForm tenantId={tenantId} copy={copy} onCreated={refresh}/>
    {state.kind==='loading'&&<LoadingState label={copy.checking}/>}
    {state.kind==='error'&&<ErrorState message={copy.teamFailure} retryLabel={copy.refresh} onRetry={refresh}/>}
    {state.kind==='ready'&&<><MemberList members={state.data.members} copy={copy} choose={chooseMember}/><InviteList invites={state.data.invites} copy={copy} choose={chooseInvite}/></>}
    <Confirmation decision={decision} copy={copy} busy={busy} failed={failed} onConfirm={()=>void confirm()} onCancel={cancel}/>
  </section>;
}
