import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { TiledeskAuthService } from './tiledesk-auth.service';
import { VISITOR_409_REREAD_MS, VisitorSessionService } from './visitor-session.service';

/**
 * Final review A-I1: a transient failure of the first renew of a page (409 → 409, 429 / 503 / network)
 * must not leave the widget signed out. The anonymous sign-in waits for the session's scheduled retry
 * and then completes, exactly once; a session ended in between does not complete.
 * Real TiledeskAuthService + VisitorSessionService, fake values only.
 */
const API = 'http://api.test/api/';
const RENEW = API + 'auth/visitor/renew';
const ISSUE = API + 'auth/visitor';
const PROJECT = 'proj1';
const T0 = new Date(2026, 0, 1, 12, 0, 0);

function ok(n: number) {
  return { success: true, visitorId: 'v-1', token: 'Bearer jwt-' + n, expiresIn: 900, visitorCredential: 'cred-' + n };
}

function fail(req: any, status: number) {
  req.flush({ success: false, msg: 'refused' }, { status, statusText: 'E' + status });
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
  for (let i = 0; i < 30; i++) {
    await Promise.resolve();
  }
}

describe('Visitor sign-in after a transient failure of the first renew (A-I1)', () => {
  let auth: TiledeskAuthService;
  let visitor: VisitorSessionService;
  let http: HttpTestingController;
  let storage: FakeStorage;

  async function expectReq(url: string) {
    await flush();
    return http.expectOne(url);
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(T0);
    LoggerInstance.setInstance(jasmine.createSpyObj('logger',
      ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']));
    storage = new FakeStorage();
    storage.data['visitorCredential'] = 'cred-0';
    storage.data['visitorId'] = 'v-1';
    TestBed.configureTestingModule({
      providers: [
        TiledeskAuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppStorageService, useValue: storage },
        { provide: Globals, useValue: { persistence: 'local' } },
        { provide: AppConfigService, useValue: { getConfig: () => ({ apiUrl: API }) } },
      ],
    });
    auth = TestBed.inject(TiledeskAuthService);
    auth.initialize(API, 'dual', PROJECT);
    (auth as any).logger = LoggerInstance.getInstance();
    visitor = TestBed.inject(VisitorSessionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    jasmine.clock().uninstall();
  });

  it('409 → 409 → backoff → 200: signInAnonymously resolves once with the new bearer', async () => {
    const done = jasmine.createSpy('signedIn');
    const failed = jasmine.createSpy('failed');
    auth.signInAnonymously(PROJECT).then(done, failed);
    const first = await expectReq(RENEW);
    storage.data['visitorCredential'] = 'cred-1'; // another tab rotated it
    fail(first, 409);
    fail(await expectReq(RENEW), 409); // its answer was the rotation in progress
    await flush();
    expect(done).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
    expect(visitor.isRetryScheduled()).toBeTrue();
    jasmine.clock().tick(2000);
    const retry = await expectReq(RENEW);
    expect(retry.request.body).toEqual({ visitorCredential: 'cred-1' });
    retry.flush(ok(2));
    await flush();
    expect(done).toHaveBeenCalledOnceWith('Bearer jwt-2');
    expect(failed).not.toHaveBeenCalled();
    expect(auth.getCurrentUser().uid).toBe('v-1');
    expect(auth.getTiledeskToken()).toBe('Bearer jwt-2');
    http.expectNone(ISSUE);
  });

  it('409 with the credential unchanged → wait, re-read the other tab\'s credential, sign-in completes inside start()', async () => {
    const done = jasmine.createSpy('signedIn');
    auth.signInAnonymously(PROJECT).then(done);
    fail(await expectReq(RENEW), 409);
    await flush();
    storage.data['visitorCredential'] = 'cred-1';
    jasmine.clock().tick(VISITOR_409_REREAD_MS);
    (await expectReq(RENEW)).flush(ok(2));
    await flush();
    expect(done).toHaveBeenCalledOnceWith('Bearer jwt-2');
  });

  it('503 then 200: signInAnonymously resolves once', async () => {
    const done = jasmine.createSpy('signedIn');
    const failed = jasmine.createSpy('failed');
    auth.signInAnonymously(PROJECT).then(done, failed);
    fail(await expectReq(RENEW), 503);
    await flush();
    expect(done).not.toHaveBeenCalled();
    jasmine.clock().tick(2000);
    fail(await expectReq(RENEW), 429); // still unavailable: keep waiting for the next attempt
    await flush();
    expect(failed).not.toHaveBeenCalled();
    jasmine.clock().tick(4000);
    (await expectReq(RENEW)).flush(ok(3));
    await flush();
    expect(done).toHaveBeenCalledOnceWith('Bearer jwt-3');
    expect(failed).not.toHaveBeenCalled();
  });

  it('a session ended while waiting for the retry does not complete the sign-in', async () => {
    const done = jasmine.createSpy('signedIn');
    const failed = jasmine.createSpy('failed');
    auth.signInAnonymously(PROJECT).then(done, failed);
    fail(await expectReq(RENEW), 503);
    await flush();
    auth.logOut(); // visitor logout: VisitorSessionService.end()
    await flush();
    jasmine.clock().tick(60000);
    await flush();
    http.expectNone(RENEW);
    expect(done).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('a refused renew (403) is not waited for: the sign-in fails at once, no retry', async () => {
    const failed = jasmine.createSpy('failed');
    auth.signInAnonymously(PROJECT).catch(failed);
    fail(await expectReq(RENEW), 403);
    await flush();
    expect(failed).toHaveBeenCalledTimes(1);
    jasmine.clock().tick(60000);
    http.expectNone(RENEW);
  });
});
