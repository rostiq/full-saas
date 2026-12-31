import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CreateOptions } from './create-options.js';
import { hash,listFiles,relativeFile } from './files.js';
import { freshStandards } from './standards.js';
import { storybookManifest } from './storybook.js';

export function renderProject(packageRoot:string,options:CreateOptions):Map<string,Buffer>{
  const core=join(packageRoot,'templates','starter');
  const sources=new Map(listFiles(core).map(path=>[relativeFile(core,path),path]));
  const storybook=options.modules.includes('storybook');
  if(storybook){
    const overlay=join(packageRoot,'templates','storybook');
    for(const path of listFiles(overlay)){
      const relative=relativeFile(overlay,path);
      if(sources.has(relative)&&relative!=='package-lock.template')throw Error('Unexpected module overlay collision.');
      sources.set(relative,path);
    }
  }
  const files=new Map<string,Buffer>();
  const add=(path:string,data:Buffer)=>{
    if(files.has(path))throw Error('Generated file collision: '+path);
    files.set(path,data);
  };
  for(const [original,path] of sources){
    const file=original==='gitignore.template'?'.gitignore':original==='package-lock.template'?'package-lock.json':original;
    const raw=readFileSync(path,'utf8').replaceAll('__PROJECT_NAME__',options.name);
    add(file,Buffer.from(storybook?storybookManifest(file,raw):raw));
  }
  for(const [file,data] of freshStandards(join(packageRoot,'standards')))add(file,data);
  add('.full-saas/project.json',Buffer.from(JSON.stringify({schemaVersion:1,name:options.name,modules:options.modules},null,2)+'\n'));
  return new Map([...files].sort(([a],[b])=>a<b?-1:a>b?1:0));
}
export function generationReport(options:CreateOptions,files:Map<string,Buffer>){
  return {schemaVersion:1,name:options.name,modules:options.modules,install:options.install?'npm ci':null,
    files:[...files].map(([path,data])=>({path,sha256:hash(data)}))};
}
