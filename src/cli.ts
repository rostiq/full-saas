#!/usr/bin/env node
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { listFiles, readIfExists, relativeFile, writeNew } from './files.js';
import { installStandards } from './standards.js';
import { parseCreation,completeCreation,type CreateOptions } from './create-options.js';
import { terminalCreation } from './interactive.js';
import { renderProject,generationReport } from './generation.js';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const templates = join(packageRoot, 'templates', 'starter');
const standards = join(packageRoot, 'standards');
const version = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')).version as string;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const help = `FullSaaS ${version} — from zero to production

Usage:
  full-saas <project-name> [--no-install] [--storybook|--modules core,storybook]
  full-saas create [project-name] [--config file.json] [--yes|--interactive] [--dry-run [--json]]
  full-saas init                 Install engineering standards without replacing files
  full-saas doctor               Inspect project setup (does not execute project code)
  full-saas verify               Run the project's npm run verify and test:e2e scripts
  full-saas update               Update unmodified managed standards only
  full-saas add ci               Add starter CI to a compatible project
  full-saas add auth|billing     Add implementation checklist (no provider configured)
  full-saas export codex|cursor|claude
                                Export agent rules without overwriting existing files
  full-saas --version | --help

Creation uses npm workspaces, Node 22.14+, React, Vite, Hono, D1 and a locked dependency tree.
Pass --storybook to include an isolated UI catalog and accessibility addon.
No cloud resources, account, secrets or payments are created.
`;

function runNpm(root: string, args: string[]): void {
  // Only fixed, allowlisted npm arguments; Windows npm.cmd requires the shell.
  const result = spawnSync(npm, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error || result.status !== 0) throw new Error('npm ' + args.join(' ') + ' failed. Check the output above.');
}
function reportStandards(root: string, update = false): void {
  const result = installStandards(root, standards, update);
  console.log(`Standards: ${result.written.length} files written; ${result.preserved.length} existing files preserved.`);
  for (const name of result.preserved) console.log('Preserved: ' + name);
  if (result.preserved.includes('AGENTS.md')) console.log('Link .agents/skills/modern-saas-developer/SKILL.md manually in your existing AGENTS.md.');
  if (update && result.preserved.length > 0) process.exitCode = 1;
}
function create(options:CreateOptions):void {
  const {name,install}=options;
  const storybook=options.modules.includes('storybook');
  const target=resolve(name);
  try { lstatSync(target); throw new Error('Destination already exists: ' + name); }
  catch(error){if(!(error instanceof Error&&'code' in error&&error.code==='ENOENT'))throw error}
  const files=renderProject(packageRoot,options);
  if(options.dryRun){
    const report=generationReport(options,files);
    if(options.json)console.log(JSON.stringify(report,null,2));
    else console.log('Would create '+name+' ('+options.modules.join(', ')+'): '+files.size+' files; '+(report.install??'no dependency install')+'. No changes made.');
    return;
  }
  const temp = mkdtempSync(join(process.cwd(), '.full-saas-create-'));
  try {
    for(const [file,data] of files){
      if(!writeNew(temp,file,data))throw Error('Template collision: '+file);
    }
    // Refuse existing destination even if it is an empty directory.
    mkdirSync(target, { recursive: false });
    try { renameSync(temp, target); } catch (error) {
      // Windows cannot rename a directory over another directory; use the
      // pre-reserved destination and exclusive copies instead.
      if (!existsSync(temp)) throw error;
      for (const file of listFiles(temp)) {
        if (!writeNew(target, relativeFile(temp, file), readFileSync(file))) throw new Error('Destination changed during creation.');
      }
      rmSync(temp, { recursive: true, force: true });
    }
  } catch (error) {
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  console.log('Created ' + target);
  if (install) {
    try { runNpm(target, ['ci']); }
    catch (error) {
      console.error('Project files were preserved. Run npm ci in ' + name + ' to retry.');
      throw error;
    }
  }
  console.log('Next:\n  cd ' + name + (install ? '' : '\n  npm ci') + '\n  npm run dev' + (storybook ? '\n  npm run storybook' : ''));
}
function projectScripts(root: string): Record<string, string> {
  const manifest = readIfExists(root, 'package.json');
  if (!manifest) throw new Error('No package.json in current directory.');
  const parsed: unknown = JSON.parse(manifest.toString());
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid package.json.');
  if (!('scripts' in parsed) || typeof parsed.scripts !== 'object' || !parsed.scripts) return {};
  return Object.fromEntries(Object.entries(parsed.scripts).filter(([, value]) => typeof value === 'string'));
}
function doctor(root: string): void {
  const checks = [
    ['Manifest', 'package.json'], ['Lockfile (npm)', 'package-lock.json'], ['Agent instructions', 'AGENTS.md'],
    ['Local skill', '.agents/skills/modern-saas-developer/SKILL.md'], ['CI example', '.github/workflows/ci.yml']
  ] as const;
  let missing = 0;
  for (const [label, file] of checks) {
    const ok = Boolean(readIfExists(root, file)); if (!ok) missing++;
    console.log((ok ? 'OK      ' : 'MISSING ') + label);
  }
  const scripts = projectScripts(root);
  for (const key of ['lint', 'typecheck', 'test', 'build', 'verify', 'test:e2e']) {
    const ok = Boolean(scripts[key]); if (!ok) missing++;
    console.log((ok ? 'OK      ' : 'MISSING ') + 'npm script: ' + key);
  }
  console.log('Structural audit only; run verify and review actual CI runs and branch protection.');
  if (missing) process.exitCode = 1;
}
function verify(root: string): void {
  const scripts = projectScripts(root);
  for (const key of ['lint','typecheck','test','build','verify','test:e2e']) {
    if (!scripts[key]) throw new Error('Missing required npm script: ' + key + '. Configure project-specific quality gates first.');
  }
  runNpm(root, ['run', 'verify']);
  runNpm(root, ['run', 'test:e2e']);
}
function exportRules(root: string, agent: string): void {
  if (!['codex','cursor','claude'].includes(agent)) throw new Error('Choose codex, cursor or claude.');
  reportStandards(root);
  const instructions = readFileSync(join(standards, 'AGENTS.md'), 'utf8');
  const path = agent === 'cursor' ? '.cursor/rules/full-saas.mdc' : agent === 'claude' ? 'CLAUDE.md' : null;
  if (!path) return;
  const content = agent === 'cursor' ? '---\ndescription: FullSaaS engineering standards\nalwaysApply: true\n---\n' + instructions : instructions;
  console.log(writeNew(root, path, content) ? 'Created ' + path : 'Preserved existing ' + path + '; link the skill manually.');
}
function add(root: string, module: string): void {
  if (module === 'ci') {
    const scripts = projectScripts(root);
    if (!scripts.verify || !scripts['test:e2e'] || !readIfExists(root, 'package-lock.json')) throw new Error('CI requires npm lockfile, verify and test:e2e scripts. Integrate first.');
    const path = '.github/workflows/ci.yml';
    console.log(writeNew(root, path, readFileSync(join(templates, path))) ? 'Created ' + path : 'Preserved existing ' + path);
    return;
  }
  if (module !== 'auth' && module !== 'billing') throw new Error('Available modules: ci, auth, billing.');
  const path = 'docs/' + module + '-integration.md';
  const note = readFileSync(join(packageRoot, 'docs', module + '-integration.md'));
  console.log(writeNew(root, path, note) ? 'Created ' + path : 'Preserved existing ' + path);
  console.log('Integration checklist only. No authentication, provider account or payment functionality enabled.');
}
async function main(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  const root = process.cwd();
  if (!command || command === '--help' || command === '-h') { console.log(help); return; }
  if (command === '--version' || command === '-v') { console.log(version); return; }
  if (['init','update','doctor','verify'].includes(command)) {
    if (rest.length) throw new Error('Unexpected arguments for ' + command);
    if (command === 'init' || command === 'update') reportStandards(root, command === 'update');
    else if (command === 'doctor') doctor(root);
    else verify(root);
    return;
  }
  if (command === 'export' || command === 'add') {
    if (rest.length !== 1 || !rest[0]) throw new Error('Specify one target.');
    if (command === 'export') exportRules(root, rest[0]); else add(root, rest[0]);
    return;
  }
  const input=parseCreation(command === 'create' ? rest : args);
  create(input.interactive?await terminalCreation(input):completeCreation(input));
}
try { await main(process.argv.slice(2)); }
catch (error) {
  console.error('FullSaaS: ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
