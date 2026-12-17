import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  HttpHeaders,
  HttpRequest,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { SKIP_VISITOR_AUTH } from './visitor-auth.context';
import { visitorAuthInterceptor } from './visitor-auth.interceptor';
import { TiledeskAuthService } from './tiledesk-auth.service';
import { VisitorSessionEnded, VisitorSessionService, VisitorUnavailable } from './visitor-session.service';

const API = 'http://api.test/api/';
const CHAT21 = 'http://chat21.test/chatapi/api/';
const PROJECT = 'proj1';
/** Fake values only. */
const BEARER_1 = 'Bearer jwt-1';
const BEARER_2 = 'Bearer jwt-2';
const CHAT21_TOKEN = 'JWT chat21-token';
const T0 = new Date(2026, 0, 1, 12, 0, 0);

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

function http401(url: string) {
  return new HttpErrorResponse({ status: 401, statusText: 'Unauthorized', url, error: { success: false, msg: 'Unauthorized' } });
}

/** A fake visitor session: token() / renewNow() / current() / isOwnToken() under the spec's control. */
function fakeVisitor() {
  const v = jasmine.createSpyObj('VisitorSessionService', ['token', 'renewNow', 'current', 'tokenSync', 'isOwnToken']);
  let bearer: string | null = BEARER_1;
  const own = new Set<string>(['jwt-1']);
  v.current.and.callFake(() => bearer ? { visitorId: 'v-1', projectId: PROJECT, bearer, expiresAt: Date.now() + 900000, kind: 'anonymous' } : null);
  v.tokenSync.and.callFake(() => bearer);
  v.token.and.callFake(async () => bearer);
  v.renewNow.and.callFake(async () => { bearer = BEARER_2; own.add('jwt-2'); return bearer; });
  v.isOwnToken.and.callFake((value: string) => own.has(String(value).replace(/^(Bearer|JWT)\s+/i, '')));
  v.setBearer = (b: string | null) => { bearer = b; };
  return v;
}

