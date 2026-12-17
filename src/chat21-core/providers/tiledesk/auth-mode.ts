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

/**
 * The host page URL without the customer JWT a page may carry as `?tiledesk_jwt=` — in the query or, on a
 * hash-routed page, in the fragment (`#/account?tiledesk_jwt=…`), both of which the widget reads. In a
 * visitor-token session the JWT is never stored or sent on: the page URL goes into the conversation
 * attributes (`sourcePage`: widget storage, every message, launch.js /events).
 */
export function withoutCustomerJwt(href: string): string {
  const param = /([?&])tiledesk_jwt(?:=[^&#]*)?(&?)/g;
  let out = String(href);
  for (let prev = ''; prev !== out;) {
    prev = out;
    // `?a&` keeps the `?` for what follows, `&a&` keeps one `&`, a last parameter takes its separator along
    out = out.replace(param, (_m, sep: string, amp: string) => (amp ? sep : ''));
  }
  return out;
}
