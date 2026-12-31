import { describe, expect, it } from 'vitest';
import { defaultPreferences, parsePreferences } from '../apps/web/src/features/preferences/preferences';
import { messages } from '../apps/web/src/features/preferences/messages';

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
