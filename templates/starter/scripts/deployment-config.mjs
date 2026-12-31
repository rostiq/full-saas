const workerName=/^[a-z][a-z0-9-]{0,47}$/u;
const databaseId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export function parseHttpsOrigin(value){
  if(typeof value!=='string'||!value||value.trim()!==value)throw Error('A reviewed HTTPS origin is required.');
  let url;
  try{url=new URL(value)}catch{throw Error('A reviewed HTTPS origin is required.')}
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||
     (value!==url.origin&&value!==url.origin+'/'))throw Error('A reviewed HTTPS origin is required.');
  return url.origin;
}
function database(config,name){
  const bindings=config?.d1_databases;
  const db=Array.isArray(bindings)&&bindings.length===1?bindings[0]:null;
  if(!db||db.binding!=='DB'||db.database_name!==name||db.migrations_dir!=='migrations'||
    typeof db.database_id!=='string'||!databaseId.test(db.database_id)||db.preview_database_id!==undefined){
    throw Error('Expected one isolated D1 binding with a valid database ID and migrations directory.');
  }
  return db.database_id.toLowerCase();
}
export function validateStageConfig(config,project,stageUrl,productionUrl){
  if(typeof project!=='string'||!workerName.test(project)||project.endsWith('-')||config?.name!==project||
    config.env?.staging?.name!==project+'-staging'||config.env?.production?.name!==project+'-production'){
    throw Error('Local, staging and production Worker names must be distinct and match the project.');
  }
  const local=database(config,project+'-local');
  const stage=database(config.env.staging,project+'-staging');
  const prod=database(config.env.production,project+'-production');
  if(new Set([local,stage,prod]).size!==3||stage.startsWith('00000000-')){
    throw Error('Staging requires its own non-placeholder D1 ID, different from local and production.');
  }
  const origin=parseHttpsOrigin(stageUrl);
  if(productionUrl&&origin===parseHttpsOrigin(productionUrl))throw Error('Staging and production origins must differ.');
  return origin;
}
