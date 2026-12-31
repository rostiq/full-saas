import { createInterface } from 'node:readline/promises';
import { completeCreation,validateName,type CreateInput,type CreateOptions } from './create-options.js';
import { resolveModules,moduleManifest,type ModuleId } from './modules.js';

type Question=(label:string)=>Promise<string>;
function yesNo(answer:string,fallback:boolean):boolean{
  const normalized=answer.trim().toLowerCase();
  if(!normalized)return fallback;
  if(normalized==='y'||normalized==='yes')return true;
  if(normalized==='n'||normalized==='no')return false;
  throw Error('Answer yes or no. No project was created.');
}
export async function promptCreation(input:CreateInput,question:Question):Promise<CreateOptions>{
  const name=input.name??(await question('Project name: ')).trim();
  validateName(name);
  const choices:ModuleId[]=[];
  if(!input.modules){
    for(const id of Object.keys(moduleManifest) as ModuleId[]){
      if(moduleManifest[id].kind==='overlay'&&yesNo(await question('Include '+moduleManifest[id].label+'? [y/N] '),false))choices.push(id);
    }
  }
  const modules=input.modules??resolveModules(choices);
  const install=input.install??yesNo(await question('Install locked npm dependencies? [Y/n] '),true);
  const options=completeCreation({...input,name,modules,install});
  if(!options.dryRun&&!yesNo(await question('Create '+name+' now? [y/N] '),false))throw Error('Creation cancelled. No changes made.');
  return options;
}
export async function terminalCreation(input:CreateInput):Promise<CreateOptions>{
  if(!process.stdin.isTTY||!process.stderr.isTTY)throw Error('--interactive requires a terminal. Use flags or --config with --yes for automation.');
  const controller=new AbortController();
  const terminal=createInterface({input:process.stdin,output:process.stderr,terminal:true});
  terminal.once('SIGINT',()=>{controller.abort();terminal.close()});
  terminal.once('close',()=>controller.abort());
  try{
    return await promptCreation(input,label=>terminal.question(label,{signal:controller.signal}));
  }catch(error){
    if(controller.signal.aborted)throw Error('Creation cancelled. No changes made.');
    throw error;
  }finally{terminal.close()}
}
