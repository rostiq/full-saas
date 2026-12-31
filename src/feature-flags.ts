// Compose the optional module with exact, single fresh-template anchors.
// This is not an updater for user-edited projects.
function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Feature flags integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
export function featureFlagsManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return replace(replace(content,"import { userPreferencesSchema } from './profile';","import { userPreferencesSchema } from './profile';\nimport { featureFlagsSchema } from './feature-flags';\nexport { featureFlagsSchema,defaultFeatureFlags } from './feature-flags';\nexport type { FeatureFlags } from './feature-flags';"),'canAdmin:z.boolean()}).strict()','canAdmin:z.boolean(),featureFlags:featureFlagsSchema}).strict()');
    case 'apps/api/src/features/auth/config.ts':
      return replace(content,'BETTER_AUTH_SECRET?:string};','BETTER_AUTH_SECRET?:string;FULL_SAAS_FEATURE_FLAGS?:string};');
    case 'apps/api/src/features/workspace/summary.ts':
      return replace(replace(content,"import { workspaceSummarySchema } from '@full-saas/contracts';","import { workspaceSummarySchema } from '@full-saas/contracts';\nimport { resolveFeatureFlags } from '../flags/config';"),'canAdmin:row.can_admin===1}));','canAdmin:row.can_admin===1,featureFlags:resolveFeatureFlags(env?.FULL_SAAS_FEATURE_FLAGS)}));');
    case 'apps/web/src/features/auth/useIdentity.ts':{
      const imported=replace(replace(content,'import { healthSchema,userPreferencesSchema,','import { healthSchema,userPreferencesSchema,type FeatureFlags,'),"import { readIdentity,readWorkspace,signOut } from './api';","import { readIdentity,readWorkspace,signOut } from './api';\nimport { flagsForIdentity } from '../flags/state';");
      const typed=replace(imported,'canAdmin:boolean};','canAdmin:boolean;featureFlags:FeatureFlags};');
      return replace(typed,"canAdmin:'canAdmin' in result.data&&result.data.canAdmin===true});","canAdmin:'canAdmin' in result.data&&result.data.canAdmin===true,featureFlags:flagsForIdentity(result.data)});");
    }
    case 'apps/web/src/app/App.tsx':
      return replace(content,'content={content} canAdmin={state.canAdmin}/>','content={content} canAdmin={state.canAdmin} featureFlags={state.featureFlags}/>');
    case 'apps/web/src/features/workspace/WorkspaceShell.tsx':{
      const imported=replace(content,"import type { Health } from '@full-saas/contracts';","import type { Health,FeatureFlags } from '@full-saas/contracts';\nimport { WorkspaceTips } from '../flags/WorkspaceTips';");
      const props=replace(imported,'content,canAdmin}:{copy:Messages;health:Health;onRefresh:()=>void;route:WorkspaceRoute;content?:ReactNode;canAdmin:boolean}', 'content,canAdmin,featureFlags}:{copy:Messages;health:Health;onRefresh:()=>void;route:WorkspaceRoute;content?:ReactNode;canAdmin:boolean;featureFlags:FeatureFlags}');
      return replace(props,'<EmptyState>{copy.emptyActivity}</EmptyState>','{featureFlags.workspaceTips&&<WorkspaceTips copy={copy}/>}\n        <EmptyState>{copy.emptyActivity}</EmptyState>');
    }
    case 'tests/auth-local.test.ts':{
      const expected='expect(workspaceSummarySchema.parse(await summary.json())).toEqual({user:payload.user,health:{status:\'ready\',api:\'up\',database:\'up\'},preferences:null,canAdmin:false});';
      return replace(content,expected,expected.replace('canAdmin:false','canAdmin:false,featureFlags:{workspaceTips:false}')+ `
    // Only a current verified session receives the declared deployment flags.
    const flagsEnvironment={...env(),FULL_SAAS_FEATURE_FLAGS:'{"workspaceTips":true}'};
    const enabled=await app.request(workspace(),{headers:{Cookie:sessionCookie}},flagsEnvironment);
    const enabledSummary=workspaceSummarySchema.parse(await enabled.json());
    expect(enabledSummary.featureFlags).toEqual({workspaceTips:true});
    expect(enabledSummary.canAdmin).toBe(false);
    expect((await app.request(origin+'/api/app/admin/users',{headers:{Cookie:sessionCookie}},flagsEnvironment)).status).toBe(403);
    const malformed=await app.request(workspace(),{headers:{Cookie:sessionCookie}},{...env(),FULL_SAAS_FEATURE_FLAGS:'{"workspaceTips":true,"secret":"synthetic-private"}'});
    expect(malformed.status).toBe(200);
    expect(workspaceSummarySchema.parse(await malformed.json()).featureFlags).toEqual({workspaceTips:false});
    expect((await app.request(workspace(),{},flagsEnvironment)).status).toBe(401);
    expect((await app.request(workspace(),{headers:{Cookie:sessionCookie,Origin:'https://foreign.invalid'}},flagsEnvironment)).status).toBe(403);`);
    }
    case 'scripts/run-e2e.mjs':
      return replace(content,"vars:{FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url')}","vars:{FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url'),FULL_SAAS_FEATURE_FLAGS:'{\"workspaceTips\":true}'}");
    case 'tests/starter.spec.ts':{
      const anchor="await expect(page.getByRole('heading',{name:'Sign in to your workspace'})).toBeVisible();";
      return replace(content,anchor,anchor+"\n  await expect(page.getByRole('heading',{name:'Next steps'})).toHaveCount(0);");
    }
    case 'tests/auth-ui.spec.ts':{
      const english="await expect(page.getByText('Operational',{exact:true})).toHaveCount(2);";
      const ukrainian="await expect(page.getByRole('heading',{name:'Ваш робочий простір'})).toBeVisible();";
      return replace(replace(content,english,english+"\n  await expect(page.getByRole('heading',{name:'Next steps'})).toBeVisible();"),ukrainian,ukrainian+"\n  await expect(page.getByRole('heading',{name:'Наступні кроки'})).toBeVisible();");
    }
    default:return content;
  }
}
