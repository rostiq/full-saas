import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CreateOptions } from './create-options.js';
import { hash,listFiles,relativeFile } from './files.js';
import { freshStandards } from './standards.js';
import { storybookManifest } from './storybook.js';
import { pwaManifest,pwaIcon } from './pwa.js';
import { featureFlagsManifest } from './feature-flags.js';
import { notificationsManifest } from './notifications.js';
import { storageManifest } from './storage.js';
import { apiKeysManifest } from './api-keys.js';
import { analyticsManifest } from './analytics.js';
import { webhooksManifest } from './webhooks.js';
import { googleManifest } from './google.js';
import { multiTenantManifest } from './multi-tenant.js';
import { teamsManifest } from './teams.js';
import { approvalManifest } from './approval.js';
import { twoFactorManifest } from './two-factor.js';
import { emailManifest } from './email.js';
import { billingManifest } from './billing.js';
import { aiManifest } from './ai.js';

export function renderProject(packageRoot:string,options:CreateOptions):Map<string,Buffer>{
  const core=join(packageRoot,'templates','starter');
  const sources=new Map(listFiles(core).map(path=>[relativeFile(core,path),path]));
  const storybook=options.modules.includes('storybook'),pwa=options.modules.includes('pwa');
  for(const module of options.modules){
    if(module==='core')continue;
    const overlay=join(packageRoot,'templates',module);
    for(const path of listFiles(overlay)){
      const relative=relativeFile(overlay,path);
      if(sources.has(relative)&&!(module==='storybook'&&relative==='package-lock.template'))throw Error('Unexpected module overlay collision.');
      sources.set(relative,path);
    }
  }
  const files=new Map<string,Buffer>();
  const add=(path:string,data:Buffer)=>{
    if(files.has(path))throw Error('Generated file collision: '+path);
    files.set(path,data);
  };
  for(const [original,path] of sources){
    if(pwa&&/^apps\/web\/public\/pwa-icon-(192|512)\.png\.base64$/u.test(original)){
      add(original.slice(0,-'.base64'.length),pwaIcon(original,readFileSync(path,'utf8')));
      continue;
    }
    const file=original==='gitignore.template'?'.gitignore':original==='package-lock.template'?'package-lock.json':original;
    const raw=readFileSync(path,'utf8').replaceAll('__PROJECT_NAME__',options.name);
    const catalog=storybook?storybookManifest(file,raw):raw;
    const web=pwa?pwaManifest(file,catalog):catalog;
    const flags=options.modules.includes('feature-flags')?featureFlagsManifest(file,web):web;
    const notifications=options.modules.includes('notifications')?notificationsManifest(file,flags):flags;
    const storage=options.modules.includes('storage')?storageManifest(file,notifications):notifications;
    const keys=options.modules.includes('api-keys')?apiKeysManifest(file,storage):storage;
    const analytics=options.modules.includes('analytics')?analyticsManifest(file,keys):keys;
    const webhooks=options.modules.includes('webhooks')?webhooksManifest(file,analytics):analytics;
    const google=options.modules.includes('google')?googleManifest(file,webhooks):webhooks;
    const tenant=options.modules.includes('multi-tenant')?multiTenantManifest(file,google):google;
    const teams=options.modules.includes('teams')?teamsManifest(file,tenant):tenant;
    const approval=options.modules.includes('approval')?approvalManifest(file,teams):teams;
    const factor=options.modules.includes('2fa')?twoFactorManifest(file,approval):approval;
    const email=options.modules.includes('email')?emailManifest(file,factor):factor;
    const billing=options.modules.includes('billing')?billingManifest(file,email):email;
    add(file,Buffer.from(options.modules.includes('ai')?aiManifest(file,billing):billing));
  }
  for(const [file,data] of freshStandards(join(packageRoot,'standards')))add(file,data);
  add('.full-saas/project.json',Buffer.from(JSON.stringify({schemaVersion:1,name:options.name,modules:options.modules},null,2)+'\n'));
  return new Map([...files].sort(([a],[b])=>a<b?-1:a>b?1:0));
}
export function generationReport(options:CreateOptions,files:Map<string,Buffer>){
  return {schemaVersion:1,name:options.name,modules:options.modules,install:options.install?'npm ci':null,
    files:[...files].map(([path,data])=>({path,sha256:hash(data)}))};
}
