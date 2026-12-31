import { describe, expect, it } from 'vitest';
import { defaultPreferences, parsePreferences } from '../apps/web/src/features/preferences/preferences';
import { messages } from '../apps/web/src/features/preferences/messages';
import { renderPublicMetadata } from '../apps/web/public-metadata';
import { applyBrandColors, brand } from '../packages/ui/src/brand';

describe('preferences', () => {
  it('retains valid locale and theme', () => {
    expect(parsePreferences('{"locale":"uk","theme":"dark"}')).toEqual({ locale: 'uk', theme: 'dark' });
  });
  it('validates every persisted field and handles malformed storage', () => {
    expect(parsePreferences('{"locale":"fr","theme":"light"}')).toEqual({ locale: 'en', theme: 'light' });
    expect(parsePreferences('{"locale":"uk","theme":9}')).toEqual({ locale: 'uk', theme: 'system' });
    expect(parsePreferences('{')).toEqual(defaultPreferences);
    expect(parsePreferences(null)).toEqual(defaultPreferences);
  });
  it('provides all translated messages', () => {
    expect(Object.keys(messages.uk).sort()).toEqual(Object.keys(messages.en).sort());
    expect(messages.uk.workspace).not.toEqual(messages.en.workspace);
  });
});

describe('branding', () => {
  it('derives escaped static title and description from the configurable brand', () => {
    const configured={...brand,name:'Example & <name>',showCredit:false,publicDescription:{en:'A "quoted" <description> & text',uk:'Опис'}};
    const html=renderPublicMetadata('<html><head><title>original</title></head></html>',configured);
    expect(html).toContain('<title>Example &amp; &lt;name&gt;</title>');
    expect(html).toContain('name="description" content="A &quot;quoted&quot; &lt;description&gt; &amp; text"');
    expect(html).toContain('property="og:title" content="Example &amp; &lt;name&gt;"');
    expect(html).not.toContain('<description>');
    expect(html).not.toContain('canonical');
  });
  it('applies the configured light and dark palettes to the shared semantic tokens', () => {
    const colors = new Map<string, string>();
    const config = {
      ...brand,
      name: 'Example brand',
      logo: '/logo.svg',
      showCredit: false,
      colors: {
        light: { action: '#004444', hover: '#003333', foreground: '#ffffff' },
        dark: { action: '#99eeee', hover: '#ccffff', foreground: '#112222' },
      },
    };
    applyBrandColors({ style: { setProperty: (key, value) => { colors.set(key, value ?? ''); } } }, config);
    expect(Object.fromEntries(colors)).toEqual({
      '--brand-light-action': '#004444', '--brand-light-hover': '#003333', '--brand-light-foreground': '#ffffff',
      '--brand-dark-action': '#99eeee', '--brand-dark-hover': '#ccffff', '--brand-dark-foreground': '#112222',
    });
  });
});
