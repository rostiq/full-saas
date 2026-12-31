export type ModuleId='core'|'storybook'|'pwa'|'feature-flags'|'notifications'|'storage'|'api-keys'|'analytics'|'webhooks'|'google'|'multi-tenant'|'teams'|'approval'|'2fa'|'email'|'billing'|'ai';
type ModuleDefinition={requires:readonly ModuleId[];conflicts:readonly ModuleId[];kind:'core'|'overlay';label:string};
export const moduleManifest:Readonly<Record<ModuleId,ModuleDefinition>>={
  core:{kind:'core',requires:[],conflicts:[],label:'Core'},
  storybook:{kind:'overlay',requires:['core'],conflicts:[],label:'Storybook'},
  pwa:{kind:'overlay',requires:['core'],conflicts:[],label:'PWA (installable web app)'},
  'feature-flags':{kind:'overlay',requires:['core'],conflicts:[],label:'Feature flags'},
  notifications:{kind:'overlay',requires:['core'],conflicts:[],label:'Notification center'},
  storage:{kind:'overlay',requires:['core'],conflicts:[],label:'Private small-file storage'},
  'api-keys':{kind:'overlay',requires:['core'],conflicts:[],label:'Scoped API keys'},
  analytics:{kind:'overlay',requires:['core'],conflicts:[],label:'Local usage analytics'},
  webhooks:{kind:'overlay',requires:['core'],conflicts:[],label:'Signed webhook receipts'},
  google:{kind:'overlay',requires:['core'],conflicts:[],label:'Google sign-in'},
  'multi-tenant':{kind:'overlay',requires:['core'],conflicts:[],label:'Isolated tenant workspaces'},
  teams:{kind:'overlay',requires:['multi-tenant'],conflicts:[],label:'Workspace teams and invitations'},
  approval:{kind:'overlay',requires:['core'],conflicts:[],label:'Administrator approval'},
  '2fa':{kind:'overlay',requires:['core'],conflicts:[],label:'Two-factor authentication'},
  email:{kind:'overlay',requires:['core'],conflicts:[],label:'Local transactional email delivery'},
  billing:{kind:'overlay',requires:['core'],conflicts:[],label:'Test-mode Stripe billing'},
  ai:{kind:'overlay',requires:['core'],conflicts:[],label:'Local-only AI (Ollama)'},
};
export function resolveModules(requested:readonly unknown[]):ModuleId[]{
  const explicit=new Set<ModuleId>();
  for(const value of requested){
    if(typeof value!=='string'||!Object.hasOwn(moduleManifest,value))throw Error('Unknown module. Supported modules: '+Object.keys(moduleManifest).join(', ')+'.');
    const id=value as ModuleId;
    if(explicit.has(id))throw Error('Duplicate module selection.');
    explicit.add(id);
  }
  const selected=new Set<ModuleId>();
  const visiting=new Set<ModuleId>();
  const resolve=(id:ModuleId)=>{
    if(visiting.has(id))throw Error('Cyclic module dependency.');
    if(selected.has(id))return;
    visiting.add(id);
    for(const dependency of moduleManifest[id].requires)resolve(dependency);
    visiting.delete(id);
    selected.add(id);
  };
  resolve('core');
  for(const id of Object.keys(moduleManifest) as ModuleId[])if(explicit.has(id))resolve(id);
  for(const id of selected){
    if(moduleManifest[id].conflicts.some(conflict=>selected.has(conflict)))throw Error('Conflicting module selection.');
  }
  return [...selected];
}
