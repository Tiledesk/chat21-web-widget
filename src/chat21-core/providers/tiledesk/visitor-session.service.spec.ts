import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { SKIP_VISITOR_AUTH } from './visitor-auth.context';
import {
  VisitorSessionEnded,
  VisitorSessionService,
  VisitorUnavailable,
  VISITOR_409_REREAD_MS,
} from './visitor-session.service';

const API = 'http://api.test/api/';
const ISSUE = API + 'auth/visitor';
const RENEW = API + 'auth/visitor/renew';
const EXCHANGE = API + 'auth/visitor/exchange';
const T0 = new Date(2026, 0, 1, 12, 0, 0);

/** Fake values only: they let the specs check that nothing secret reaches storage or logs. */
function ok(n: number, extra: any = {}) {
  return {
    success: true,
    visitorId: 'v-' + n,
    token: 'Bearer jwt-' + n,
    expiresIn: 900,
    visitorCredential: 'cred-' + n,
    ...extra,
  };
}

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

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

function fail(req: any, status: number) {
  req.flush({ success: false, msg: 'refused' }, { status, statusText: 'E' + status });
}

describe('VisitorSessionService', () => {
  let service: VisitorSessionService;
  let http: HttpTestingController;
  let storage: FakeStorage;
  let globals: { persistence: string };
  let logger: jasmine.SpyObj<any>;

  async function expectReq(url: string) {
    await flush();
    return http.expectOne(url);
  }

  async function startAnonymous(n = 1) {
    const p = service.start('proj1');
    (await expectReq(ISSUE)).flush(ok(n));
    return p;
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(T0);
    storage = new FakeStorage();
    globals = { persistence: 'local' };
    logger = jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']);
    LoggerInstance.setInstance(logger);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppStorageService, useValue: storage },
        { provide: Globals, useValue: globals },
        { provide: AppConfigService, useValue: { getConfig: () => ({ apiUrl: API }) } },
      ],
    });
    service = TestBed.inject(VisitorSessionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.end();
    jasmine.clock().uninstall();
  });

  it('no stored credential → POST auth/visitor {id_project}; credential stored before the token is used', async () => {
    const seenAtToken: any[] = [];
    service.onToken(bearer => seenAtToken.push({ bearer, cred: storage.data['visitorCredential'], id: storage.data['visitorId'] }));

    const p = service.start('proj1');
    const req = await expectReq(ISSUE);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ id_project: 'proj1' });
    expect(req.request.context.get(SKIP_VISITOR_AUTH)).toBeTrue();
    req.flush(ok(1));
    const session = await p;

    expect(storage.data['visitorCredential']).toBe('cred-1');
    expect(storage.data['visitorId']).toBe('v-1');
    expect(Object.keys(storage.data).sort()).toEqual(['visitorCredential', 'visitorId']);
    expect(JSON.stringify(storage.data)).not.toContain('jwt-1');
    expect(seenAtToken).toEqual([{ bearer: 'Bearer jwt-1', cred: 'cred-1', id: 'v-1' }]);
    expect(service.tokenSync()).toBe('Bearer jwt-1');
    expect(session).toEqual({
      visitorId: 'v-1', projectId: 'proj1', bearer: 'Bearer jwt-1',
      expiresAt: T0.getTime() + 900000, kind: 'anonymous',
    });
    http.verify();
  });

  it('stored credential → POST auth/visitor/renew {visitorCredential}; the new credential replaces it', async () => {
    storage.data['visitorCredential'] = 'cred-0';
    storage.data['visitorId'] = 'v-0';
    const p = service.start('proj1');
    const req = await expectReq(RENEW);
    expect(req.request.body).toEqual({ visitorCredential: 'cred-0' });
    expect(req.request.context.get(SKIP_VISITOR_AUTH)).toBeTrue();
    req.flush(ok(1, { visitorId: 'v-0', projectId: 'proj1' }));
    const session = await p;
    expect(storage.data['visitorCredential']).toBe('cred-1');
    expect(session.visitorId).toBe('v-0');
    expect(service.tokenSync()).toBe('Bearer jwt-1');
    http.verify();
  });

  it('renew timer fires at expiresIn − 60 s', async () => {
    await startAnonymous(1);
    jasmine.clock().tick(840000 - 1);
    await flush();
    http.expectNone(RENEW);
    jasmine.clock().tick(1);
    const req = await expectReq(RENEW);
    expect(req.request.body).toEqual({ visitorCredential: 'cred-1' });
    req.flush(ok(2));
    await flush();
    expect(service.tokenSync()).toBe('Bearer jwt-2');
    expect(storage.data['visitorCredential']).toBe('cred-2');
  });

  it('expired token (missed timer, laptop sleep) → token() renews before answering; renew is single-flight', async () => {
    await startAnonymous(1);
    jasmine.clock().mockDate(new Date(T0.getTime() + 870000)); // no timers fired
    const a = service.token();
    const b = service.renewNow();
    const req = await expectReq(RENEW);
    req.flush(ok(2));
    expect(await a).toBe('Bearer jwt-2');
    expect(await b).toBe('Bearer jwt-2');
    http.verify();
  });

  it('token() returns the current token without a request when it is far from expiry', async () => {
    await startAnonymous(1);
    expect(await service.token()).toBe('Bearer jwt-1');
    http.verify();
  });

  describe('waitForRetry()', () => {
    it('rejects at once when no retry is scheduled', async () => {
      await startAnonymous(1);
      await expectAsync(service.waitForRetry()).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      http.verify();
    });

    it('settles with the scheduled attempt, not with an expired current token', async () => {
      await startAnonymous(1);
      jasmine.clock().tick(840000);
      fail(await expectReq(RENEW), 503); // timer renew fails, backoff 2 s
      await flush();
      jasmine.clock().tick(60000 - 1000); // the old token has expired, the retry is still due
      fail(await expectReq(RENEW), 503);
      await flush();
      const waited = service.waitForRetry();
      const done = jasmine.createSpy('done');
      waited.then(done);
      await flush();
      expect(done).not.toHaveBeenCalled();
      jasmine.clock().tick(30000);
      (await expectReq(RENEW)).flush(ok(2));
      expect(await waited).toBe('Bearer jwt-2');
      http.verify();
    });
  });

  describe('two tabs: 409 re-reads storage', () => {
    it('retries once with the credential the other tab stored', async () => {
      await startAnonymous(1);
      const p = service.renewNow();
      const first = await expectReq(RENEW);
      expect(first.request.body).toEqual({ visitorCredential: 'cred-1' });
      storage.data['visitorCredential'] = 'cred-2'; // the other tab won the rotation
      fail(first, 409);
      const retry = await expectReq(RENEW);
      expect(retry.request.body).toEqual({ visitorCredential: 'cred-2' });
      retry.flush(ok(3));
      expect(await p).toBe('Bearer jwt-3');
      expect(storage.data['visitorCredential']).toBe('cred-3');
      http.expectNone(ISSUE);
      http.verify();
    });

    it('409 and storage still holds the credential just sent → wait, re-read, then renew with what the other tab stored', async () => {
      await startAnonymous(1);
      const p = service.renewNow();
      fail(await expectReq(RENEW), 409); // the other tab's answer has not been stored yet
      await flush();
      http.expectNone(RENEW); // no immediate replay of the same credential
      storage.data['visitorCredential'] = 'cred-2'; // the other tab stores its answer
      jasmine.clock().tick(VISITOR_409_REREAD_MS);
      const retry = await expectReq(RENEW);
      expect(retry.request.body).toEqual({ visitorCredential: 'cred-2' });
      retry.flush(ok(3));
      expect(await p).toBe('Bearer jwt-3');
      http.expectNone(ISSUE);
      http.verify();
    });

    it('409 and storage unchanged after the wait → backoff with the stored credential (README contract), no new visitor', async () => {
      await startAnonymous(1);
      const p = service.renewNow();
      fail(await expectReq(RENEW), 409);
      await flush();
      jasmine.clock().tick(VISITOR_409_REREAD_MS);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      http.expectNone(RENEW);
      http.expectNone(ISSUE);
      expect(service.isRetryScheduled()).toBeTrue();
      jasmine.clock().tick(2000);
      const again = await expectReq(RENEW);
      expect(again.request.body).toEqual({ visitorCredential: 'cred-1' });
      again.flush(ok(4));
      await flush();
      expect(service.tokenSync()).toBe('Bearer jwt-4');
      expect(service.isRetryScheduled()).toBeFalse();
      http.verify();
    });

    it('a second 409 is treated as a transient error (backoff), not a new visitor', async () => {
      await startAnonymous(1);
      const p = service.renewNow();
      const first = await expectReq(RENEW);
      storage.data['visitorCredential'] = 'cred-2';
      fail(first, 409);
      fail(await expectReq(RENEW), 409);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      http.expectNone(ISSUE);
      expect(service.tokenSync()).toBe('Bearer jwt-1');
      jasmine.clock().tick(2000);
      const again = await expectReq(RENEW);
      expect(again.request.body).toEqual({ visitorCredential: 'cred-2' });
      again.flush(ok(4));
      await flush();
      expect(service.tokenSync()).toBe('Bearer jwt-4');
      http.verify();
    });
  });

  it('401 on renew (anonymous) → new POST auth/visitor; old keys replaced; onToken fires with the new token', async () => {
    await startAnonymous(1);
    const seen: Array<string | null> = [];
    service.onToken(b => seen.push(b));
    const p = service.renewNow();
    fail(await expectReq(RENEW), 401);
    const issue = await expectReq(ISSUE);
    expect(issue.request.body).toEqual({ id_project: 'proj1' });
    issue.flush(ok(2));
    expect(await p).toBe('Bearer jwt-2');
    expect(storage.data['visitorCredential']).toBe('cred-2');
    expect(storage.data['visitorId']).toBe('v-2');
    expect(seen).toContain('Bearer jwt-2');
    http.verify();
  });

  describe('401 on renew (customer)', () => {
    async function exchangeCustomer() {
      const p = service.exchange('proj1', 'customer-jwt-a');
      const req = await expectReq(EXCHANGE);
      expect(req.request.body).toEqual({ token: 'customer-jwt-a', id_project: 'proj1' });
      expect(req.request.context.get(SKIP_VISITOR_AUTH)).toBeTrue();
      req.flush(ok(1));
      const session = await p;
      expect(session.kind).toBe('customer');
      return session;
    }

    it('JWT in memory → POST auth/visitor/exchange again', async () => {
      await exchangeCustomer();
      const p = service.renewNow();
      fail(await expectReq(RENEW), 401);
      const again = await expectReq(EXCHANGE);
      expect(again.request.body).toEqual({ token: 'customer-jwt-a', id_project: 'proj1' });
      again.flush(ok(2));
      expect(await p).toBe('Bearer jwt-2');
      expect(storage.data['visitorCredential']).toBe('cred-2');
      http.expectNone(ISSUE);
      http.verify();
    });

    it('without the JWT → VisitorSessionEnded, keys removed, onToken(null)', async () => {
      await exchangeCustomer();
      (service as any).customerJwt = null; // the JWT is no longer available
      const seen: Array<string | null> = [];
      service.onToken(b => seen.push(b));
      const p = service.renewNow();
      fail(await expectReq(RENEW), 401);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorSessionEnded));
      await p.catch(e => expect(e.code).toBe('visitor_session_ended'));
      expect(storage.data['visitorCredential']).toBeUndefined();
      expect(storage.data['visitorId']).toBeUndefined();
      expect(service.tokenSync()).toBeNull();
      expect(seen).toEqual([null]);
      http.verify();
    });

    it('re-exchange refused (customer JWT expired) → VisitorSessionEnded, keys removed', async () => {
      await exchangeCustomer();
      const p = service.renewNow();
      fail(await expectReq(RENEW), 401);
      fail(await expectReq(EXCHANGE), 401);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorSessionEnded));
      expect(storage.data['visitorCredential']).toBeUndefined();
      expect(service.tokenSync()).toBeNull();
      http.expectNone(ISSUE);
      http.verify();
    });
  });

  describe('session restored from storage: kind from visitorId (customer ids are c-…)', () => {
    it('restored c-… visitor → kind customer', async () => {
      storage.data['visitorCredential'] = 'cred-0';
      storage.data['visitorId'] = 'c-abc';
      const p = service.start('proj1');
      (await expectReq(RENEW)).flush(ok(1, { visitorId: 'c-abc', projectId: 'proj1' }));
      expect((await p).kind).toBe('customer');
    });

    it('restored c-… + 401 + no JWT in memory → VisitorSessionEnded, keys removed, no new anonymous visitor', async () => {
      storage.data['visitorCredential'] = 'cred-0';
      storage.data['visitorId'] = 'c-abc';
      const p = service.start('proj1');
      fail(await expectReq(RENEW), 401);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorSessionEnded));
      expect(storage.data['visitorCredential']).toBeUndefined();
      expect(storage.data['visitorId']).toBeUndefined();
      jasmine.clock().tick(60000);
      await flush();
      http.expectNone(ISSUE);
      http.verify();
    });

    it('restored c-… + 401 + JWT supplied via exchange() earlier in the page → exchange', async () => {
      const ex = service.exchange('proj1', 'customer-jwt-a');
      (await expectReq(EXCHANGE)).flush(ok(1, { visitorId: 'c-abc' }));
      await ex;
      const p = service.start('proj1');
      const renew = await expectReq(RENEW);
      expect(renew.request.body).toEqual({ visitorCredential: 'cred-1' });
      fail(renew, 401);
      const again = await expectReq(EXCHANGE);
      expect(again.request.body).toEqual({ token: 'customer-jwt-a', id_project: 'proj1' });
      again.flush(ok(2, { visitorId: 'c-abc' }));
      const session = await p;
      expect(session.kind).toBe('customer');
      expect(session.bearer).toBe('Bearer jwt-2');
      http.expectNone(ISSUE);
      http.verify();
    });

    it('restored uuid visitor + 401 → new anonymous visitor', async () => {
      storage.data['visitorCredential'] = 'cred-0';
      storage.data['visitorId'] = '0b6f3c1e-5d1c-4c1e-9a55-3f7d2b6f0a11';
      const p = service.start('proj1');
      fail(await expectReq(RENEW), 401);
      (await expectReq(ISSUE)).flush(ok(1));
      expect((await p).kind).toBe('anonymous');
      http.verify();
    });
  });

  it('after a 401, a failing POST auth/visitor backs off 2, 4 s; token() calls share the pending attempt', async () => {
    await startAnonymous(1);
    const p = service.renewNow();
    fail(await expectReq(RENEW), 401);
    fail(await expectReq(ISSUE), 503);
    await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorUnavailable));
    expect(service.tokenSync()).toBeNull();

    // two callers during the backoff: no request of their own
    const a = service.token();
    const b = service.token();
    await flush();
    http.expectNone(ISSUE);
    http.expectNone(RENEW);
    jasmine.clock().tick(2000 - 1);
    await flush();
    http.expectNone(ISSUE);
    jasmine.clock().tick(1);
    (await expectReq(ISSUE)).error(new ProgressEvent('error'));
    await expectAsync(a).toBeRejectedWith(jasmine.any(VisitorUnavailable));
    await expectAsync(b).toBeRejectedWith(jasmine.any(VisitorUnavailable));

    const c = service.token();
    const d = service.token();
    jasmine.clock().tick(4000 - 1);
    await flush();
    http.expectNone(ISSUE);
    jasmine.clock().tick(1);
    const issue = await expectReq(ISSUE);
    expect(issue.request.body).toEqual({ id_project: 'proj1' });
    issue.flush(ok(2));
    expect(await c).toBe('Bearer jwt-2');
    expect(await d).toBe('Bearer jwt-2');
    expect(storage.data['visitorCredential']).toBe('cred-2');
    http.verify();
  });

  it('end() during a post-401 backoff rejects the waiting token() callers with VisitorSessionEnded', async () => {
    await startAnonymous(1);
    const p = service.renewNow();
    fail(await expectReq(RENEW), 401);
    fail(await expectReq(ISSUE), 429);
    await expectAsync(p).toBeRejected();
    const waiting = service.token();
    service.end();
    await expectAsync(waiting).toBeRejectedWith(jasmine.any(VisitorSessionEnded));
    jasmine.clock().tick(60000);
    await flush();
    http.verify();
  });

  describe('exchange() drops the previous visitor first', () => {
    async function customerA() {
      const ex = service.exchange('proj1', 'customer-jwt-a');
      (await expectReq(EXCHANGE)).flush(ok(1, { visitorId: 'c-aaa' }));
      await ex;
    }

    it('a transient exchange failure for customer B never continues as customer A', async () => {
      await customerA();
      const seen: Array<string | null> = [];
      service.onToken(b => seen.push(b));
      const ex = service.exchange('proj1', 'customer-jwt-b');
      expect(storage.data['visitorCredential']).toBeUndefined();
      expect(storage.data['visitorId']).toBeUndefined();
      fail(await expectReq(EXCHANGE), 503);
      await expectAsync(ex).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      expect(service.tokenSync()).toBeNull();
      expect(seen).toEqual([null]);

      // the next token() exchanges B's JWT again, never renews A's credential
      const t = service.token();
      const again = await expectReq(EXCHANGE);
      expect(again.request.body).toEqual({ token: 'customer-jwt-b', id_project: 'proj1' });
      http.expectNone(RENEW);
      again.flush(ok(2, { visitorId: 'c-bbb' }));
      expect(await t).toBe('Bearer jwt-2');
      expect(storage.data['visitorId']).toBe('c-bbb');
      http.verify();
    });

    it('a transient exchange failure over a restored c-… credential does not renew it', async () => {
      storage.data['visitorCredential'] = 'cred-0';
      storage.data['visitorId'] = 'c-aaa';
      const ex = service.exchange('proj1', 'customer-jwt-b');
      fail(await expectReq(EXCHANGE), 429);
      await expectAsync(ex).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      expect(storage.data).toEqual({});
      const t = service.token();
      const again = await expectReq(EXCHANGE);
      expect(again.request.body).toEqual({ token: 'customer-jwt-b', id_project: 'proj1' });
      http.expectNone(RENEW);
      again.flush(ok(2, { visitorId: 'c-bbb' }));
      expect(await t).toBe('Bearer jwt-2');
      http.verify();
    });

    it('R7: start() with a customer JWT in memory and no credential re-exchanges, never issues an anonymous visitor', async () => {
      const ex = service.exchange('proj1', 'customer-jwt-b');
      fail(await expectReq(EXCHANGE), 503);
      await expectAsync(ex).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      expect(storage.data).toEqual({});

      const s = service.start('proj1');
      const again = await expectReq(EXCHANGE);
      expect(again.request.body).toEqual({ token: 'customer-jwt-b', id_project: 'proj1' });
      http.expectNone(ISSUE);
      again.flush(ok(2, { visitorId: 'c-bbb' }));
      const session = await s;
      expect(session.kind).toBe('customer');
      expect(session.visitorId).toBe('c-bbb');
      http.verify();
    });

    it('while the exchange is in flight, token() waits for it instead of returning the previous token', async () => {
      await customerA();
      const ex = service.exchange('proj1', 'customer-jwt-b');
      expect(service.tokenSync()).toBeNull();
      const t = service.token();
      const req = await expectReq(EXCHANGE);
      req.flush(ok(2, { visitorId: 'c-bbb' }));
      expect(await t).toBe('Bearer jwt-2');
      expect((await ex).visitorId).toBe('c-bbb');
      http.verify();
    });
  });

  it('network error keeps credential and retries at 2, 4, 8, 16, 30, 30 s; token kept until expiry, then VisitorUnavailable', async () => {
    await startAnonymous(1);
    jasmine.clock().tick(840000);
    const first = await expectReq(RENEW);
    first.error(new ProgressEvent('error'));
    await flush();

    const failures = [503, 429, 0, 503, 0, 0];
    const delays = [2, 4, 8, 16, 30, 30];
    for (let i = 0; i < delays.length; i++) {
      jasmine.clock().tick(delays[i] * 1000 - 1);
      await flush();
      http.expectNone(RENEW);
      http.expectNone(ISSUE);
      jasmine.clock().tick(1);
      const req = await expectReq(RENEW);
      expect(req.request.body).toEqual({ visitorCredential: 'cred-1' });
      if (failures[i] === 0) {
        req.error(new ProgressEvent('error'));
      } else {
        fail(req, failures[i]);
      }
      await flush();
      expect(storage.data['visitorCredential']).toBe('cred-1');
      if (i === 3) {
        // t = 870 s: still before expiry (900 s) → the current token, no extra request
        expect(await service.token()).toBe('Bearer jwt-1');
        http.expectNone(RENEW);
      }
    }
    // t = 930 s: the token expired while the server stayed unavailable
    await expectAsync(service.token()).toBeRejectedWith(jasmine.any(VisitorUnavailable));
    await service.token().catch(e => expect(e.code).toBe('visitor_unavailable'));
    http.expectNone(ISSUE);
    http.verify();
  });

  describe('server in legacy (404 on the visitor routes)', () => {
    it('404 on auth/visitor → VisitorUnavailable, no fallback to legacy routes', async () => {
      const p = service.start('proj1');
      fail(await expectReq(ISSUE), 404);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      jasmine.clock().tick(60000);
      await flush();
      http.verify();
      expect(storage.data).toEqual({});
    });

    it('404 on auth/visitor/renew → VisitorUnavailable, no retry loop', async () => {
      storage.data['visitorCredential'] = 'cred-0';
      const p = service.start('proj1');
      fail(await expectReq(RENEW), 404);
      await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorUnavailable));
      jasmine.clock().tick(60000);
      await flush();
      http.verify();
    });
  });

  it('persistence none keeps credential in memory: nothing written to storage, renew still works', async () => {
    globals.persistence = 'none';
    const setSpy = spyOn(storage, 'setItem').and.callThrough();
    await startAnonymous(1);
    const p = service.renewNow();
    const req = await expectReq(RENEW);
    expect(req.request.body).toEqual({ visitorCredential: 'cred-1' });
    req.flush(ok(2));
    expect(await p).toBe('Bearer jwt-2');
    expect(setSpy).not.toHaveBeenCalled();
    expect(storage.data).toEqual({});
    http.verify();
  });

  describe('storage setItem throws (quota exceeded, …) (T1 M4)', () => {
    for (const which of ['visitorCredential', 'visitorId']) {
      it('writing ' + which + ' throws → the rotated credential is kept in memory, no raw DOMException, the next renew uses it', async () => {
        storage.data['visitorCredential'] = 'cred-0';
        storage.data['visitorId'] = 'v-1';
        const realSet = storage.setItem.bind(storage);
        spyOn(storage, 'setItem').and.callFake((key: string, value: any) => {
          if (key === which) {
            throw new DOMException('quota', 'QuotaExceededError');
          }
          realSet(key, value);
        });
        const p = service.start('proj1');
        (await expectReq(RENEW)).flush(ok(1));
        const s1 = await p;
        expect(s1.bearer).toBe('Bearer jwt-1');
        // I-2: no stale credential is left in storage for a later page load to present
        expect(storage.data['visitorCredential']).toBeUndefined();
        expect(storage.data['visitorId']).toBeUndefined();
        const r = service.renewNow();
        const req = await expectReq(RENEW);
        expect(req.request.body).toEqual({ visitorCredential: 'cred-1' });
        req.flush(ok(2));
        expect(await r).toBe('Bearer jwt-2');
        expect(JSON.stringify(logger.warn.calls.allArgs())).not.toMatch(/cred-|jwt-/);
        http.verify();
      });
    }
  });

  it('I-2: read-back finds a credential another tab wrote meanwhile → memory for this page, the other tab\'s credential is left alone', async () => {
    storage.data['visitorCredential'] = 'cred-0';
    storage.data['visitorId'] = 'v-1';
    const realSet = storage.setItem.bind(storage);
    spyOn(storage, 'setItem').and.callFake((key: string, value: any) => {
      realSet(key, value);
      if (key === 'visitorCredential') {
        // another tab rotates right after this page's write: its visitorId, then its credential
        storage.data['visitorId'] = 'v-other-tab';
        storage.data['visitorCredential'] = 'cred-other-tab';
      }
    });
    const p = service.start('proj1');
    (await expectReq(RENEW)).flush(ok(1));
    expect((await p).bearer).toBe('Bearer jwt-1');
    expect(storage.data['visitorCredential']).toBe('cred-other-tab');
    expect(storage.data['visitorId']).toBe('v-other-tab');
    const r = service.renewNow();
    const req = await expectReq(RENEW);
    expect(req.request.body).toEqual({ visitorCredential: 'cred-1' });
    req.flush(ok(2));
    expect(await r).toBe('Bearer jwt-2');
    http.verify();
  });

  it('I-2: storage keeps nothing (read-back null) and removeItem throws → no raw error, memory credential used', async () => {
    storage.data['visitorCredential'] = 'cred-0';
    spyOn(storage, 'setItem').and.stub();
    spyOn(storage, 'removeItem').and.throwError('blocked');
    const p = service.start('proj1');
    (await expectReq(RENEW)).flush(ok(1));
    expect((await p).bearer).toBe('Bearer jwt-1');
    expect(storage.removeItem).toHaveBeenCalled();
    http.verify();
  });

  it('site storage cleared by the customer → the next renew starts a new anonymous visitor', async () => {
    await startAnonymous(1);
    storage.clear();
    const p = service.renewNow();
    const issue = await expectReq(ISSUE);
    issue.flush(ok(2));
    expect(await p).toBe('Bearer jwt-2');
    expect(storage.data['visitorCredential']).toBe('cred-2');
    http.verify();
  });

  it('end() removes visitorCredential and visitorId and stops the timer', async () => {
    await startAnonymous(1);
    storage.data['other'] = 'kept';
    service.end();
    expect(storage.data).toEqual({ other: 'kept' });
    expect(service.tokenSync()).toBeNull();
    jasmine.clock().tick(1000000);
    await flush();
    http.verify();
  });

  it('end() during a renew ignores the late response', async () => {
    await startAnonymous(1);
    const p = service.renewNow();
    const req = await expectReq(RENEW);
    service.end();
    req.flush(ok(2));
    await expectAsync(p).toBeRejectedWith(jasmine.any(VisitorSessionEnded));
    expect(storage.data).toEqual({});
    expect(service.tokenSync()).toBeNull();
  });

  it('current() returns a copy of the live session, null when there is none', async () => {
    expect(service.current()).toBeNull();
    await startAnonymous(1);
    const c = service.current() as any;
    expect(c.visitorId).toBe('v-1');
    expect(c.kind).toBe('anonymous');
    c.visitorId = 'changed';
    expect((service.current() as any).visitorId).toBe('v-1');
    service.end();
    expect(service.current()).toBeNull();
  });

  it('onToken returns an unsubscribe function', async () => {
    const cb = jasmine.createSpy('cb');
    const off = service.onToken(cb);
    off();
    await startAnonymous(1);
    expect(cb).not.toHaveBeenCalled();
  });

  it('never logs tokens, credentials or customer JWTs', async () => {
    await startAnonymous(1);
    // 409 → retry → 401 → new visitor
    let p: Promise<any> = service.renewNow();
    const first = await expectReq(RENEW);
    storage.data['visitorCredential'] = 'cred-x'; // another tab rotated it
    fail(first, 409);
    fail(await expectReq(RENEW), 401);
    (await expectReq(ISSUE)).flush(ok(2));
    await p;
    // network error
    p = service.renewNow().catch(() => null);
    (await expectReq(RENEW)).error(new ProgressEvent('error'));
    await p;
    jasmine.clock().tick(2000);
    (await expectReq(RENEW)).flush(ok(3));
    await flush();
    // exchange, then 401 on re-exchange
    p = service.exchange('proj1', 'customer-jwt-z');
    (await expectReq(EXCHANGE)).flush(ok(4));
    await p;
    p = service.renewNow().catch(() => null);
    fail(await expectReq(RENEW), 401);
    fail(await expectReq(EXCHANGE), 401);
    await p;

    const logged = ['debug', 'log', 'warn', 'info', 'error']
      .map(m => logger[m].calls.allArgs().map((args: any[]) => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a && a.message); } catch (e) { return String(a); }
      }).join(' ')).join('\n'))
      .join('\n');
    expect(logged).not.toMatch(/jwt-|cred-|customer-jwt|Bearer/);
    http.verify();
  });

  describe('renew refused (400 / 403 / 404): token() does not renew per call (M3)', () => {
    [400, 403, 404].forEach(status => {
      it(status + ': current token until expiry, then VisitorUnavailable, with no further renew', async () => {
        await startAnonymous(1);
        jasmine.clock().mockDate(new Date(T0.getTime() + 870000));
        const a = service.token();
        fail(await expectReq(RENEW), status);
        expect(await a).toBe('Bearer jwt-1');
        expect(await service.token()).toBe('Bearer jwt-1');
        expect(await service.token()).toBe('Bearer jwt-1');
        await flush();
        http.expectNone(RENEW);
        jasmine.clock().mockDate(new Date(T0.getTime() + 901000));
        await expectAsync(service.token()).toBeRejectedWith(jasmine.any(VisitorUnavailable));
        await flush();
        http.verify();
      });
    });

    it('an explicit renewNow() still tries, and a successful renew clears the refusal', async () => {
      await startAnonymous(1);
      jasmine.clock().mockDate(new Date(T0.getTime() + 870000));
      const a = service.token();
      fail(await expectReq(RENEW), 404);
      await a;
      const b = service.renewNow();
      (await expectReq(RENEW)).flush(ok(2));
      expect(await b).toBe('Bearer jwt-2');
      jasmine.clock().mockDate(new Date(T0.getTime() + 870000 + 870000));
      const c = service.token();
      (await expectReq(RENEW)).flush(ok(3));
      expect(await c).toBe('Bearer jwt-3');
      http.verify();
    });
  });

  it('isOwnToken: current and previous bearers (with or without a scheme), never a foreign token', async () => {
    expect(service.isOwnToken('Bearer jwt-1')).toBeFalse();
    await startAnonymous(1);
    expect(service.isOwnToken('Bearer jwt-1')).toBeTrue();
    expect(service.isOwnToken('JWT jwt-1')).toBeTrue();
    expect(service.isOwnToken('jwt-1')).toBeTrue();
    const p = service.renewNow();
    (await expectReq(RENEW)).flush(ok(2));
    await p;
    expect(service.isOwnToken('Bearer jwt-1')).toBeTrue();
    expect(service.isOwnToken('Bearer jwt-2')).toBeTrue();
    service.end();
    expect(service.isOwnToken('Bearer jwt-2')).toBeTrue();
    expect(service.isOwnToken('Bearer someone-else')).toBeFalse();
    expect(service.isOwnToken('')).toBeFalse();
    expect(service.isOwnToken(null as any)).toBeFalse();
  });
});
