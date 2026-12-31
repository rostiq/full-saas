import type { Locale } from '@full-saas/contracts';
export const policyKinds=['privacy','terms'] as const;
export type PolicyKind=typeof policyKinds[number];
export type PolicyConfig=Record<PolicyKind,Record<Locale,string>|null>;
// Only the application owner supplies and approves actual policy content.
// Keep null until the policy is ready. Text is rendered as text, never HTML.
export const publicPolicies:PolicyConfig={privacy:null,terms:null};
export function policyText(kind:PolicyKind,locale:Locale,config=publicPolicies):string|null{
  const value=config[kind]?.[locale];
  return value?.trim()?value:null;
}
export function enabledPolicies(locale:Locale,config=publicPolicies){
  return policyKinds.filter(kind=>policyText(kind,locale,config)!==null);
}
export type PublicRoute='home'|PolicyKind|'notFound';
export function publicLocation(path:string):PublicRoute{
  if(path==='/')return 'home';
  return policyKinds.find(kind=>path==='/'+kind)??'notFound';
}
