import type { MiddlewareHandler } from 'hono';

const routeClasses={
  '/api/health':'health',
  '/api/openapi.json':'contract',
  '/api/app/summary':'workspace',
  '/api/app/profile':'profile',
  '/api/app/admin/users':'admin',
  '/api/app/admin/users/query':'admin',
  '/api/app/admin/access':'admin',
  '/api/app/admin/audit':'admin',
} as const;
type RouteClass=typeof routeClasses[keyof typeof routeClasses]|'auth'|'unknown';
const methods=['GET','POST','HEAD','OPTIONS','PUT','PATCH','DELETE'] as const;
type Method=typeof methods[number]|'OTHER';
export type ApiFailureEvent={event:'api.failure';requestId:string;route:RouteClass;method:Method;status:number;durationMs:number};
export type FailureSink=(event:ApiFailureEvent)=>void;
function routeClass(path:string):RouteClass{
  if(Object.hasOwn(routeClasses,path))return routeClasses[path as keyof typeof routeClasses];
  return path.startsWith('/api/auth/')?'auth':'unknown';
}
function methodClass(method:string):Method {
  return methods.find(value=>value===method)??'OTHER';
}
function consoleFailure(event:ApiFailureEvent){
  const line=JSON.stringify(event);
  if(event.status>=500)console.error(line);
  else console.warn(line);
}
const maxDurationMs=60_000;
/** Only fixed enum classifications, bounded numbers and server-generated IDs leave
 * the request boundary. Neither URL, body, headers, identity nor exceptions are logged. */
export function observeApiFailures(sink:FailureSink=consoleFailure):MiddlewareHandler{
  return async(context,next)=>{
    const requestId=crypto.randomUUID();
    const started=performance.now();
    await next();
    context.header('X-Request-Id',requestId);
    const status=context.res.status;
    if(status<400)return;
    const durationMs=Math.min(maxDurationMs,Math.max(0,Math.round(performance.now()-started)));
    const event:ApiFailureEvent={event:'api.failure',requestId,route:routeClass(context.req.path),
      method:methodClass(context.req.method),status,durationMs};
    // Telemetry transport failure must never change authorization or the response.
    try{sink(event)}catch{/* no raw error reporting */}
  };
}