describe('visitorAuthInterceptor', () => {
  let config: any;
  let auth: { isVisitorSession: jasmine.Spy };
  let visitor: any;
  let sent: HttpRequest<any>[];
  let responses: Array<() => Observable<any>>;

  function next(req: HttpRequest<any>): Observable<any> {
    sent.push(req);
    const r = responses.shift();
    return r ? r() : of(new HttpResponse({ status: 200, body: {} }));
  }

  function run(req: HttpRequest<any>): Promise<any> {
    return firstValueFrom(TestBed.runInInjectionContext(() => visitorAuthInterceptor(req, next)));
  }

  function get(url: string, headers?: { [k: string]: string }, context?: HttpContext) {
    return new HttpRequest('GET', url, { headers: new HttpHeaders(headers || {}), context });
  }

  beforeEach(() => {
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    config = { apiUrl: API, authMode: 'keycloak', chat21Config: { APIendpoint: CHAT21 } };
    auth = { isVisitorSession: jasmine.createSpy('isVisitorSession').and.returnValue(true) };
    visitor = fakeVisitor();
    sent = [];
    responses = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfigService, useValue: { getConfig: () => config } },
        { provide: TiledeskAuthService, useValue: auth },
        { provide: VisitorSessionService, useValue: visitor },
      ],
    });
  });

  describe('legacy', () => {
    beforeEach(() => { config.authMode = 'legacy'; });

    it('legacy: request passes through byte-identical (hand-set JWT header kept)', async () => {
      const req = get(API + PROJECT + '/requests/me', { Authorization: 'JWT legacy-token', 'Content-Type': 'application/json' });
      await run(req);
      expect(sent.length).toBe(1);
      expect(sent[0]).toBe(req);
      expect(visitor.token).not.toHaveBeenCalled();
      expect(visitor.isOwnToken).not.toHaveBeenCalled();
      expect(auth.isVisitorSession).not.toHaveBeenCalled();
    });

    it('legacy: a 401 goes to the caller untouched, no renew', async () => {
      responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
      await expectAsync(run(get(API + PROJECT + '/requests/me', { Authorization: 'JWT legacy-token' })))
        .toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
      expect(sent.length).toBe(1);
      expect(visitor.renewNow).not.toHaveBeenCalled();
    });

    it('missing / unknown authMode → legacy pass-through', async () => {
      config.authMode = undefined;
      const req = get(API + 'x', { Authorization: 'JWT legacy-token' });
      await run(req);
      expect(sent[0]).toBe(req);
    });
  });

  it('dual with a resumed legacy guest (legacy session): pass-through', async () => {
    config.authMode = 'dual';
    auth.isVisitorSession.and.returnValue(false);
    const req = get(API + PROJECT + '/requests/me', { Authorization: 'JWT legacy-guest' });
    await run(req);
    expect(sent[0]).toBe(req);
    expect(visitor.token).not.toHaveBeenCalled();
  });

  it('requests marked SKIP_VISITOR_AUTH (the session\'s own calls) pass through', async () => {
    const req = new HttpRequest('POST', API + 'auth/visitor/renew', { visitorCredential: 'cred' },
      { context: new HttpContext().set(SKIP_VISITOR_AUTH, true) });
    await run(req);
    expect(sent[0]).toBe(req);
    expect(visitor.token).not.toHaveBeenCalled();
  });

  ['keycloak', 'dual'].forEach(mode => {
    describe(mode + ' visitor session', () => {
      beforeEach(() => { config.authMode = mode; });

      it('apiUrl request gets Bearer, overwriting a hand-set header', async () => {
        await run(get(API + PROJECT + '/requests/me', { Authorization: 'JWT stale-storage-token', Accept: 'application/json' }));
        expect(sent.length).toBe(1);
        expect(sent[0].headers.get('Authorization')).toBe(BEARER_1);
        expect(sent[0].headers.get('Accept')).toBe('application/json');
        expect(visitor.token).toHaveBeenCalledTimes(1);
      });

      it('apiUrl request with no Authorization at all gets Bearer', async () => {
        await run(get(API + PROJECT + '/url-preview'));
        expect(sent[0].headers.get('Authorization')).toBe(BEARER_1);
      });

      it('other host: our current or previous bearer removed', async () => {
        await run(get('https://elsewhere.test/x', { Authorization: BEARER_1 }));
        expect(sent[0].headers.has('Authorization')).toBeFalse();
        // previous bearer (after a renew), also re-wrapped as "JWT <raw>" by the voice code
        await visitor.renewNow();
        await run(get('https://elsewhere.test/y', { Authorization: 'JWT jwt-1' }));
        expect(sent[1].headers.has('Authorization')).toBeFalse();
        await run(get('https://elsewhere.test/z', { Authorization: BEARER_2, 'X-Other': 'kept' }));
        expect(sent[2].headers.has('Authorization')).toBeFalse();
        expect(sent[2].headers.get('X-Other')).toBe('kept');
        expect(visitor.token).not.toHaveBeenCalled();
      });

      it('other host: a foreign Authorization (not ours) is untouched', async () => {
        const req = get('https://elsewhere.test/x', { Authorization: 'Bearer someone-elses-token' });
        await run(req);
        expect(sent[0]).toBe(req);
      });

      it('Chat21 APIendpoint request keeps its Chat21 token', async () => {
        const req = get(CHAT21 + 'tilechat/conversations', { Authorization: CHAT21_TOKEN });
        await run(req);
        expect(sent[0]).toBe(req);
        expect(sent[0].headers.get('Authorization')).toBe(CHAT21_TOKEN);
      });

      it('401 from apiUrl → renewNow + one retry with the new bearer', async () => {
        responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
        const res = await run(get(API + PROJECT + '/requests/me'));
        expect(res instanceof HttpResponse).toBeTrue();
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(sent.length).toBe(2);
        expect(sent[0].headers.get('Authorization')).toBe(BEARER_1);
        expect(sent[1].headers.get('Authorization')).toBe(BEARER_2);
      });

      it('401 after another request already renewed: retry once with the current token, no second renew (I1)', async () => {
        responses.push(() => {
          // a renew finished elsewhere while this request (sent with BEARER_1) was in flight
          visitor.setBearer(BEARER_2);
          return throwError(() => http401(API + PROJECT + '/requests/me'));
        });
        const res = await run(get(API + PROJECT + '/requests/me'));
        expect(res instanceof HttpResponse).toBeTrue();
        expect(visitor.renewNow).not.toHaveBeenCalled();
        expect(sent.length).toBe(2);
        expect(sent[0].headers.get('Authorization')).toBe(BEARER_1);
        expect(sent[1].headers.get('Authorization')).toBe(BEARER_2);
      });

      it('401 after another renew, and the retry with the current token gets 401 too → caller, no renew', async () => {
        responses.push(() => { visitor.setBearer(BEARER_2); return throwError(() => http401(API + 'x')); });
        responses.push(() => throwError(() => http401(API + 'x')));
        await expectAsync(run(get(API + PROJECT + '/requests/me'))).toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
        expect(visitor.renewNow).not.toHaveBeenCalled();
        expect(sent.length).toBe(2);
      });

      it('relative apiUrl (/api/, the dev-env and argo default): Bearer set, other hosts stripped', async () => {
        config.apiUrl = '/api/';
        await run(get('/api/' + PROJECT + '/requests/me', { Authorization: 'JWT stale' }));
        expect(sent[0].headers.get('Authorization')).toBe(BEARER_1);
        await run(get('https://elsewhere.test/api/x', { Authorization: BEARER_1 }));
        expect(sent[1].headers.has('Authorization')).toBeFalse();
      });

      it('second 401 → error to caller, renewNow called once', async () => {
        responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
        responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
        await expectAsync(run(get(API + PROJECT + '/requests/me')))
          .toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(sent.length).toBe(2);
      });

      it('other errors (403, 500) go to the caller without a renew', async () => {
        responses.push(() => throwError(() => new HttpErrorResponse({ status: 403, url: API + 'x' })));
        await expectAsync(run(get(API + PROJECT + '/requests/me'))).toBeRejectedWith(jasmine.objectContaining({ status: 403 }));
        expect(visitor.renewNow).not.toHaveBeenCalled();
        expect(sent.length).toBe(1);
      });

      ['auth/signinWithCustomToken', 'modules/tilebot/ext/x', 'modules/x'].forEach(path => {
        it('auth/… and modules/… under apiUrl: 401 never retried (' + path + ')', async () => {
          responses.push(() => throwError(() => http401(API + path)));
          await expectAsync(run(get(API + path))).toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
          expect(visitor.renewNow).not.toHaveBeenCalled();
          expect(sent.length).toBe(1);
        });
      });

      it('<projectid>/modules/… is retried (anchored rule)', async () => {
        responses.push(() => throwError(() => http401(API + PROJECT + '/modules/x')));
        await run(get(API + PROJECT + '/modules/x'));
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(sent.length).toBe(2);
      });

      it('VisitorUnavailable before the request → a 503-shaped error, nothing sent, no sign-out', async () => {
        visitor.token.and.returnValue(Promise.reject(new VisitorUnavailable()));
        const err = await run(get(API + PROJECT + '/requests/me')).then(() => null, e => e);
        expect(err instanceof HttpErrorResponse).toBeTrue();
        expect(err.status).toBe(503);
        expect(err.url).toBe(API + PROJECT + '/requests/me');
        expect(sent.length).toBe(0);
        expect(visitor.renewNow).not.toHaveBeenCalled();
      });

      it('VisitorUnavailable on the 401 renew → 503-shaped error, no second request', async () => {
        responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
        visitor.renewNow.and.returnValue(Promise.reject(new VisitorUnavailable()));
        const err = await run(get(API + PROJECT + '/requests/me')).then(() => null, e => e);
        expect(err.status).toBe(503);
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(sent.length).toBe(1);
      });

      it('session ended on the 401 renew → the original 401 goes to the caller', async () => {
        responses.push(() => throwError(() => http401(API + PROJECT + '/requests/me')));
        visitor.renewNow.and.returnValue(Promise.reject(new VisitorSessionEnded()));
        await expectAsync(run(get(API + PROJECT + '/requests/me'))).toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
        expect(sent.length).toBe(1);
      });

      it('no visitor session yet: apiUrl request sent without our token, never starts or renews a session', async () => {
        visitor.setBearer(null);
        responses.push(() => throwError(() => http401(API + PROJECT + '/widgets')));
        await expectAsync(run(get(API + PROJECT + '/widgets', { Authorization: BEARER_1 })))
          .toBeRejectedWith(jasmine.objectContaining({ status: 401 }));
        expect(sent.length).toBe(1);
        expect(sent[0].headers.has('Authorization')).toBeFalse();
        expect(visitor.token).not.toHaveBeenCalled();
        expect(visitor.renewNow).not.toHaveBeenCalled();
      });

      it('token() says the session ended → request sent without our token, no retry', async () => {
        visitor.token.and.returnValue(Promise.reject(new VisitorSessionEnded()));
        await run(get(API + PROJECT + '/requests/me', { Authorization: BEARER_1 }));
        expect(sent.length).toBe(1);
        expect(sent[0].headers.has('Authorization')).toBeFalse();
      });
    });
  });
});

