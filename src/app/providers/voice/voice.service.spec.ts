import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Globals } from 'src/app/utils/globals';
import { Subject } from 'rxjs';
import { NGXLogger } from 'ngx-logger';

import { VoiceService } from './voice.service';
import { VadService } from './vad.service';
import { VoiceStreamingService } from './voice-streaming.service';
import { TtsAudioPlaybackCoordinator } from '../tts-audio-playback-coordinator.service';
import { VoiceTtsKaraokeFrame, VoiceWsControlMessage } from './voice-streaming.types';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';

/** MediaStream with at least one audio track (required by initAudioAnalyser). */
function createAudioMediaStream(): MediaStream {
  const ctx = new AudioContext();
  return ctx.createMediaStreamDestination().stream;
}

describe('VoiceService', () => {
  let service: VoiceService;
  let vadService: jasmine.SpyObj<VadService>;
  let wsControl$: Subject<VoiceWsControlMessage>;
  let ttsBinaryChunk$: Subject<ArrayBuffer>;
  let voiceStreamingMock: jasmine.SpyObj<VoiceStreamingService>;

  let mockVad: { start: jasmine.Spy; pause: jasmine.Spy; destroy: jasmine.Spy };

  // the check of the sound waits 300 ms for the browser; a few ms are enough here (a shorter window for
  // stray timers of other specs to fall into)
  let checkMs: number;
  beforeEach(() => {
    checkMs = (VoiceService as any).AUDIO_CHECK_MS;
    (VoiceService as any).AUDIO_CHECK_MS = 5;
  });
  afterEach(() => { (VoiceService as any).AUDIO_CHECK_MS = checkMs; });

  beforeEach(() => {
    const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
    LoggerInstance.setInstance(new CustomLogger(ngxlogger));

    mockVad = {
      start: jasmine.createSpy('start').and.returnValue(Promise.resolve()),
      pause: jasmine.createSpy('pause').and.returnValue(Promise.resolve()),
      destroy: jasmine.createSpy('destroy').and.returnValue(Promise.resolve()),
    };
    vadService = jasmine.createSpyObj('VadService', ['ensureOnnxRuntimeEnv', 'createMicVad']);
    vadService.ensureOnnxRuntimeEnv.and.returnValue(Promise.resolve());
    vadService.createMicVad.and.returnValue(Promise.resolve(mockVad as any));

    wsControl$ = new Subject<VoiceWsControlMessage>();
    ttsBinaryChunk$ = new Subject<ArrayBuffer>();

    voiceStreamingMock = jasmine.createSpyObj<VoiceStreamingService>(
      'VoiceStreamingService',
      ['start', 'stop', 'setAudioMuted', 'sendPlaybackComplete', 'pauseRecording', 'resumeRecording'],
    );
    voiceStreamingMock.start.and.returnValue(Promise.resolve());
    voiceStreamingMock.stop.and.returnValue(
      Promise.resolve({ blob: null, mimeType: '', resultUrl: null }),
    );
    // Expose the subjects as readonly observables via Object.defineProperty
    Object.defineProperty(voiceStreamingMock, 'wsControl$', { get: () => wsControl$.asObservable() });
    Object.defineProperty(voiceStreamingMock, 'ttsBinaryChunk$', { get: () => ttsBinaryChunk$.asObservable() });

    const ttsMock = { isTTSPlaying$: { subscribe: () => ({ unsubscribe: () => undefined }) } };

    TestBed.configureTestingModule({
      providers: [
        VoiceService,
        { provide: VadService, useValue: vadService },
        { provide: VoiceStreamingService, useValue: voiceStreamingMock },
        { provide: TtsAudioPlaybackCoordinator, useValue: ttsMock },
      ],
    });
    service = TestBed.inject(VoiceService);
  });

  // ── Existing session lifecycle tests ──────────────────────────────────────

  it('startSession should call ensureOnnxRuntimeEnv', async () => {
    const stream = createAudioMediaStream();
    spyOn(navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream));

    await service.startSession({});

    expect(vadService.ensureOnnxRuntimeEnv).toHaveBeenCalled();
  });

  it('startSession should request mic, create MicVAD, and start', async () => {
    const stream = createAudioMediaStream();
    spyOn(navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream));

    await service.startSession({
      onRecordingComplete: () => {},
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    expect(vadService.createMicVad).toHaveBeenCalled();
    expect(mockVad.start).toHaveBeenCalled();
  });

  it('startSession with voiceIngressStream should not use MicVAD', async () => {
    const stream = createAudioMediaStream();
    spyOn(navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream));

    await service.startSession({
      voiceIngressStream: { token: 'JWT x', sender: 'user1', recipient: 'support-group-p1-req1' },
    });

    expect(vadService.ensureOnnxRuntimeEnv).not.toHaveBeenCalled();
    expect(vadService.createMicVad).not.toHaveBeenCalled();
  });

  it('stopSession should destroy VAD and stop tracks', async () => {
    const track = jasmine.createSpyObj<MediaStreamTrack>('MediaStreamTrack', ['stop']);
    const stream = createAudioMediaStream();
    spyOn(stream, 'getTracks').and.returnValue([track]);
    spyOn(navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream));

    await service.startSession({ onRecordingComplete: () => {} });
    await service.stopSession();

    expect(track.stop).toHaveBeenCalled();
  });

  // ── Playback-gated listening re-enablement tests ──────────────────────────

  /**
   * Start a WSS session and return a helper that tracks _isAcquisitionBlocked$ emissions.
   */
  async function startWssSession(checkSound = false): Promise<boolean[]> {
    if (!checkSound) {
      // As after a press on the voice button: the browser lets the sound play. The Chrome of the tests has
      // never been touched, so its audio contexts stay suspended: the check is left to its own tests.
      spyOn(service as any, '_checkSoundAllowed').and.returnValue(Promise.resolve());
    }
    const stream = createAudioMediaStream();
    spyOn(navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream));
    spyOn(service as any, '_startKeyboardSound').and.stub();
    spyOn(service as any, '_stopKeyboardSound').and.stub();
    const blocked: boolean[] = [];
    service.isAcquisitionBlocked$.subscribe((v) => blocked.push(v));
    await service.startSession({
      voiceIngressStream: { token: 'JWT x', sender: 'user1', recipient: 'support-group-p1-req1' },
    });
    return blocked;
  }

  it('acquisition stays blocked after _flushTtsUnblock; unblocks only on "listening"', async () => {
    const blocked = await startWssSession();
    const initialLen = blocked.length;

    // Simulate proxy sequence: speaking → binary audio → done
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);
    // Emit a tiny audio buffer so _activeTtsSources increments
    ttsBinaryChunk$.next(new ArrayBuffer(4));
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);

    // sendPlaybackComplete must NOT have been called yet (audio hasn't ended)
    expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();

    // _isAcquisitionBlocked$ must still be true — no premature unblock
    const afterDone = blocked.slice(initialLen);
    expect(afterDone.every((v) => v === true)).toBeTrue();

    // Now simulate "listening" arriving from proxy
    wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);

    const afterListening = blocked[blocked.length - 1];
    expect(afterListening).toBeFalse();
    expect(voiceStreamingMock.resumeRecording).toHaveBeenCalled();
  });

  it('empty-audio path: acquisition stays blocked until "listening"', async () => {
    const blocked = await startWssSession();
    const initialLen = blocked.length;

    // Simulate done arriving with NO binary audio (_activeTtsSources === 0)
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);

    // Acquisition must still be blocked — proxy hasn't confirmed LISTENING yet
    const afterDone = blocked.slice(initialLen);
    expect(afterDone.every((v) => v === true)).toBeTrue();

    // Unblock only after proxy confirms
    wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);
    expect(blocked[blocked.length - 1]).toBeFalse();
  });

  it('"listening" event resumes recording exactly once', async () => {
    await startWssSession();

    wsControl$.next({ event: 'speaking', text: 'hi' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);

    expect(voiceStreamingMock.resumeRecording).toHaveBeenCalled();
    expect(voiceStreamingMock.resumeRecording).toHaveBeenCalledTimes(1);
  });

  // ── Audio preemption tests (SPEC-002) ────────────────────────────────────

  it('second "speaking" cancels first audio: sendPlaybackComplete called exactly once for the new turn', async () => {
    await startWssSession();
    voiceStreamingMock.sendPlaybackComplete.calls.reset();

    // First turn: audio chunk arrives → _activeTtsSources = 1 (sync) → done sets _unblockAfterTts
    wsControl$.next({ event: 'speaking', text: 'first' } as VoiceWsControlMessage);
    ttsBinaryChunk$.next(new ArrayBuffer(4));           // _activeTtsSources++ synchronously
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage); // _unblockAfterTts = true

    // Second turn preempts while first audio is still "playing"
    wsControl$.next({ event: 'speaking', text: 'second' } as VoiceWsControlMessage);
    // _cancelAllTtsAudio() resets _activeTtsSources=0, _unblockAfterTts=false

    // done with no audio — arms unblock; flush signals proxy once for the new turn
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);
    (service as any)._flushTtsUnblock(false);

    expect(voiceStreamingMock.sendPlaybackComplete).toHaveBeenCalledTimes(1);
  });

  it('second "speaking" resets counters so first audio ending does not trigger spurious sendPlaybackComplete', async () => {
    await startWssSession();
    voiceStreamingMock.sendPlaybackComplete.calls.reset();

    wsControl$.next({ event: 'speaking', text: 'first' } as VoiceWsControlMessage);
    ttsBinaryChunk$.next(new ArrayBuffer(4));
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);

    // Preempt
    wsControl$.next({ event: 'speaking', text: 'second' } as VoiceWsControlMessage);

    // Simulate first audio's onended firing AFTER the cancel (delayed Web Audio callback).
    (service as any)._onTtsSourceEnded();

    // _unblockAfterTts was cleared by cancel; no sendPlaybackComplete should fire
    expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
  });

  // ── Barge-in (flow-level BARGE_IN, SPEC-003) ─────────────────────────────

  function speakWithAudioInFlight(): void {
    wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'speaking', text: 'hello there' } as VoiceWsControlMessage);
    ttsBinaryChunk$.next(new ArrayBuffer(4));                      // _activeTtsSources++
    wsControl$.next({ event: 'done' } as VoiceWsControlMessage);   // _unblockAfterTts = true
  }

  it('keeps recording paused while the bot speaks when barge-in is off', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: false } as VoiceWsControlMessage);

    wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);

    expect(voiceStreamingMock.resumeRecording).not.toHaveBeenCalled();
  });

  it('keeps recording paused while the bot speaks when session_started has no bargeIn (older proxy)', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started' } as VoiceWsControlMessage);

    wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);

    expect(voiceStreamingMock.resumeRecording).not.toHaveBeenCalled();
  });

  it('resumes recording when the bot starts speaking if barge-in is on', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);

    wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);

    expect(voiceStreamingMock.resumeRecording).toHaveBeenCalledTimes(1);
  });

  it('barge_in stops TTS audio and the typing sound without sending tts_playback_complete', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
    speakWithAudioInFlight();
    const cancelSpy = spyOn(service as any, '_cancelAllTtsAudio').and.callThrough();
    const stopSoundSpy = (service as any)._stopKeyboardSound as jasmine.Spy;
    stopSoundSpy.calls.reset();

    wsControl$.next({ event: 'barge_in' } as VoiceWsControlMessage);

    expect(cancelSpy).toHaveBeenCalled();
    expect(stopSoundSpy).toHaveBeenCalled();
    expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
  });

  it('after barge_in, an audio source ending late does not send tts_playback_complete', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
    speakWithAudioInFlight();

    wsControl$.next({ event: 'barge_in' } as VoiceWsControlMessage);
    (service as any)._onTtsSourceEnded();   // delayed Web Audio onended of the cancelled source

    expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
  });

  it('after barge_in, the unblock safety timer does not fire', async () => {
    jasmine.clock().install();
    try {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
      speakWithAudioInFlight();

      wsControl$.next({ event: 'barge_in' } as VoiceWsControlMessage);
      jasmine.clock().tick(400_000);

      expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('after barge_in, acquisition unblocks on the following "listening"', async () => {
    const blocked = await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
    speakWithAudioInFlight();

    wsControl$.next({ event: 'barge_in' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);

    expect(blocked[blocked.length - 1]).toBeFalse();
  });

  it('a new session starts with barge-in off until its session_started says otherwise', async () => {
    await startWssSession();
    wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
    await service.stopSession();
    voiceStreamingMock.resumeRecording.calls.reset();
    await service.startSession({
      voiceIngressStream: { token: 'JWT x', sender: 'user1', recipient: 'support-group-p1-req1' },
    });

    wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
    wsControl$.next({ event: 'speaking', text: 'hello' } as VoiceWsControlMessage);

    expect(voiceStreamingMock.resumeRecording).not.toHaveBeenCalled();
  });

  // ── Barge-in: duck, then confirm (local VAD) ─────────────────────────────

  describe('duck, then confirm', () => {
    let vadOpts: any;

    beforeEach(() => {
      vadOpts = undefined;
      vadService.createMicVad.and.callFake(async (opts: any) => {
        vadOpts = opts;
        return mockVad as any;
      });
    });

    /** Start a WSS session with barge-in on and the bot speaking. */
    async function botSpeaking(sessionExtra: Record<string, unknown> = {}): Promise<void> {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true, ...sessionExtra } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();    // let the local VAD load
      wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
      wsControl$.next({ event: 'speaking', text: 'hello there' } as VoiceWsControlMessage);
    }

    const ducked = () => (service as any)._ttsDucked as boolean;

    it('loads a local VAD on the session stream when barge-in is on', async () => {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();

      expect(vadService.createMicVad).toHaveBeenCalledTimes(1);
    });

    it('does not load a local VAD when barge-in is off', async () => {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: false } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();

      expect(vadService.createMicVad).not.toHaveBeenCalled();
    });

    it('pausing the local VAD never stops the microphone (the proxy stream shares it)', async () => {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();
      const track = (service as any).stream.getAudioTracks()[0];
      const stopSpy = spyOn(track, 'stop').and.callThrough();

      await vadOpts.pauseStream((service as any).stream);

      expect(stopSpy).not.toHaveBeenCalled();
    });

    it('runs the local VAD only while the bot is speaking', async () => {
      await botSpeaking();
      expect(mockVad.start).toHaveBeenCalled();

      mockVad.pause.calls.reset();
      wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);
      expect(mockVad.pause).toHaveBeenCalled();
    });

    it('ducks the bot as soon as the user starts speaking over it', async () => {
      await botSpeaking();

      vadOpts.onSpeechStart();

      expect(ducked()).toBeTrue();
    });

    it('does not duck when the user speaks while the bot is not speaking', async () => {
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();

      vadOpts.onSpeechStart();

      expect(ducked()).toBeFalse();
    });

    it('restores the volume at once on a VAD misfire (cough, blip)', async () => {
      await botSpeaking();
      vadOpts.onSpeechStart();

      vadOpts.onVADMisfire();

      expect(ducked()).toBeFalse();
    });

    it('restores the volume if the proxy does not confirm soon after the user stops', async () => {
      jasmine.clock().install();
      try {
        await botSpeaking();
        vadOpts.onSpeechStart();
        vadOpts.onSpeechEnd(new Float32Array(0));

        jasmine.clock().tick(1100);
        expect(ducked()).toBeTrue();          // still waiting for a possible barge_in
        jasmine.clock().tick(200);
        expect(ducked()).toBeFalse();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('stays ducked while the user keeps talking, but never longer than the safety limit', async () => {
      jasmine.clock().install();
      try {
        await botSpeaking();
        vadOpts.onSpeechStart();

        jasmine.clock().tick(5900);
        expect(ducked()).toBeTrue();
        jasmine.clock().tick(200);
        expect(ducked()).toBeFalse();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    describe('volume-drop settings from the flow (session_started.bargeInDuck)', () => {
      it('lowers the bot to the flow volume', async () => {
        await botSpeaking({ bargeInDuck: { volume: 40 } });
        const gainSpy = spyOn(service as any, '_applyTtsGain');

        vadOpts.onSpeechStart();

        expect(gainSpy).toHaveBeenCalledWith(0.4);
      });

      it('uses 15% when the flow sets no volume', async () => {
        await botSpeaking();
        const gainSpy = spyOn(service as any, '_applyTtsGain');

        vadOpts.onSpeechStart();

        expect(gainSpy).toHaveBeenCalledWith(0.15);
      });

      it('waits the flow release time after the user stops', async () => {
        jasmine.clock().install();
        try {
          await botSpeaking({ bargeInDuck: { releaseMs: 3000 } });
          vadOpts.onSpeechStart();
          vadOpts.onSpeechEnd(new Float32Array(0));

          jasmine.clock().tick(2900);
          expect(ducked()).toBeTrue();
          jasmine.clock().tick(200);
          expect(ducked()).toBeFalse();
        } finally {
          jasmine.clock().uninstall();
        }
      });

      it('never stays lowered longer than the flow maximum', async () => {
        jasmine.clock().install();
        try {
          await botSpeaking({ bargeInDuck: { maxMs: 2000 } });
          vadOpts.onSpeechStart();

          jasmine.clock().tick(1900);
          expect(ducked()).toBeTrue();
          jasmine.clock().tick(200);
          expect(ducked()).toBeFalse();
        } finally {
          jasmine.clock().uninstall();
        }
      });

      it('ignores invalid values and keeps the defaults', async () => {
        jasmine.clock().install();
        try {
          await botSpeaking({ bargeInDuck: { volume: 500, releaseMs: -1, maxMs: 'abc' } });
          const gainSpy = spyOn(service as any, '_applyTtsGain');
          vadOpts.onSpeechStart();
          expect(gainSpy).toHaveBeenCalledWith(0.15);
          vadOpts.onSpeechEnd(new Float32Array(0));

          jasmine.clock().tick(1100);
          expect(ducked()).toBeTrue();
          jasmine.clock().tick(200);
          expect(ducked()).toBeFalse();
        } finally {
          jasmine.clock().uninstall();
        }
      });

      it('a session_started without settings goes back to the defaults', async () => {
        await botSpeaking({ bargeInDuck: { volume: 40 } });
        wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
        wsControl$.next({ event: 'speaking', text: 'hello again' } as VoiceWsControlMessage);
        const gainSpy = spyOn(service as any, '_applyTtsGain');

        vadOpts.onSpeechStart();

        expect(gainSpy).toHaveBeenCalledWith(0.15);
      });
    });

    it('a confirmed barge_in clears the duck and its timers for the next turn', async () => {
      jasmine.clock().install();
      try {
        await botSpeaking();
        vadOpts.onSpeechStart();
        vadOpts.onSpeechEnd(new Float32Array(0));

        wsControl$.next({ event: 'barge_in' } as VoiceWsControlMessage);
        expect(ducked()).toBeFalse();

        // A new bot turn must not be touched by the old release timer.
        wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);
        wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
        wsControl$.next({ event: 'speaking', text: 'next answer' } as VoiceWsControlMessage);
        vadOpts.onSpeechStart();
        jasmine.clock().tick(1300);
        expect(ducked()).toBeTrue();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('stopSession still stops the proxy stream if destroying the local VAD throws', async () => {
      // MicVAD.destroy() throws when the VAD was never started (bot never spoke).
      mockVad.destroy.and.returnValue(Promise.reject(new Error('MicVAD has null stream')));
      await startWssSession();
      wsControl$.next({ event: 'session_started', bargeIn: true } as VoiceWsControlMessage);
      await Promise.resolve(); await Promise.resolve();

      await service.stopSession();

      expect(voiceStreamingMock.stop).toHaveBeenCalled();
    });

    it('stopSession destroys the local VAD', async () => {
      await botSpeaking();

      await service.stopSession();

      expect(mockVad.destroy).toHaveBeenCalled();
    });
  });

  // ── v2 layouts: phase, mute, levels ──────────────────────────────────────

  describe('sound blocked by the browser (session opened without a touch, voiceAutoStart)', () => {
    let allowed: boolean;
    let fakeCtx: { state: AudioContextState; resume: jasmine.Spy; close: jasmine.Spy };

    async function startBlocked(): Promise<boolean[]> {
      allowed = false;
      fakeCtx = {
        state: 'suspended',
        // like the browser: resume() waits for a touch, then the context runs
        resume: jasmine.createSpy('resume').and.callFake(() => {
          if (!allowed) { return new Promise(() => undefined); }
          fakeCtx.state = 'running';
          return Promise.resolve();
        }),
        close: jasmine.createSpy('close').and.returnValue(Promise.resolve()),
      };
      spyOn(service as any, 'initAudioAnalyser').and.callFake(function (this: any) { this.audioContext = fakeCtx; });
      return startWssSession(true);
    }

    afterEach(async () => { await service.stopSession(); });

    it('does not play the answer and goes back to listening at once', async () => {
      await startBlocked();
      wsControl$.next({ event: 'speaking', text: 'Benvenuto!' } as VoiceWsControlMessage);
      ttsBinaryChunk$.next(new ArrayBuffer(4));
      expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
      wsControl$.next({ event: 'done' } as VoiceWsControlMessage);
      expect(voiceStreamingMock.sendPlaybackComplete).toHaveBeenCalledTimes(1);
      expect((service as any).ttsPlayContext).toBeUndefined();
      expect((service as any)._activeTtsSources).toBe(0);
    });

    it('a touch unlocks the sound for the next answers', async () => {
      await startBlocked();
      allowed = true;
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
      expect(fakeCtx.state).toBe('running');
      expect((service as any)._ttsAudioBlocked).toBe(false);
      wsControl$.next({ event: 'speaking', text: 'Ciao' } as VoiceWsControlMessage);
      ttsBinaryChunk$.next(new ArrayBuffer(4));
      wsControl$.next({ event: 'done' } as VoiceWsControlMessage);
      // played as usual: playback complete only when the audio has ended
      expect(voiceStreamingMock.sendPlaybackComplete).not.toHaveBeenCalled();
    });

    it('an answer started while blocked is not played even if a touch comes in the middle', async () => {
      await startBlocked();
      wsControl$.next({ event: 'speaking', text: 'Benvenuto!' } as VoiceWsControlMessage);
      allowed = true;
      document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
      ttsBinaryChunk$.next(new ArrayBuffer(4));
      wsControl$.next({ event: 'done' } as VoiceWsControlMessage);
      expect(voiceStreamingMock.sendPlaybackComplete).toHaveBeenCalledTimes(1);
    });

    it('stopSession stops listening for the touch', async () => {
      await startBlocked();
      await service.stopSession();
      allowed = true;
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      expect(fakeCtx.resume).toHaveBeenCalledTimes(1); // only the check at the start
      expect((service as any)._ttsAudioBlocked).toBe(false);
    });

    it('a running context (session from the voice button) is never blocked', async () => {
      const running = { state: 'running', resume: jasmine.createSpy('resume'), close: () => Promise.resolve() };
      spyOn(service as any, 'initAudioAnalyser').and.callFake(function (this: any) { this.audioContext = running; });
      await startWssSession(true);
      expect(running.resume).not.toHaveBeenCalled();
      expect((service as any)._ttsAudioBlocked).toBe(false);
      expect((service as any)._audioUnlockCleanup).toBeUndefined();
    });
  });

  describe('end after a time without messages (voiceIdleTimeout)', () => {
    let ends: number;
    let left: Array<number | null>;
    const s = () => service as any;
    /** The session on and listening, as after startSession (microphone and proxy are not needed here) */
    const listen = () => { s()._sessionOn = true; s()._isAcquisitionBlocked$.next(false); s()._refreshVoicePhase(); };
    const proxy = (msg: any) => s().onWsControl(msg as VoiceWsControlMessage);

    beforeEach(() => {
      ends = 0;
      left = [];
      service.idleTimeout$.subscribe(() => ends++);
      service.idleSecondsLeft$.subscribe((v) => left.push(v));
      spyOn(s(), '_startKeyboardSound');
    });
    afterEach(() => { s()._sessionOn = false; s()._refreshVoicePhase(); });

    it('off by default: listening for minutes, it never ends', fakeAsync(() => {
      listen();
      tick(5 * 60 * 1000);
      expect(ends).toBe(0);
      expect(service.idleSecondsLeft).toBeNull();
    }));

    it('60 s: the countdown in the last 10 seconds, then the end, once', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      tick(49_999);
      expect(service.idleSecondsLeft).toBeNull();
      tick(1);
      expect(service.idleSecondsLeft).toBe(10);
      tick(1000);
      expect(service.idleSecondsLeft).toBe(9);
      tick(8000);
      expect(service.idleSecondsLeft).toBe(1);
      expect(ends).toBe(0);
      tick(1000);
      expect(ends).toBe(1);
      expect(service.idleSecondsLeft).toBeNull();
      expect(left.filter((v) => v !== null)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
      tick(120_000);
      expect(ends).toBe(1);
    }));

    it('the user talking (words coming one after another) starts the time again, also in the countdown', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      tick(54_000);
      proxy({ event: 'transcript', text: 'Ciao', isFinal: false });
      expect(service.idleSecondsLeft).toBe(6); // a first word alone does not count yet
      tick(1000);
      proxy({ event: 'transcript', text: 'Ciao vorrei', isFinal: false });
      expect(service.idleSecondsLeft).toBeNull();
      tick(59_999);
      expect(ends).toBe(0);
      tick(1);
      expect(ends).toBe(1);
    }));

    it('a final transcript starts the time again', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      tick(50_000);
      proxy({ event: 'transcript', text: 'Sì', isFinal: true });
      tick(59_999);
      expect(ends).toBe(0);
      tick(1);
      expect(ends).toBe(1);
    }));

    it('a lone word in the silence now and then (STT noise, never final) does not keep the session on', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      for (let t = 0; t < 2; t++) {
        tick(35_000);
        proxy({ event: 'listening' });
        proxy({ event: 'transcript', text: 'Sim.', isFinal: false });
      }
      // 70 s from the start: ended at 60 s as if nothing had been said
      expect(ends).toBe(1);
    }));

    it('stops while the agent thinks and speaks, starts again from the full time when listening', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      tick(30_000);
      proxy({ event: 'thinking' });
      tick(5 * 60 * 1000);
      expect(ends).toBe(0);
      proxy({ event: 'listening' });
      tick(59_999);
      expect(ends).toBe(0);
      tick(1);
      expect(ends).toBe(1);
    }));

    it('a message received starts the time again; muting does not', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 60;
      listen();
      tick(40_000);
      service.setMicMuted(true);
      service.noteVoiceActivity();
      tick(59_999);
      expect(ends).toBe(0);
      tick(1);
      expect(ends).toBe(1);
      service.setMicMuted(false);
    }));

    it('stopSession clears the time and the countdown', fakeAsync(() => {
      TestBed.inject(Globals).voiceIdleTimeout = 20;
      listen();
      tick(15_000);
      expect(service.idleSecondsLeft).toBe(5);
      void service.stopSession();
      tick(60_000);
      expect(ends).toBe(0);
      expect(service.idleSecondsLeft).toBeNull();
    }));
  });

  describe('karaoke of the answer, on the audio actually played', () => {
    let ctx: any;
    let frames: VoiceTtsKaraokeFrame[];
    let rafSpy: jasmine.Spy;

    /** One decoded chunk of `seconds`, scheduled as the real playback does */
    const queue = (seconds: number) => {
      const s = service as any;
      s._ttsDecodedPending.set(s._ttsScheduledSeq, { duration: seconds });
      s._drainTtsDecodedBuffers();
    };
    /** One animation frame of the karaoke at the time `now` of the audio clock */
    const at = (now: number) => {
      ctx.currentTime = now;
      (service as any)._rafKaraokeLoop();
      return frames[frames.length - 1];
    };
    const states = (f: VoiceTtsKaraokeFrame) => f.words.map((w) => w.state);

    beforeEach(() => {
      ctx = {
        currentTime: 0,
        destination: {},
        createBufferSource: () => ({ connect: () => undefined, start: () => undefined, buffer: null, onended: null }),
      };
      (service as any).ttsPlayContext = ctx;
      (service as any).ttsNextPlayTime = 0;
      frames = [];
      service.voiceTtsKaraoke$.subscribe((f) => frames.push(f));
      rafSpy = spyOn(window, 'requestAnimationFrame').and.returnValue(1);
      spyOn(window, 'cancelAnimationFrame');
    });

    afterEach(() => { (service as any)._stopTtsKaraoke(false); });

    it('no word is said before the first sound, however long the wait', () => {
      (service as any)._startTtsKaraoke('Ciao come posso aiutarti oggi');
      expect(frames.length).toBe(1);
      expect(frames[0].activeIndex).toBe(-1);
      expect(states(frames[0]).every((s) => s === 'future')).toBeTrue();
      at(5);
      expect(states(frames[frames.length - 1]).every((s) => s === 'future')).toBeTrue();
      expect(rafSpy).toHaveBeenCalled(); // still waiting for the audio
    });

    it('starts with the first chunk played, not with the speaking event', () => {
      (service as any)._startTtsKaraoke('uno due tre quattro');
      ctx.currentTime = 3;
      queue(2);
      expect(at(3.01).activeIndex).toBe(0);
      expect(at(3.9).activeIndex).toBeGreaterThan(0);
    });

    it('once the audio is all in, the words follow its real length', () => {
      const text = 'uno due tre quattro cinque sei sette otto nove dieci'; // estimate 4.3 s
      (service as any)._startTtsKaraoke(text);
      queue(1);
      queue(1);
      // before 'done' the estimate holds: at 1.9 s the voice is not yet at the end
      expect(at(1.9).activeIndex).toBeLessThan(9);
      (service as any)._kAudioDone = true;
      expect(at(1.95).activeIndex).toBe(9);
      rafSpy.calls.reset();
      const last = at(2.01);
      expect(states(last).every((s) => s === 'past')).toBeTrue();
      expect(rafSpy).not.toHaveBeenCalled(); // the audio is over: the karaoke stops
    });

    it('audio queued longer than the estimate stretches the words before the end', () => {
      (service as any)._startTtsKaraoke('uno due tre'); // estimate 1.29 s
      queue(6);
      expect(at(1.5).activeIndex).toBe(0);
    });

    it('a long word lasts longer than a short one', () => {
      (service as any)._startTtsKaraoke('a precipitevolissimevolmente b');
      const words = (service as any)._kWords;
      expect(words[1].end - words[1].start).toBeGreaterThan(5 * (words[0].end - words[0].start));
      expect(words[2].end).toBeCloseTo((service as any)._kDuration, 5);
    });

    it('at the end (or a barge-in) every word is said', () => {
      (service as any)._startTtsKaraoke('uno due tre');
      queue(1);
      at(0.1);
      (service as any)._stopTtsKaraoke(true);
      const last = frames[frames.length - 1];
      expect(last.text).toBe('uno due tre');
      expect(last.activeIndex).toBe(-1);
      expect(states(last)).toEqual(['past', 'past', 'past']);
    });
  });

  describe('voice phase, mute and levels (v2 layouts)', () => {
    const phases = () => {
      const seen: string[] = [];
      service.voicePhase$.subscribe((p) => seen.push(p));
      return seen;
    };

    /** Plays one decoded chunk through the real scheduler, as when the first TTS audio arrives. */
    function firstAudioPlays(): void {
      const ctx = new AudioContext();
      (service as any).ttsPlayContext = ctx;
      (service as any)._ttsGain = ctx.createGain();
      (service as any)._ttsDecodedPending.set((service as any)._ttsScheduledSeq, ctx.createBuffer(1, 4800, 48000));
      (service as any)._drainTtsDecodedBuffers();
    }

    it('is off without a session', () => {
      expect(service.voicePhase).toBe('off');
    });

    it('listening, thinking, speaking, listening again, off at the end', async () => {
      const seen = phases();
      await startWssSession();
      expect(service.voicePhase).toBe('listening');

      wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
      expect(service.voicePhase).toBe('thinking');

      wsControl$.next({ event: 'speaking', text: 'ciao' } as VoiceWsControlMessage);
      expect(service.voicePhase).withContext('still thinking until the audio plays').toBe('thinking');
      firstAudioPlays();
      expect(service.voicePhase).toBe('speaking');

      wsControl$.next({ event: 'listening' } as VoiceWsControlMessage);
      expect(service.voicePhase).toBe('listening');

      await service.stopSession();
      expect(service.voicePhase).toBe('off');
      expect(seen).toEqual(['off', 'listening', 'thinking', 'speaking', 'listening', 'off']);
    });

    it('a new "thinking" after the answer goes back to thinking (a new turn)', async () => {
      await startWssSession();
      wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
      firstAudioPlays();
      expect(service.voicePhase).toBe('speaking');
      wsControl$.next({ event: 'thinking' } as VoiceWsControlMessage);
      expect(service.voicePhase).toBe('thinking');
    });

    it('setMicMuted turns the tracks off and on, the session stays on; stopSession unmutes', async () => {
      await startWssSession();
      const track = (service as any).stream.getAudioTracks()[0] as MediaStreamTrack;
      const muted: boolean[] = [];
      service.micMuted$.subscribe((m) => muted.push(m));

      service.setMicMuted(true);
      expect(track.enabled).toBe(false);
      expect(service.isMicMuted).toBe(true);
      expect(service.voicePhase).toBe('listening');

      service.setMicMuted(false);
      expect(track.enabled).toBe(true);

      service.setMicMuted(true);
      await service.stopSession();
      expect(service.isMicMuted).toBe(false);
      expect(muted).toEqual([false, true, false, true, false]);
    });

    it('getInputLevel is the volume on a 0-1 scale', () => {
      (service as any).volumeSubject.next(40);
      expect(service.getInputLevel()).toBeCloseTo(0.5, 5);
      (service as any).volumeSubject.next(400);
      expect(service.getInputLevel()).toBe(1);
    });

    it('getOutputLevel: null without the TTS audio, 0 to 1 with it', () => {
      expect(service.getOutputLevel()).toBeNull();
      const ctx = new AudioContext();
      (service as any)._tapTtsLevel(ctx, ctx.createGain());
      const level = service.getOutputLevel();
      expect(level).not.toBeNull();
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(1);
    });

    it('a context without analysers never breaks the TTS playback', () => {
      const ctx = { createGain: () => ({ connect: () => undefined }) } as any;
      expect(() => (service as any)._tapTtsLevel(ctx, ctx.createGain())).not.toThrow();
      expect(service.getOutputLevel()).toBeNull();
    });
  });
});
