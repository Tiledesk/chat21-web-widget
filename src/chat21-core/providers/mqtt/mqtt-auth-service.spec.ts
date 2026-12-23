import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LoggerInstance } from '../logger/loggerInstance';
import { MQTTAuthService } from './mqtt-auth-service';

const API = 'http://api.test/api/';
const CREATE = API + 'chat21/native/auth/createCustomToken';

describe('MQTTAuthService createCustomToken', () => {
  let http: HttpTestingController;
  let service: MQTTAuthService;
  let chatClient: jasmine.SpyObj<any>;
  let logger: jasmine.SpyObj<any>;

  function loggedText(): string {
    return ['debug', 'log', 'warn', 'info', 'error']
      .map(m => logger[m].calls.allArgs().map((args: any[]) => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a && a.message); } catch (e) { return String(a); }
      }).join(' ')).join('\n'))
      .join('\n');
  }

  beforeEach(() => {
    logger = jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']);
    LoggerInstance.setInstance(logger);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    chatClient = jasmine.createSpyObj('chatClient', ['connect', 'onDisconnect', 'close']);
    service = new MQTTAuthService(TestBed.inject(HttpClient), { chatClient } as any, {} as any);
    service.setBaseUrl(API);
    service.initialize();
  });

  afterEach(() => http.verify());

  it('sends the given token as Authorization, as today (legacy JWT or dual visitor bearer)', () => {
    service.createCustomToken('Bearer jwt-1');
    const req = http.expectOne(CREATE);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-1');
    expect(req.request.headers.get('Content-type')).toBe('application/json');
    expect(req.request.responseType).toBe('text');
    req.flush(JSON.stringify({ userid: 'v-1', token: 'chat21-token-1' }));
    expect(chatClient.connect).toHaveBeenCalledWith('v-1', 'chat21-token-1', jasmine.any(Function));
    expect(loggedText()).not.toMatch(/jwt-1|chat21-token-1/);
  });

  it('410 (keycloak mode: retired) → messaging unavailable, no retry, later calls send nothing', () => {
    const states: boolean[] = [];
    service.BSMessagingUnavailable.subscribe(s => states.push(s));
    service.createCustomToken('Bearer jwt-1');
    http.expectOne(CREATE).flush('{"success":false,"msg":"retired"}', { status: 410, statusText: 'Gone' });
    expect(states).toEqual([false, true]);
    expect(chatClient.connect).not.toHaveBeenCalled();
    service.createCustomToken('Bearer jwt-2');
    http.expectNone(CREATE);
    expect(loggedText()).not.toMatch(/jwt-1|jwt-2/);
  });

  it('switchIdentity: closes the current MQTT client (no sign-out event) then requests a Chat21 token once', () => {
    const signOut: any[] = [];
    service.BSSignOut.subscribe(v => signOut.push(v));
    chatClient.topic_inbox = 'apps/tilechat/users/v-1/#';
    chatClient.close.and.callFake((cb: any) => cb());
    service.switchIdentity('Bearer jwt-2');
    expect(chatClient.close).toHaveBeenCalledTimes(1);
    const req = http.expectOne(CREATE);
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-2');
    req.flush(JSON.stringify({ userid: 'v-2', token: 'chat21-token-2' }));
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-2', 'chat21-token-2', jasmine.any(Function));
    expect(signOut).toEqual([null]);
  });

  it('switchIdentity when not connected → just requests the token; after a 410 → nothing (no loop)', () => {
    service.switchIdentity('Bearer jwt-2');
    expect(chatClient.close).not.toHaveBeenCalled();
    http.expectOne(CREATE).flush('{"success":false,"msg":"retired"}', { status: 410, statusText: 'Gone' });
    service.switchIdentity('Bearer jwt-3');
    http.expectNone(CREATE);
  });

  it('other errors keep today\'s behaviour (logged, no unavailable notice)', () => {
    const states: boolean[] = [];
    service.BSMessagingUnavailable.subscribe(s => states.push(s));
    service.createCustomToken('JWT legacy-1');
    http.expectOne(CREATE).flush('err', { status: 500, statusText: 'E' });
    expect(states).toEqual([false]);
    service.createCustomToken('JWT legacy-1');
    http.expectOne(CREATE).flush(JSON.stringify({ userid: 'u', token: 't' }));
  });
});

