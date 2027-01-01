import { describe,expect,it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { publicLocation,policyText,enabledPolicies,type PolicyConfig } from '../apps/web/src/features/public/policies';
import { PolicyPage } from '../apps/web/src/features/public/PolicyPage';
import { messages } from '../apps/web/src/features/preferences/messages';

const config:PolicyConfig={privacy:{en:'Owner text <script>synthetic</script>\nSecond line',uk:'Тестовий текст'},terms:{en:' ',uk:'Умови'}};
describe('owner-supplied public policies',()=>{
  it('defaults to no published policy text or links and maps only known public paths',()=>{
    expect(enabledPolicies('en')).toEqual([]);
    expect(policyText('privacy','uk')).toBeNull();
    expect(publicLocation('/')).toBe('home');
    expect(publicLocation('/privacy')).toBe('privacy');
    expect(publicLocation('/terms')).toBe('terms');
    expect(publicLocation('/privacy/other')).toBe('notFound');
  });
  it('selects only configured nonempty content in the active language',()=>{
    expect(enabledPolicies('en',config)).toEqual(['privacy']);
    expect(enabledPolicies('uk',config)).toEqual(['privacy','terms']);
    expect(policyText('terms','en',config)).toBeNull();
    expect(policyText('privacy','uk',config)).toBe('Тестовий текст');
  });
  it('renders owner content literally, never executable markup; disabled page has safe 404',()=>{
    const html=renderToStaticMarkup(createElement(PolicyPage,{kind:'privacy',content:policyText('privacy','en',config),copy:messages.en}));
    expect(html).toContain('Privacy policy');
    expect(html).toContain('&lt;script&gt;synthetic&lt;/script&gt;');
    expect(html).not.toContain('<script>');
    expect(renderToStaticMarkup(createElement(PolicyPage,{kind:'terms',content:null,copy:messages.en}))).toContain('404');
  });
});
