import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash, listFiles, readIfExists, relativeFile, writeManaged, writeNew } from './files.js';

const manifestPath = '.full-saas/manifest.json';
type Manifest = { schema: 1; files: Record<string, string> };

function bundledFiles(source: string): Map<string, Buffer> {
  const skill = join(source, 'modern-saas-developer');
  const files = new Map(listFiles(skill).map(file => [
    '.agents/skills/modern-saas-developer/' + relativeFile(skill, file),
    readFileSync(file)
  ]));
  files.set('AGENTS.md', readFileSync(join(source, 'AGENTS.md')));
  return files;
}

function manifestBytes(manifest:Manifest):Buffer{
  return Buffer.from(JSON.stringify(manifest,null,2)+'\n');
}
export function freshStandards(source:string):Map<string,Buffer>{
  const files=bundledFiles(source);
  const manifest:Manifest={schema:1,files:Object.fromEntries([...files].map(([name,data])=>[name,hash(data)]))};
  files.set(manifestPath,manifestBytes(manifest));
  return files;
}

function readManifest(root: string): Manifest {
  const data = readIfExists(root, manifestPath);
  if (!data) return { schema: 1, files: {} };
  const value: unknown = JSON.parse(data.toString());
  if (typeof value !== 'object' || value === null || !('schema' in value) || value.schema !== 1
    || !('files' in value) || typeof value.files !== 'object' || value.files === null || Array.isArray(value.files)) {
    throw new Error('Invalid FullSaaS manifest; no changes made.');
  }
  const files = Object.fromEntries(Object.entries(value.files).filter(([key, digest]) =>
    (key === 'AGENTS.md' || key.startsWith('.agents/skills/modern-saas-developer/')) &&
    typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest)));
  return { schema: 1, files };
}

export function installStandards(root: string, source: string, update = false): { written: string[]; preserved: string[] } {
  const previous = readManifest(root);
  const next: Manifest = { schema: 1, files: { ...previous.files } };
  const written: string[] = [];
  const preserved: string[] = [];
  const files = bundledFiles(source);
  // Preflight all paths before making changes; never trust paths from the manifest.
  const candidates = [...files].map(([name, data]) => ({ name, data, existing: readIfExists(root, name) }));
  for (const {name, data, existing} of candidates) {
    const digest = hash(data);
    if (existing === undefined) {
      if (previous.files[name] && !update) { preserved.push(name); continue; }
      if (previous.files[name] && update) { preserved.push(name); continue; }
      if (!writeNew(root, name, data)) { preserved.push(name); continue; }
      next.files[name] = digest; written.push(name);
    } else if (hash(existing) === digest) {
      next.files[name] = digest;
    } else if (update && previous.files[name] === hash(existing)) {
      writeManaged(root, name, data); next.files[name] = digest; written.push(name);
    } else {
      preserved.push(name);
    }
  }
  writeManaged(root,manifestPath,manifestBytes(next));
  return { written, preserved };
}