describe('MQTTAuthService keycloak: MQTT on the visitor token', () => {
  let http: HttpTestingController;
  let service: MQTTAuthService;
  let chatClient: jasmine.SpyObj<any>;
  let logger: jasmine.SpyObj<any>;

  function loggedText(): string {
    return ['debug', 'log', 'warn', 'info', 'error']
      .map(m => logger[m].calls.allArgs().map((args: any[]) => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a && a.message); } catch (e) { return String(a); }
      }).join(' ')).join('\n'))
      .join('\n');
  }

  function deferred<T>() {
    let resolve: (v: T) => void;
    let reject: (e: any) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  }

  async function flush() {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
    }
  }

  beforeEach(() => {
    logger = jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']);
    LoggerInstance.setInstance(logger);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    chatClient = jasmine.createSpyObj('chatClient', ['connect', 'onDisconnect', 'close', 'setTokenProvider']);
    service = new MQTTAuthService(TestBed.inject(HttpClient), { chatClient } as any, {} as any);
    service.setBaseUrl(API);
    service.initialize();
  });

  afterEach(() => http.verify());

  it('keycloak: no createCustomToken request; connect(visitorId, raw token)', async () => {
    const token = jasmine.createSpy('token').and.returnValue(Promise.resolve('Bearer kc-visitor-1'));
    await service.connectWithVisitorToken({ visitorId: 'v-1', token });
    http.expectNone(CREATE);
    expect(chatClient.setTokenProvider).toHaveBeenCalledTimes(1);
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-1', 'kc-visitor-1', jasmine.any(Function));
    expect(chatClient.setTokenProvider).toHaveBeenCalledBefore(chatClient.connect);
    // the provider handed to the client resolves the latest raw JWT (no "Bearer ")
    const provider = chatClient.setTokenProvider.calls.mostRecent().args[0];
    token.and.returnValue(Promise.resolve('Bearer kc-visitor-2'));
    expect(await provider()).toBe('kc-visitor-2');
    // 'online' as today
    const states: any[] = [];
    service.BSAuthStateChanged.subscribe(s => states.push(s));
    chatClient.connect.calls.mostRecent().args[2]();
    expect(states).toEqual(['offline', 'online']);
    expect(chatClient.onDisconnect).toHaveBeenCalledTimes(1);
    expect(loggedText()).not.toMatch(/kc-visitor/);
  });

  it('dual: createCustomToken as today', () => {
    service.createCustomToken('Bearer jwt-1');
    const req = http.expectOne(CREATE);
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-1');
    req.flush(JSON.stringify({ userid: 'v-1', token: 'chat21-token-1' }));
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-1', 'chat21-token-1', jasmine.any(Function));
    expect(chatClient.setTokenProvider).not.toHaveBeenCalled();
  });

  it('close-callback \'refused\' → live messages unavailable; \'close\' → state close as today', async () => {
    await service.connectWithVisitorToken({ visitorId: 'v-1', token: () => Promise.resolve('Bearer kc-visitor-1') });
    chatClient.connect.calls.mostRecent().args[2]();
    const onDisconnect = chatClient.onDisconnect.calls.mostRecent().args[0];
    const states: any[] = [];
    const unavailable: boolean[] = [];
    service.BSAuthStateChanged.subscribe(s => states.push(s));
    service.BSMessagingUnavailable.subscribe(s => unavailable.push(s));
    onDisconnect('close');
    expect(states).toEqual(['online', 'close']);
    expect(unavailable).toEqual([false]);
    onDisconnect('refused');
    expect(unavailable).toEqual([false, true]);
    // no loop: a later connect does nothing
    chatClient.connect.calls.reset();
    await service.connectWithVisitorToken({ visitorId: 'v-1', token: () => Promise.resolve('Bearer kc-visitor-2') });
    expect(chatClient.connect).not.toHaveBeenCalled();
  });

  it('CONNACK refused before the first connect (broker without Keycloak keys) → live messages unavailable', async () => {
    const unavailable: boolean[] = [];
    service.BSMessagingUnavailable.subscribe(s => unavailable.push(s));
    await service.connectWithVisitorToken({ visitorId: 'v-1', token: () => Promise.resolve('Bearer kc-visitor-1') });
    // the connected callback never runs: the close callback must already be registered
    expect(chatClient.onDisconnect).toHaveBeenCalled();
    expect(chatClient.onDisconnect).toHaveBeenCalledBefore(chatClient.connect);
    chatClient.onDisconnect.calls.mostRecent().args[0]('refused');
    expect(unavailable).toEqual([false, true]);
  });

  it('a token failure is logged by code only, nothing connects', async () => {
    const token = () => Promise.reject(Object.assign(new Error('x'), { code: 'visitor_unavailable' }));
    await service.connectWithVisitorToken({ visitorId: 'v-1', token });
    expect(chatClient.connect).not.toHaveBeenCalled();
    expect(chatClient.setTokenProvider).not.toHaveBeenCalled();
  });

  it('switchIdentity with a visitor source: closes the old connection, then connects as the new visitor', async () => {
    chatClient.topic_inbox = 'apps/tilechat/users/v-1/#';
    chatClient.close.and.callFake((cb: any) => cb && cb());
    const signOut: any[] = [];
    service.BSSignOut.subscribe(v => signOut.push(v));
    service.switchIdentity('Bearer kc-visitor-2', { visitorId: 'v-2', token: () => Promise.resolve('Bearer kc-visitor-2') });
    await flush();
    http.expectNone(CREATE);
    expect(chatClient.close).toHaveBeenCalledTimes(1);
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-2', 'kc-visitor-2', jasmine.any(Function));
    expect(chatClient.close).toHaveBeenCalledBefore(chatClient.connect);
    expect(signOut).toEqual([null]);
  });

  it('switchIdentity while not online: close() still runs (cancels a pending reconnect), then connects the new visitor', async () => {
    chatClient.topic_inbox = null;
    service.switchIdentity('Bearer kc-visitor-2', { visitorId: 'v-2', token: () => Promise.resolve('Bearer kc-visitor-2') });
    await flush();
    expect(chatClient.close).toHaveBeenCalledTimes(1);
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-2', 'kc-visitor-2', jasmine.any(Function));
  });

  it('a connect of the previous visitor still waiting for its token never connects after a switch', async () => {
    const old = deferred<string>();
    service.connectWithVisitorToken({ visitorId: 'v-1', token: () => old.promise });
    service.switchIdentity('Bearer kc-visitor-2', { visitorId: 'v-2', token: () => Promise.resolve('Bearer kc-visitor-2') });
    await flush();
    old.resolve('Bearer kc-visitor-1');
    await flush();
    expect(chatClient.connect).toHaveBeenCalledOnceWith('v-2', 'kc-visitor-2', jasmine.any(Function));
    expect(chatClient.setTokenProvider).toHaveBeenCalledTimes(1);
  });

  it('cancelVisitorConnect(): a dropped (reconnecting) client still subscribed is closed; an online one is left to logout()', () => {
    chatClient.topic_inbox = 'apps/tilechat/users/v-1/#';
    chatClient.connected = false;
    service.cancelVisitorConnect();
    expect(chatClient.close).toHaveBeenCalledTimes(1);
    chatClient.close.calls.reset();
    chatClient.connected = true;
    service.cancelVisitorConnect();
    expect(chatClient.close).not.toHaveBeenCalled();
  });

  it('cancelVisitorConnect(): a pending connect never completes; a client not online is closed', async () => {
    const pending = deferred<string>();
    chatClient.topic_inbox = null;
    service.connectWithVisitorToken({ visitorId: 'v-1', token: () => pending.promise });
    service.cancelVisitorConnect();
    expect(chatClient.close).toHaveBeenCalledTimes(1);
    pending.resolve('Bearer kc-visitor-1');
    await flush();
    expect(chatClient.connect).not.toHaveBeenCalled();
  });
});
