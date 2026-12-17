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
