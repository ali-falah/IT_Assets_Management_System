import { escapeHtml } from './escape-html';

describe('escapeHtml', () => {
  it('escapes all HTML-significant characters in untrusted text', () => {
    expect(escapeHtml(`<img src=x onerror="alert(1)"> & 'quoted'`))
      .toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;quoted&#39;');
  });

  it('renders null and undefined as empty text', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
});
