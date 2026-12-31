function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Team integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ',anchor=indent+"await migrate("+target+",['0013_tenant_isolation.sql']);";
  return replace(content,anchor,anchor+"\n"+indent+"await migrate("+target+",['0014_team_invites.sql']);");
}
export function teamsManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { teamInviteMaxRetained,teamInviteMaxPending,teamInviteLifetimeMs,teamEmailSchema,teamTokenSchema,teamInviteSchema,teamInviteCreateSchema,teamInviteIssueSchema,teamInviteAcceptSchema,teamJoinedSchema,teamInviteRevokeSchema,teamMemberSchema,teamMemberRemoveSchema,teamDirectorySchema } from './teams';\nexport type { TeamMember,TeamInvite,TeamDirectory } from './teams';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { tenantsRoute } from './features/tenants/routes';","import { tenantsRoute } from './features/tenants/routes';\nimport { teamsRoute } from './features/teams/routes';");
      const anchor="  app.all('/api/app/tenant/records/create',context=>tenantsRoute(context.req.raw,context.env));";
      return replace(imported,anchor,anchor+"\n  app.all('/api/app/team',context=>teamsRoute(context.req.raw,context.env));\n  app.all('/api/app/team/invite',context=>teamsRoute(context.req.raw,context.env));\n  app.all('/api/app/team/accept',context=>teamsRoute(context.req.raw,context.env));\n  app.all('/api/app/team/revoke-invite',context=>teamsRoute(context.req.raw,context.env));\n  app.all('/api/app/team/remove-member',context=>teamsRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/tenant/records/create':'tenants',","  '/api/app/tenant/records/create':'tenants',\n  '/api/app/team':'teams',\n  '/api/app/team/invite':'teams',\n  '/api/app/team/accept':'teams',\n  '/api/app/team/revoke-invite':'teams',\n  '/api/app/team/remove-member':'teams',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { teamDirectorySchema,teamInviteSchema,teamInviteIssueSchema,teamInviteCreateSchema,teamInviteAcceptSchema,teamJoinedSchema,teamInviteRevokeSchema,teamMemberSchema,teamMemberRemoveSchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readTeam=(tenantId:string)=>request('/api/app/team?'+new URLSearchParams({tenantId}),teamDirectorySchema);\nexport const createTeamInvite=(input:{tenantId:string;email:string})=>request('/api/app/team/invite',teamInviteIssueSchema,teamInviteCreateSchema.parse(input));\nexport const acceptTeamInvite=(input:{token:string})=>request('/api/app/team/accept',teamJoinedSchema,teamInviteAcceptSchema.parse(input));\nexport const revokeTeamInvite=(input:{tenantId:string;inviteId:string})=>request('/api/app/team/revoke-invite',teamInviteSchema,teamInviteRevokeSchema.parse(input));\nexport const removeTeamMember=(input:{tenantId:string;userId:string;expectedRevision:number;operationId:string})=>request('/api/app/team/remove-member',teamMemberSchema,teamMemberRemoveSchema.parse(input));");
    }
    case 'apps/web/src/features/tenants/TenantsPanel.tsx':{
      const imported=replace(content,"import type { Messages } from '../preferences/messages';","import type { Messages } from '../preferences/messages';\nimport { TeamsPanel } from '../teams/TeamsPanel';\nimport { JoinTeam } from '../teams/JoinTeam';");
      const panel=replace(imported,"    </ul>}\n  </Card>;","    </ul>}\n    {state.data.tenant.role==='owner'&&<TeamsPanel tenantId={tenantId} copy={copy}/>}\n  </Card>;");
      const joined=replace(panel,"  function created(tenant:TenantSummary){setSelected(tenant.id);refresh()}","  function joined(tenantId:string){setSelected(tenantId);refresh()}\n  function created(tenant:TenantSummary){joined(tenant.id)}");
      return replace(joined,"      <TenantCreate copy={copy} onCreated={created}/>","      <JoinTeam copy={copy} onJoined={joined}/>\n      <TenantCreate copy={copy} onCreated={created}/>");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  teamJoin:'Join a workspace',teamAccept:'Accept invitation',teamToken:'Invitation token',teamManagement:'Team management',teamRefresh:'Refresh team',teamHint:'Invite a verified account by email. Share the one-time token privately; no email is sent.',teamInviteEmail:'Invite email',teamInviteCreate:'Create invitation',teamTokenOnce:'Copy this token now. It is displayed once and expires after 24 hours.',teamCopy:'Copy invitation',teamDismiss:'Dismiss token',teamCopied:'Token copied.',teamMembers:'Members',teamInvites:'Invitations',teamNoInvites:'No invitations yet.',teamRemove:'Remove member',teamRemoved:'Removed',teamRevoke:'Revoke invitation',teamPending:'Pending',teamAccepted:'Accepted',teamRevoked:'Revoked',teamExpired:'Expired',teamConfirmTitle:'Confirm access change',teamConfirmDetail:'This immediately revokes the invitation or member access. Existing records are retained.',teamConfirm:'Confirm',teamFailure:'Team operation unavailable. Check the token, permissions and limits, then refresh.',\n"+en),uk,"  teamJoin:'Приєднатися до простору',teamAccept:'Прийняти запрошення',teamToken:'Токен запрошення',teamManagement:'Керування командою',teamRefresh:'Оновити команду',teamHint:'Запросіть підтверджений акаунт за поштою. Передайте одноразовий токен приватно; лист не надсилається.',teamInviteEmail:'Пошта запрошеного',teamInviteCreate:'Створити запрошення',teamTokenOnce:'Скопіюйте токен. Він показаний лише раз і діє 24 години.',teamCopy:'Скопіювати запрошення',teamDismiss:'Приховати токен',teamCopied:'Токен скопійовано.',teamMembers:'Учасники',teamInvites:'Запрошення',teamNoInvites:'Запрошень ще немає.',teamRemove:'Видалити учасника',teamRemoved:'Видалено',teamRevoke:'Відкликати запрошення',teamPending:'Очікує',teamAccepted:'Прийнято',teamRevoked:'Відкликано',teamExpired:'Прострочено',teamConfirmTitle:'Підтвердити зміну доступу',teamConfirmDetail:'Запрошення або доступ учасника буде негайно відкликано. Записи зберігаються.',teamConfirm:'Підтвердити',teamFailure:'Операція недоступна. Перевірте токен, права й ліміти та оновіть сторінку.',\n"+uk);
    }
    case 'tests/tenant-fixtures.ts':{
      let result=replace(content,"tenantSummarySchema,tenantDirectorySchema,","teamInviteIssueSchema,tenantSummarySchema,tenantDirectorySchema,");
      result=replace(result,"admin:{cookie:string;user:{id:string}},member:{cookie:string;user:{id:string}}","admin:{cookie:string;user:{id:string;email:string}},member:{cookie:string;user:{id:string;email:string}}");
      const grant="  await db.prepare(\"INSERT INTO app_tenant_member(tenant_id,user_id,role,joined_at) VALUES(?,?,'member',?)\").bind(a.id,member.user.id,Date.now()).run();";
      result=replace(result,grant,"  const invitation=teamInviteIssueSchema.parse(await (await post(admin.cookie,'/api/app/team/invite',{tenantId:a.id,email:member.user.email})).json());\n  expect((await post(member.cookie,'/api/app/team/accept',{token:invitation.token})).status).toBe(200);");
      const revoke="        await db.prepare(\"UPDATE app_tenant_member SET state='revoked',revision=1 WHERE tenant_id=? AND user_id=?\").bind(a.id,member.user.id).run();";
      return replace(result,revoke,"        await db.prepare('INSERT INTO app_team_revocation(operation_id,tenant_id,target_user_id,actor_user_id,expected_revision,revoked_at) VALUES(?,?,?,?,?,?)').bind(randomUUID(),a.id,member.user.id,admin.user.id,0,Date.now()).run();");
    }
    case 'tests/auth-local.test.ts':{
      let result=replace(content,"import { authAdminResponseSchema,","import { proveTeams,proveTeamIssuerFence } from './team-fixtures';\nimport { authAdminResponseSchema,");
      result=migration(migration(result,'db'),'upgrade');
      const anchor="    await proveTenants(app,env,origin,admin,member);";
      result=replace(result,anchor,anchor+"\n    await proveTeams(app,env,origin,admin,member);");
      const next="  it('fails closed outside explicit loopback configuration";
      const boundary=result.indexOf(next),prefix=result.slice(0,boundary),end=prefix.lastIndexOf("\n  },20_000);\n"),ordinary=prefix.lastIndexOf("\n  });\n");
      const at=Math.max(end,ordinary);
      if(boundary<0||at<0)throw Error('Team upgrade fixture anchor missing.');
      const before=at===end?"\n  },20_000);\n":"\n  });\n";
      return result.slice(0,at)+"\n    await proveTeamIssuerFence(upgrade);\n  },20_000);\n"+result.slice(at+before.length);
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="    await expect(member.getByRole('heading',{name:'Browser workspace B'})).toBeVisible();";
      return replace(content,anchor,anchor+`
    await page.getByLabel('Invite email').fill(secondEmail);
    await page.getByRole('button',{name:'Create invitation'}).click();
    await expect(page.locator('#team-created-token')).toBeVisible();
    const invitationToken=await page.locator('#team-created-token').inputValue();
    await page.getByRole('button',{name:'Dismiss token'}).click();
    await member.locator('#team-join-token').fill(invitationToken);
    await member.getByRole('button',{name:'Accept invitation'}).click();
    await expect(member.getByRole('heading',{name:'Browser workspace A',exact:true})).toBeVisible();
    await expect(member.getByText('Browser tenant note A',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Refresh team'}).click();
    await page.getByRole('button',{name:'Remove member '+secondEmail}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Confirm',exact:true}).click();
    await expect(page.getByRole('button',{name:'Remove member '+secondEmail})).toHaveCount(0);
    await member.reload();
    expect((await member.request.get('/api/app/tenant/records?tenantId='+workspaceId)).status()).toBe(404);
    await member.goto('/app/tenants');`);
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="INSERT INTO app_tenant_record(record_id,tenant_id,created_by,text,created_at) VALUES('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000013','fixture-admin','Synthetic note',1735689600000);";
      let result=replace(content,anchor,anchor+"\nINSERT INTO \"user\"(id,name,email,emailVerified,createdAt,updatedAt) VALUES('fixture-team-member','Synthetic Team Member','team@example.invalid',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);\nINSERT INTO app_team_invite(invite_id,tenant_id,issuer_user_id,issuer_revision,target_email,target_user_id,token_digest,created_at,expires_at) VALUES('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000013','fixture-admin',0,'team@example.invalid','fixture-team-member',lower(hex(zeroblob(32))),1735689600000,1735776000000);\nUPDATE app_team_invite SET state='accepted',accepted_user_id='fixture-team-member',accepted_at=1735689600100 WHERE invite_id='00000000-0000-4000-8000-000000000015';\nINSERT INTO app_team_revocation(operation_id,tenant_id,target_user_id,actor_user_id,expected_revision,revoked_at) VALUES('00000000-0000-4000-8000-000000000016','00000000-0000-4000-8000-000000000013','fixture-team-member','fixture-admin',0,1735689600200);");
      result=result.includes('row.users!==3')?replace(result,'row.users!==3','row.users!==4'):replace(result,'row.users!==2','row.users!==3');
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_team_invite WHERE state=\'accepted\') AS teamAccepted,\n  (SELECT count(*) FROM app_team_revocation) AS teamRevoked,\n  (SELECT state FROM app_tenant_member WHERE user_id=\'fixture-team-member\') AS teamMemberState,\n  (SELECT revision FROM app_tenant_member WHERE user_id=\'fixture-team-member\') AS teamMemberRevision,');
      result=replace(result,'row.audit!==2',"row.audit!==2||row.teamAccepted!==1||row.teamRevoked!==1||row.teamMemberState!=='revoked'||row.teamMemberRevision!==1");
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_team_revocation SET revoked_at=revoked_at+1 WHERE operation_id='00000000-0000-4000-8000-000000000016'\",'team revocation immutable');");
    }
    default:return content;
  }
}
