import { betterAuth } from 'better-auth';
import { drizzle } from 'drizzle-orm/d1';
import { authLocalMail } from '../../db/schema';
import { localAuthOrigin,mailLifetimeSeconds } from './config';

type ProviderConfig={db:D1Database;secret:string};

/** Only the local Hono boundary invokes this provider; the raw handler is not mounted. */
export function createLocalAuthProvider({db,secret}:ProviderConfig){
  return betterAuth({
    database:db, baseURL:localAuthOrigin, secret,
    trustedOrigins:[localAuthOrigin],
    telemetry:{enabled:false},logger:{disabled:true},
    advanced:{useSecureCookies:false,ipAddress:{ipAddressHeaders:['x-full-saas-local-peer']}},
    emailAndPassword:{enabled:true,requireEmailVerification:true,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128,revokeSessionsOnPasswordReset:true},
    emailVerification:{
      sendOnSignUp:true,autoSignInAfterVerification:false,expiresIn:mailLifetimeSeconds,
      async sendVerificationEmail({user,url}){
        const parsed=new URL(url);
        if(parsed.origin!==localAuthOrigin||parsed.pathname!=='/api/auth/verify-email')throw Error('Invalid local verification URL');
        const now=Date.now();
        await drizzle(db).insert(authLocalMail).values({
          id:crypto.randomUUID(),recipient:user.email,purpose:'verify_email',url,createdAt:now,expiresAt:now+mailLifetimeSeconds*1000,
        });
      },
    },
    session:{cookieCache:{enabled:false}},
    rateLimit:{enabled:true,storage:'database',window:60,max:100},
    verification:{storeIdentifier:'hashed'},
  });
}
export type LocalAuthProvider=ReturnType<typeof createLocalAuthProvider>;
