export type WorkspaceRoute='audit'|'dashboard'|'profile'|'settings'|'security'|'admin'|'notFound';
const routes:Record<string,WorkspaceRoute>={'/app':'dashboard','/app/profile':'profile','/app/settings':'settings','/app/settings/security':'security','/app/admin':'admin'};
export function workspaceLocation(path:string):WorkspaceRoute|null{
  if(path==='/app/admin/audit')return 'audit';
  if(path==='/app/admin/users'||path==='/app/admin/roles')return 'admin';
  return routes[path]??(path.startsWith('/app/')?'notFound':null);
}
export const workspaceLinks=[
  {path:'/app',route:'dashboard',label:'dashboard'},
  {path:'/app/profile',route:'profile',label:'profile'},
  {path:'/app/settings',route:'settings',label:'settings'},
  {path:'/app/settings/security',route:'security',label:'security'},
  {path:'/app/admin',route:'admin',label:'administration'},
] as const;
