import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync,readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyProjectLanding } from './landing-browser.mjs';
const base = mkdtempSync(join(tmpdir(), 'full-saas-smoke-'));
const root = fileURLToPath(new URL('../', import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio:'inherit', shell: process.platform === 'win32' && command === npm });
  if (result.error || result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed');
}
function checkPublicBuild(app,name){
  const dist=join(app,'apps/web/dist'),html=readFileSync(join(dist,'index.html'),'utf8');
  if(!html.includes(`<title>${name}</title>`)||!html.includes('name="description" content="Your workspace starts here."')||!html.includes('property="og:title" content="'+name+'"'))throw Error('Generated static public metadata missing.');
  const assets=join(dist,'assets'),bytes=readdirSync(assets).filter(file=>/\.(?:js|css)$/u.test(file)).reduce((size,file)=>size+gzipSync(readFileSync(join(assets,file))).length,0);
  if(bytes>150*1024)throw Error('Generated JS/CSS gzip budget exceeded: '+bytes);
  console.log(`Public build ${name}: ${bytes} compressed asset bytes.`);
}
try {
  const args=process.argv.slice(2);
  if(args.length!==0&&(args.length!==2||args[0]!=='--tarball'))throw Error('Usage: test:starter [--tarball <packed release file>]');
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const tarball=args.length===2?resolve(args[1]):join(base,'full-saas-'+version+'.tgz');
  if(args.length===0)run(npm,['pack','--pack-destination',base],root);
  if(!existsSync(tarball))throw Error('Packed starter artifact missing.');
  console.log('Testing exact starter tarball: '+tarball);
  const config=join(base,'offline-config.json');
  writeFileSync(config,JSON.stringify({schemaVersion:1,name:'offline-app',modules:['storybook'],install:false}));
  const offlineArgs=['exec','--offline','--yes','--package',tarball,'--','full-saas','create','--config',config,'--yes'];
  const plan=spawnSync(npm,[...offlineArgs,'--dry-run','--json'],{cwd:base,encoding:'utf8',shell:process.platform==='win32'});
  if(plan.error||plan.status!==0)throw Error('Packed offline dry-run failed.');
  const expected=JSON.parse(plan.stdout);
  const offline=join(base,'offline-app');
  if(existsSync(offline)||expected.install!==null)throw Error('Dry-run wrote files or planned an installation.');
  run(npm,offlineArgs,base);
  if(existsSync(join(offline,'node_modules')))throw Error('Offline generation installed dependencies.');
  for(const file of expected.files){
    if(createHash('sha256').update(readFileSync(join(offline,file.path))).digest('hex')!==file.sha256)throw Error('Packed offline output differs from plan.');
  }
  const packedAdd=['exec','--offline','--yes','--package',tarball,'--','full-saas','add'];
  const addPlan=spawnSync(npm,[...packedAdd,'ci','--dry-run','--json'],{cwd:offline,encoding:'utf8',shell:process.platform==='win32'});
  if(addPlan.error||addPlan.status!==0||JSON.parse(addPlan.stdout).files.some(file=>file.status!=='unchanged'))throw Error('Packed CI add is not an exact no-op on a generated project.');
  run(npm,[...packedAdd,'ci'],offline);
  run(npm,[...packedAdd,'ci'],offline);
  run(npm,[...packedAdd,'billing'],offline);
  run(npm,[...packedAdd,'billing'],offline);
  if(!existsSync(join(offline,'docs/billing-integration.md')))throw Error('Packed reviewed checklist not created.');
  run(npm,['exec','--offline','--yes','--package',tarball,'--','full-saas','offline-pwa','--modules','pwa','--no-install'],base);
  const offlinePwa=join(base,'offline-pwa');
  if(existsSync(join(offlinePwa,'node_modules'))||existsSync(join(offlinePwa,'apps/web/.storybook'))||
     readFileSync(join(offlinePwa,'apps/web/public/pwa-icon-512.png')).readUInt32BE(16)!==512)throw Error('Packed PWA-only offline generation failed.');
  run(npm, ['exec', '--yes', '--package', tarball, '--', 'full-saas', 'sample-app'], base);
  const app = join(base,'sample-app');
  run(npm, ['run','verify'],app);
  checkPublicBuild(app,'sample-app');
  run(npm, ['audit','--audit-level=high'],app);
  if (process.env.FULL_SAAS_INSTALL_BROWSER === '1') {
    run(npm,['exec','--','playwright','install','--with-deps','chromium'],app);
  }
  await verifyProjectLanding(root,app);
  run(npm,['run','test:e2e'],app);
  run(npm, ['exec', '--yes', '--package', tarball, '--', 'full-saas', 'catalog-app', '--modules', 'storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval,2fa,email,billing,ai'], base);
  const catalog = join(base, 'catalog-app');
  run(npm, ['run', 'verify'], catalog);
  checkPublicBuild(catalog,'catalog-app');
  run(npm, ['audit', '--audit-level=high'], catalog);
  if (!existsSync(join(catalog, 'apps/web/storybook-static/index.html'))) throw new Error('Missing static Storybook build');
  const index = JSON.parse(readFileSync(join(catalog, 'apps/web/storybook-static/index.json'), 'utf8'));
  for (const id of ['ui-button--primary', 'ui-card--default', 'ui-statusbadge--operational', 'ui-select--language', 'ui-select--dark']) {
    if (!index.entries[id]) throw new Error('Missing Storybook story: ' + id);
  }
  run(npm, ['exec', '--', 'playwright', 'test', '--config', 'playwright.storybook.config.ts'], catalog);
  run(npm,['run','test:pwa'],catalog);
  run(npm,['run','test:e2e'],catalog);
} finally { rmSync(base,{recursive:true,force:true}); }
