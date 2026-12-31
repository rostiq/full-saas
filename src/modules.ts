export type ModuleId='core'|'storybook';
type ModuleDefinition={requires:readonly ModuleId[];conflicts:readonly ModuleId[];kind:'core'|'overlay'};
export const moduleManifest:Readonly<Record<ModuleId,ModuleDefinition>>={
  core:{kind:'core',requires:[],conflicts:[]},
  storybook:{kind:'overlay',requires:['core'],conflicts:[]},
};
export function resolveModules(requested:readonly unknown[]):ModuleId[]{
  const explicit=new Set<ModuleId>();
  for(const value of requested){
    if(typeof value!=='string'||!Object.hasOwn(moduleManifest,value))throw Error('Unknown module. Supported modules: core, storybook.');
    const id=value as ModuleId;
    if(explicit.has(id))throw Error('Duplicate module selection.');
    explicit.add(id);
  }
  const selected=new Set<ModuleId>();
  const visiting=new Set<ModuleId>();
  const resolve=(id:ModuleId)=>{
    if(visiting.has(id))throw Error('Cyclic module dependency.');
    if(selected.has(id))return;
    visiting.add(id);
    for(const dependency of moduleManifest[id].requires)resolve(dependency);
    visiting.delete(id);
    selected.add(id);
  };
  resolve('core');
  for(const id of Object.keys(moduleManifest) as ModuleId[])if(explicit.has(id))resolve(id);
  for(const id of selected){
    if(moduleManifest[id].conflicts.some(conflict=>selected.has(conflict)))throw Error('Conflicting module selection.');
  }
  return [...selected];
}
