import { lstatSync,readFileSync } from 'node:fs';
import { moduleManifest,resolveModules,type ModuleId } from './modules.js';

type CreateConfig={name?:string;modules?:ModuleId[];install?:boolean};
export type CreateOptions={name:string;modules:ModuleId[];install:boolean;dryRun:boolean;json:boolean};
export type CreateInput=CreateConfig&{interactive:boolean;dryRun:boolean;json:boolean};
const configLimit=64*1024;
const reservedNames=new Set(['node_modules','con','prn','aux','nul','init','create','doctor','verify','update','add','export']);
export function validateName(name:unknown):asserts name is string{
  if(typeof name!=='string'||!/^[a-z][a-z0-9-]{0,47}$/u.test(name)||name.endsWith('-')||reservedNames.has(name)){
    throw Error('Use a project name of 1–48 lowercase letters, digits and hyphens, starting with a letter; avoid reserved commands.');
  }
}
function readConfig(path:string):CreateConfig{
  let value:unknown;
  try{
    const stat=lstatSync(path);
    if(!stat.isFile()||stat.size>configLimit)throw Error('invalid config file');
    const bytes=readFileSync(path);
    if(bytes.length>configLimit)throw Error('invalid config size');
    value=JSON.parse(bytes.toString('utf8'));
  }catch{throw Error('Unable to read a valid JSON configuration (regular file, at most 64 KiB).')}
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Configuration must be an object.');
  const fields=value as Record<string,unknown>;
  if(Object.keys(fields).some(key=>!['schemaVersion','name','modules','install'].includes(key))||fields.schemaVersion!==1){
    throw Error('Configuration requires schemaVersion 1 and only name, modules and install fields.');
  }
  const result:CreateConfig={};
  if(Object.hasOwn(fields,'name')){validateName(fields.name);result.name=fields.name}
  if(Object.hasOwn(fields,'modules')){
    if(!Array.isArray(fields.modules))throw Error('Configuration modules must be an array.');
    result.modules=resolveModules(fields.modules);
  }
  if(Object.hasOwn(fields,'install')){
    if(typeof fields.install!=='boolean')throw Error('Configuration install must be boolean.');
    result.install=fields.install;
  }
  return result;
}
export function parseCreation(args:readonly string[]):CreateInput{
  let name:string|undefined,configPath:string|undefined,requested:string[]|undefined;
  const seen=new Set<string>(),shortcuts:string[]=[];
  for(let index=0;index<args.length;index++){
    const arg=args[index]!;
    if(!arg.startsWith('-')){
      if(name!==undefined)throw Error('Specify exactly one project name.');
      validateName(arg);name=arg;continue;
    }
    const moduleFlag=arg.startsWith('--')&&arg!=='--core'&&Object.hasOwn(moduleManifest,arg.slice(2));
    if((!moduleFlag&&!['--config','--modules','--yes','--interactive','--no-install','--dry-run','--json'].includes(arg))||seen.has(arg)){
      throw Error('Unknown or duplicate creation flag. See --help.');
    }
    seen.add(arg);
    if(moduleFlag)shortcuts.push(arg.slice(2));
    if(arg==='--config'||arg==='--modules'){
      const value=args[++index];
      if(!value||value.startsWith('-'))throw Error('Missing creation flag value.');
      if(arg==='--config')configPath=value;
      else requested=value.split(',');
    }
  }
  if(shortcuts.length>0){
    if(requested!==undefined)throw Error('Use either individual module flags or --modules, not both.');
    requested=shortcuts;
  }
  const config=configPath===undefined?{}:readConfig(configPath);
  if(name!==undefined&&config.name!==undefined&&name!==config.name)throw Error('CLI and configuration project names differ.');
  const project=name??config.name;
  if(project!==undefined)validateName(project);
  const cliModules=requested===undefined?undefined:resolveModules(requested);
  if(cliModules&&config.modules&&JSON.stringify(cliModules)!==JSON.stringify(config.modules))throw Error('CLI and configuration module selections differ.');
  const install=seen.has('--no-install')?false:config.install;
  if(seen.has('--no-install')&&config.install===true)throw Error('CLI and configuration install choices differ.');
  if(seen.has('--json')&&!seen.has('--dry-run'))throw Error('--json requires --dry-run.');
  if(seen.has('--yes')&&seen.has('--interactive'))throw Error('--yes and --interactive are mutually exclusive.');
  return {name:project,modules:cliModules??config.modules,install,dryRun:seen.has('--dry-run'),json:seen.has('--json'),interactive:seen.has('--interactive')};
}

export function completeCreation(input:CreateInput):CreateOptions{
  validateName(input.name);
  return {name:input.name,modules:input.modules??resolveModules([]),install:input.install??true,dryRun:input.dryRun,json:input.json};
}
