import { readFileSync } from 'node:fs';
import { validateStageConfig } from './deployment-config.mjs';
try{
  const config=JSON.parse(readFileSync(new URL('../apps/api/wrangler.jsonc',import.meta.url),'utf8'));
  const project=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).name;
  validateStageConfig(config,project,process.env.STAGING_URL,process.env.PRODUCTION_URL);
  console.log('Staging configuration isolation checks passed.');
}catch{
  console.error('Staging configuration is invalid or not isolated. Review the Worker names, D1 bindings and HTTPS origins before any remote operation.');
  process.exitCode=1;
}
