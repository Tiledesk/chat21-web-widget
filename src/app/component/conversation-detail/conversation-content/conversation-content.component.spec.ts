import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';

import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { NGXLogger } from 'ngx-logger';
import { MAX_WIDTH_IMAGES } from 'src/app/utils/constants';
import { ConversationContentComponent } from './conversation-content.component';
import { MarkedPipe } from '../../../pipe/marked.pipe';
import { HtmlEntitiesEncodePipe } from '../../../pipe/html-entities-encode.pipe';
import { NO_ERRORS_SCHEMA, SimpleChange } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ImageRepoService } from '../../../../chat21-core/providers/abstract/image-repo.service';

describe('ConversationContentComponent', () => {
  let component: ConversationContentComponent;
  let fixture: ComponentFixture<ConversationContentComponent>;
  let uploadState$: BehaviorSubject<any>;

  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  const customLogger = new CustomLogger(ngxlogger);

  const uploadServiceStub = {
    BSStateUpload: new BehaviorSubject<any>(null),
    initialize: jasmine.createSpy('initialize'),
    upload: jasmine.createSpy('upload').and.resolveTo({ downloadURL: '', src: '' }),
    uploadFile: jasmine.createSpy('uploadFile').and.resolveTo({ downloadURL: '', src: '' }),
    uploadAsset: jasmine.createSpy('uploadAsset').and.resolveTo({ downloadURL: '', src: '' }),
    uploadProfile: jasmine.createSpy('uploadProfile').and.resolveTo({}),
    delete: jasmine.createSpy('delete').and.resolveTo({}),
    deleteFile: jasmine.createSpy('deleteFile').and.resolveTo({}),
    deleteAsset: jasmine.createSpy('deleteAsset').and.resolveTo({}),
    deleteProfile: jasmine.createSpy('deleteProfile').and.resolveTo({}),
    setBaseUrl: jasmine.createSpy('setBaseUrl'),
    getBaseUrl: jasmine.createSpy('getBaseUrl').and.returnValue(''),
  };

  beforeEach(async () => {
    LoggerInstance.setInstance(customLogger);

    await TestBed.configureTestingModule({
      declarations: [ConversationContentComponent],
      providers: [
        { provide: UploadService, useValue: uploadServiceStub },
        ImageRepoService,
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
      imports: [
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(ConversationContentComponent, {
        set: {
          template: `
            <div class="c21-body">
              <div #scrollMe>
                <div id="c21-contentScroll" style="height:20px;">inner</div>
              </div>
            </div>
          `,
        },
      })
      .compileComponents();

    uploadState$ = uploadServiceStub.BSStateUpload as BehaviorSubject<any>;
    fixture = TestBed.createComponent(ConversationContentComponent);
    component = fixture.componentInstance;
    component.messages = [];
    component.stylesMap = new Map([
      ['bubbleSentTextColor', '#111'],
      ['bubbleReceivedTextColor', '#222'],
    ]);
    component.translationMap = new Map([['LABEL_LOADING', 'Loading']]);
    uploadState$.next({ upload: 100, type: 'image' });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('isHumanSender (operator name shown above its messages, WCAG 1.3.1)', () => {
    it('is true for an operator with a name', () => {
      expect(component.isHumanSender({ sender: 'u123', sender_fullname: 'Giulia Neri', attributes: {} } as any)).toBeTrue();
    });
    it('is false for the chatbot (bot_ sender or flowAttributes.chatbot_id)', () => {
      expect(component.isHumanSender({ sender: 'bot_abc', sender_fullname: 'Agente', attributes: {} } as any)).toBeFalse();
      expect(component.isHumanSender({ sender: 'abc', sender_fullname: 'Agente', attributes: { flowAttributes: { chatbot_id: 'abc' } } } as any)).toBeFalse();
    });
    it('is false without a name or for system messages', () => {
      expect(component.isHumanSender({ sender: 'u123', attributes: {} } as any)).toBeFalse();
      expect(component.isHumanSender({ sender: 'system', sender_fullname: 'System', attributes: {} } as any)).toBeFalse();
    });
  });

  describe('ngOnInit', () => {
    it('should subscribe to upload progress', () => {
      spyOn(component, 'scrollToBottom');
      uploadState$.next({ upload: 50, type: 'image/png' });
      expect(component.showUploadProgress).toBe(true);
      expect(component.uploadProgress).toBe(50);
      expect(component.scrollToBottom).toHaveBeenCalled();
    });

    it('should hide progress when upload is complete (100 or NaN)', () => {
      uploadState$.next({ upload: 100, type: 'image/png' });
      expect(component.showUploadProgress).toBe(false);
    });
  });

  describe('ngOnChanges', () => {
    it('should not write CSS variables on .c21-body (colors come from the --td-* tokens)', () => {
      const body = (fixture.debugElement.nativeElement as HTMLElement).querySelector('.c21-body') as HTMLElement;
      spyOn(body.style, 'setProperty');
      component.ngOnChanges({
        stylesMap: new SimpleChange(null, component.stylesMap, true),
      });
      expect(body.style.setProperty).not.toHaveBeenCalled();
      expect(component.aiTextColor).toBeTruthy();
    });
  });

  describe('getMetadataSize', () => {
    it('should default width/height and scale wide images', () => {
      const meta: any = { width: MAX_WIDTH_IMAGES * 2, height: 100 };
      const s = component.getMetadataSize(meta);
      expect(s.width).toBe(MAX_WIDTH_IMAGES);
      const ratio = meta.width / meta.height;
      expect(s.height).toBeCloseTo(MAX_WIDTH_IMAGES / ratio, 5);
    });

    it('should fill missing dimensions', () => {
      const s = component.getMetadataSize({});
      expect(s.width).toBe('100%');
      expect(s.height).toBe(MAX_WIDTH_IMAGES);
    });
  });

  describe('scroll and badge', () => {
    beforeEach(() => {
      const scrollHost = document.createElement('div');
      scrollHost.style.height = '100px';
      scrollHost.style.overflow = 'auto';
      const inner = document.createElement('div');
      inner.style.height = '300px';
      scrollHost.appendChild(inner);
      component.scrollMe = { nativeElement: scrollHost } as any;
    });

    it('onScroll should emit true at bottom', () => {
      spyOn(component.onScrollContent, 'emit');
      const el = component.scrollMe.nativeElement;
      el.scrollTop = el.scrollHeight - el.clientHeight;
      component.onScroll({ target: el });
      expect(component.onScrollContent.emit).toHaveBeenCalledWith(true);
    });

    it('checkContentScrollPosition should return false when not at bottom', () => {
      spyOn(component, 'checkContentScrollPosition').and.callThrough();
      const el = component.scrollMe.nativeElement;
      Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 500 });
      Object.defineProperty(el, 'clientHeight', { configurable: true, value: 100 });
      el.scrollTop = 0;
      expect(component.checkContentScrollPosition(el)).toBe(false);
    });

    it('scrollToBottom should emit onScrollContent true', fakeAsync(() => {
      const wrap = document.createElement('div');
      wrap.style.height = '40px';
      wrap.style.overflow = 'auto';
      const inner = document.createElement('div');
      inner.id = 'c21-contentScroll';
      inner.style.height = '200px';
      wrap.appendChild(inner);
      document.body.appendChild(wrap);
      spyOn(component.onScrollContent, 'emit');
      component.scrollToBottom(true);
      tick(0);
      expect(component.onScrollContent.emit).toHaveBeenCalledWith(true);
      document.body.removeChild(wrap);
    }));
  });

  describe('emitters', () => {
    it('hideOutsideElements should close menus', () => {
      spyOn(component.onMenuOptionShow, 'emit');
      spyOn(component.onEmojiiPickerShow, 'emit');
      component.hideOutsideElements();
      expect(component.onMenuOptionShow.emit).toHaveBeenCalledWith(false);
      expect(component.onEmojiiPickerShow.emit).toHaveBeenCalledWith(false);
    });

    it('onAttachmentButtonClickedFN should forward event', () => {
      spyOn(component.onAttachmentButtonClicked, 'emit');
      const ev = { a: 1 };
      component.onAttachmentButtonClickedFN(ev);
      expect(component.onAttachmentButtonClicked.emit).toHaveBeenCalledWith(ev);
    });

    it('onBeforeMessageRenderFN / onAfterMessageRenderFN should emit', () => {
      spyOn(component.onBeforeMessageRender, 'emit');
      spyOn(component.onAfterMessageRender, 'emit');
      const ev = { x: 'y' };
      component.onBeforeMessageRenderFN(ev);
      component.onAfterMessageRenderFN(ev);
      expect(component.onBeforeMessageRender.emit).toHaveBeenCalledWith(ev);
      expect(component.onAfterMessageRender.emit).toHaveBeenCalledWith(ev);
    });

    it('onElementRenderedFN with status should call scrollToBottom', () => {
      spyOn(component, 'scrollToBottom');
      component.scrollMe = { nativeElement: document.createElement('div') } as any;
      component.onElementRenderedFN({ status: true });
      expect(component.scrollToBottom).toHaveBeenCalled();
    });

    it('onElementRenderedFN with status false should not scroll', () => {
      spyOn(component, 'scrollToBottom');
      component.scrollMe = { nativeElement: document.createElement('div') } as any;
      component.onElementRenderedFN({ status: false });
      expect(component.scrollToBottom).not.toHaveBeenCalled();
    });
  });

  describe('onScroll without ViewChild', () => {
    it('should not emit when scrollMe is missing', () => {
      spyOn(component.onScrollContent, 'emit');
      component.scrollMe = undefined as any;
      component.onScroll({ target: document.createElement('div') });
      expect(component.onScrollContent.emit).not.toHaveBeenCalled();
    });
  });

  describe('scrollToBottom error path (sync)', () => {
    it('should log when getElementById throws synchronously', () => {
      spyOn(document, 'getElementById').and.throwError('no-dom');
      spyOn((component as any).logger, 'error');
      component.scrollToBottom();
      expect((component as any).logger.error).toHaveBeenCalled();
    });
  });

  describe('message helper delegates', () => {
    it('isLastMessage / isSameSender / isFirstMessage use messages array', () => {
      component.messages = [
        { uid: 'm1', sender: 'alice' },
        { uid: 'm2', sender: 'alice' },
      ] as any;
      expect(component.isLastMessage('m2')).toBe(true);
      expect(component.isSameSender('alice', 1)).toBe(true);
      expect(component.isFirstMessage('alice', 0)).toBe(true);
    });

    it('agent messages: a person, not the chatbot; avatar beside the last of a series; name trimmed', () => {
      const bot: any = { uid: 'b1', sender: 'bot_B1', sender_fullname: 'Agente', text: 'Ciao' };
      const botBare: any = { uid: 'b2', sender: 'B1', sender_fullname: 'Agente', text: 'Altro', attributes: {} };
      const a1: any = { uid: 'a1', sender: 'A1', sender_fullname: 'Dariodepa75  ', text: 'ciao', attributes: { channel: 'chat21' } };
      const a2: any = { uid: 'a2', sender: 'A1', sender_fullname: 'Dariodepa75  ', text: 'come posso aiutarti?' };
      component.messages = [bot, a1, a2, botBare];
      expect(component.isHumanAgent(bot)).toBeFalse();
      expect(component.isHumanAgent(botBare)).toBeFalse();
      expect(component.isHumanAgent(a1)).toBeTrue();
      expect(component.isLastOfSenderGroup('A1', 1)).toBeFalse();
      expect(component.isLastOfSenderGroup('A1', 2)).toBeTrue();
      expect(component.senderName(a1)).toBe('Dariodepa75');
      // a new chatbot message arriving later updates the known bot ids
      const lateBot: any = { uid: 'b3', sender: 'bot_B2', sender_fullname: 'Altro bot', text: 'x' };
      const lateBare: any = { uid: 'b4', sender: 'B2', sender_fullname: 'Altro bot', text: 'y', attributes: {} };
      component.messages.push(lateBot, lateBare);
      expect(component.isHumanAgent(lateBare)).toBeFalse();
    });

    it('isLastIncomingMessage should ignore the last row if it is the user', () => {
      component.messages = [
        { uid: 'b1', isSender: false, sender: 'bot' },
        { uid: 'u1', isSender: true, sender: 'user' },
      ] as any;
      expect(component.isLastIncomingMessage(component.messages[0])).toBe(true);
      expect(component.isLastIncomingMessage(component.messages[1])).toBe(false);
    });

    it('canPlayIncomingStreamAnimation should skip bubbles already present when stream starts', () => {
      const welcome = { uid: 'b1', isSender: false, sender: 'bot' } as any;
      const user = { uid: 'u1', isSender: true, sender: 'user' } as any;
      const nextBot = { uid: 'b2', isSender: false, sender: 'bot' } as any;
      component.messages = [welcome];
      component.isStreamAudioActive = false;
      expect(component.canPlayIncomingStreamAnimation(welcome)).toBe(false);

      component.isStreamAudioActive = true;
      expect(component.canPlayIncomingStreamAnimation(welcome)).toBe(false);

      component.messages = [welcome, user, nextBot];
      expect(component.canPlayIncomingStreamAnimation(welcome)).toBe(false);
      expect(component.canPlayIncomingStreamAnimation(nextBot)).toBe(true);
    });

    it('canPlayIncomingStreamAnimation should freeze previous session messages on the next stream start', () => {
      const first = { uid: 'b1', isSender: false, sender: 'bot' } as any;
      const second = { uid: 'b2', isSender: false, sender: 'bot' } as any;
      component.messages = [first];
      component.isStreamAudioActive = true;
      expect(component.canPlayIncomingStreamAnimation(first)).toBe(false);

      component.messages = [first, second];
      expect(component.canPlayIncomingStreamAnimation(second)).toBe(true);

      component.isStreamAudioActive = false;
      expect(component.canPlayIncomingStreamAnimation(second)).toBe(false);

      component.isStreamAudioActive = true;
      expect(component.canPlayIncomingStreamAnimation(second)).toBe(false);
    });
  });

  describe('getMetadataSize string width', () => {
    it('should not scale when width is non-numeric string', () => {
      const s = component.getMetadataSize({ width: '100%', height: 200 });
      expect(s.width).toBe('100%');
    });
  });


  describe('v2 voice: "Trascritto dalla voce"', () => {
    it('only on a text message sent by the voice session (voice_mode true)', () => {
      expect(component.isVoiceTranscribed({ text: 'ciao', attributes: { voice_mode: true } } as any)).toBe(true);
      expect(component.isVoiceTranscribed({ text: 'ciao', attributes: { voice_mode: false } } as any)).toBe(false);
      expect(component.isVoiceTranscribed({ text: 'ciao', attributes: { voice_mode: 'true' } } as any)).toBe(false);
      expect(component.isVoiceTranscribed({ text: '', attributes: { voice_mode: true } } as any)).toBe(false);
      expect(component.isVoiceTranscribed({ text: 'ciao' } as any)).toBe(false);
      expect(component.isVoiceTranscribed(null)).toBe(false);
    });

    it('label from the translations, English otherwise', () => {
      component.translationMap = new Map([['VOICE_TRANSCRIBED', 'Trascritto dalla voce']]);
      expect(component.voiceTranscribedLabel).toBe('Trascritto dalla voce');
      component.translationMap = new Map();
      expect(component.voiceTranscribedLabel).toBe('Transcribed from voice');
    });
  });

});
