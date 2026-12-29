import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const base = mkdtempSync(join(tmpdir(), 'full-saas-smoke-'));
const root = fileURLToPath(new URL('../', import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio:'inherit', shell: process.platform === 'win32' && command === npm });
  if (result.error || result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed');
}
try {
  run(npm, ['pack', '--pack-destination', base], root);
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const tarball = join(base, 'full-saas-' + version + '.tgz');
  run(npm, ['exec', '--yes', '--package', tarball, '--', 'full-saas', 'sample-app'], base);
  const app = join(base,'sample-app');
  run(npm, ['run','verify'],app);
  run(npm, ['audit','--audit-level=high'],app);
  if (process.env.FULL_SAAS_INSTALL_BROWSER === '1') {
    run(npm,['exec','--','playwright','install','--with-deps','chromium'],app);
  }
  run(npm,['run','test:e2e'],app);
} finally { rmSync(base,{recursive:true,force:true}); }
