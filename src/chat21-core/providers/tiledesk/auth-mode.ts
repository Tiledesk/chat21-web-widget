/**
 * Widget authentication mode, read from widget-config.json `authMode`.
 * - legacy:   guest JWTs from auth/signinAnonymously (behaviour unchanged)
 * - dual:     Keycloak visitor tokens from auth/visitor*, Chat21 token still minted by the server
 * - keycloak: Keycloak visitor tokens only
 * Only the exact lowercase values count: anything else (missing, empty, an
 * unrendered `${AUTH_MODE}`, wrong case, non-string) is `legacy`.
 */
export type WidgetAuthMode = 'legacy' | 'dual' | 'keycloak';

export function resolveWidgetAuthMode(cfg: { authMode?: unknown } | null | undefined): WidgetAuthMode {
  const value = cfg ? cfg.authMode : undefined;
  if (value === 'dual' || value === 'keycloak') {
    return value;
  }
  return 'legacy';
}

/** true when the widget runs visitor sessions on Keycloak visitor tokens (dual / keycloak). */
export function isVisitorTokenMode(mode: WidgetAuthMode): boolean {
  return mode === 'dual' || mode === 'keycloak';
}
