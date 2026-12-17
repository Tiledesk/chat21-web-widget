import { isVisitorTokenMode, resolveWidgetAuthMode } from './auth-mode';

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
