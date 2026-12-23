import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Triggerhandler } from './../chat21-core/utils/triggerHandler';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { GlobalSettingsService } from './providers/global-settings.service';
import { provideHttpClientTesting } from '@angular/common/http/testing';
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
import { VoiceAutoStartService } from './providers/voice/voice-auto-start.service';
import { fakeAsync, tick } from '@angular/core/testing';


import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { of } from 'rxjs';
import { LocalSessionStorage } from 'src/chat21-core/providers/localSessionStorage';
import { UserModel } from 'src/chat21-core/models/user';
 
describe('AppComponent', () => {
  let component: AppComponent;
  let fixture: ComponentFixture<AppComponent>;
  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  const customLogger = new CustomLogger(ngxlogger);
  
  beforeEach(waitForAsync(() => {
    LoggerInstance.setInstance(customLogger);
    spyOn(AppComponent.prototype, 'ngAfterViewInit').and.stub();
    TestBed.configureTestingModule({
    declarations: [
        AppComponent
    ],
    imports: [RouterTestingModule,
        TranslateModule.forRoot()],
    schemas: [NO_ERRORS_SCHEMA],
    providers: [
        Globals,
        Triggerhandler,
        GlobalSettingsService,
        AppStorageService,
        AppConfigService,
        TranslatorService,
        CustomTranslateService,
        ChatManager,
        ConversationsHandlerService,
        ConversationHandlerBuilderService,
        ArchivedConversationsHandlerService,
        TiledeskRequestsService,
        TiledeskAuthService,
        MessagingAuthService,
        ImageRepoService,
        TypingService,
        PresenceService,
        UploadService,
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting()
    ]
}).compileComponents();
  }));

  beforeEach(() => {
    spyOn(TestBed.inject(GlobalSettingsService), 'getProjectParametersById').and.returnValue(
      of({ project: null }) as any,
    );
    spyOn(TestBed.inject(GlobalSettingsService), 'manageLoadingDomains').and.returnValue(true);

    const translator = TestBed.inject(TranslatorService);
    spyOn(translator, 'initI18n').and.returnValue(Promise.resolve(undefined));
    spyOn(translator, 'translate').and.stub();
    spyOn(translator, 'getLanguage').and.returnValue('en');

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the app', () => {
    expect(component).toBeTruthy();
  });

  describe('voiceAutoStart: first message of the single conversation (v2)', () => {
    let trigger: jasmine.Spy;
    beforeEach(() => {
      spyOn(component as any, 'setStoredRecipientId').and.stub();
      trigger = spyOn(component as any, 'triggerNewConversationEvent').and.stub();
      component.g.hiddenMessage = null;
      const storage = TestBed.inject(AppStorageService) as any;
      storage.getItem = () => null;
      storage.setItem = () => undefined;
    });
    const turnOn = (on: boolean) => {
      component.g.voiceAutoStart = on;
      component.g.singleConversation = true;
      component.g.showAudioStreamFooterButton = true;
    };

    it('off: the first message leaves at once, with voice_mode false', () => {
      turnOn(false);
      (component as any).startNewConversation();
      expect(trigger).toHaveBeenCalledTimes(1);
      expect((component as any).setAttributesFromStorageService()['voice_mode']).toBe(false);
    });

    it('on: the first message carries voice_mode true and leaves once the voice session has been tried', fakeAsync(() => {
      turnOn(true);
      expect((component as any).setAttributesFromStorageService()['voice_mode']).toBe(true);
      (component as any).startNewConversation();
      tick();
      expect(trigger).not.toHaveBeenCalled();
      TestBed.inject(VoiceAutoStartService).settle(component.g.recipientId);
      tick();
      expect(trigger).toHaveBeenCalledWith(component.g.recipientId);
    }));

    it('on: the first message never waits more than 15 seconds', fakeAsync(() => {
      turnOn(true);
      (component as any).startNewConversation();
      tick(14999);
      expect(trigger).not.toHaveBeenCalled();
      tick(1);
      expect(trigger).toHaveBeenCalledTimes(1);
    }));
  });

  describe('suggested question picked in the home (v2)', () => {
    beforeEach(() => {
      spyOn(component as any, 'setStoredRecipientId').and.stub();
      spyOn(component as any, 'triggerNewConversationEvent').and.stub();
      component.g.departments = [];
      component.g.attributes = {};
      component.g.preChatForm = false;
      component.g.hiddenMessage = null;
    });

    it('without pre-chat form: starts a new conversation and binds the question to it', () => {
      component.onSuggestedQuestion('Quanto costa?');
      expect(component.g.pendingFirstMessage).toBe('Quanto costa?');
      expect(component.g.recipientId).toBeTruthy();
      expect(component.g.pendingFirstMessageRecipient).toBe(component.g.recipientId);
    });

    it('with pre-chat form: the question waits, and is bound when the form is completed', () => {
      component.g.preChatForm = true;
      component.onSuggestedQuestion('Quanto costa?');
      expect(component.g.pendingFirstMessage).toBe('Quanto costa?');
      expect(component.g.pendingFirstMessageRecipient).toBeNull();

      component.onPrechatFormComplete();
      expect(component.g.pendingFirstMessageRecipient).toBe(component.g.recipientId);
    });

    it('a question left behind (form abandoned) is dropped by the next new conversation', () => {
      component.g.preChatForm = true;
      component.onSuggestedQuestion('Quanto costa?');
      component.g.preChatForm = false;
      component.onNewConversation();
      expect(component.g.pendingFirstMessage).toBeNull();
      expect(component.g.pendingFirstMessageRecipient).toBeNull();
    });

    it('"Nuova conversazione" and the other paths: no question', () => {
      component.onNewConversation();
      expect(component.g.pendingFirstMessage).toBeNull();
      expect(component.g.pendingFirstMessageRecipient).toBeNull();
    });
  });

  describe('recipientId ownership', () => {
    let storage: LocalSessionStorage;
    let tiledeskAuthService: TiledeskAuthService;
    const guestB = { uid: 'user-B', firstname: 'Guest', lastname: '', email: '' } as UserModel;

    beforeEach(() => {
      localStorage.clear();
      storage = new LocalSessionStorage();
      storage.initialize('widget_sv5', 'local', 'proj-123');
      (component as any).appStorageService = storage;
      storage.setItem('recipientId', 'support-group-proj-123-of-A');
      storage.setItem('recipientIdOwner', 'user-A');
      component.g.recipientId = 'support-group-proj-123-of-A';
      component.g.attributes = {};

      tiledeskAuthService = TestBed.inject(TiledeskAuthService);
      spyOn(tiledeskAuthService, 'signInAnonymously').and.returnValue(Promise.resolve('JWT token-B'));
      spyOn(tiledeskAuthService, 'getCurrentUser').and.returnValue(guestB);
      component.messagingAuthService = jasmine.createSpyObj('MessagingAuthService', ['createCustomToken']);
      component.chatManager.initialize();
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('window.Tiledesk("signInAnonymous") removes recipientId and recipientIdOwner', async () => {
      await (component as any).signInAnonymous();
      expect(storage.getItem('recipientId')).toBeNull();
      expect(storage.getItem('recipientIdOwner')).toBeNull();
      expect(component.g.recipientId).toBeNull();
    });

    it('authenticate() without a token signs in anonymously and removes recipientId and recipientIdOwner', async () => {
      component.g.tiledeskToken = null;
      (component as any).authenticate();
      await Promise.resolve();
      await Promise.resolve();
      expect(tiledeskAuthService.signInAnonymously).toHaveBeenCalled();
      expect(storage.getItem('recipientId')).toBeNull();
      expect(storage.getItem('recipientIdOwner')).toBeNull();
      expect(component.g.recipientId).toBeNull();
    });

    it('startUI() does not reopen a conversation stored by another user', () => {
      component.g.recipientId = null;
      component.g.singleConversation = false;
      component.g.departments = [];
      spyOn(component as any, 'triggerOnViewInit').and.stub();
      spyOn(component.g, 'setParentBodyStyleMobile').and.stub();
      spyOn(component.g, 'setElementStyle').and.stub();
      (component as any).startUI();
      expect(component.g.recipientId).not.toBe('support-group-proj-123-of-A');
      expect(storage.getItem('recipientId')).not.toBe('support-group-proj-123-of-A');
    });
  });

  describe('singleConversation retention validation', () => {
    let storage: LocalSessionStorage;

    beforeEach(() => {
      localStorage.clear();
      storage = new LocalSessionStorage();
      storage.initialize('widget_sv5', 'local', 'proj-123');
      (component as any).appStorageService = storage;
      component.g.singleConversation = true;
      component.g.recipientId = null;
      component.g.senderId = 'user-A';
      component.g.attributes = {};
      spyOn(component as any, 'startUI').and.stub();
      spyOn(component as any, 'showWidget').and.stub();
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('manageWidgetSingleConversation() discards old conversation when deleted from Tiledesk DB', async () => {
      storage.setItem('recipientId', 'support-group-proj-123-old');
      storage.setItem('recipientIdOwner', 'user-A');
      (component as any).conversationsHandlerService = {
        getLastConversation: (cb: any) => cb({ uid: 'support-group-proj-123-old' }, null),
      };
      spyOn((component as any).tiledeskRequestsService, 'getMyRequests').and.resolveTo({ requests: [] });

      component.manageWidgetSingleConversation();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.g.recipientId).toBeNull();
      expect(storage.getItem('recipientId')).toBeNull();
      expect((component as any).startUI).toHaveBeenCalled();
    });

    it('manageWidgetSingleConversation() reopens conversation when still active on Tiledesk DB', async () => {
      (component as any).conversationsHandlerService = {
        getLastConversation: (cb: any) => cb({ uid: 'support-group-proj-123-active' }, null),
      };
      spyOn((component as any).tiledeskRequestsService, 'getMyRequests').and.resolveTo({
        requests: [{ request_id: 'support-group-proj-123-active' }],
      });

      component.manageWidgetSingleConversation();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.g.recipientId).toBe('support-group-proj-123-active');
      expect(storage.getItem('recipientId')).toBe('support-group-proj-123-active');
      expect((component as any).startUI).toHaveBeenCalled();
    });

    describe('openCloseWidget() with a stored conversation', () => {
      const old = 'support-group-proj-123-old';
      let answer: (res: { requests: any[] }) => void;
      let newConversation: jasmine.Spy;

      beforeEach(() => {
        storage.setItem('recipientId', old);
        storage.setItem('recipientIdOwner', 'user-A');
        component.g.isOpen = false;
        component.g.isLogged = true;
        component.loading = false;
        spyOn(component as any, 'getCurrentUid').and.returnValue('user-A');
        spyOn(component as any, 'enforceMobileFullscreenOnOpen').and.stub();
        spyOn(component as any, 'triggerOnOpenEvent').and.stub();
        spyOn(component as any, 'triggerOnCloseEvent').and.stub();
        spyOn(component.g, 'setIsOpen').and.callFake((val: boolean) => { component.g.isOpen = val; });
        newConversation = spyOn(component, 'onNewConversation').and.stub();
        spyOn((component as any).tiledeskRequestsService, 'getMyRequests').and.returnValue(
          new Promise((resolve) => (answer = resolve)),
        );
      });

      it('shows the loading until the check ends, then starts a new conversation if it was deleted', fakeAsync(() => {
        component.openCloseWidget();
        expect(component.loading).toBeTrue();
        expect(newConversation).not.toHaveBeenCalled();
        answer({ requests: [] });
        tick(100);
        expect(component.loading).toBeFalse();
        expect(storage.getItem('recipientId')).toBeNull();
        expect(newConversation).toHaveBeenCalledTimes(1);
      }));

      it('reopens it if it still exists', fakeAsync(() => {
        component.openCloseWidget();
        answer({ requests: [{ request_id: old }] });
        tick(100);
        expect((component as any).startUI).toHaveBeenCalled();
        expect(newConversation).not.toHaveBeenCalled();
      }));

      it('does not start a conversation if the widget is closed before the check ends', fakeAsync(() => {
        component.openCloseWidget();
        component.openCloseWidget();
        answer({ requests: [] });
        tick(100);
        expect(component.loading).toBeFalse();
        expect(newConversation).not.toHaveBeenCalled();
      }));
    });
  });

  describe('keyboard: Esc closes the widget (WCAG 2.1.2)', () => {
    const esc = (target: HTMLElement) => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      Object.defineProperty(event, 'target', { value: target });
      return event;
    };

    it('closes the open widget', () => {
      component.g.isOpen = true;
      const spy = spyOn(component, 'onCloseWidget');
      component.onPanelEscape(esc(document.createElement('textarea')));
      expect(spy).toHaveBeenCalled();
    });

    it('leaves it to a window inside the widget (preview, emoji, rating)', () => {
      component.g.isOpen = true;
      const spy = spyOn(component, 'onCloseWidget');
      const modal = document.createElement('div');
      modal.setAttribute('aria-modal', 'true');
      const inner = document.createElement('button');
      modal.appendChild(inner);
      component.onPanelEscape(esc(inner));
      expect(spy).not.toHaveBeenCalled();
    });

    it('does nothing when another handler already used the key', () => {
      component.g.isOpen = true;
      const spy = spyOn(component, 'onCloseWidget');
      const event = esc(document.createElement('div'));
      event.preventDefault();
      component.onPanelEscape(event);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('no prechat form flash while a single conversation starts', () => {
    beforeEach(() => {
      spyOn(component as any, 'triggerOnViewInit').and.stub();
      spyOn(component.g, 'setParentBodyStyleMobile').and.stub();
      spyOn(component.g, 'setElementStyle').and.stub();
    });

    it('the prechat form starts closed', () => {
      const g = new Globals();
      g.initDefafultParameters();
      expect(g.isOpenPrechatForm).toBeFalse();
    });

    it('an authenticated user waiting for startUI() sees no prechat form', () => {
      const g = new Globals();
      g.initDefafultParameters();
      component.g.isOpenPrechatForm = g.isOpenPrechatForm;
      component.g.senderId = 'user-A';
      component.g.isOpen = true;
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('chat-prechat-form')).toBeNull();
    });

    it('waiting for startUI() with the panel open shows the loading overlay, not the home', () => {
      component.g.isOpen = true;
      component.isOpenHome = true;
      component.loading = false;
      (component as any).holdViewUntilStartUI();
      expect(component.isOpenHome).toBeFalse();
      expect(component.g.isOpenPrechatForm).toBeFalse();
      expect(component.loading).toBeTrue();
    });

    it('waiting for startUI() with the panel closed shows no overlay', () => {
      component.g.isOpen = false;
      component.loading = false;
      (component as any).holdViewUntilStartUI();
      expect(component.loading).toBeFalse();
    });

    it('startUI() hides the overlay and opens the new conversation', () => {
      component.g.isOpen = true;
      component.g.recipientId = null;
      component.g.singleConversation = true;
      component.g.restartConversation = true;
      component.g.preChatForm = false;
      component.g.departments = [];
      spyOn(component as any, 'getStoredRecipientId').and.returnValue(null);
      spyOn(component as any, 'startNewConversation').and.stub();
      (component as any).holdViewUntilStartUI();
      (component as any).startUI();
      expect(component.loading).toBeFalse();
      expect(component.g.isOpenPrechatForm).toBeFalse();
      expect(component.isOpenConversation).toBeTrue();
    });
  });

  // it(`should have as title 'widget'`, () => {
  //   expect(component.title).toEqual('widget');
  // });

  // it('should render title in a h1 tag', () => {
  //   const fixture = TestBed.createComponent(AppComponent);
  //   fixture.detectChanges();
  //   const compiled = fixture.debugElement.nativeElement;
  //   expect(compiled.querySelector('h1').textContent).toContain('Welcome to widget!');
  // });
});
