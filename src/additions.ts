import { lstatSync,readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash,safePath,writeNew } from './files.js';

type AddId='ci'|'auth'|'billing';
type AddDefinition={kind:'workflow'|'checklist';sources:readonly {path:string;source:string}[]};
export const addManifest:Readonly<Record<AddId,AddDefinition>>={
  ci:{kind:'workflow',sources:[
    {path:'.github/workflows/ci.yml',source:'templates/starter/.github/workflows/ci.yml'},
    {path:'scripts/check-format.mjs',source:'templates/starter/scripts/check-format.mjs'},
    {path:'scripts/security-gate.sh',source:'templates/starter/scripts/security-gate.sh'},
  ]},
  auth:{kind:'checklist',sources:[{path:'docs/auth-integration.md',source:'docs/auth-integration.md'}]},
  billing:{kind:'checklist',sources:[{path:'docs/billing-integration.md',source:'docs/billing-integration.md'}]},
};
type AddOptions={module:AddId;dryRun:boolean;json:boolean};
type PlannedFile={path:string;bytes:Buffer;status:'create'|'unchanged'|'conflict'};

export function parseAdd(args:readonly string[]):AddOptions{
  const [module,...flags]=args;
  if(!module||!Object.hasOwn(addManifest,module))throw Error('Available add operations: ci, auth, billing. Select optional runtime modules during creation; existing-project upgrades need a reviewed migration.');
  if(flags.some(flag=>!['--dry-run','--json','--yes'].includes(flag))||new Set(flags).size!==flags.length)throw Error('Unknown or duplicate add flag.');
  if(flags.includes('--json')&&!flags.includes('--dry-run'))throw Error('--json requires --dry-run.');
  return {module:module as AddId,dryRun:flags.includes('--dry-run'),json:flags.includes('--json')};
}
function readJsonFile(root:string,path:string,maxBytes:number):unknown{
  const file=safePath(root,path),stat=lstatSync(file);
  if(!stat.isFile()||stat.size>maxBytes)throw Error('invalid manifest file');
  const bytes=readFileSync(file);
  if(bytes.length>maxBytes)throw Error('invalid manifest size');
  return JSON.parse(bytes.toString('utf8'));
}
function ciPrerequisites(root:string){
  try{
    const manifest=readJsonFile(root,'package.json',1024*1024) as {scripts?:Record<string,unknown>};
    const lock=readJsonFile(root,'package-lock.json',16*1024*1024) as {lockfileVersion?:number;packages?:unknown};
    if(typeof manifest?.scripts?.verify!=='string'||!manifest.scripts.verify.trim()||
       typeof manifest?.scripts?.['test:e2e']!=='string'||!manifest.scripts['test:e2e'].trim()||
       (lock?.lockfileVersion!==2&&lock?.lockfileVersion!==3)||!lock.packages||typeof lock.packages!=='object'||Array.isArray(lock.packages)){
      throw Error('incompatible project');
    }
  }catch{throw Error('CI requires a valid npm lockfile and configured verify and test:e2e scripts. Integrate these first. No changes made.')}
}
function planFile(root:string,path:string,bytes:Buffer):PlannedFile{
  try{
    const destination=safePath(root,path);
    let stat;
    try{stat=lstatSync(destination)}catch(error){
      if(error instanceof Error&&'code' in error&&error.code==='ENOENT')return {path,bytes,status:'create'};
      throw error;
    }
    if(!stat.isFile()||stat.size!==bytes.length)return {path,bytes,status:'conflict'};
    return {path,bytes,status:readFileSync(destination).equals(bytes)?'unchanged':'conflict'};
  }catch{return {path,bytes,status:'conflict'}}
}
function report(module:AddId,files:PlannedFile[]){
  return {schemaVersion:1,module,kind:addManifest[module].kind,canApply:files.every(file=>file.status!=='conflict'),
    files:files.map(file=>({path:file.path,status:file.status,sha256:hash(file.bytes)}))};
}
export function addModule(root:string,packageRoot:string,options:AddOptions):void{
  if(options.module==='ci')ciPrerequisites(root);
  const definition=addManifest[options.module];
  // Complete preflight, including symlinks and every dependent gate file, before writes.
  const files=definition.sources.map(({path,source})=>planFile(root,path,readFileSync(join(packageRoot,source))));
  const result=report(options.module,files);
  if(options.dryRun){
    if(options.json)console.log(JSON.stringify(result,null,2));
    else{
      for(const file of result.files)console.log(file.status.toUpperCase()+' '+file.path);
      console.log(result.canApply?'Plan only; no changes made.':'Conflicting files preserved; no changes made.');
    }
    if(!result.canApply)process.exitCode=1;
    return;
  }
  if(!result.canApply){
    for(const file of result.files.filter(item=>item.status==='conflict'))console.error('Preserved conflicting or unsafe path: '+file.path);
    throw Error('Add refused before any file was changed. Review conflicts and integrate manually.');
  }
  const written:string[]=[];
  try{
    for(const file of files){
      // Recheck each path before acting. Exclusively create; never replace or delete files.
      const current=planFile(root,file.path,file.bytes);
      if(current.status==='conflict'||(file.status==='unchanged'&&current.status!=='unchanged'))throw Error('Destination changed.');
      if(current.status==='unchanged')continue;
      if(!writeNew(root,file.path,file.bytes))throw Error('Destination changed.');
      written.push(file.path);
    }
  }catch{
    if(written.length)console.error('Created before interruption: '+written.join(', ')+'. Existing files preserved; inspect and rerun safely.');
    throw Error('Add interrupted; no existing files were overwritten or deleted.');
  }
  for(const file of files)console.log((written.includes(file.path)?'Created ':'Unchanged ')+file.path);
  if(definition.kind==='checklist')console.log('Integration checklist only. No additional authentication provider, account or payment functionality enabled.');
  else console.log('CI files ready; configure protection and verify actual runs. No deployment or scripts executed.');
}