/** Fake storage for the integrated spec (real VisitorSessionService + HttpClient + interceptor). */
class FakeStorage extends AppStorageService {
  data: { [k: string]: any } = {};
  initialize(): void {}
  getItem(key: string) { return key in this.data ? this.data[key] : null; }
  setItem(key: string, value: any): void { this.data[key] = value; }
  getItemWithoutProjectID(): any { return null; }
  setItemWithoutProjectID(): void {}
  removeItem(key: string): void { delete this.data[key]; }
  clear(): void { this.data = {}; }
}

describe('visitorAuthInterceptor with the real visitor session', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let session: VisitorSessionService;

  function ok(n: number) {
    return { success: true, visitorId: 'v-1', token: 'Bearer jwt-' + n, expiresIn: 900, visitorCredential: 'cred-' + n };
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(T0);
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([visitorAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { getConfig: () => ({ apiUrl: API, authMode: 'keycloak' }) } },
        { provide: AppStorageService, useValue: new FakeStorage() },
        { provide: Globals, useValue: { persistence: 'local' } },
        { provide: TiledeskAuthService, useValue: { isVisitorSession: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    session = TestBed.inject(VisitorSessionService);
  });

  afterEach(() => {
    session.end();
    jasmine.clock().uninstall();
  });

  async function startSession() {
    const p = session.start(PROJECT);
    await flush();
    const issue = http.expectOne(API + 'auth/visitor');
    expect(issue.request.headers.has('Authorization')).toBeFalse();
    issue.flush(ok(1));
    await p;
  }

  it('expired token renews before the request (one request, no 401)', async () => {
    await startSession();
    // laptop sleep: the renew timer did not fire, the token is now within 60 s of expiry
    jasmine.clock().mockDate(new Date(T0.getTime() + 870 * 1000));
    const p = firstValueFrom(client.get(API + PROJECT + '/requests/me'));
    await flush();
    const renew = http.expectOne(API + 'auth/visitor/renew');
    expect(renew.request.body).toEqual({ visitorCredential: 'cred-1' });
    renew.flush(ok(2));
    await flush();
    const call = http.expectOne(API + PROJECT + '/requests/me');
    expect(call.request.headers.get('Authorization')).toBe('Bearer jwt-2');
    call.flush({ requests: [] });
    await p;
    http.verify();
  });

  it('renew refused (404) does not become a renew per request', async () => {
    await startSession();
    jasmine.clock().mockDate(new Date(T0.getTime() + 870 * 1000));
    const p1 = firstValueFrom(client.get(API + PROJECT + '/a'));
    await flush();
    http.expectOne(API + 'auth/visitor/renew').flush({ success: false, msg: 'x' }, { status: 404, statusText: 'Not Found' });
    await flush();
    const a = http.expectOne(API + PROJECT + '/a');
    expect(a.request.headers.get('Authorization')).toBe('Bearer jwt-1');
    a.flush({});
    await p1;

    const p2 = firstValueFrom(client.get(API + PROJECT + '/b'));
    await flush();
    http.expectNone(API + 'auth/visitor/renew');
    http.expectOne(API + PROJECT + '/b').flush({});
    await p2;

    // past expiry: 503-shaped error, still no renew
    jasmine.clock().mockDate(new Date(T0.getTime() + 901 * 1000));
    const err = await firstValueFrom(client.get(API + PROJECT + '/c')).then(() => null, e => e);
    await flush();
    expect(err && err.status).toBe(503);
    http.expectNone(API + 'auth/visitor/renew');
    http.expectNone(API + PROJECT + '/c');
    http.verify();
  });
});
