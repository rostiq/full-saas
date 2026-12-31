import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emailConfig,validMailId } from './email-config.mjs';
import { deliverMail,inspectMail,listMail,readReceipt } from './email-delivery.mjs';

const cwd=fileURLToPath(new URL('../apps/api',import.meta.url));
const require=createRequire(new URL('../apps/api/package.json',import.meta.url));
const wrangler=resolve(dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js');
function query(sql){
  const env={...process.env,WRANGLER_SEND_METRICS:'false'};
  delete env.FULL_SAAS_RESEND_API_KEY;
  const result=spawnSync(process.execPath,[wrangler,'d1','execute','DB','--local','--json','--command',sql],
    {cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30_000,maxBuffer:1024*1024,env});
  if(result.status!==0||result.error)throw Error('Local D1 query failed');
  const data=JSON.parse(result.stdout),row=data[0];
  if(!row?.success||!Array.isArray(row.results))throw Error('Unexpected local D1 result');
  return row.results;
}
function parse(args){
  if(args.length===1&&args[0]==='--list')return {mode:'list'};
  if(args.length===2&&args[0]==='--receipt'&&validMailId(args[1]))return {mode:'receipt',id:args[1]};
  if((args.length===2||args.length===3)&&args[0]==='--id'&&validMailId(args[1])&&(args.length===2||args[2]==='--send'))return {mode:args[2]==='--send'?'send':'preview',id:args[1]};
  return null;
}
async function main(){
  const options=parse(process.argv.slice(2));
  if(!options){console.error('Usage: npm run auth:deliver-mail -- --list | --receipt UUID | --id UUID [--send]');return 2}
  const config=emailConfig(process.env,options.mode==='send');
  if(!config){console.error('Explicit local email configuration is missing or invalid. No message was sent.');return 2}
  if(options.mode==='list'){console.log(JSON.stringify(await listMail(query,config),null,2));return 0}
  if(options.mode==='receipt'){console.log(JSON.stringify(await readReceipt(query,config,options.id),null,2));return 0}
  if(options.mode==='preview'){console.log(JSON.stringify(await inspectMail(query,config,options.id),null,2));return 0}
  const result=await deliverMail({query,config,id:options.id});
  console.log(JSON.stringify(result));
  return result.state==='accepted'?0:1;
}
try{process.exitCode=await main()}catch{console.error('Local delivery could not be confirmed. No secret or message body is displayed. Inspect the receipt before retrying.');process.exitCode=1}
