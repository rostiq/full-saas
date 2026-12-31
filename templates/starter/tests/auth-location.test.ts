import { describe,expect,it } from 'vitest';
import { initialAuthLocation } from '../apps/web/src/features/auth/location';
const origin='http://127.0.0.1:5173';
describe('auth location',()=>{
  it('uses only expected routes and recognized verification messages',()=>{
    expect(initialAuthLocation(new URL(origin+'/login')).mode).toBe('login');
    expect(initialAuthLocation(new URL(origin+'/register')).mode).toBe('register');
    expect(initialAuthLocation(new URL(origin+'/?auth=verified'))).toEqual({mode:null,notice:'verified',resetToken:null,cleanPath:'/'});
    expect(initialAuthLocation(new URL(origin+'//unexpected?auth=verified')).cleanPath).toBeNull();
  });
  it('captures only one valid fragment token and always erases recovery fragments',()=>{
    const token='x'.repeat(24);
    expect(initialAuthLocation(new URL(origin+'/#reset='+token))).toEqual({mode:'reset',notice:null,resetToken:token,cleanPath:'/reset-password'});
    expect(initialAuthLocation(new URL(origin+'/#reset='+token+'&reset='+token)).resetToken).toBeNull();
    expect(initialAuthLocation(new URL(origin+'/#reset=malformed')).cleanPath).toBe('/reset-password');
    expect(initialAuthLocation(new URL(origin+'/reset-password?token='+token)).resetToken).toBeNull();
  });
});
