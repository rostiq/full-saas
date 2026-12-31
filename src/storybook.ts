const version = '11.1.2';

// Apply only to the fresh, private staging directory during project creation.
export function storybookManifest(file: string, content: string): string {
  if (file === '.gitignore') return content + '\n**/storybook-static/\n';
  if (file !== 'package.json' && file !== 'apps/web/package.json') return content;
  const manifest = JSON.parse(content) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
  if (file === 'package.json') {
    Object.assign(manifest.scripts, {
      storybook: 'npm run storybook -w @full-saas/web',
      'build:storybook': 'npm run build:storybook -w @full-saas/web',
    });
    manifest.scripts.verify += ' && npm run build:storybook';
  } else {
    Object.assign(manifest.scripts, {
      storybook: 'storybook dev --host 127.0.0.1 --port 6006 --no-open --disable-telemetry',
      'build:storybook': 'storybook build --disable-telemetry',
    });
    Object.assign(manifest.devDependencies, {
      storybook: version,
      '@storybook/react-vite': version,
      '@storybook/addon-a11y': version,
    });
  }
  return JSON.stringify(manifest, null, 2) + '\n';
}
