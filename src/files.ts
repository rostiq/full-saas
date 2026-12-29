import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export function hash(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}
export function listFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const path = join(root, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Unexpected symlink in bundled template: ' + path);
    return entry.isDirectory() ? listFiles(path) : entry.isFile() ? [path] : [];
  }).sort();
}
export function safePath(root: string, name: string): string {
  const base = resolve(root);
  if (isAbsolute(name) || name.includes('\\') || name.split('/').some(part => part === '..' || part === '' || part === '.')) {
    throw new Error('Unsafe relative file path: ' + name);
  }
  const dest = resolve(base, name);
  if (!dest.startsWith(base + sep)) throw new Error('Path escapes project: ' + name);
  let current = base;
  for (const part of name.split('/')) {
    current = join(current, part);
    try {
      if (lstatSync(current).isSymbolicLink()) throw new Error('Refusing symlink: ' + current);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
  }
  return dest;
}
export function writeNew(root: string, name: string, data: Buffer | string): boolean {
  const dest = safePath(root, name);
  mkdirSync(dirname(dest), { recursive: true });
  try {
    writeFileSync(dest, data, { flag: 'wx' });
    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') return false;
    throw error;
  }
}
export function writeManaged(root: string, name: string, data: Buffer | string): void {
  const dest = safePath(root, name);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, data);
}
export function readIfExists(root: string, name: string): Buffer | undefined {
  const dest = safePath(root, name);
  return existsSync(dest) ? readFileSync(dest) : undefined;
}
export function relativeFile(root: string, path: string): string {
  return relative(root, path).split(sep).join('/');
}
