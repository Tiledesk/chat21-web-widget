import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Triggerhandler } from './../chat21-core/utils/triggerHandler';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { GlobalSettingsService } from './providers/global-settings.service';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';
import { TranslatorService } from './providers/translator.service';
import { TranslateModule } from '@ngx-translate/core';
import { CustomTranslateService } from '../chat21-core/providers/custom-translate.service';
import { ConversationsHandlerService } from '../chat21-core/providers/abstract/conversations-handler.service';
import { ArchivedConversationsHandlerService } from '../chat21-core/providers/abstract/archivedconversations-handler.service';
import { TiledeskRequestsService } from 'src/chat21-core/providers/tiledesk/tiledesk-requests.service';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { MessagingAuthService } from 'src/chat21-core/providers/abstract/messagingAuth.service';
import { ConversationHandlerBuilderService } from 'src/chat21-core/providers/abstract/conversation-handler-builder.service';
import { ImageRepoService } from 'src/chat21-core/providers/abstract/image-repo.service';
import { TypingService } from 'src/chat21-core/providers/abstract/typing.service';
import { PresenceService } from 'src/chat21-core/providers/abstract/presence.service';
import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { AppConfigService } from './providers/app-config.service';
import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { Globals } from './utils/globals';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { HttpClient, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { MQTTAuthService } from 'src/chat21-core/providers/mqtt/mqtt-auth-service';
import { BehaviorSubject, of } from 'rxjs';
import { LocalSessionStorage } from 'src/chat21-core/providers/localSessionStorage';
import {
  VisitorSessionEnded,
  VisitorSessionService,
  VisitorUnavailable,
} from 'src/chat21-core/providers/tiledesk/visitor-session.service';

const API = 'http://api.test/api/';
const PROJECT = 'proj-123';
/** Fake values only. */
const LEGACY_TOKEN = 'JWT legacy-guest-token';
const CUSTOMER_JWT_A = 'customer-jwt-a';
const CUSTOMER_JWT_B = 'customer-jwt-b';

function session(visitorId: string, n: number, kind: 'anonymous' | 'customer' = 'anonymous') {
  return { visitorId, projectId: PROJECT, bearer: 'Bearer jwt-' + n, expiresAt: Date.now() + 900000, kind };
}

/** A fake VisitorSessionService that writes its two keys into the real widget storage. */
function fakeVisitor(storage: LocalSessionStorage) {
  const listeners: Array<(b: string | null) => void> = [];
  let current: any = null;
  const v = jasmine.createSpyObj('VisitorSessionService',
    ['start', 'exchange', 'token', 'tokenSync', 'onToken', 'renewNow', 'end', 'current', 'isRetryScheduled', 'waitForRetry']);
  v.isRetryScheduled.and.returnValue(false);
  v.onToken.and.callFake((cb: any) => { listeners.push(cb); return () => { }; });
  v.tokenSync.and.callFake(() => current ? current.bearer : null);
  v.current.and.callFake(() => current ? { ...current } : null);
  v.emit = (s: any) => {
    current = s;
    if (s) {
      storage.setItem('visitorCredential', 'cred-' + s.visitorId);
      storage.setItem('visitorId', s.visitorId);
    }
    listeners.forEach(cb => cb(s ? s.bearer : null));
  };
  v.end.and.callFake(() => {
    current = null;
    storage.removeItem('visitorCredential');
    storage.removeItem('visitorId');
    listeners.forEach(cb => cb(null));
  });
  v.resolveWith = (method: 'start' | 'exchange', s: any) => {
    v[method].and.callFake(async () => { v.emit(s); return { ...s }; });
  };
  return v;
}

/** the keycloak MQTT token source handed to the messaging service for this visitor */
function visitorSource(visitorId: string) {
  return jasmine.objectContaining({ visitorId, token: jasmine.any(Function) });
}

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('AppComponent sign-in on visitor tokens', () => {
  let component: AppComponent;
  let fixture: ComponentFixture<AppComponent>;
  let http: HttpTestingController;
  let storage: LocalSessionStorage;
  let visitor: any;
  let messaging: any;
  let config: any;
  let logger: jasmine.SpyObj<any>;

  function loggedText(): string {
    return ['debug', 'log', 'warn', 'info', 'error']
      .map(m => logger[m].calls.allArgs().map((args: any[]) => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a && a.message); } catch (e) { return String(a); }
      }).join(' ')).join('\n'))
      .join('\n');
  }

  beforeEach(waitForAsync(() => {
    logger = jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error', 'setLoggerConfig', 'getLoggerConfig']);
    LoggerInstance.setInstance(logger);
    localStorage.clear();
    storage = new LocalSessionStorage();
    storage.initialize('widget_sv5', 'local', PROJECT);
    visitor = fakeVisitor(storage);
    spyOn(AppComponent.prototype, 'ngAfterViewInit').and.stub();
    TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [RouterTestingModule, TranslateModule.forRoot()],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        Globals, Triggerhandler, GlobalSettingsService, AppStorageService, AppConfigService,
        TranslatorService, CustomTranslateService, ChatManager, ConversationsHandlerService,
        ConversationHandlerBuilderService, ArchivedConversationsHandlerService, TiledeskRequestsService,
        TiledeskAuthService, MessagingAuthService, ImageRepoService, TypingService, PresenceService, UploadService,
        { provide: VisitorSessionService, useValue: visitor },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    spyOn(TestBed.inject(GlobalSettingsService), 'getProjectParametersById').and.returnValue(of({ project: null }) as any);
    spyOn(TestBed.inject(GlobalSettingsService), 'manageLoadingDomains').and.returnValue(true);
    const translator = TestBed.inject(TranslatorService);
    spyOn(translator, 'initI18n').and.returnValue(Promise.resolve(undefined));
    spyOn(translator, 'translate').and.stub();
    spyOn(translator, 'getLanguage').and.returnValue('en');
    config = { apiUrl: API, authMode: 'keycloak', firebaseConfig: { tenant: 'tilechat' } };
    spyOn(TestBed.inject(AppConfigService), 'getConfig').and.callFake(() => config);

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);

    component.g.projectid = PROJECT;
    component.g.attributes = {};
    component.g.jwt = null;
    component.g.tiledeskToken = null;
    (component as any).appStorageService = storage;
    component.tiledeskAuthService.appStorage = storage;
    messaging = {
      BSAuthStateChanged: new BehaviorSubject<any>(null),
      BSSignOut: new BehaviorSubject<any>(null),
      BSMessagingUnavailable: new BehaviorSubject<boolean>(false),
      createCustomToken: jasmine.createSpy('createCustomToken'),
      logout: jasmine.createSpy('logout').and.returnValue(Promise.resolve(true)),
      switchIdentity: jasmine.createSpy('switchIdentity'),
      connectWithVisitorToken: jasmine.createSpy('connectWithVisitorToken').and.returnValue(Promise.resolve()),
      cancelVisitorConnect: jasmine.createSpy('cancelVisitorConnect'),
    };
    component.messagingAuthService = messaging;
    const presence = jasmine.createSpyObj('PresenceService', ['removePresence', 'initialize', 'setPresence']);
    presence.initialize.and.returnValue(Promise.resolve());
    component.presenceService = presence;
    component.chatManager.initialize();
    // host-page events and widget DOM are out of scope here
    spyOn(component as any, 'triggerOnAuthStateChanged').and.stub();
    spyOn(component as any, 'hideWidget').and.stub();
    spyOn(component as any, 'showWidget').and.stub();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function hostPage(href: string) {
    component.g.windowContext = { window: { location: { href }, document: { title: 'Shop' } } } as any;
  }
  const HOST_URL = 'https://shop.example/p?x=1&tiledesk_jwt=' + CUSTOMER_JWT_A + '#h';

  function initAuth(mode: string | undefined) {
    config.authMode = mode;
    (component as any).initAuth();
  }

  describe('keycloak mode', () => {
    beforeEach(() => initAuth('keycloak'));
    // keycloak never asks the server for a Chat21 token: the visitor token goes on MQTT
    afterEach(() => expect(messaging.createCustomToken).not.toHaveBeenCalled());

    it('authenticate() with no stored state → visitor issue, never auth/signinAnonymously; uid = visitorId', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      http.expectNone(API + 'auth/signinAnonymously');
      expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('v-1');
      expect(component.g.tiledeskToken).toBe('Bearer jwt-1');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
    });

    it('stored legacy tiledeskToken → ignored (not read, not deleted), new visitor issued', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      const getItem = spyOn(storage, 'getItem').and.callThrough();
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).setAuthSubscription();
      component.g.autoStart = true;
      messaging.BSAuthStateChanged.next('offline');
      await flush();
      expect(getItem).not.toHaveBeenCalledWith('tiledeskToken');
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      http.expectNone(API + 'auth/signinWithCustomToken');
      getItem.and.callThrough();
      expect(localStorage.getItem('widget_sv5_' + PROJECT + '_tiledeskToken')).toBe(LEGACY_TOKEN);
      expect(component.g.tiledeskToken).toBe('Bearer jwt-1');
    });

    it('?tiledesk_jwt= → exchange; the JWT is not written to storage and is not the API token', async () => {
      component.g.jwt = CUSTOMER_JWT_A;
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      (component as any).applyJwtFromUrl();
      expect(component.g.tiledeskToken).not.toBe(CUSTOMER_JWT_A);
      (component as any).authenticate();
      await flush();
      expect(visitor.exchange).toHaveBeenCalledOnceWith(PROJECT, CUSTOMER_JWT_A);
      expect(visitor.start).not.toHaveBeenCalled();
      expect(JSON.stringify(localStorage)).not.toContain(CUSTOMER_JWT_A);
      expect(component.g.tiledeskToken).toBe('Bearer jwt-2');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('c-aaa'));
    });

    it('?tiledesk_jwt= in the host page URL → sourcePage (stored attributes, messages, /events) carries no JWT', () => {
      hostPage(HOST_URL);
      const attributes = (component as any).setAttributesFromStorageService();
      expect(attributes.sourcePage).toBe('https://shop.example/p?x=1#h');
      expect(JSON.stringify(attributes)).not.toContain(CUSTOMER_JWT_A);
    });

    it('?tiledesk_jwt= in a hash-routed host page URL → sourcePage carries no JWT', () => {
      hostPage('https://shop.example/#/account?tiledesk_jwt=' + CUSTOMER_JWT_A);
      const attributes = (component as any).setAttributesFromStorageService();
      expect(attributes.sourcePage).toBe('https://shop.example/#/account');
      expect(JSON.stringify(attributes)).not.toContain(CUSTOMER_JWT_A);
    });

    it('window.tiledesk.signInWithCustomToken(jwt) → exchange', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      const user = await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      expect(visitor.exchange).toHaveBeenCalledOnceWith(PROJECT, CUSTOMER_JWT_A);
      expect(user.uid).toBe('c-aaa');
      http.expectNone(API + 'auth/signinWithCustomToken');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('c-aaa'));
    });

    it('switching customer user clears the old visitor: logout() then signInWithCustomToken(B)', async () => {
      const initConv = spyOn(component as any, 'initConversationsHandler').and.stub();
      spyOn(component as any, 'startUI').and.stub();
      spyOn(component as any, 'initAudioNotification').and.stub();
      component.typingService = jasmine.createSpyObj('TypingService', ['initialize']);
      spyOn((component as any).tiledeskRequestsService, 'initialize').and.stub();
      component.uploadService = jasmine.createSpyObj('UploadService', ['initialize']);
      (component as any).setAuthSubscription();

      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      messaging.BSAuthStateChanged.next('online');
      expect(initConv).toHaveBeenCalledWith(component.g.tenant, 'c-aaa');
      storage.setItem('recipientId', 'support-group-of-A');
      storage.setItem('recipientIdOwner', 'c-aaa');

      component.g.isLogged = true;
      await (component as any).logout();
      expect(visitor.end).toHaveBeenCalled();
      expect(storage.getItem('visitorCredential')).toBeNull();
      expect(storage.getItem('visitorId')).toBeNull();
      expect(storage.getItem('recipientId')).toBeNull();

      visitor.resolveWith('exchange', session('c-bbb', 3, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_B);
      expect(visitor.exchange.calls.mostRecent().args).toEqual([PROJECT, CUSTOMER_JWT_B]);
      expect(messaging.connectWithVisitorToken.calls.mostRecent().args).toEqual([visitorSource('c-bbb')]);
      messaging.BSAuthStateChanged.next('online');
      expect(initConv.calls.mostRecent().args).toEqual([component.g.tenant, 'c-bbb']);
      expect(storage.getItem('visitorId')).toBe('c-bbb');
    });

    it('custom JWT refused (401/403) → no anonymous fallback, signed out, error logged without the JWT', async () => {
      visitor.exchange.and.returnValue(Promise.reject(new VisitorSessionEnded('customer token refused')));
      await expectAsync((component as any).signInWithCustomToken(CUSTOMER_JWT_A)).toBeRejected();
      await flush();
      expect(visitor.start).not.toHaveBeenCalled();
      expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
      expect(component.tiledeskAuthService.getCurrentUser()).toBeFalsy();
      expect(component.g.tiledeskToken).toBeNull();
      expect(loggedText()).not.toContain(CUSTOMER_JWT_A);
      // custom auth stays in force: a later authenticate() retries the exchange, never an anonymous visitor
      (component as any).authenticate();
      await flush();
      expect(visitor.exchange).toHaveBeenCalledTimes(2);
      expect(visitor.exchange.calls.mostRecent().args).toEqual([PROJECT, CUSTOMER_JWT_A]);
      expect(visitor.start).not.toHaveBeenCalled();
      expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
    });

    it('I1: ?tiledesk_jwt= refused → authenticate() again (launcher click, reInit, restart) retries the exchange, never anonymous', async () => {
      component.g.jwt = CUSTOMER_JWT_A;
      visitor.exchange.and.returnValue(Promise.reject(new VisitorSessionEnded('customer token refused')));
      (component as any).applyJwtFromUrl();
      (component as any).authenticate();
      await flush();
      (component as any).authenticate();
      await flush();
      expect(visitor.exchange).toHaveBeenCalledTimes(2);
      expect(visitor.exchange.calls.allArgs()).toEqual([[PROJECT, CUSTOMER_JWT_A], [PROJECT, CUSTOMER_JWT_A]]);
      expect(visitor.start).not.toHaveBeenCalled();
      expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
      expect(JSON.stringify(localStorage)).not.toContain(CUSTOMER_JWT_A);
    });

    it('I2: keycloak (createCustomToken 410, never online) → logout() still ends the customer visitor', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      messaging.BSMessagingUnavailable.next(true);
      expect(component.g.isLogged).not.toBeTrue();
      expect(storage.getItem('visitorId')).toBe('c-aaa');
      storage.setItem('preChatForm', '{}');

      await (component as any).logout();
      expect(visitor.end).toHaveBeenCalled();
      expect(storage.getItem('visitorCredential')).toBeNull();
      expect(storage.getItem('visitorId')).toBeNull();
      expect(storage.getItem('preChatForm')).toBeNull();
      expect((component as any).customerJwt).toBeNull();
      expect(component.tiledeskAuthService.getCurrentUser()).toBeFalsy();
      expect(component.g.tiledeskToken).toBeNull();
      // the next page start is anonymous, not customer A
      visitor.resolveWith('start', session('v-9', 3));
      (component as any).authenticate();
      await flush();
      expect(visitor.exchange).toHaveBeenCalledTimes(1);
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
    });

    it('authenticate(): a visitor endpoint failure is caught (no unhandled rejection), no legacy fallback', async () => {
      visitor.start.and.returnValue(Promise.reject(Object.assign(new Error('x'), { code: 'visitor_unavailable' })));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'auth/signinAnonymously');
      expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
    });

    describe('A-I1: the first renew fails transiently and the session retries in the background', () => {
      let retry: { resolve: (b: string) => void, reject: (e: any) => void };

      beforeEach(() => {
        visitor.start.and.returnValue(Promise.reject(new VisitorUnavailable()));
        visitor.isRetryScheduled.and.returnValue(true);
        visitor.waitForRetry.and.callFake(() => new Promise<string>((resolve, reject) => { retry = { resolve, reject }; }));
      });

      it('the retry succeeds → sign-in completes once (createCustomToken with the new bearer), even after another authenticate()', async () => {
        (component as any).authenticate();
        await flush();
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
        // a launcher click while waiting must not start a second sign-in
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(1);
        visitor.isRetryScheduled.and.returnValue(false);
        visitor.emit(session('v-1', 2));
        retry.resolve('Bearer jwt-2');
        await flush();
        expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
        expect(component.g.tiledeskToken).toBe('Bearer jwt-2');
        expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('v-1');
        // after completion a new authenticate() runs normally again
        visitor.resolveWith('start', session('v-1', 3));
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
      });

      it('I-1: a launcher click while the retry attempt is in flight (no retry scheduled any more) → still one completion', async () => {
        (component as any).authenticate();
        await flush();
        // the scheduled attempt fired: its request is in flight, so no retry is scheduled right now
        visitor.isRetryScheduled.and.returnValue(false);
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(1);
        visitor.emit(session('v-1', 2));
        retry.resolve('Bearer jwt-2');
        await flush();
        expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
      });

      it('I-1: sign-out while waiting, then a new sign-in → the old one never completes nor clears the new one\'s flag', async () => {
        (component as any).authenticate();
        await flush();
        const oldRetry = retry;
        component.signOut();
        await flush();
        // the new sign-in starts at once (not blocked by the old flag) and waits for its own retry
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
        // the old sign-in settles late: it must not complete, and must not release the new sign-in's flag
        visitor.emit(session('v-1', 2));
        oldRetry.resolve('Bearer jwt-2');
        await flush();
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
      });

      it('I-1: a session ended without signOut() (reInit / token recovery: logOut() then authenticate()) → the new sign-in starts', async () => {
        (component as any).authenticate();
        await flush();
        const oldRetry = retry;
        // the paths that end the session directly, then authenticate() synchronously
        (component as any).endAuthSession();
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
        oldRetry.reject(new VisitorSessionEnded('visitor session replaced'));
        await flush();
        // the old sign-in's settling does not release the new one: a click still does not start a third
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
      });

      it('I-1: a customer sign-in supersedes a pending anonymous sign-in → one completion, with the customer bearer', async () => {
        (component as any).authenticate();
        await flush();
        const oldRetry = retry;
        visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
        await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
        await flush();
        // exchange() cleared the retry: the waiting anonymous sign-in sees the customer session
        oldRetry.resolve('Bearer jwt-2');
        await flush();
        expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('c-aaa'));
      });

      it('I-1: a sign-in pending for longer than 60 s (request never settles) no longer blocks authenticate()', async () => {
        const t0 = Date.now();
        const now = spyOn(Date, 'now').and.returnValue(t0);
        (component as any).authenticate();
        await flush();
        now.and.returnValue(t0 + 59000);
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(1);
        now.and.returnValue(t0 + 61000);
        (component as any).authenticate();
        await flush();
        expect(visitor.start).toHaveBeenCalledTimes(2);
      });

      it('the session is ended while waiting → no sign-in completion', async () => {
        (component as any).authenticate();
        await flush();
        retry.reject(new VisitorSessionEnded('visitor session replaced'));
        await flush();
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
        expect(component.g.tiledeskToken).toBeNull();
      });
    });

    it('createCustomToken 410 → messaging-unavailable notice', () => {
      messaging.BSMessagingUnavailable.next(true);
      expect(component.isShowErrorMessage).toBeTrue();
      expect(component.errorKeyMessage).toBe('LIVE_MESSAGES_UNAVAILABLE');
    });

    describe('recoverFromRejectedToken()', () => {
      beforeEach(async () => {
        visitor.resolveWith('start', session('v-1', 1));
        (component as any).authenticate();
        await flush();
        visitor.start.calls.reset();
        messaging.connectWithVisitorToken.calls.reset();
      });

      it('one renewNow(); same visitor → nothing else', async () => {
        visitor.renewNow.and.callFake(async () => { visitor.emit(session('v-1', 4)); return 'Bearer jwt-4'; });
        expect(component.recoverFromRejectedToken()).toBeTrue();
        await flush();
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(visitor.start).not.toHaveBeenCalled();
        expect(component.g.tiledeskToken).toBe('Bearer jwt-4');
        http.expectNone(API + 'auth/signinAnonymously');
      });

      it('renew replaced the visitor (401 → new anonymous) → Chat21 reconnects as the new visitor', async () => {
        visitor.renewNow.and.callFake(async () => { visitor.emit(session('v-2', 5)); return 'Bearer jwt-5'; });
        component.recoverFromRejectedToken();
        await flush();
        expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('v-2');
        expect(messaging.switchIdentity).toHaveBeenCalledOnceWith('Bearer jwt-5', visitorSource('v-2'));
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
      });

      it('renew ends the session → a new anonymous visitor', async () => {
        visitor.renewNow.and.callFake(async () => { visitor.end(); throw new VisitorSessionEnded(); });
        visitor.resolveWith('start', session('v-3', 6));
        component.recoverFromRejectedToken();
        await flush();
        expect(visitor.renewNow).toHaveBeenCalledTimes(1);
        expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
        expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-3'));
      });

      it('custom auth: renew ends the session → no anonymous visitor (as today)', async () => {
        (component as any).customerJwt = CUSTOMER_JWT_A;
        visitor.renewNow.and.callFake(async () => { visitor.end(); throw new VisitorSessionEnded(); });
        component.recoverFromRejectedToken();
        await flush();
        expect(visitor.start).not.toHaveBeenCalled();
        expect(visitor.exchange).not.toHaveBeenCalled();
      });
    });

    describe('visitor identity changes inside the session (R9)', () => {
      let initConv: jasmine.Spy;

      beforeEach(async () => {
        initConv = spyOn(component as any, 'initConversationsHandler').and.stub();
        spyOn(component as any, 'startUI').and.stub();
        spyOn(component as any, 'initAudioNotification').and.stub();
        component.typingService = jasmine.createSpyObj('TypingService', ['initialize']);
        spyOn((component as any).tiledeskRequestsService, 'initialize').and.stub();
        component.uploadService = jasmine.createSpyObj('UploadService', ['initialize']);
        (component as any).setAuthSubscription();
        visitor.resolveWith('start', session('v-1', 1));
        (component as any).authenticate();
        await flush();
        messaging.BSAuthStateChanged.next('online');
        expect(initConv).toHaveBeenCalledWith(component.g.tenant, 'v-1');
        initConv.calls.reset();
        messaging.connectWithVisitorToken.calls.reset();
      });

      it('background renew 401 → new anonymous visitor → Chat21 re-requested once with the new bearer; handler re-initialised for the new uid', async () => {
        storage.setItem('recipientId', 'support-group-of-v1');
        storage.setItem('recipientIdOwner', 'v-1');
        visitor.emit(session('v-2', 8));
        await flush();
        expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('v-2');
        expect(component.g.tiledeskToken).toBe('Bearer jwt-8');
        expect(messaging.switchIdentity).toHaveBeenCalledOnceWith('Bearer jwt-8', visitorSource('v-2'));
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
        expect(storage.getItem('recipientId')).toBeNull();
        // MQTT reconnected as the new uid → sign-in completion runs for it
        messaging.BSAuthStateChanged.next('online');
        expect(component.g.senderId).toBe('v-2');
        expect(initConv).toHaveBeenCalledOnceWith(component.g.tenant, 'v-2');
      });

      it('re-exchange yielding a different visitorId → same completion for the new uid', async () => {
        visitor.emit(session('c-zzz', 9, 'customer'));
        await flush();
        expect(messaging.switchIdentity).toHaveBeenCalledOnceWith('Bearer jwt-9', visitorSource('c-zzz'));
        expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('c-zzz');
      });

      it('a normal renew (same visitorId) triggers none of it', async () => {
        visitor.emit(session('v-1', 10));
        await flush();
        expect(component.g.tiledeskToken).toBe('Bearer jwt-10');
        expect(messaging.switchIdentity).not.toHaveBeenCalled();
        expect(messaging.connectWithVisitorToken).not.toHaveBeenCalled();
        expect(initConv).not.toHaveBeenCalled();
      });

      it('an explicit sign-in (signInWithCustomToken) is not reported twice', async () => {
        visitor.resolveWith('exchange', session('c-aaa', 11, 'customer'));
        await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
        expect(messaging.switchIdentity).not.toHaveBeenCalled();
        expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('c-aaa'));
      });
    });

    it('signOut() → VisitorSessionService.end(); customer JWT forgotten', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      component.g.isLogged = true;
      await component.signOut();
      expect(visitor.end).toHaveBeenCalled();
      expect((component as any).customerJwt).toBeNull();
      expect(messaging.logout).toHaveBeenCalled();
    });

    it('idle reconnect asks the session for a fresh token', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      messaging.connectWithVisitorToken.calls.reset();
      visitor.token.and.returnValue(Promise.resolve('Bearer jwt-7'));
      (component as any).reconnectMessaging();
      await flush();
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
      // the source reads the session's (fresh) token every time the client asks
      const source = messaging.connectWithVisitorToken.calls.mostRecent().args[0];
      expect(await source.token()).toBe('Bearer jwt-7');
    });

    it('the token source refuses a token of another visitor (identity switched meanwhile)', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      const source = messaging.connectWithVisitorToken.calls.mostRecent().args[0];
      visitor.token.and.callFake(async () => { visitor.emit(session('v-2', 2)); return 'Bearer jwt-2'; });
      await expectAsync(source.token()).toBeRejected();
    });

    it('a session end (sign-out, recovery) cancels a pending visitor connect', () => {
      (component as any).endAuthSession();
      expect(messaging.cancelVisitorConnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('keycloak mode, real MQTT auth service, fake chat client', () => {
    let chatClient: any;
    let initConv: jasmine.Spy;
    let tokenCalls: Array<{ resolve: (b: string) => void }>;

    beforeEach(() => {
      chatClient = jasmine.createSpyObj('chatClient', ['connect', 'onDisconnect', 'close', 'setTokenProvider']);
      chatClient.close.and.callFake((cb: any) => { chatClient.topic_inbox = null; if (cb) { cb(); } });
      const real = new MQTTAuthService(TestBed.inject(HttpClient), { chatClient } as any, storage as any);
      real.setBaseUrl(API);
      real.initialize();
      component.messagingAuthService = real;
      initConv = spyOn(component as any, 'initConversationsHandler').and.stub();
      spyOn(component as any, 'startUI').and.stub();
      spyOn(component as any, 'initAudioNotification').and.stub();
      component.typingService = jasmine.createSpyObj('TypingService', ['initialize']);
      spyOn((component as any).tiledeskRequestsService, 'initialize').and.stub();
      component.uploadService = jasmine.createSpyObj('UploadService', ['initialize']);
      initAuth('keycloak');
      component.g.autoStart = false; // the real service starts 'offline': no auto sign-in here
      (component as any).setAuthSubscription();
      tokenCalls = [];
      visitor.token.and.callFake(() => new Promise<string>((resolve) => tokenCalls.push({ resolve })));
    });

    /** the client "connects": runs the connected callback given to chatClient.connect */
    function mqttConnected() {
      chatClient.topic_inbox = 'apps/tilechat/users/' + chatClient.connect.calls.mostRecent().args[0] + '/#';
      chatClient.connect.calls.mostRecent().args[2]();
    }

    it('keycloak: online after connect, no LIVE_MESSAGES_UNAVAILABLE', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'chat21/native/auth/createCustomToken');
      tokenCalls.shift().resolve('Bearer jwt-1');
      await flush();
      expect(chatClient.setTokenProvider).toHaveBeenCalledTimes(1);
      expect(chatClient.connect).toHaveBeenCalledOnceWith('v-1', 'jwt-1', jasmine.any(Function));
      mqttConnected();
      expect(component.g.isLogged).toBeTrue();
      expect(component.g.senderId).toBe('v-1');
      expect(initConv).toHaveBeenCalledWith(component.g.tenant, 'v-1');
      expect(component.errorKeyMessage).not.toBe('LIVE_MESSAGES_UNAVAILABLE');
      expect(component.isShowErrorMessage).toBeFalse();
      expect(loggedText()).not.toContain('jwt-1');
    });

    it('\'refused\' → LIVE_MESSAGES_UNAVAILABLE', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      tokenCalls.shift().resolve('Bearer jwt-1');
      await flush();
      mqttConnected();
      chatClient.onDisconnect.calls.mostRecent().args[0]('refused');
      expect(component.isShowErrorMessage).toBeTrue();
      expect(component.errorKeyMessage).toBe('LIVE_MESSAGES_UNAVAILABLE');
    });

    it('identity change → close then connect as the new visitor, old pending reconnect cancelled', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      tokenCalls.shift().resolve('Bearer jwt-1');
      await flush();
      mqttConnected();
      // the client is reconnecting as v-1 and waits for a token from the provider it was given
      const oldProvider = chatClient.setTokenProvider.calls.mostRecent().args[0];
      const oldReconnect = oldProvider();
      await flush();
      const oldPending = tokenCalls.shift();
      chatClient.connect.calls.reset();
      // background renew → another visitor
      visitor.emit(session('v-2', 8));
      await flush();
      expect(chatClient.close).toHaveBeenCalledTimes(1);
      tokenCalls.shift().resolve('Bearer jwt-8');
      await flush();
      expect(chatClient.connect).toHaveBeenCalledOnceWith('v-2', 'jwt-8', jasmine.any(Function));
      expect(chatClient.close).toHaveBeenCalledBefore(chatClient.connect);
      // the old provider's late token is not v-1's any more: refused, never used as v-1
      oldPending.resolve('Bearer jwt-8');
      await expectAsync(oldReconnect).toBeRejected();
      expect(chatClient.connect).toHaveBeenCalledTimes(1);
      mqttConnected();
      expect(component.g.senderId).toBe('v-2');
      expect(initConv.calls.mostRecent().args).toEqual([component.g.tenant, 'v-2']);
    });
  });

  describe('dual mode', () => {
    beforeEach(() => initAuth('dual'));
    // dual chat runs on Keycloak visitor tokens (Part C): never createCustomToken for a visitor
    afterEach(() => expect(messaging.createCustomToken).not.toHaveBeenCalled());

    it('stored legacy guest token → removed from storage, visitor().start, MQTT on the visitor token (Part B)', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'auth/signinWithCustomToken');
      http.expectNone(API + 'auth/signinAnonymously');
      expect(storage.getItem('tiledeskToken')).toBeNull();
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      expect(component.tiledeskAuthService.getCurrentUser().uid).toBe('v-1');
      expect(component.g.tiledeskToken).toBe('Bearer jwt-1');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
    });

    it('stored legacy guest token via the auth-state subscription → still a new visitor, token not copied to g', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).setAuthSubscription();
      component.g.autoStart = true;
      messaging.BSAuthStateChanged.next('offline');
      await flush();
      http.expectNone(API + 'auth/signinWithCustomToken');
      expect(visitor.start).toHaveBeenCalledOnceWith(PROJECT);
      expect(storage.getItem('tiledeskToken')).toBeNull();
      expect(component.g.tiledeskToken).toBe('Bearer jwt-1');
    });

    it('?tiledesk_jwt= in the host page URL → sourcePage carries no JWT', () => {
      hostPage(HOST_URL);
      expect((component as any).setAttributesFromStorageService().sourcePage).toBe('https://shop.example/p?x=1#h');
    });

    it('no legacy token → visitor issue; MQTT on the visitor token, no createCustomToken', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'auth/signinAnonymously');
      http.expectNone(API + 'chat21/native/auth/createCustomToken');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
    });

    it('customer JWT → exchange as before; MQTT on the customer visitor token', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      expect(visitor.exchange).toHaveBeenCalledOnceWith(PROJECT, CUSTOMER_JWT_A);
      expect(visitor.start).not.toHaveBeenCalled();
      expect(component.g.tiledeskToken).toBe('Bearer jwt-2');
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('c-aaa'));
    });

    it('I1: custom JWT refused → authenticate() never resumes the stored legacy guest', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      visitor.exchange.and.returnValue(Promise.reject(new VisitorSessionEnded('customer token refused')));
      await expectAsync((component as any).signInWithCustomToken(CUSTOMER_JWT_A)).toBeRejected();
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'auth/signinWithCustomToken');
      expect(visitor.start).not.toHaveBeenCalled();
      expect(visitor.exchange).toHaveBeenCalledTimes(2);
    });

    it('I2: logout() before MQTT is online still ends the visitor session', async () => {
      visitor.resolveWith('exchange', session('c-aaa', 2, 'customer'));
      await (component as any).signInWithCustomToken(CUSTOMER_JWT_A);
      expect(component.g.isLogged).not.toBeTrue();
      await (component as any).logout();
      expect(visitor.end).toHaveBeenCalled();
      expect(storage.getItem('visitorCredential')).toBeNull();
      expect(storage.getItem('visitorId')).toBeNull();
      expect((component as any).customerJwt).toBeNull();
    });

    it('a visitor credential and a stored legacy token → visitor resumed, legacy token removed', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      storage.setItem('visitorCredential', 'cred-x');
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'auth/signinWithCustomToken');
      expect(visitor.start).toHaveBeenCalled();
      expect(storage.getItem('tiledeskToken')).toBeNull();
    });

    it('idle reconnect → MQTT on a fresh visitor token', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      messaging.connectWithVisitorToken.calls.reset();
      visitor.token.and.returnValue(Promise.resolve('Bearer jwt-7'));
      (component as any).reconnectMessaging();
      await flush();
      expect(messaging.connectWithVisitorToken).toHaveBeenCalledOnceWith(visitorSource('v-1'));
    });

    it('identity change → switchIdentity with the new visitor token source', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      visitor.emit(session('v-2', 3));
      await flush();
      expect(messaging.switchIdentity).toHaveBeenCalledOnceWith('Bearer jwt-3', visitorSource('v-2'));
    });

    it('a session end cancels a pending visitor connect', () => {
      (component as any).endAuthSession();
      expect(messaging.cancelVisitorConnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('dual mode, real MQTT auth service, fake chat client (Review Focus 3)', () => {
    let chatClient: any;
    let tokenCalls: Array<{ resolve: (b: string) => void }>;

    beforeEach(() => {
      chatClient = jasmine.createSpyObj('chatClient', ['connect', 'onDisconnect', 'close', 'setTokenProvider']);
      chatClient.close.and.callFake((cb: any) => { chatClient.topic_inbox = null; if (cb) { cb(); } });
      const real = new MQTTAuthService(TestBed.inject(HttpClient), { chatClient } as any, storage as any);
      real.setBaseUrl(API);
      real.initialize();
      component.messagingAuthService = real;
      spyOn(component as any, 'initConversationsHandler').and.stub();
      spyOn(component as any, 'startUI').and.stub();
      spyOn(component as any, 'initAudioNotification').and.stub();
      component.typingService = jasmine.createSpyObj('TypingService', ['initialize']);
      spyOn((component as any).tiledeskRequestsService, 'initialize').and.stub();
      component.uploadService = jasmine.createSpyObj('UploadService', ['initialize']);
      initAuth('dual');
      component.g.autoStart = false;
      (component as any).setAuthSubscription();
      tokenCalls = [];
      visitor.token.and.callFake(() => new Promise<string>((resolve) => tokenCalls.push({ resolve })));
    });

    it('connects with the visitor token itself (no createCustomToken request)', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      http.expectNone(API + 'chat21/native/auth/createCustomToken');
      tokenCalls.shift().resolve('Bearer jwt-1');
      await flush();
      expect(chatClient.connect).toHaveBeenCalledOnceWith('v-1', 'jwt-1', jasmine.any(Function));
      expect(loggedText()).not.toContain('jwt-1');
    });

    it('a refused CONNACK (broker without Keycloak keys) → LIVE_MESSAGES_UNAVAILABLE notice', async () => {
      visitor.resolveWith('start', session('v-1', 1));
      (component as any).authenticate();
      await flush();
      tokenCalls.shift().resolve('Bearer jwt-1');
      await flush();
      chatClient.onDisconnect.calls.mostRecent().args[0]('refused');
      expect(component.isShowErrorMessage).toBeTrue();
      expect(component.errorKeyMessage).toBe('LIVE_MESSAGES_UNAVAILABLE');
    });
  });

  describe('legacy mode: every entry point calls exactly today\'s endpoints with today\'s headers', () => {
    beforeEach(() => initAuth(undefined));

    afterEach(() => {
      expect(visitor.start).not.toHaveBeenCalled();
      expect(visitor.exchange).not.toHaveBeenCalled();
      expect(visitor.end).not.toHaveBeenCalled();
      expect(visitor.onToken).not.toHaveBeenCalled();
    });

    it('authenticate() without a token → POST auth/signinAnonymously; createCustomToken with the guest JWT', async () => {
      (component as any).authenticate();
      const req = http.expectOne(API + 'auth/signinAnonymously');
      expect(req.request.body).toEqual({ id_project: PROJECT });
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush({ success: true, token: LEGACY_TOKEN, user: { _id: 'guest-1', firstname: 'Guest' } });
      await flush();
      expect(messaging.createCustomToken).toHaveBeenCalledOnceWith(LEGACY_TOKEN);
      expect(storage.getItem('tiledeskToken')).toBe(LEGACY_TOKEN);
    });

    it('authenticate(): signinAnonymously success:false is caught (no createCustomToken)', async () => {
      (component as any).authenticate();
      http.expectOne(API + 'auth/signinAnonymously').flush({ success: false });
      await flush();
      expect(messaging.createCustomToken).not.toHaveBeenCalled();
    });

    it('BSAuthStateChanged copies the stored tiledeskToken; authenticate() → auth/signinWithCustomToken', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      (component as any).setAuthSubscription();
      component.g.autoStart = true;
      messaging.BSAuthStateChanged.next('offline');
      expect(component.g.tiledeskToken).toBe(LEGACY_TOKEN);
      const req = http.expectOne(API + 'auth/signinWithCustomToken');
      expect(req.request.headers.get('Authorization')).toBe(LEGACY_TOKEN);
      req.flush({ success: true, token: LEGACY_TOKEN, user: { _id: 'guest-1' } });
      await flush();
      expect(messaging.createCustomToken).toHaveBeenCalledOnceWith(LEGACY_TOKEN);
    });

    it('sourcePage is the host page URL as today (tiledesk_jwt included)', () => {
      hostPage(HOST_URL);
      expect((component as any).setAttributesFromStorageService().sourcePage).toBe(HOST_URL);
    });

    it('?tiledesk_jwt= is stored as tiledeskToken and used as the token (today)', () => {
      component.g.jwt = LEGACY_TOKEN;
      (component as any).applyJwtFromUrl();
      expect(storage.getItem('tiledeskToken')).toBe(LEGACY_TOKEN);
      expect(component.g.tiledeskToken).toBe(LEGACY_TOKEN);
    });

    it('window.tiledesk.signInWithCustomToken → auth/signinWithCustomToken; createCustomToken with the input token', async () => {
      const p = (component as any).signInWithCustomToken(LEGACY_TOKEN);
      const req = http.expectOne(API + 'auth/signinWithCustomToken');
      expect(req.request.headers.get('Authorization')).toBe(LEGACY_TOKEN);
      req.flush({ success: true, token: 'JWT server-token', user: { _id: 'user-1' } });
      await p;
      expect(messaging.createCustomToken).toHaveBeenCalledOnceWith(LEGACY_TOKEN);
    });

    it('window.tiledesk.signInAnonymous → auth/signinAnonymously', async () => {
      const p = (component as any).signInAnonymous();
      http.expectOne(API + 'auth/signinAnonymously').flush({ success: true, token: LEGACY_TOKEN, user: { _id: 'guest-2' } });
      await p;
      expect(messaging.createCustomToken).toHaveBeenCalledOnceWith(LEGACY_TOKEN);
    });

    it('recoverFromRejectedToken() → drops the stored token and signs in anonymously again', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      expect(component.recoverFromRejectedToken()).toBeTrue();
      expect(storage.getItem('tiledeskToken')).toBeNull();
      http.expectOne(API + 'auth/signinAnonymously').flush({ success: true, token: LEGACY_TOKEN, user: { _id: 'guest-3' } });
      await flush();
      expect(visitor.renewNow).not.toHaveBeenCalled();
    });

    it('signOut() while not logged in keeps today\'s gate (nothing happens)', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      component.g.isLogged = false;
      await component.signOut();
      expect(storage.getItem('tiledeskToken')).toBe(LEGACY_TOKEN);
      expect(messaging.logout).not.toHaveBeenCalled();
    });

    it('signOut() → today\'s logOut (legacy keys removed), no visitor session', async () => {
      storage.setItem('tiledeskToken', LEGACY_TOKEN);
      component.g.isLogged = true;
      await component.signOut();
      expect(storage.getItem('tiledeskToken')).toBeNull();
      expect(messaging.logout).toHaveBeenCalled();
    });

    it('idle reconnect → createCustomToken(g.tiledeskToken) as today', () => {
      component.g.tiledeskToken = LEGACY_TOKEN;
      (component as any).reconnectMessaging();
      expect(messaging.createCustomToken).toHaveBeenCalledOnceWith(LEGACY_TOKEN);
    });
  });

  describe('R10: wake check keeps g.tiledeskToken fresh for launch.js /events', () => {
    function nearExpiry(visitorId: string, n: number) {
      return { ...session(visitorId, n), expiresAt: Date.now() + 30000 };
    }

    // today's title/presence handler of document:visibilitychange is out of scope here
    beforeEach(() => spyOn(component, 'visibilitychange').and.stub());
    afterEach(() => component.ngOnDestroy());

    async function signIn(s: any) {
      visitor.resolveWith('start', s);
      (component as any).authenticate();
      await flush();
    }

    it('visitor session, token within 60 s of expiry: visibilitychange → token() renews; g.tiledeskToken is the new bearer', async () => {
      initAuth('keycloak');
      await signIn(nearExpiry('v-1', 1));
      expect(component.g.tiledeskToken).toBe('Bearer jwt-1');
      visitor.token.and.callFake(async () => { visitor.emit(session('v-1', 2)); return 'Bearer jwt-2'; });
      document.dispatchEvent(new Event('visibilitychange'));
      await flush();
      expect(visitor.token).toHaveBeenCalledTimes(1);
      expect(component.g.tiledeskToken).toBe('Bearer jwt-2');
    });

    it('window focus does the same', async () => {
      initAuth('dual');
      await signIn(nearExpiry('v-1', 1));
      visitor.token.and.callFake(async () => { visitor.emit(session('v-1', 2)); return 'Bearer jwt-2'; });
      window.dispatchEvent(new Event('focus'));
      await flush();
      expect(visitor.token).toHaveBeenCalledTimes(1);
      expect(component.g.tiledeskToken).toBe('Bearer jwt-2');
    });

    it('token far from expiry, or no visitor session yet: no token() call', async () => {
      initAuth('keycloak');
      window.dispatchEvent(new Event('focus'));
      visitor.emit(session('v-1', 1));
      document.dispatchEvent(new Event('visibilitychange'));
      await flush();
      expect(visitor.token).not.toHaveBeenCalled();
    });

    it('a failing token() on wake is swallowed (no sign-out)', async () => {
      initAuth('keycloak');
      visitor.emit(nearExpiry('v-1', 1));
      visitor.token.and.returnValue(Promise.reject(new VisitorSessionEnded()));
      const signOut = spyOn(component, 'signOut').and.callThrough();
      window.dispatchEvent(new Event('focus'));
      await flush();
      expect(signOut).not.toHaveBeenCalled();
    });

    it('legacy mode: no wake listener effect', async () => {
      initAuth('legacy');
      visitor.emit(nearExpiry('v-1', 1));
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      await flush();
      expect(visitor.token).not.toHaveBeenCalled();
      expect(visitor.current).not.toHaveBeenCalled();
    });

    it('initAuth twice registers the listeners once', async () => {
      initAuth('keycloak');
      initAuth('keycloak');
      visitor.emit(nearExpiry('v-1', 1));
      visitor.token.and.returnValue(Promise.resolve('Bearer jwt-1'));
      window.dispatchEvent(new Event('focus'));
      await flush();
      expect(visitor.token).toHaveBeenCalledTimes(1);
    });
  });
});
