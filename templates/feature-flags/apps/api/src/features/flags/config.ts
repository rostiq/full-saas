import { featureFlagsSchema,defaultFeatureFlags,type FeatureFlags } from '@full-saas/contracts';

const maxConfigLength=1024;
/** This deployment-level configuration is not an authorization policy.
 * Missing, oversized, unknown or malformed values disable optional features;
 * no raw configuration data is returned or logged. */
export function resolveFeatureFlags(value:unknown):FeatureFlags{
  if(typeof value!=='string'||value.length>maxConfigLength)return {...defaultFeatureFlags};
  try{
    const parsed=featureFlagsSchema.partial().safeParse(JSON.parse(value));
    return parsed.success?{...defaultFeatureFlags,...parsed.data}:{...defaultFeatureFlags};
  }catch{return {...defaultFeatureFlags}}
}
