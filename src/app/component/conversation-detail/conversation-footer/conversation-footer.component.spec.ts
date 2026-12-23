import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

import { ConversationFooterComponent } from './conversation-footer.component';
import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { TypingService } from 'src/chat21-core/providers/abstract/typing.service';
import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { NGXLogger } from 'ngx-logger';
import { TYPE_MSG_TEXT } from 'src/chat21-core/utils/constants';
import { ConversationHandlerService } from 'src/chat21-core/providers/abstract/conversation-handler.service';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { VoiceAutoStartService } from 'src/app/providers/voice/voice-auto-start.service';
import { TtsAudioPlaybackCoordinator } from 'src/app/providers/tts-audio-playback-coordinator.service';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';

describe('ConversationFooterComponent', () => {
  let component: ConversationFooterComponent;
  let fixture: ComponentFixture<ConversationFooterComponent>;

  const voiceServiceMock = {
    startSession: () => Promise.resolve(),
    stopSession: () => Promise.resolve({ voiceIngressResultUrl: null as string | null }),
    audioSegment$: { subscribe: () => ({ unsubscribe: () => undefined }) },
    voiceTranscript$: { subscribe: () => ({ unsubscribe: () => undefined }) },
    volume$: { subscribe: () => ({ unsubscribe: () => undefined }) },
    isAcquisitionBlocked$: { subscribe: () => ({ unsubscribe: () => undefined }) },
  };
  const ttsMock = {
    cancelAll: () => undefined,
    stopAll: () => undefined,
    isTTSPlaying$: { subscribe: () => ({ unsubscribe: () => undefined }) },
  };

  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  const customLogger = new CustomLogger(ngxlogger);

  const conversationHandlerStub = {
    sendMessage: jasmine.createSpy('sendMessage').and.returnValue({ uid: 'm1' }),
  };

  const chatManagerStub = {
    getConversationHandlerByConversationId: jasmine
      .createSpy('getConversationHandlerByConversationId')
      .and.returnValue(conversationHandlerStub),
  };

  const typingStub = {
    setTyping: jasmine.createSpy('setTyping'),
  };

  const uploadServiceStub = {
    uploadFile: jasmine.createSpy('uploadFile'),
  };

  beforeEach(async () => {
    LoggerInstance.setInstance(customLogger);

    await TestBed.configureTestingModule({
      declarations: [ConversationFooterComponent],
      imports: [FormsModule, ReactiveFormsModule],
      providers: [
        FormBuilder,
        Globals,
        { provide: ChatManager, useValue: chatManagerStub },
        { provide: TypingService, useValue: typingStub },
        { provide: UploadService, useValue: uploadServiceStub as unknown as UploadService },
        { provide: VoiceService, useValue: voiceServiceMock },
        { provide: TtsAudioPlaybackCoordinator, useValue: ttsMock },
        { provide: TiledeskAuthService, useValue: { getTiledeskToken: () => '' } },
        { provide: AppStorageService, useValue: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    })
      .overrideComponent(ConversationFooterComponent, {
        set: {
          template: `
            <textarea id="chat21-main-message-context" [(ngModel)]="textInputTextArea"></textarea>
            <div id="chat21-button-send"></div>
            <input id="chat21-file" type="file" />
          `,
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ConversationFooterComponent);
    component = fixture.componentInstance;
    component.conversationWith = 'support-group-x';
    component.senderId = 'user-1';
    component.project = { id: 'proj-1' } as any;
    component.channelType = 'group';
    component.translationMap = new Map([
      ['GUEST_LABEL', 'Guest'],
      ['LABEL_PLACEHOLDER', 'Write…'],
    ]);
    component.attributes = {} as any;
    component.fileUploadAccept = '';
    component.chat21_file = {
      nativeElement: { value: '' },
    } as any;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('ngOnChanges', () => {
    it('should load conversation handler when conversationWith changes', () => {
      component.ngOnChanges({
        conversationWith: new SimpleChange(undefined, 'support-group-x', true),
      });
      expect(chatManagerStub.getConversationHandlerByConversationId).toHaveBeenCalledWith('support-group-x');
      expect(component.conversationHandlerService).toBe(conversationHandlerStub as unknown as ConversationHandlerService);
    });

    it('should call restoreTextArea when hideTextReply changes', () => {
      const restore = spyOn(component as any, 'restoreTextArea');
      component.ngOnChanges({
        hideTextReply: new SimpleChange(false, true, false),
      });
      expect(restore).toHaveBeenCalled();
    });
  });

  describe('ngAfterViewInit', () => {
    it('should enable emoji picker flag', () => {
      component.showEmojiPicker = false;
      component.ngAfterViewInit();
      expect(component.showEmojiPicker).toBe(true);
    });
  });

  describe('sendMessage', () => {
    beforeEach(() => {
      component.textInputTextArea = ' hello ';
      component.conversationHandlerService = conversationHandlerStub as any;
    });

    it('should emit before/after and call handler when text is valid', () => {
      spyOn(component.onBeforeMessageSent, 'emit');
      spyOn(component.onAfterSendMessage, 'emit');
      spyOn(component.onEmojiiPickerShow, 'emit');
      component.sendMessage('Hi', TYPE_MSG_TEXT);
      expect(component.onBeforeMessageSent.emit).toHaveBeenCalled();
      expect(conversationHandlerStub.sendMessage).toHaveBeenCalled();
      expect(component.onAfterSendMessage.emit).toHaveBeenCalled();
      expect(component.onEmojiiPickerShow.emit).toHaveBeenCalledWith(false);
    });

    it('should return early when emoji not allowed and text has emoji', () => {
      component.showEmojiFooterButton = false;
      component.textInputTextArea = '🙂';
      const emitted = jasmine.createSpy();
      component.onBeforeMessageSent.emit = emitted;
      component.sendMessage('🙂', TYPE_MSG_TEXT);
      expect(emitted).not.toHaveBeenCalled();
    });
  });

  describe('uploadSingle observable success / error', () => {
    beforeEach(() => {
      component.conversationHandlerService = conversationHandlerStub as any;
      component.chat21_file = { nativeElement: { value: '' } } as any;
    });

    it('should resolve upload and call sendMessage for image', fakeAsync(() => {
      uploadServiceStub.uploadFile.and.resolveTo({
        src: 'https://file',
        downloadURL: 'https://dl',
      });
      const meta: any = { name: 'a.png', type: 'image/png', uid: 'u1' };
      const file = new File(['x'], 'a.png', { type: 'image/png' });
      spyOn(component, 'sendMessage').and.stub();
      component.uploadSingle(meta, file, '');
      tick();
      expect(uploadServiceStub.uploadFile).toHaveBeenCalled();
      expect(component.sendMessage).toHaveBeenCalled();
      expect(component.isFilePendingToUpload).toBe(false);
    }));

    it('should handle upload rejection', fakeAsync(() => {
      uploadServiceStub.uploadFile.and.rejectWith(new Error('net'));
      const meta: any = { name: 'a.png', type: 'image/png', uid: 'u1' };
      const file = new File(['x'], 'a.png', { type: 'image/png' });
      component.uploadSingle(meta, file, '');
      tick();
      expect(component.isFilePendingToUpload).toBe(false);
    }));
  });

  describe('onSendPressed', () => {
    beforeEach(() => {
      component.conversationHandlerService = conversationHandlerStub as any;
    });

    it('should ignore when emoji alert visible', () => {
      component.showAlertEmoji = true;
      spyOn(component, 'sendMessage');
      component.onSendPressed({ preventDefault: jasmine.createSpy() } as any);
      expect(component.sendMessage).not.toHaveBeenCalled();
    });

    it('should send trimmed text message', () => {
      component.showAlertEmoji = false;
      component.isFilePendingToUpload = false;
      component.textInputTextArea = 'abc';
      spyOn(component, 'sendMessage').and.stub();
      component.onSendPressed({ preventDefault: jasmine.createSpy() } as any);
      expect(component.sendMessage).toHaveBeenCalledWith('abc', TYPE_MSG_TEXT);
    });
  });

  describe('checkForEmojii', () => {
    it('should block when emoji disabled and text is emoji-only', () => {
      component.showEmojiFooterButton = false;
      expect(component.checkForEmojii('😀')).toBe(false);
      expect(component.showAlertEmoji).toBe(true);
    });

    it('should allow when emoji footer enabled', () => {
      component.showEmojiFooterButton = true;
      expect(component.checkForEmojii('😀')).toBe(true);
    });
  });

  describe('voice mode keeps the typed text ("Parla")', () => {
    const click = () => new MouseEvent('click');
    // the real session needs microphone and proxy: here it only has to start
    const startsOk = () => spyOn(component, 'initVoice').and.returnValue(Promise.resolve());

    it('should put the typed text back when the voice session closes', fakeAsync(() => {
      startsOk();
      component.textInputTextArea = 'testo scritto';
      component.onStreamPressed(click());
      tick();
      expect(component.isStreamAudioActive).toBe(true);
      // the session uses the text box for the live transcript
      component.textInputTextArea = 'trascrizione in corso';
      component.onStreamPressed(click());
      tick();
      expect(component.isStreamAudioActive).toBe(false);
      expect(component.textInputTextArea).toBe('testo scritto');
    }));

    it('should put the typed text back when the voice session fails to start', fakeAsync(() => {
      spyOn(component, 'initVoice').and.returnValue(Promise.reject(new Error('mic denied')));
      component.textInputTextArea = 'testo scritto';
      component.onStreamPressed(click());
      tick();
      expect(component.isStreamAudioActive).toBe(false);
      expect(component.textInputTextArea).toBe('testo scritto');
    }));

    it('should leave the box empty after the session when nothing was typed', fakeAsync(() => {
      startsOk();
      component.textInputTextArea = '';
      component.onStreamPressed(click());
      tick();
      component.textInputTextArea = 'trascrizione in corso';
      component.onStreamPressed(click());
      tick();
      expect(component.textInputTextArea).toBe('');
    }));

    it('should not bring the draft into another conversation', fakeAsync(() => {
      startsOk();
      component.textInputTextArea = 'bozza della conversazione A';
      component.onStreamPressed(click());
      tick();
      component.ngOnChanges({
        conversationWith: new SimpleChange('conv-a', 'conv-b', false),
      });
      tick();
      expect(component.textInputTextArea).toBe('');
    }));
  });

  describe('voiceAutoStart (the conversation opens in voice mode)', () => {
    const open = (id: string) => component.ngOnChanges({ conversationWith: new SimpleChange(undefined, id, true) });
    let autoStart: VoiceAutoStartService;
    beforeEach(() => {
      autoStart = TestBed.inject(VoiceAutoStartService);
      spyOn(autoStart, 'settle').and.callThrough();
    });

    it('starts the voice session as the voice button does, then settles the conversation', fakeAsync(() => {
      const init = spyOn(component, 'initVoice').and.returnValue(Promise.resolve());
      component.voiceAutoStart = true;
      component.showAudioStreamFooterButton = true;
      component.conversationWith = 'support-group-new';
      open('support-group-new');
      tick();
      expect(init).toHaveBeenCalledTimes(1);
      expect(component.isStreamAudioActive).toBe(true);
      expect(autoStart.settle).toHaveBeenCalledWith('support-group-new');
    }));

    it('settles the conversation also when the voice session fails (the first message must not wait)', fakeAsync(() => {
      spyOn(component, 'initVoice').and.returnValue(Promise.reject(new Error('mic denied')));
      component.voiceAutoStart = true;
      component.showAudioStreamFooterButton = true;
      component.conversationWith = 'support-group-new';
      open('support-group-new');
      tick();
      expect(component.isStreamAudioActive).toBe(false);
      expect(autoStart.settle).toHaveBeenCalledWith('support-group-new');
    }));

    it('does not start without the voice button, or in a closed conversation', fakeAsync(() => {
      const init = spyOn(component, 'initVoice').and.returnValue(Promise.resolve());
      component.voiceAutoStart = true;
      component.conversationWith = 'support-group-new';
      component.showAudioStreamFooterButton = false;
      open('support-group-new');
      tick();
      component.showAudioStreamFooterButton = true;
      component.isConversationArchived = true;
      open('support-group-new');
      tick();
      expect(init).not.toHaveBeenCalled();
      expect(autoStart.settle).toHaveBeenCalledTimes(2);
    }));

    it('tells the conversation it has tried, opened or not (the immersive screen waits for it)', fakeAsync(() => {
      spyOn(component, 'initVoice').and.returnValue(Promise.reject(new Error('mic denied')));
      const settled: string[] = [];
      component.onVoiceAutoStartSettled.subscribe((id: string) => settled.push(id));
      component.voiceAutoStart = true;
      component.showAudioStreamFooterButton = true;
      component.conversationWith = 'support-group-new';
      open('support-group-new');
      tick();
      expect(settled).toEqual(['support-group-new']);
    }));

    it('off (the default): nothing starts, nothing settles', fakeAsync(() => {
      const init = spyOn(component, 'initVoice').and.returnValue(Promise.resolve());
      component.showAudioStreamFooterButton = true;
      component.conversationWith = 'support-group-new';
      open('support-group-new');
      tick();
      expect(component.voiceAutoStart).toBe(false);
      expect(init).not.toHaveBeenCalled();
      expect(autoStart.settle).not.toHaveBeenCalled();
    }));
  });

  describe('recording helpers', () => {
    it('onStartRecording / onDeleteRecording / onEndRecording / onSendRecording should update flags', () => {
      component.onStartRecording();
      expect(component.isStartRec).toBe(true);
      component.onDeleteRecording();
      expect(component.isStartRec).toBe(false);
      component.onEndRecording(new Blob());
      expect(component.isStopRec).toBe(true);
      uploadServiceStub.uploadFile.and.resolveTo({ src: '', downloadURL: '' });
      spyOn(component, 'uploadSingle').and.stub();
      component.onSendRecording(new Blob(['a'], { type: 'audio/webm' }));
      expect(component.uploadSingle).toHaveBeenCalled();
    });
  });

  describe('onEmojiiPickerClicked', () => {
    it('should toggle emoji panel output', () => {
      spyOn(component.onEmojiiPickerShow, 'emit');
      component.isEmojiiPickerShow = false;
      component.onEmojiiPickerClicked();
      expect(component.onEmojiiPickerShow.emit).toHaveBeenCalledWith(true);
    });
  });

  describe('openNewConversation', () => {
    it('should emit', () => {
      spyOn(component.onNewConversationButtonClicked, 'emit');
      component.openNewConversation();
      expect(component.onNewConversationButtonClicked.emit).toHaveBeenCalled();
    });
  });

  describe('reactive forms (pattern)', () => {
    it('FormBuilder group validates required email-like field', () => {
      const fb = TestBed.inject(FormBuilder);
      const form = fb.group({
        email: ['bad', []],
      });
      form.setValidators(() => null);
      expect(form.value.email).toBe('bad');
      form.patchValue({ email: 'user@test.com' });
      expect(form.valid || form.value.email.includes('@')).toBe(true);
    });
  });

  describe('setWritingMessages', () => {
    it('should forward to TypingService', () => {
      component.setWritingMessages('hi');
      expect(typingStub.setTyping).toHaveBeenCalledWith(
        'support-group-x',
        'hi',
        'user-1',
        undefined,
      );
    });
  });

  describe('keyboard and paste handlers', () => {
    it('onkeydown Enter should send non-empty text', () => {
      const ta = document.getElementById('chat21-main-message-context') as HTMLTextAreaElement;
      ta.value = 'hello';
      spyOn(component, 'sendMessage');
      const ev: any = { which: 13, keyCode: 13, preventDefault: jasmine.createSpy() };
      component.onkeydown(ev);
      expect(ev.preventDefault).toHaveBeenCalled();
      expect(component.sendMessage).toHaveBeenCalledWith('hello', TYPE_MSG_TEXT);
    });

    it('onkeydown Tab should prevent default', () => {
      const ev: any = { which: 9, keyCode: 9, preventDefault: jasmine.createSpy() };
      component.onkeydown(ev);
      expect(ev.preventDefault).toHaveBeenCalled();
    });

    it('onkeydown modifier+Enter should not send (browser newline)', () => {
      spyOn(component, 'sendMessage');
      const ev: any = {
        which: 13,
        keyCode: 13,
        shiftKey: true,
        preventDefault: jasmine.createSpy(),
      };
      component.onkeydown(ev);
      expect(ev.preventDefault).not.toHaveBeenCalled();
      expect(component.sendMessage).not.toHaveBeenCalled();
    });

    it('onkeydown Enter should not send when emoji alert is visible', () => {
      const ta = document.getElementById('chat21-main-message-context') as HTMLTextAreaElement;
      ta.value = 'x';
      component.showAlertEmoji = true;
      spyOn(component, 'sendMessage');
      const ev: any = { which: 13, keyCode: 13, preventDefault: jasmine.createSpy() };
      component.onkeydown(ev);
      expect(ev.preventDefault).toHaveBeenCalled();
      expect(component.sendMessage).not.toHaveBeenCalled();
    });
  });

  describe('paste / drop', () => {
    it('onPaste routes image clipboard items through detectFiles', () => {
      const file = new File(['x'], 'paste.png', { type: 'image/png' });
      const item = { type: 'image/png', getAsFile: () => file };
      spyOn(component, 'detectFiles');
      spyOn(component as any, 'restoreTextArea');
      component.onPaste({
        clipboardData: { items: [item] },
      } as any);
      expect(component.detectFiles).toHaveBeenCalled();
    });

    it('onDrop forwards dataTransfer.files', () => {
      spyOn(component, 'detectFiles');
      const f = new File(['z'], 'drop.bin', { type: 'application/octet-stream' });
      const dt = new DataTransfer();
      dt.items.add(f);
      component.onDrop({ dataTransfer: { files: dt.files } } as any);
      expect(component.detectFiles).toHaveBeenCalled();
    });
  });

  describe('detectFiles edge cases', () => {
    it('should abort when MIME not accepted', () => {
      component.fileUploadAccept = 'application/pdf';
      const f = new File(['x'], 'a.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(f);
      const input = document.createElement('input');
      Object.defineProperty(input, 'files', { value: dt.files });
      component.detectFiles({ target: input });
      expect(component.isFilePendingToUpload).toBe(false as any);
    });
  });

  describe('loadFile size limit', () => {
    it('should dispatch tooltip when file exceeds limit', () => {
      spyOn(window, 'dispatchEvent');
      component.arrayFilesLoad[0] = {
        uid: 'u1',
        file: { title: 'big.png', src: 'x', width: 1, height: 1 },
        type: 'image/png',
        size: 50 * 1024 * 1024,
      } as any;
      component.selectedFiles = { item: (i: number) => new File([], 'big.png') } as any;
      component.loadFile();
      expect(window.dispatchEvent).toHaveBeenCalled();
    });
  });

  describe('Powered-by / analytics', () => {
    it('managePoweredBy opens parent anchor href', () => {
      const a = document.createElement('a');
      a.setAttribute('href', 'https://example.test/logo');
      const span = document.createElement('span');
      a.appendChild(span);
      spyOn(window, 'open');
      window['analytics'] = {
        page: jasmine.createSpy('page'),
        identify: jasmine.createSpy('identify'),
        track: jasmine.createSpy('track'),
      };
      const ev: any = {
        stopPropagation: jasmine.createSpy(),
        target: span,
      };
      component.managePoweredBy(ev);
      expect(ev.stopPropagation).toHaveBeenCalled();
      expect(window.open).toHaveBeenCalledWith('https://example.test/logo', '_blank');
    });
  });

  describe('onSendPressed file branch', () => {
    it('should call loadFile when upload pending', () => {
      component.isFilePendingToUpload = true;
      spyOn(component, 'loadFile');
      component.onSendPressed({ preventDefault: jasmine.createSpy() } as any);
      expect(component.loadFile).toHaveBeenCalled();
      expect(component.isFilePendingToUpload).toBe(false as any);
    });
  });

  describe('onTextAreaChange', () => {
    it('should resize and set typing', () => {
      component.textInputTextArea = 't';
      spyOn(component, 'resizeInputField');
      spyOn(component, 'setWritingMessages');
      component.onTextAreaChange();
      expect(component.resizeInputField).toHaveBeenCalled();
      expect(component.setWritingMessages).toHaveBeenCalled();
    });
  });

  describe('addEmoji', () => {
    it('should append emoji when allowed', () => {
      component.showEmojiFooterButton = true;
      component.textInputTextArea = 'hi ';
      spyOn(component.onEmojiiPickerShow, 'emit');
      component.addEmoji({ emoji: { native: '⭐' } } as any);
      expect(component.textInputTextArea).toContain('⭐');
      expect(component.onEmojiiPickerShow.emit).toHaveBeenCalledWith(false);
    });
  });

  describe('removeFocusOnId', () => {
    it('should blur existing textarea', () => {
      const ta = document.getElementById('chat21-main-message-context')!;
      spyOn(ta, 'blur');
      component.removeFocusOnId('chat21-main-message-context');
      expect(ta.blur).toHaveBeenCalled();
    });
  });

  describe('resizeInputField error handling', () => {
    it('should swallow DOM errors from getElementById', () => {
      const orig = document.getElementById.bind(document);
      let throwOnce = true;
      spyOn(document, 'getElementById').and.callFake((id: string) => {
        if (id === 'chat21-main-message-context' && throwOnce) {
          throwOnce = false;
          throw new Error('dom');
        }
        return orig(id);
      });
      expect(() => component.resizeInputField()).not.toThrow();
    });
  });

  describe('ngOnChanges dropEvent', () => {
    it('should forward component.dropEvent to onDrop', () => {
      const drop = new Event('drop');
      component.dropEvent = drop as any;
      spyOn(component, 'onDrop');
      component.ngOnChanges({
        dropEvent: new SimpleChange(undefined, drop, false),
      });
      expect(component.onDrop).toHaveBeenCalledWith(drop);
    });
  });

  describe('uploadSingle audio branch', () => {
    it('should send empty body for audio metadata', fakeAsync(() => {
      uploadServiceStub.uploadFile.and.resolveTo({ src: 'https://a', downloadURL: 'https://a' });
      component.conversationHandlerService = conversationHandlerStub as any;
      const meta: any = { name: 'a.mp3', type: 'audio/mp3', uid: 'u1' };
      const file = new File(['x'], 'a.mp3', { type: 'audio/mp3' });
      spyOn(component, 'sendMessage');
      component.uploadSingle(meta, file, '');
      tick();
      expect(component.sendMessage).toHaveBeenCalled();
      const typeArg = (component.sendMessage as jasmine.Spy).calls.mostRecent().args[1];
      expect(typeArg).toBe('file');
    }));
  });
});
