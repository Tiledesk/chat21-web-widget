import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { VoiceOrbComponent } from '../voice-orb/voice-orb.component';
import { VoiceImmersiveComponent } from './voice-immersive.component';

describe('VoiceImmersiveComponent (v2 immersive voice mode)', () => {
  let fixture: ComponentFixture<VoiceImmersiveComponent>;
  let component: VoiceImmersiveComponent;
  let phase$: BehaviorSubject<VoicePhase>;
  let muted$: BehaviorSubject<boolean>;
  let transcript$: Subject<{ text: string; isFinal: boolean }>;
  let ttsText$: Subject<string>;
  let voiceService: any;

  const labels = new Map<string, string>([
    ['VOICE_LISTENING', 'In ascolto...'],
    ['VOICE_SPEAKING', 'Sto parlando'],
    ['VOICE_END', 'Termina'],
    ['VOICE_WRITE_INSTEAD', 'Oppure scrivi un messaggio'],
    ['VOICE_MUTE', 'Disattiva il microfono'],
    ['VOICE_UNMUTE', 'Riattiva il microfono'],
    ['VOICE_CONVERSATION', 'Conversazione vocale'],
  ]);

  beforeEach(async () => {
    // a still sphere: no animation frames left pending in fakeAsync
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: true } as MediaQueryList) : real(q));
    phase$ = new BehaviorSubject<VoicePhase>('listening');
    muted$ = new BehaviorSubject<boolean>(false);
    transcript$ = new Subject();
    ttsText$ = new Subject();
    voiceService = {
      voicePhase: 'listening',
      isMicMuted: false,
      voicePhase$: phase$.asObservable(),
      micMuted$: muted$.asObservable(),
      voiceTranscript$: transcript$.asObservable(),
      voiceTtsText$: ttsText$.asObservable(),
      setMicMuted: jasmine.createSpy('setMicMuted').and.callFake((m: boolean) => muted$.next(m)),
      getInputLevel: () => 0,
      getOutputLevel: () => 0,
    };
    await TestBed.configureTestingModule({
      declarations: [VoiceImmersiveComponent, VoiceOrbComponent],
      providers: [{ provide: VoiceService, useValue: voiceService }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(VoiceImmersiveComponent);
    component = fixture.componentInstance;
    component.translationMap = labels;
    component.poweredBy = '<a href="https://tiledesk.com">Powered by Tiledesk</a>';
  });

  afterEach(() => fixture.destroy());

  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;

  it('the sphere, the state, the bottom controls and powered by', () => {
    fixture.detectChanges();
    expect(el('section.td-voice-immersive').getAttribute('aria-label')).toBe('Conversazione vocale');
    expect(el('chat-voice-orb')).toBeTruthy();
    expect(el('.td-voice-immersive__status').getAttribute('role')).toBe('status');
    expect(el('.td-voice-immersive__status-label').textContent.trim()).toBe('In ascolto');
    expect(el('.td-voice-immersive__write').textContent.trim()).toBe('Oppure scrivi un messaggio');
    expect(el('.td-voice-immersive__end').textContent.trim()).toBe('Termina');
    expect(el('.td-voice-immersive__powered').textContent).toContain('Powered by Tiledesk');
  });

  it('only the last line: the user while listening, then the agent while it speaks', () => {
    fixture.detectChanges();
    transcript$.next({ text: 'Vorrei capire', isFinal: false });
    fixture.detectChanges();
    expect(el('.td-voice-immersive__line').textContent.trim()).toBe('Vorrei capire');
    phase$.next('speaking');
    ttsText$.next('Certo: funziona anche dal telefono.');
    fixture.detectChanges();
    expect(el('.td-voice-immersive__line').textContent.trim()).toBe('Certo: funziona anche dal telefono.');
    expect(el('.td-voice-immersive__status-label').textContent.trim()).toBe('Sto parlando');
  });

  it('the sphere state follows the phase; idle while connecting or muted', () => {
    fixture.detectChanges();
    expect(component.orbState).toBe('listening');
    phase$.next('thinking');
    expect(component.orbState).toBe('thinking');
    phase$.next('listening');
    muted$.next(true);
    expect(component.orbState).toBe('idle');
    component.connecting = true;
    expect(component.orbState).toBe('idle');
  });

  it('the microphone button mutes and unmutes (aria-pressed, label)', () => {
    fixture.detectChanges();
    const mute = el('.td-voice-immersive__mute');
    expect(mute.getAttribute('aria-pressed')).toBe('false');
    expect(mute.getAttribute('aria-label')).toBe('Disattiva il microfono');
    mute.click();
    fixture.detectChanges();
    expect(voiceService.setMicMuted).toHaveBeenCalledWith(true);
    expect(mute.getAttribute('aria-pressed')).toBe('true');
    expect(mute.getAttribute('aria-label')).toBe('Riattiva il microfono');
  });

  it('"Termina" and "Oppure scrivi" emit once, after the closing of the sphere', fakeAsync(() => {
    fixture.detectChanges();
    const orb = (component as any).orb as VoiceOrbComponent;
    spyOn(orb, 'collapse').and.returnValue(Promise.resolve());
    let ends = 0;
    let writes = 0;
    component.onEnd.subscribe(() => ends++);
    component.onWrite.subscribe(() => writes++);
    el('.td-voice-immersive__end').click();
    el('.td-voice-immersive__end').click();
    el('.td-voice-immersive__write').click();
    tick(10);
    expect(orb.collapse).toHaveBeenCalledTimes(1);
    expect(ends).toBe(1);
    expect(writes).toBe(0);
  }));

  it('moves the focus to "Termina" when it opens', fakeAsync(() => {
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    tick(1);
    expect(document.activeElement).toBe(el('.td-voice-immersive__end'));
    fixture.nativeElement.remove();
  }));
});
