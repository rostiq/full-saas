import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
const lint = new ESLint();
async function rules(code: string, filename = 'apps/web/src/example.tsx') {
  const [result] = await lint.lintText(code, { filePath: filename });
  return result?.messages.map(message => message.ruleId) ?? [];
}
describe('engineering guardrails', () => {
  it('rejects complex JSX literal/transform patterns', async () => {
    expect(await rules('export const X = () => <div>{[1,2,3,4].filter(x => x > 1).map(x => <span key={x}>{x}</span>)}</div>;')).toContain('full-saas/declarative-jsx');
  });
  it('allows a simple map and handler with extracted data', async () => {
    expect(await rules('const vals = [1,2,3,4]; export const X = () => <div>{vals.map(x => <button key={x} onClick={() => void x}>{x}</button>)}</div>;')).not.toContain('full-saas/declarative-jsx');
  });
  it('permits only the explicit pure UI brand export, not deep internals', async () => {
    expect(await rules('import { brand } from "@full-saas/ui/brand"; export const X = brand;', 'apps/web/public-metadata.ts')).not.toContain('full-saas/workspace-boundaries');
    expect(await rules('import { brand } from "@full-saas/ui/src/brand"; export const X = brand;', 'apps/web/public-metadata.ts')).toContain('full-saas/workspace-boundaries');
  });
  it('rejects direct imports from another app and relative workspace escape', async () => {
    expect(await rules('import { createApp } from "../../api/src/app"; export const X = createApp;', 'apps/web/src/example.ts')).toContain('full-saas/workspace-boundaries');
  });
});
