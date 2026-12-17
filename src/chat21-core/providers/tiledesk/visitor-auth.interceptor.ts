import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { isVisitorTokenMode, resolveWidgetAuthMode } from './auth-mode';
import { TiledeskAuthService } from './tiledesk-auth.service';
import { SKIP_VISITOR_AUTH } from './visitor-auth.context';
import { VisitorSessionService, VisitorUnavailable } from './visitor-session.service';

/** Paths under apiUrl whose 401 is never retried (anchored: `<projectid>/modules/…` is retried). */
const NO_RETRY_PATH = /^(auth|modules)\//;

/**
 * Visitor-token sessions (authMode dual / keycloak) only; a no-op in legacy and for a legacy guest
 * resumed in dual (the request object is passed on untouched).
 *
 * - Requests to `apiUrl` get `Authorization: Bearer <visitor token>` (a hand-set header is overwritten).
 *   The token is asked for right before the request, so a token within 60 s of expiry (laptop sleep)
 *   is renewed first instead of producing a 401.
 * - Any other request has our current or a previous visitor token removed; a foreign Authorization
 *   (e.g. the Chat21 token) is left alone.
 * - A 401 from `apiUrl` → one retry: with the current token when it already changed since the request
 *   was sent (renewed by another request, no new rotation), otherwise after one renew. A second 401 goes
 *   to the caller (refused for another reason: never a loop). `auth/…` and top-level `modules/…` are
 *   never retried.
 * - The visitor endpoints unavailable (VisitorUnavailable) → the request fails with a 503-shaped error,
 *   without being sent. It is not a sign-out.
 * - The session's own calls carry SKIP_VISITOR_AUTH and pass through.
 * - No visitor session yet (or it ended): the request goes out without our token and is never retried;
 *   the interceptor never starts a session.
 */
export const visitorAuthInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_VISITOR_AUTH)) {
    return next(req);
  }
  const cfg = inject(AppConfigService).getConfig() || {};
  if (!isVisitorTokenMode(resolveWidgetAuthMode(cfg))) {
    return next(req);
  }
  const auth = inject(TiledeskAuthService, { optional: true });
  if (!auth || !auth.isVisitorSession()) {
    return next(req);
  }
  const visitor = inject(VisitorSessionService);
  const apiUrl: string = typeof cfg.apiUrl === 'string' ? cfg.apiUrl : '';

  if (!apiUrl || !req.url.startsWith(apiUrl) || !visitor.current()) {
    return next(withoutOwnToken(req, visitor));
  }

  const retryable = !NO_RETRY_PATH.test(req.url.slice(apiUrl.length));
  return from(visitor.token().then(
    (bearer): string | null => bearer,
    (e): string | null => {
      if (e instanceof VisitorUnavailable) {
        throw unavailable(req);
      }
      // the session ended (or was replaced) meanwhile: send without our token, let the server answer
      return null;
    },
  )).pipe(
    switchMap((bearer) => {
      if (!bearer) {
        return next(withoutOwnToken(req, visitor));
      }
      const sent = next(withBearer(req, bearer));
      if (!retryable) {
        return sent;
      }
      return sent.pipe(catchError((err) => {
        if (!(err instanceof HttpErrorResponse) || err.status !== 401) {
          return throwError(() => err);
        }
        const current = visitor.tokenSync();
        if (current && current !== bearer) {
          // another request renewed while this one was in flight: retry once with the current token,
          // do not rotate the credential again (its errors, a 401 included, go to the caller)
          return next(withBearer(req, current));
        }
        return from(visitor.renewNow()).pipe(
          catchError((e) => throwError(() => e instanceof VisitorUnavailable ? unavailable(req) : err)),
          // the retry's own errors (a second 401 included) go to the caller
          switchMap((renewed) => next(withBearer(req, renewed))),
        );
      }));
    }),
  );
};

function withBearer(req: HttpRequest<unknown>, bearer: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: bearer } });
}

function withoutOwnToken(req: HttpRequest<unknown>, visitor: VisitorSessionService): HttpRequest<unknown> {
  const value = req.headers.get('Authorization');
  if (value && visitor.isOwnToken(value)) {
    return req.clone({ headers: req.headers.delete('Authorization') });
  }
  return req;
}

function unavailable(req: HttpRequest<unknown>): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 503,
    statusText: 'Service Unavailable',
    url: req.url,
    error: { success: false, msg: 'visitor token unavailable' },
  });
}

