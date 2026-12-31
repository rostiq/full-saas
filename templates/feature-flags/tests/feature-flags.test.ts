import { describe,expect,it } from 'vitest';
import { defaultFeatureFlags,featureFlagsSchema } from '@full-saas/contracts';
import { flagsForIdentity } from '../apps/web/src/features/flags/state';
import { resolveFeatureFlags } from '../apps/api/src/features/flags/config';
describe('deployment feature flag boundary',()=>{
  it('defaults to off and accepts only explicitly declared booleans',()=>{
    expect(resolveFeatureFlags(undefined)).toEqual({workspaceTips:false});
    expect(resolveFeatureFlags('{}')).toEqual(defaultFeatureFlags);
    expect(resolveFeatureFlags('{"workspaceTips":true}')).toEqual({workspaceTips:true});
    expect(resolveFeatureFlags('{"workspaceTips":false}')).toEqual(defaultFeatureFlags);
  });
  it('disables the optional feature for malformed, oversized, unknown or non-boolean values',()=>{
    for(const raw of [null,1,{},'{bad','[]','null','{"workspaceTips":"true"}','{"workspaceTips":1}','{"workspaceTips":true,"admin":true}','x'.repeat(1025)]){
      expect(resolveFeatureFlags(raw)).toEqual(defaultFeatureFlags);
    }
    expect(featureFlagsSchema.safeParse({workspaceTips:true,admin:true}).success).toBe(false);
  });
  it('never mutates shared defaults or exposes raw config',()=>{
    const resolved=resolveFeatureFlags('{"workspaceTips":true}');
    resolved.workspaceTips=false;
    expect(resolveFeatureFlags('{"workspaceTips":true}')).toEqual({workspaceTips:true});
    expect(defaultFeatureFlags).toEqual({workspaceTips:false});
    expect(resolveFeatureFlags('{"workspaceTips":true,"secret":"synthetic-private"}')).toEqual({workspaceTips:false});
  });
  it('client state never accepts undeclared flags or invents features for public identity',()=>{
    expect(flagsForIdentity({user:{id:'synthetic'}})).toEqual(defaultFeatureFlags);
    expect(flagsForIdentity({featureFlags:{workspaceTips:true}})).toEqual({workspaceTips:true});
    expect(flagsForIdentity({featureFlags:{workspaceTips:true,admin:true}})).toEqual(defaultFeatureFlags);
  });

});
