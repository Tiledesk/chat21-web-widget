import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { AudioSyncComponent } from './audio-sync.component';
import { TtsAudioPlaybackCoordinator } from 'src/app/providers/tts-audio-playback-coordinator.service';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { Globals } from 'src/app/utils/globals';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';

describe('AudioSyncComponent', () => {
  let component: AudioSyncComponent;
  let fixture: ComponentFixture<AudioSyncComponent>;
  let visitorSession = false;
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
        { provide: TiledeskAuthService, useValue: { isVisitorSession: () => visitorSession } },
      ],
    }).compileComponents();

    visitorSession = false;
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

  describe('visitor-token session (voice off)', () => {
    beforeEach(() => { visitorSession = true; });

    it('TTS message with a src: plays the src directly, never calls the speech proxy with the visitor token', () => {
      component.message = { uid: 'm1', type: 'tts', text: 'hello', metadata: { src: 'https://files.test/a.mp3' }, isJustRecived: true } as any;
      const audio = document.createElement('audio');
      const startStreaming = spyOn(component as any, 'startStreamingFromEndpoint').and.stub();
      const fetchFull = spyOn(component as any, 'fetchFullFileFromEndpoint').and.stub();
      const direct = spyOn(component as any, 'playDirectUrl').and.stub();
      const fetchSpy = spyOn(window, 'fetch').and.stub();

      (component as any).startPlayback(audio);

      expect(startStreaming).not.toHaveBeenCalled();
      expect(fetchFull).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(direct).toHaveBeenCalledWith(audio, 'https://files.test/a.mp3');
    });

    it('TTS message without a src: playback error, no proxy request', () => {
      component.message = { uid: 'm1', type: 'tts', text: 'hello', metadata: {}, isJustRecived: true } as any;
      const audio = document.createElement('audio');
      const startStreaming = spyOn(component as any, 'startStreamingFromEndpoint').and.stub();
      const fetchFull = spyOn(component as any, 'fetchFullFileFromEndpoint').and.stub();
      const failed = spyOn(component as any, 'handlePlaybackError').and.stub();

      (component as any).startPlayback(audio);

      expect(startStreaming).not.toHaveBeenCalled();
      expect(fetchFull).not.toHaveBeenCalled();
      expect(failed).toHaveBeenCalled();
    });
  });
});
