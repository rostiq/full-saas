import { execFileSync } from 'node:child_process';
import { lstatSync,readFileSync } from 'node:fs';
import { extname,join,resolve } from 'node:path';

// Deliberate non-destructive formatting baseline; ESLint handles code-specific
// rules. No auto-rewrite, no source contents printed by the checker.
const root=execFileSync('git',['-C',resolve(process.argv[2]??'.'),'rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const extensions=new Set(['.ts','.tsx','.mjs','.js','.cjs','.json','.jsonc','.yaml','.yml','.css','.md','.sql','.toml','.sh','.html']);
const paths=execFileSync('git',['-C',root,'ls-files','-z'],{encoding:'utf8'}).split('\0').filter(path=>extensions.has(extname(path)));
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function violations(path){
  const file=join(root,path);
  if(!lstatSync(file).isFile())return ['not a regular file'];
  let content;
  try{content=decoder.decode(readFileSync(file))}catch{return ['not valid UTF-8']}
  const errors=[];
  if(content.startsWith('\uFEFF'))errors.push('UTF-8 BOM');
  if(content.includes('\r'))errors.push('non-LF line endings');
  if(content.length>0&&!content.endsWith('\n'))errors.push('missing final newline');
  if(/[ \t]+\n/u.test(content))errors.push('trailing whitespace');
  return errors;
}
let failures=0;
for(const path of paths){
  const errors=violations(path);
  if(errors.length){failures++;console.error(JSON.stringify(path)+': '+errors.join(', '))}
}
if(failures){console.error('Formatting check failed for '+failures+' file(s).');process.exitCode=1}
else console.log('Formatting hygiene passed for '+paths.length+' tracked text files.');
