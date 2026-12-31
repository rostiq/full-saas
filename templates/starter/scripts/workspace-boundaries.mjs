import { dirname, resolve, relative, sep } from 'node:path';

function workspace(root, file) {
  const [area, name] = relative(root, file).split(sep);
  return ['apps', 'packages'].includes(area) && name ? area + '/' + name : null;
}
export const workspaceBoundaries = {
  meta: { type: 'problem', schema: [], messages: { boundary: 'Import cross-workspace dependencies through their allowed public package exports; apps cannot depend on other apps and shared packages cannot depend on apps.' } },
  create(context) {
    const root = context.cwd;
    const source = workspace(root, context.physicalFilename);
    function inspect(node) {
      const value = node.source?.value;
      if (!source || typeof value !== 'string') return;
      let invalid = false;
      if (value.startsWith('.')) {
        const target = workspace(root, resolve(dirname(context.physicalFilename), value));
        invalid = target !== source;
      } else if (value.startsWith('@full-saas/')) {
        const [, name, ...deep] = value.split('/');
        const permitted = source === 'apps/web' ? ['ui', 'contracts'] : source === 'apps/api' ? ['contracts'] : [];
        invalid = !permitted.includes(name) || (deep.length > 0 && !(name === 'ui' && ['theme.css','brand'].includes(deep.join('/'))));
      }
      if (invalid) context.report({ node, messageId: 'boundary' });
    }
    return { ImportDeclaration: inspect, ExportNamedDeclaration: inspect, ExportAllDeclaration: inspect };
  },
};
