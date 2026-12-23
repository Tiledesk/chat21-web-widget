import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { AudioSyncComponent } from './audio-sync.component';
import { TtsAudioPlaybackCoordinator } from 'src/app/providers/tts-audio-playback-coordinator.service';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { Globals } from 'src/app/utils/globals';

describe('AudioSyncComponent', () => {
  let component: AudioSyncComponent;
  let fixture: ComponentFixture<AudioSyncComponent>;
  let voiceService: {
    proxyTtsStreamUrl: string | null;
    proxyTtsUrl: string | null;
    speechStart$: ReturnType<Subject<void>['asObservable']>;
  };

  beforeEach(async () => {
    const speechStartSource = new Subject<void>();
    const cancelAllSource = new Subject<void>();
    const stopAllSource = new Subject<void>();
    const preemptSource = new Subject<string>();

    voiceService = {
      proxyTtsStreamUrl: 'https://speech.example.com/api/tts/stream',
      proxyTtsUrl: 'https://speech.example.com/api/tts',
      speechStart$: speechStartSource.asObservable(),
    };

    await TestBed.configureTestingModule({
      declarations: [AudioSyncComponent],
      imports: [CommonModule],
      providers: [
        {
          provide: TtsAudioPlaybackCoordinator,
          useValue: {
            requestStart: (_ownerId: string, start: () => void) => start(),
            releaseIfCurrent: jasmine.createSpy('releaseIfCurrent'),
            release: jasmine.createSpy('release'),
            stopAllPlayback$: stopAllSource.asObservable(),
            preemptPlayback$: preemptSource.asObservable(),
            cancelAll$: cancelAllSource.asObservable(),
          },
        },
        { provide: Globals, useValue: { tiledeskToken: 'JWT test-token', jwt: '' } },
        { provide: VoiceService, useValue: voiceService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AudioSyncComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts TTS playback from the proxy streaming endpoint first', () => {
    component.message = {
      uid: 'm1',
      type: 'tts',
      text: 'hello',
      metadata: {},
      isJustRecived: true,
    } as any;
    const audio = document.createElement('audio');
    const startStreaming = spyOn(component as any, 'startStreamingFromEndpoint').and.stub();

    (component as any).startPlayback(audio);

    expect(startStreaming).toHaveBeenCalledWith(
      audio,
      'https://speech.example.com/api/tts/stream',
      'https://speech.example.com/api/tts',
      undefined,
    );
  });

  it('requests browser-compatible MP3 for proxy REST TTS by default', () => {
    component.message = {
      uid: 'm1',
      type: 'tts',
      text: 'hello',
      metadata: {},
    } as any;

    const body = (component as any).buildTtsRequestBody({});

    expect(body).toEqual({
      text: 'hello',
      outputFormat: 'mp3_44100_128',
    });
  });

  it('does not override an explicit TTS outputFormat from message voice settings', () => {
    component.message = {
      uid: 'm1',
      type: 'tts',
      text: 'hello',
      metadata: {},
    } as any;

    const body = (component as any).buildTtsRequestBody({ outputFormat: 'pcm_16000' });

    expect(body).toEqual({
      text: 'hello',
      outputFormat: 'pcm_16000',
    });
  });

  describe('space between the words of a voice answer', () => {
    const gapWith = (wordSpacing: string | null): number => {
      const host = fixture.nativeElement as HTMLElement;
      if (wordSpacing === null) {
        host.style.removeProperty('--td-message-word-spacing');
      } else {
        host.style.setProperty('--td-message-word-spacing', wordSpacing);
      }
      host.style.fontSize = '15px';
      component.words = [{ text: 'Ciao!', state: 'past' }, { text: 'Come', state: 'past' }] as any;
      fixture.detectChanges();
      const lyrics = host.querySelector('.lyrics') as HTMLElement;
      return parseFloat(getComputedStyle(lyrics).columnGap) || 0;
    };

    it('keeps a normal space with the v2 token (0em, i.e. no extra space)', () => {
      expect(gapWith('0em')).toBeCloseTo(15 * 0.28, 1);
    });

    it('keeps the extra space of a customized spacing, and the default without the token', () => {
      expect(gapWith('0.15em')).toBeCloseTo(15 * 0.43, 1);
      expect(gapWith(null)).toBeCloseTo(15 * 0.43, 1);
    });
  });
});
