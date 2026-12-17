import { isVisitorTokenMode, resolveWidgetAuthMode, withoutCustomerJwt } from './auth-mode';

describe('resolveWidgetAuthMode', () => {
  it('falls back to legacy for missing, empty, wrong-case, unknown and non-string values', () => {
    expect(resolveWidgetAuthMode({})).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: undefined })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: '' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: 'LEGACY' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: 'DUAL' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: 'foo' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: '${AUTH_MODE}' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: 1 })).toBe('legacy');
    expect(resolveWidgetAuthMode(null as any)).toBe('legacy');
    expect(resolveWidgetAuthMode(undefined as any)).toBe('legacy');
  });

  it('returns the exact lowercase modes', () => {
    expect(resolveWidgetAuthMode({ authMode: 'legacy' })).toBe('legacy');
    expect(resolveWidgetAuthMode({ authMode: 'dual' })).toBe('dual');
    expect(resolveWidgetAuthMode({ authMode: 'keycloak' })).toBe('keycloak');
  });
});

describe('isVisitorTokenMode', () => {
  it('is true only for dual and keycloak', () => {
    expect(isVisitorTokenMode('legacy')).toBe(false);
    expect(isVisitorTokenMode('dual')).toBe(true);
    expect(isVisitorTokenMode('keycloak')).toBe(true);
  });
});

describe('withoutCustomerJwt', () => {
  it('drops the tiledesk_jwt parameter and keeps the rest of the URL', () => {
    expect(withoutCustomerJwt('https://shop.example/p?x=1&tiledesk_jwt=a.b.c&y=2#top')).toBe('https://shop.example/p?x=1&y=2#top');
    expect(withoutCustomerJwt('https://shop.example/p?tiledesk_jwt=JWT%20a.b.c')).toBe('https://shop.example/p');
    expect(withoutCustomerJwt('https://shop.example/p?tiledesk_jwt=a&tiledesk_jwt=b&q=1')).toBe('https://shop.example/p?q=1');
  });

  it('drops it from the fragment too (hash-routed pages: getParameterByName reads it there)', () => {
    expect(withoutCustomerJwt('https://shop.example/#/account?tiledesk_jwt=a.b.c')).toBe('https://shop.example/#/account');
    expect(withoutCustomerJwt('https://shop.example/#/account?x=1&tiledesk_jwt=a.b.c&y=2')).toBe('https://shop.example/#/account?x=1&y=2');
    expect(withoutCustomerJwt('https://shop.example/p?q=1&tiledesk_jwt=a.b.c#/r?tiledesk_jwt=d.e.f&z=1'))
      .toBe('https://shop.example/p?q=1#/r?z=1');
  });

  it('leaves a URL without it untouched', () => {
    expect(withoutCustomerJwt('https://shop.example/p?x=1#h')).toBe('https://shop.example/p?x=1#h');
    expect(withoutCustomerJwt('https://shop.example/')).toBe('https://shop.example/');
  });

  it('returns an unparsable value with every tiledesk_jwt value cut out', () => {
    expect(withoutCustomerJwt('not a url?tiledesk_jwt=a.b.c&x=1')).not.toContain('a.b.c');
  });
});
