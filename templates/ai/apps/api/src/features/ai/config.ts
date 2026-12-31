import type { AuthBindings } from '../auth/config';
export const localModelOrigin='http://127.0.0.1:11434';
export const providerLimits={tagsBytes:64*1024,answerBytes:32*1024,tagsTimeoutMs:5000,chatTimeoutMs:30000,models:100} as const;
export type AiBindings=AuthBindings&{FULL_SAAS_AI_MODE?:string;FULL_SAAS_AI_LOCAL_ONLY_CONFIRMED?:string;FULL_SAAS_AI_MODEL?:string;FULL_SAAS_AI_MODEL_DIGEST?:string};
export type AiConfig={model:string;digest:string};
function localName(value:string|undefined):value is string{
  return typeof value==='string'&&value.length<=128&&/^[a-z0-9][a-z0-9._-]*(?::[a-z0-9][a-z0-9._-]*)?$/u.test(value)&&!value.includes('cloud');
}
export function aiConfig(env:AiBindings|undefined):AiConfig|null{
  if(env?.FULL_SAAS_AUTH_MODE!=='local'||env.FULL_SAAS_AI_MODE!=='ollama-local'||env.FULL_SAAS_AI_LOCAL_ONLY_CONFIRMED!=='1')return null;
  const model=env.FULL_SAAS_AI_MODEL,digest=env.FULL_SAAS_AI_MODEL_DIGEST;
  return localName(model)&&typeof digest==='string'&&/^[a-f0-9]{64}$/u.test(digest)?{model,digest}:null;
}
