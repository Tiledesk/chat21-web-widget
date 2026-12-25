import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, Subject } from 'rxjs';

import { ConversationFooterComponent } from './conversation-footer.component';
import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { TypingService } from 'src/chat21-core/providers/abstract/typing.service';
import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { TtsAudioPlaybackCoordinator } from 'src/app/providers/tts-audio-playback-coordinator.service';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';

/** v2 compact voice mode (specs 3.6, mockup 04a) with the real template of the composer. */
describe('ConversationFooterComponent: v2 voice mode', () => {
  let component: ConversationFooterComponent;
  let fixture: ComponentFixture<ConversationFooterComponent>;
  let phase$: BehaviorSubject<VoicePhase>;
  let muted$: BehaviorSubject<boolean>;
  let idleLeft$: BehaviorSubject<number | null>;
  let idleTimeout$: Subject<void>;
  let voiceService: any;

  beforeEach(async () => {
    LoggerInstance.setInstance(new CustomLogger(jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info'])));
    phase$ = new BehaviorSubject<VoicePhase>('off');
    muted$ = new BehaviorSubject<boolean>(false);
    idleLeft$ = new BehaviorSubject<number | null>(null);
    idleTimeout$ = new Subject<void>();
    const never = { subscribe: () => ({ unsubscribe: () => undefined }) };
    voiceService = {
      startSession: () => Promise.resolve(),
      stopSession: () => Promise.resolve({ voiceIngressResultUrl: null }),
      voiceTranscript$: never,
      volume$: never,
      isAcquisitionBlocked$: never,
      voicePhase$: phase$.asObservable(),
      micMuted$: muted$.asObservable(),
      idleSecondsLeft$: idleLeft$.asObservable(),
      idleTimeout$: idleTimeout$.asObservable(),
      noteVoiceActivity: jasmine.createSpy('noteVoiceActivity'),
      setMicMuted: jasmine.createSpy('setMicMuted').and.callFake((m: boolean) => muted$.next(m)),
    };

    await TestBed.configureTestingModule({
      declarations: [ConversationFooterComponent],
      imports: [FormsModule, ReactiveFormsModule, TranslateModule.forRoot()],
      providers: [
        FormBuilder,
        Globals,
        { provide: ChatManager, useValue: { getConversationHandlerByConversationId: () => ({ sendMessage: () => ({ uid: 'm1' }) }) } },
        { provide: TypingService, useValue: { setTyping: () => undefined } },
        { provide: UploadService, useValue: {} },
        { provide: VoiceService, useValue: voiceService },
        { provide: TtsAudioPlaybackCoordinator, useValue: { stopAll: () => undefined, cancelAll: () => undefined } },
        { provide: TiledeskAuthService, useValue: { getTiledeskToken: () => '', getCurrentUser: () => null } },
        { provide: AppStorageService, useValue: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ConversationFooterComponent);
    component = fixture.componentInstance;
    component.conversationWith = 'support-group-x';
    component.senderId = 'user-1';
    component.project = { id: 'proj-1' } as any;
    component.attributes = {} as any;
    component.showAudioStreamFooterButton = true;
    component.translationMap = new Map([
      ['GUEST_LABEL', 'Guest'],
      ['LABEL_PLACEHOLDER', 'Scrivi…'],
      ['STREAM_AUDIO', 'Usa la modalità vocale'],
      ['VOICE_CONNECTING', 'Connessione...'],
      ['VOICE_LISTENING', 'In ascolto...'],
      ['VOICE_PROCESSING', 'Elaborazione...'],
      ['VOICE_SPEAKING', 'Sto parlando'],
      ['VOICE_END', 'Termina'],
      ['VOICE_MUTE', 'Disattiva il microfono'],
      ['VOICE_UNMUTE', 'Riattiva il microfono'],
      ['VOICE_MUTED', 'Microfono disattivato'],
      ['VOICE_IDLE_ENDING', 'Termino tra {{seconds}} s'],
    ]);
    // ngAfterViewInit turns the emoji picker on (as before v2): already on, so the first check is stable
    component.showEmojiPicker = true;
    fixture.detectChanges();
  });

  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement | null;

  /** The session on, as after onStreamPressed (microphone and proxy are not needed here). */
  async function voiceOn() {
    spyOn(component, 'initVoice').and.callFake(async () => {
      (component as any).voicePhaseSub = voiceService.voicePhase$.subscribe((p: VoicePhase) => component.voicePhase = p);
      (component as any).micMutedSub = voiceService.micMuted$.subscribe((m: boolean) => component.micMuted = m);
      (component as any).subscribeVoiceIdle();
    });
    await component.onStreamPressed(new MouseEvent('click'));
    phase$.next('listening');
    fixture.detectChanges();
  }

  it('at rest: the voice button, no voice controls', () => {
    expect(el('#chat21-button-stream')).toBeTruthy();
    expect(el('#chat21-button-stream').getAttribute('aria-label')).toBe('Usa la modalità vocale');
    expect(el('#chat21-button-voice-mute')).toBeNull();
    expect(el('.td-voice-transcript')).toBeNull();
    expect(el('#streamAudioAlert')).toBeNull();
  });

  it('compact: state, wave, mute and "Termina" in the composer, the transcript under them; no panel over it', async () => {
    await voiceOn();
    expect(el('.td-composer')!.classList).toContain('voice-mode');
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('In ascolto');
    expect(el('chat-voice-wave')).toBeTruthy();
    expect(el('#chat21-button-voice-mute')).toBeTruthy();
    expect(el('.td-voice-end-label')!.textContent!.trim()).toBe('Termina');
    expect(el('#chat21-button-stream')!.getAttribute('aria-label')).toBe('Termina');
    expect(el('.td-voice-transcript')).toBeTruthy();
    expect(el('#streamAudioAlert')).toBeNull();
  });

  it('voiceIdleTimeout: the countdown in the state line, heard once by a screen reader, then the end is asked', async () => {
    await voiceOn();
    let ends = 0;
    component.onVoiceIdleTimeout.subscribe(() => ends++);
    expect(el('.voice-inline-sr')).toBeNull();
    idleLeft$.next(10);
    fixture.detectChanges();
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('Termino tra 10 s');
    expect(el('.voice-inline-label')!.getAttribute('aria-hidden')).toBe('true');
    expect(el('.voice-inline-sr')!.textContent!.trim()).toBe('Termino tra 10 s');
    idleLeft$.next(4);
    fixture.detectChanges();
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('Termino tra 4 s');
    expect(el('.voice-inline-sr')!.textContent!.trim()).toBe('Termino tra 10 s'); // unchanged: not read again
    idleTimeout$.next();
    expect(ends).toBe(1);
    component.noteVoiceActivity();
    expect(voiceService.noteVoiceActivity).toHaveBeenCalled();
    idleLeft$.next(null);
    fixture.detectChanges();
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('In ascolto');
    expect(el('.voice-inline-label')!.hasAttribute('aria-hidden')).toBeFalse();
    expect(el('.voice-inline-sr')).toBeNull();
  });

  it('voiceIdleTimeout: ending the session stops listening to the countdown', async () => {
    await voiceOn();
    let ends = 0;
    component.onVoiceIdleTimeout.subscribe(() => ends++);
    idleLeft$.next(3);
    await component.onStreamPressed(new MouseEvent('click'));
    expect(component.voiceIdleSecondsLeft).toBeNull();
    idleTimeout$.next();
    expect(ends).toBe(0);
  });

  it('the state follows the phase: thinking, speaking', async () => {
    await voiceOn();
    component.isBotSpeaking = true;
    phase$.next('thinking');
    fixture.detectChanges();
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('Elaborazione');
    phase$.next('speaking');
    fixture.detectChanges();
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('Sto parlando');
  });

  it('mute: aria-pressed and the label change, the session stays on', async () => {
    await voiceOn();
    const mute = el('#chat21-button-voice-mute')!;
    expect(mute.getAttribute('aria-pressed')).toBe('false');
    expect(mute.getAttribute('aria-label')).toBe('Disattiva il microfono');
    mute.click();
    fixture.detectChanges();
    expect(voiceService.setMicMuted).toHaveBeenCalledWith(true);
    expect(mute.getAttribute('aria-pressed')).toBe('true');
    expect(mute.getAttribute('aria-label')).toBe('Riattiva il microfono');
    expect(el('.voice-inline-label')!.textContent!.trim()).toBe('Microfono disattivato');
    expect(component.isStreamAudioActive).toBe(true);
  });

  it('"Termina" ends the session: back to the text box, phase and mute reset', async () => {
    await voiceOn();
    muted$.next(true);
    await component.onStreamPressed(new MouseEvent('click'));
    fixture.detectChanges();
    expect(component.isStreamAudioActive).toBe(false);
    expect(component.voicePhase).toBe('off');
    expect(component.micMuted).toBe(false);
    expect(el('#chat21-main-message-context')).toBeTruthy();
    expect(el('#chat21-button-voice-mute')).toBeNull();
  });

  it('immersive layout: no wave and no transcript in the composer (the conversation shows the sphere)', async () => {
    component.voiceLayout = 'immersive';
    await voiceOn();
    expect(el('chat-voice-wave')).toBeNull();
    expect(el('.td-voice-transcript')).toBeNull();
  });
});
