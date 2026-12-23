import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { TiledeskAuthService } from './tiledesk-auth.service';
import { VisitorSessionEnded, VisitorSessionService } from './visitor-session.service';

const API = 'http://api.test/api/';
const PROJECT = 'proj1';

/** Fake values only. */
const LEGACY_GUEST = 'JWT legacy-guest-token';
const CUSTOMER_JWT = 'customer-jwt-1';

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

function session(visitorId: string, n: number, kind: 'anonymous' | 'customer' = 'anonymous') {
  return { visitorId, projectId: PROJECT, bearer: 'Bearer jwt-' + n, expiresAt: Date.now() + 900000, kind };
}

function fakeVisitor() {
  const listeners: Array<(b: string | null) => void> = [];
  let current: any = null;
  const v = jasmine.createSpyObj('VisitorSessionService',
    ['start', 'exchange', 'token', 'tokenSync', 'onToken', 'renewNow', 'end', 'current']);
  v.onToken.and.callFake((cb: any) => { listeners.push(cb); return () => { }; });
  v.tokenSync.and.callFake(() => current ? current.bearer : null);
  v.current.and.callFake(() => current ? { ...current } : null);
  v.end.and.callFake(() => { current = null; listeners.forEach(cb => cb(null)); });
  v.emit = (s: any) => { current = s; listeners.forEach(cb => cb(s ? s.bearer : null)); };
  v.resolveWith = (method: 'start' | 'exchange', s: any) => {
    v[method].and.callFake(async () => { v.emit(s); return { ...s }; });
  };
  return v;
}

describe('TiledeskAuthService on visitor tokens', () => {
  let service: TiledeskAuthService;
  let http: HttpTestingController;
  let storage: FakeStorage;
  let visitor: any;
  let logger: jasmine.SpyObj<any>;

  function loggedText(): string {
    return ['debug', 'log', 'warn', 'info', 'error']
      .map(m => logger[m].calls.allArgs().map((args: any[]) => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a && a.message); } catch (e) { return String(a); }
      }).join(' ')).join('\n'))
      .join('\n');
  }

  beforeEach(() => {
    storage = new FakeStorage();
    visitor = fakeVisitor();
    logger = jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']);
    LoggerInstance.setInstance(logger);
    TestBed.configureTestingModule({
      providers: [
        TiledeskAuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppStorageService, useValue: storage },
        { provide: VisitorSessionService, useValue: visitor },
      ],
    });
    service = TestBed.inject(TiledeskAuthService);
    service['logger'] = logger;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  describe('keycloak mode', () => {
    beforeEach(() => service.initialize(API, 'keycloak', PROJECT));

    it('signInAnonymously → VisitorSessionService.start, never auth/signinAnonymously; UserModel id = visitorId', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      const token = await service.signInAnonymously(PROJECT);
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      http.expectNone(API + 'auth/signinAnonymously');
      expect(token).toBe('Bearer jwt-1');
      expect(service.getCurrentUser().uid).toBe('v-1');
      expect(service.getTiledeskToken()).toBe('Bearer jwt-1');
      // tiledeskToken and currentUser are neither written nor read
      expect(storage.data).toEqual({});
    });

    it('signInWithCustomToken → exchange; the JWT is not written to storage', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      const user = await service.signInWithCustomToken(CUSTOMER_JWT);
      expect(visitor.exchange).toHaveBeenCalledOnceWith(PROJECT, CUSTOMER_JWT);
      http.expectNone(API + 'auth/signinWithCustomToken');
      expect(user.uid).toBe('c-aaa');
      expect(JSON.stringify(storage.data)).not.toContain(CUSTOMER_JWT);
    });

    it('custom JWT refused → rejects, signed out, error logged without the JWT', async () => {
      visitor.exchange.and.returnValue(Promise.reject(new VisitorSessionEnded('customer token refused')));
      await expectAsync(service.signInWithCustomToken(CUSTOMER_JWT)).toBeRejected();
      expect(visitor.start).not.toHaveBeenCalled();
      expect(service.getCurrentUser()).toBeNull();
      expect(service.getTiledeskToken()).toBeNull();
      expect(loggedText()).not.toContain(CUSTOMER_JWT);
    });

    it('getTiledeskToken() follows every new visitor token (memory only)', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      await service.signInAnonymously(PROJECT);
      const seen: Array<string | null> = [];
      service.onTokenChange(b => seen.push(b));
      visitor.emit(session('v-1', 2));
      expect(service.getTiledeskToken()).toBe('Bearer jwt-2');
      expect(seen).toEqual(['Bearer jwt-2']);
      expect(storage.data).toEqual({});
    });

    it('logOut() → VisitorSessionService.end(); legacy keys untouched', async () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      storage.data['currentUser'] = '{}';
      storage.data['recipientId'] = 'support-group-x';
      visitor.resolveWith('start', session('v-1', 1));
      await service.signInAnonymously(PROJECT);
      service.logOut();
      expect(visitor.end).toHaveBeenCalled();
      expect(storage.data['tiledeskToken']).toBe(LEGACY_GUEST);
      expect(storage.data['currentUser']).toBe('{}');
      expect(storage.data['recipientId']).toBeUndefined();
      expect(service.getCurrentUser()).toBeNull();
      expect(service.getTiledeskToken()).toBeNull();
    });

    it('storedLegacyToken() never reads the stored legacy tiledeskToken', () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      const spy = spyOn(storage, 'getItem').and.callThrough();
      expect(service.storedLegacyToken()).toBeNull();
      expect(spy).not.toHaveBeenCalledWith('tiledeskToken');
    });

    it('renewVisitorSession(): same visitor → identityChanged false; new visitor → user replaced', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      await service.signInAnonymously(PROJECT);
      visitor.renewNow.and.callFake(async () => { visitor.emit(session('v-1', 2)); return 'Bearer jwt-2'; });
      expect(await service.renewVisitorSession()).toEqual({ bearer: 'Bearer jwt-2', identityChanged: false });
      visitor.renewNow.and.callFake(async () => { visitor.emit(session('v-9', 3)); return 'Bearer jwt-3'; });
      expect(await service.renewVisitorSession()).toEqual({ bearer: 'Bearer jwt-3', identityChanged: true });
      expect(service.getCurrentUser().uid).toBe('v-9');
    });

    it('onIdentityChange fires only when the visitorId changes outside an explicit sign-in', async () => {
      const changes: string[] = [];
      service.onIdentityChange(b => changes.push(b));
      visitor.resolveWith('start', session('v-1', 1));
      await service.signInAnonymously(PROJECT);
      visitor.emit(session('v-1', 2));          // normal renew
      visitor.emit(null);                        // session ended
      expect(changes).toEqual([]);
      visitor.emit(session('v-2', 3));          // background 401 → new visitor (user still v-1)
      expect(changes).toEqual(['Bearer jwt-3']);
      expect(service.getCurrentUser().uid).toBe('v-2');
      visitor.resolveWith('exchange', session('c-aaa', 4, 'customer'));
      await service.signInWithCustomToken(CUSTOMER_JWT);   // explicit: not reported
      expect(changes).toEqual(['Bearer jwt-3']);
      service.logOut();
      visitor.emit(session('v-5', 5));          // no user signed in: nothing to switch
      expect(changes).toEqual(['Bearer jwt-3']);
    });

    it('freshToken() asks the session (renews first near expiry)', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      await service.signInAnonymously(PROJECT);
      visitor.token.and.returnValue(Promise.resolve('Bearer jwt-5'));
      expect(await service.freshToken()).toBe('Bearer jwt-5');
    });
  });

  describe('dual mode', () => {
    beforeEach(() => service.initialize(API, 'dual', PROJECT));

    it('storedLegacyToken(): stored legacy guest token → null, and the token is removed from storage (Part B)', () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      expect(service.storedLegacyToken()).toBeNull();
      expect(storage.data['tiledeskToken']).toBeUndefined();
    });

    it('storedLegacyToken(): a visitor credential exists → null; the stored legacy token is removed too', () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      storage.data['visitorCredential'] = 'cred-1';
      expect(service.storedLegacyToken()).toBeNull();
      expect(storage.data['tiledeskToken']).toBeUndefined();
      expect(storage.data['visitorCredential']).toBe('cred-1');
    });

    it('signInAnonymously → visitor().start, never auth/signinAnonymously (retired in dual)', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      expect(await service.signInAnonymously(PROJECT)).toBe('Bearer jwt-1');
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      http.expectNone(API + 'auth/signinAnonymously');
      expect(service.isVisitorSession()).toBeTrue();
    });

    it('signInWithLegacyToken → today\'s auth/signinWithCustomToken; the session stays legacy', async () => {
      const p = service.signInWithLegacyToken(LEGACY_GUEST);
      const req = http.expectOne(API + 'auth/signinWithCustomToken');
      expect(req.request.headers.get('Authorization')).toBe(LEGACY_GUEST);
      req.flush({ success: true, token: LEGACY_GUEST, user: { _id: 'guest-1' } });
      const user = await p;
      expect(user.uid).toBe('guest-1');
      expect(service.getTiledeskToken()).toBe(LEGACY_GUEST);
      expect(visitor.exchange).not.toHaveBeenCalled();
      // logOut of a legacy session is today's logOut
      service.logOut();
      expect(storage.data['tiledeskToken']).toBeUndefined();
      expect(visitor.end).not.toHaveBeenCalled();
    });

    it('signInWithCustomToken (customer JWT) → exchange', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await service.signInWithCustomToken(CUSTOMER_JWT);
      expect(visitor.exchange).toHaveBeenCalledOnceWith(PROJECT, CUSTOMER_JWT);
    });
  });

  describe('legacy mode: today\'s endpoints and headers, no visitor session', () => {
    beforeEach(() => service.initialize(API));

    it('storedLegacyToken() → null and the stored guest token stays (legacy reads it through its own path)', () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      expect(service.storedLegacyToken()).toBeNull();
      expect(storage.data['tiledeskToken']).toBe(LEGACY_GUEST);
    });

    it('signInAnonymously → POST auth/signinAnonymously {id_project}, no Authorization; token stored', async () => {
      const p = service.signInAnonymously(PROJECT);
      const req = http.expectOne(API + 'auth/signinAnonymously');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ id_project: PROJECT });
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush({ success: true, token: LEGACY_GUEST, user: { _id: 'guest-1', firstname: 'Guest' } });
      expect(await p).toBe(LEGACY_GUEST);
      expect(storage.data['tiledeskToken']).toBe(LEGACY_GUEST);
      expect(JSON.parse(storage.data['currentUser']).uid).toBe('guest-1');
      expect(visitor.start).not.toHaveBeenCalled();
      expect(visitor.onToken).not.toHaveBeenCalled();
    });

    it('signInAnonymously with success:false rejects (it used to never settle)', async () => {
      const p = service.signInAnonymously(PROJECT);
      http.expectOne(API + 'auth/signinAnonymously').flush({ success: false, msg: 'nope' });
      await expectAsync(p).toBeRejected();
    });

    it('signInWithCustomToken → POST auth/signinWithCustomToken, Authorization = the token as given', async () => {
      const p = service.signInWithCustomToken(LEGACY_GUEST);
      const req = http.expectOne(API + 'auth/signinWithCustomToken');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      expect(req.request.headers.get('Authorization')).toBe(LEGACY_GUEST);
      expect(req.request.headers.get('Content-type')).toBe('application/json');
      req.flush({ success: true, token: LEGACY_GUEST, user: { _id: 'guest-1' } });
      expect((await p).uid).toBe('guest-1');
      expect(visitor.exchange).not.toHaveBeenCalled();
    });

    it('logOut removes tiledeskToken and currentUser as today; the visitor session is not touched', () => {
      storage.data['tiledeskToken'] = LEGACY_GUEST;
      storage.data['currentUser'] = '{}';
      service.logOut();
      expect(storage.data['tiledeskToken']).toBeUndefined();
      expect(storage.data['currentUser']).toBeUndefined();
      expect(visitor.end).not.toHaveBeenCalled();
    });

    it('getTiledeskToken() is the in-memory legacy token; freshToken() resolves it without the visitor session', async () => {
      service.setTiledeskToken(LEGACY_GUEST);
      expect(service.getTiledeskToken()).toBe(LEGACY_GUEST);
      expect(await service.freshToken()).toBe(LEGACY_GUEST);
      expect(visitor.token).not.toHaveBeenCalled();
      expect(visitor.tokenSync).not.toHaveBeenCalled();
    });
  });
});
