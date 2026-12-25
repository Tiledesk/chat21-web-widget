import { Inject, Injectable, Optional } from '@angular/core';
import type { MicVAD } from '@ricky0123/vad-web';
import { getDefaultRealTimeVADOptions } from '@ricky0123/vad-web';
import { BehaviorSubject, Observable, Subject, Subscription } from 'rxjs';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { Globals } from 'src/app/utils/globals';

import {
  DEFAULT_VOICE_MEDIA_STREAM_CONSTRAINTS,
  VoiceSegmentPayload,
  VoiceSessionStartOptions,
} from './audio.types';
import { SpeechToTextProvider } from './STT&TTS/speech-provider.abstract';
import { VadService } from './vad.service';
import { VoiceStreamingService } from './voice-streaming.service';
import {
  VoiceTtsKaraokeFrame,
  VoiceTtsKaraokeWord,
  VoiceStreamingSessionConfig,
  VoiceWsControlMessage,
} from './voice-streaming.types';
import { TtsAudioPlaybackCoordinator } from '../tts-audio-playback-coordinator.service';

const VOICE_RECORDING_MIME = 'audio/webm';

/**
 * Where the voice session is, for the v2 layouts (compact wave, immersive sphere):
 * off, listening to the user, thinking (the utterance is with the bot), speaking (its voice is playing).
 */
export type VoicePhase = 'off' | 'listening' | 'thinking' | 'speaking';

/**
 * Due modalità:
 * - **Ingresso WSS** (`voiceIngressStream`): microfono → proxy in streaming; niente VAD locale — silenzio/turni gestiti dal server.
 *   Eventi `transcript` / TTS binario arrivano sulla WSS.
 * - **Legacy**: MicVAD + segmenti WebM (upload/STT client-side) se non passi `voiceIngressStream`.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private vad?: MicVAD;
  private stream?: MediaStream;
  private mediaRecorder?: MediaRecorder;
  private audioChunks: Blob[] = [];
  private sessionConstraints: MediaStreamConstraints = DEFAULT_VOICE_MEDIA_STREAM_CONSTRAINTS;
  private onRecordingComplete?: (result: VoiceSegmentPayload) => void;
  private enableTranscription = true;
  private voiceIngressConfig: VoiceStreamingSessionConfig | null = null;

  private readonly audioSegmentSubject = new Subject<VoiceSegmentPayload>();
  
  private readonly speechStartSubject = new Subject<void>();
  /** Emesso quando il microfono intercetta parlato (VAD speech start). */
  readonly speechStart$: Observable<void> = this.speechStartSubject.asObservable();

  private readonly speechEndSubject = new Subject<void>();
  /** Emesso quando il parlato termina (VAD speech end). */
  readonly speechEnd$: Observable<void> = this.speechEndSubject.asObservable();

  /** Trascrizione dall’evento WSS `transcript` (proxy). */
  private readonly voiceTranscriptSubject = new Subject<{ text: string; isFinal: boolean }>();
  readonly voiceTranscript$: Observable<{ text: string; isFinal: boolean }> = this.voiceTranscriptSubject.asObservable();

  /** Testo TTS in riproduzione, emesso dall'evento WSS `speaking` (proxy). */
  private readonly voiceTtsTextSubject = new Subject<string>();
  /** Emette il testo del bot che sta per essere riprodotto come audio TTS. */
  readonly voiceTtsText$: Observable<string> = this.voiceTtsTextSubject.asObservable();

  /** Errore applicativo dal proxy (evento `error`): testo descrittivo del problema. */
  private readonly _wsError$ = new Subject<string>();
  readonly wsError$: Observable<string> = this._wsError$.asObservable();

  // 🔊 REALTIME VOLUME STREAM
  private readonly volumeSubject = new BehaviorSubject<number>(0);
  readonly volume$: Observable<number> = this.volumeSubject.asObservable();

  /**
   * Emits `true` while a WSS voice-proxy session is active.
   * Used to suppress the tiledesk-server TTS playback path (audio-sync component)
   * when the speech-proxy is already handling TTS over the WebSocket binary channel.
   */
  private readonly _isWssVoiceActive$ = new BehaviorSubject<boolean>(false);
  readonly isWssVoiceActive$: Observable<boolean> = this._isWssVoiceActive$.asObservable();
  get isWssVoiceActive(): boolean { return this._isWssVoiceActive$.getValue(); }

  // 🫧 VOICE PHASE AND MUTE (v2 layouts): read by the UI only, derived from the gates below
  private _sessionOn = false;
  /** True from the first audio of the bot's answer until the user's turn (or a new 'thinking'). */
  private _turnSpeaking = false;
  private readonly _voicePhase$ = new BehaviorSubject<VoicePhase>('off');
  readonly voicePhase$: Observable<VoicePhase> = this._voicePhase$.asObservable();
  get voicePhase(): VoicePhase { return this._voicePhase$.getValue(); }
  private readonly _micMuted$ = new BehaviorSubject<boolean>(false);
  /** True while the user has muted the microphone: the session stays on and the track sends silence. */
  readonly micMuted$: Observable<boolean> = this._micMuted$.asObservable();
  get isMicMuted(): boolean { return this._micMuted$.getValue(); }

  // ⏱ END AFTER A TIME WITHOUT MESSAGES (voiceIdleTimeout, seconds; 0 or missing = off): the time runs only
  // while listening (muted too) and starts again with the user's words, any answer of the agent and any
  // message received; in its last seconds the UI shows a countdown, then the session has to end ("Termina").
  static readonly IDLE_WARNING_SECONDS = 10;
  /** Partial transcripts this close together are someone talking; a lone one in the silence is not (STT noise) */
  private static readonly IDLE_SPEECH_GAP_MS = 5000;
  private _lastPartialTranscriptAt = 0;
  private _idleTimer: ReturnType<typeof setTimeout> | null = null;
  private _idleDeadline = 0;
  private readonly _idleSecondsLeft$ = new BehaviorSubject<number | null>(null);
  /** Seconds before the end for lack of messages, in the last ones only (null otherwise). */
  readonly idleSecondsLeft$: Observable<number | null> = this._idleSecondsLeft$.asObservable();
  get idleSecondsLeft(): number | null { return this._idleSecondsLeft$.getValue(); }
  private readonly _idleTimeoutSubject = new Subject<void>();
  /** The time without messages is over: the session has to end, as with "Termina". */
  readonly idleTimeout$: Observable<void> = this._idleTimeoutSubject.asObservable();
  /** Taps the TTS gain node (WSS sessions) to read the level of the bot's voice. */
  private _ttsAnalyser?: AnalyserNode;
  private _ttsLevelData?: Uint8Array;

  /**
   * UIDs of TTS messages that were played by the speech-proxy during an active voice session.
   * These messages must never be replayed by audio-sync after the session ends.
   */
  private readonly _proxyHandledTtsIds = new Set<string>();

  /** Register a TTS message UID as having been played by the proxy. */
  markProxyHandled(uid: string): void {
    if (uid) { this._proxyHandledTtsIds.add(uid); }
  }

  /** Returns true if the message was already played by the proxy and should not be replayed. */
  wasProxyHandled(uid: string | undefined): boolean {
    return !!uid && this._proxyHandledTtsIds.has(uid);
  }

  // 🎙️ TTS GATE — suppresses segment emission while TTS is playing
  private isTTSActive = false;
  private ttsGateSub?: Subscription;
  private wsControlSub?: Subscription;
  private ttsChunkSub?: Subscription;

  // 🚫 ACQUISITION GATE — pauses VAD from speech-end until TTS response cycle completes
  private isWaitingForResponse = false;
  private responseTimeoutId?: ReturnType<typeof setTimeout>;
  private readonly _isAcquisitionBlocked$ = new BehaviorSubject<boolean>(false);
  /** Emits `true` from user speech-end until VAD resumes after TTS finishes; drives the grey orb. */
  readonly isAcquisitionBlocked$: Observable<boolean> = this._isAcquisitionBlocked$.asObservable();

  // 🎧 AUDIO ANALYSER
  private audioContext?: AudioContext;
  private analyser?: AnalyserNode;
  /** Buffer dedicato (`ArrayBuffer`) per compatibilità con `getByteFrequencyData`. */
  private dataArray?: Uint8Array;
  /** RAF ID for volume loop - used to cancel on cleanup */
  private volumeRafId?: number;

  /** Riproduzione chunk TTS binari dal proxy (Web Audio). */
  private ttsPlayContext?: AudioContext;
  private ttsNextPlayTime = 0;

  // Tracks how many TTS audio sources are still decoding or playing.
  // Incremented synchronously when a binary chunk arrives (before decodeAudioData).
  // Decremented in src.onended (or on decode error).
  private _activeTtsSources = 0;
  // References to active AudioBufferSourceNodes so they can be stopped on preemption.
  private _activeTtsSourceNodes: AudioBufferSourceNode[] = [];
  // Monotonic counter incremented every time all in-flight TTS audio is invalidated
  // (barge_in or a new speaking event).  playWsTtsChunk captures this at entry and
  // checks it after the async decodeAudioData call to discard stale results.
  private _ttsGeneration = 0;

  // ── Ordered-scheduling state ──────────────────────────────────────────────────────────────────
  // Chunks arrive over WebSocket and their decodeAudioData calls run concurrently.
  // Because a smaller/later chunk can decode faster than a larger/earlier one, scheduling
  // based solely on decode-completion order causes audio to play out of arrival order
  // (e.g. "manuale" starts before "scrittura" even though it arrived after it).
  // Fix: assign a monotonic sequence number on arrival, decode in parallel, but only
  // schedule a buffer once every preceding buffer has already been scheduled.
  private _ttsChunkSeq = 0;       // Incremented on each chunk arrival (arrival order)
  private _ttsScheduledSeq = 0;   // Next sequence slot that is allowed to be scheduled
  // Decoded buffers waiting for their turn to be scheduled (keyed by arrival sequence)
  private _ttsDecodedPending = new Map<number, AudioBuffer>();
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // Set to true by the 'done' event; triggers acquisition unblock once all sources end.
  private _unblockAfterTts = false;
  private _unblockSafetyTimer: ReturnType<typeof setTimeout> | null = null;
  // Fallback timer started after sendPlaybackComplete. If the proxy does not reply
  // with 'listening' within the timeout window, the UI is force-unblocked so the
  // user is not left stuck waiting indefinitely.
  private _listeningFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  // Flow-level barge-in, from the proxy's session_started (BARGE_IN chatbot global).
  // When on, the mic keeps streaming while the bot speaks so the user can interrupt it.
  private _bargeInEnabled = false;
  // Barge-in "duck, then confirm": a local VAD lowers the bot's volume the moment the user
  // starts talking over it, so the overlap (and the echo canceller fighting the user's voice)
  // ends almost at once. The proxy's barge_in — real words transcribed — then stops the bot;
  // if it doesn't come, the volume returns.
  private static readonly TTS_DUCK_GAIN = 0.15;
  private static readonly DUCK_RELEASE_MS = 1200;  // after the user stops, wait this long for barge_in
  private static readonly DUCK_MAX_MS = 6000;      // never stay ducked longer than this
  // The flow can change the three values above (session_started.bargeInDuck).
  private _duckGain = VoiceService.TTS_DUCK_GAIN;
  private _duckReleaseMs = VoiceService.DUCK_RELEASE_MS;
  private _duckMaxMs = VoiceService.DUCK_MAX_MS;
  private _bargeInVad?: MicVAD;
  private _botSpeaking = false;
  private _ttsGain?: GainNode;
  private _ttsDucked = false;
  private _duckReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  private _duckMaxTimer: ReturnType<typeof setTimeout> | null = null;
  // Track when the last TTS chunk is expected to finish playing.
  // Used to calculate a proper safety timer duration for long messages.
  private _ttsExpectedEndTime = 0;

  // ── WSS TTS Karaoke ──────────────────────────────────────────────────────────────────────────
  private _kText = '';
  private _kWords: Array<VoiceTtsKaraokeWord & { start: number; end: number }> = [];
  private _kDuration = 0;
  private _kRafId?: number;
  private _kLastActiveIndex = -2;
  // The karaoke follows the audio actually played: its clock starts with the first chunk of the answer,
  // its length is the audio queued (the estimate until then, the real length once 'done' has come).
  private _kAudioStart: number | null = null;
  private _kAudioEnd = 0;
  private _kAudioDone = false;
  private _kEstimate = 0;
  private static readonly KARAOKE_SECONDS_PER_WORD = 0.43; // ~140 WPM, as audio-sync

  private readonly _voiceTtsKaraokeSubject = new Subject<VoiceTtsKaraokeFrame>();
  /** Emits word-state frames while WebSocket TTS audio plays; drives the karaoke highlight in bubble-message. */
  readonly voiceTtsKaraoke$: Observable<VoiceTtsKaraokeFrame> = this._voiceTtsKaraokeSubject.asObservable();
  // ─────────────────────────────────────────────────────────────────────────────────────────────

  // ── Thinking / typing-indicator sound ─────────────────────────────────────────────────────────
  // Played on loop while the bot is thinking or the first TTS chunk hasn't arrived yet.
  // Only active during WSS voice sessions (voice-proxy mode).
  private _keyboardSoundEl: HTMLAudioElement | null = null;
  // ─────────────────────────────────────────────────────────────────────────────────────────────

  // ── Sound blocked by the browser (autoplay policy) ────────────────────────────────────────────
  // A session opened without a touch on the page (voiceAutoStart) may get audio contexts the browser
  // keeps suspended. Then the answers are not played: their turn ends at once, so the session goes back
  // to listening instead of waiting for audio that never plays. The first touch or key unlocks the sound
  // for the next answers. A session opened from the voice button is never blocked: nothing changes there.
  private _ttsAudioBlocked = false;
  /** The current answer is not played (the sound was blocked when it started) */
  private _ttsSkipTurn = false;
  private _audioUnlockCleanup?: () => void;
  private static readonly AUDIO_CHECK_MS = 300;
  // ─────────────────────────────────────────────────────────────────────────────────────────────

  private readonly logger: LoggerService = LoggerInstance.getInstance();

  private readonly bufferTime = 200000; // used as max safety timer duration for long TTS messages

  constructor(
    private readonly vadService: VadService,
    private readonly ttsPlayback: TtsAudioPlaybackCoordinator,
    private readonly voiceStreaming: VoiceStreamingService,
    @Optional() @Inject(SpeechToTextProvider) private readonly speechToText: SpeechToTextProvider | null,
    private readonly globals: Globals,
  ) {
    // every change of the acquisition gate moves the phase; the user's turn ends the bot's
    this._isAcquisitionBlocked$.subscribe((blocked) => {
      if (!blocked) {
        this._turnSpeaking = false;
      }
      this._refreshVoicePhase();
    });
  }

  private _refreshVoicePhase(): void {
    let phase: VoicePhase = 'off';
    if (this._sessionOn) {
      if (!this._isAcquisitionBlocked$.getValue()) {
        phase = 'listening';
      } else {
        phase = this._turnSpeaking ? 'speaking' : 'thinking';
      }
    }
    if (phase !== this._voicePhase$.getValue()) {
      this._voicePhase$.next(phase);
      // the time without messages runs only while listening: an answer stops it, the next turn starts it again
      if (phase === 'listening') {
        this._armIdle();
      } else {
        this._clearIdle();
      }
    }
  }

  /** A message received in the conversation while listening: the time without messages starts again. */
  noteVoiceActivity(): void {
    if (this._voicePhase$.getValue() === 'listening') {
      this._armIdle();
    }
  }

  /**
   * The user is talking: the time without messages starts again with a final transcript, or with a partial one
   * close to the previous (words keep coming). The STT also sends a lone short partial now and then in the
   * silence (e.g. "Sim." about every 35 s, never final): that one does not count, or the session would never end.
   */
  private _onTranscriptForIdle(isFinal: boolean): void {
    const now = Date.now();
    const talking = isFinal || now - this._lastPartialTranscriptAt < VoiceService.IDLE_SPEECH_GAP_MS;
    this._lastPartialTranscriptAt = isFinal ? 0 : now;
    if (talking) {
      this._armIdle();
    }
  }

  private _idleSeconds(): number {
    const value = Number(this.globals?.voiceIdleTimeout);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** Starts the time without messages again (only while listening, with voiceIdleTimeout on). */
  private _armIdle(): void {
    this._clearIdle();
    const seconds = this._idleSeconds();
    if (!seconds || this._voicePhase$.getValue() !== 'listening') {
      return;
    }
    this._idleDeadline = Date.now() + seconds * 1000;
    this._idleStep();
  }

  /** Waits for the last seconds, then counts them one by one; at zero the session has to end. */
  private _idleStep(): void {
    this._idleTimer = null;
    const left = this._idleDeadline - Date.now();
    if (left <= 0) {
      this._clearIdle();
      this.logger.info('[VoiceService] no messages for voiceIdleTimeout: the session ends');
      this._idleTimeoutSubject.next();
      return;
    }
    const warningMs = VoiceService.IDLE_WARNING_SECONDS * 1000;
    if (left > warningMs) {
      this._idleTimer = setTimeout(() => this._idleStep(), left - warningMs);
      return;
    }
    const secondsLeft = Math.ceil(left / 1000);
    if (secondsLeft !== this._idleSecondsLeft$.getValue()) {
      this._idleSecondsLeft$.next(secondsLeft);
    }
    this._idleTimer = setTimeout(() => this._idleStep(), left - (secondsLeft - 1) * 1000);
  }

  private _clearIdle(): void {
    if (this._idleTimer !== null) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    if (this._idleSecondsLeft$.getValue() !== null) {
      this._idleSecondsLeft$.next(null);
    }
  }

  /** Mutes or unmutes the microphone: the session stays on, the track sends silence. */
  setMicMuted(muted: boolean): void {
    const value = muted === true;
    this.stream?.getAudioTracks().forEach((track) => { track.enabled = !value; });
    if (value !== this._micMuted$.getValue()) {
      this._micMuted$.next(value);
    }
  }

  /** Level of the microphone from 0 to 1 (the reading of volume$), for the v2 wave and sphere. */
  getInputLevel(): number {
    return Math.min(1, Math.max(0, this.volumeSubject.getValue() / 80));
  }

  /** Level from 0 to 1 of the bot's voice being played (WSS sessions); null when it cannot be read. */
  getOutputLevel(): number | null {
    const analyser = this._ttsAnalyser;
    const data = this._ttsLevelData;
    if (!analyser || !data) {
      return null;
    }
    analyser.getByteTimeDomainData(data as Parameters<AnalyserNode['getByteTimeDomainData']>[0]);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 4);
  }

  get isSessionActive(): boolean {
    return !!this.vad || !!this.stream;
  }

  /**
   * Returns the speech-proxy's streaming TTS endpoint URL, or `null` when no proxy is configured.
   * The audio-sync component uses this to redirect TTS calls from the tiledesk-server to the proxy.
   */
  get proxyTtsStreamUrl(): string | null {
    const base = this.voiceStreaming.proxyHttpBaseUrl;
    return base ? `${base}/api/tts/stream` : null;
  }

  get proxyTtsUrl(): string | null {
    const base = this.voiceStreaming.proxyHttpBaseUrl;
    return base ? `${base}/api/tts` : null;
  }

  /**
   * Richiede il microfono, avvia VAD in ascolto (inizio/fine parlato) e registra in WebM per segmento.
   */
  async startSession(options: VoiceSessionStartOptions = {}): Promise<void> {
    const mode = options.voiceIngressStream ? 'wss-proxy' : 'legacy-vad';
    this.logger.info('[VoiceService] startSession', { mode });
    await this.stopSession();

    this.sessionConstraints = options.constraints ?? DEFAULT_VOICE_MEDIA_STREAM_CONSTRAINTS;
    this.onRecordingComplete = options.onRecordingComplete;
    this.enableTranscription = options.enableTranscription !== false;
    this.voiceIngressConfig = options.voiceIngressStream;

    if (this.voiceIngressConfig) {
      await this.startWssVoiceSession();
      return;
    }

    await this.startLegacyVadSession(options);
  }

  /** Sessione guidata dal proxy: solo mic + volume + WSS (mic in upload, eventi + TTS in download). */
  private async startWssVoiceSession(): Promise<void> {
    this.logger.info('[VoiceService] acquiring microphone for WSS session');
    this.stream = await navigator.mediaDevices.getUserMedia(this.sessionConstraints);
    const tracks = this.stream.getAudioTracks();
    this.logger.info('[VoiceService] microphone acquired', {
      tracks: tracks.length,
      label: tracks[0]?.label ?? '(unknown)',
    });

    // 🎧 AUDIO ANALYSER INIT
    this.initAudioAnalyser(this.stream);
    this.startVolumeLoop();
    await this._checkSoundAllowed();

    try {
      // Subscribe before start() so early events (e.g. proxy 'error') are not lost.
      this.wsControlSub = this.voiceStreaming.wsControl$.subscribe((msg) => this.onWsControl(msg));
      this.ttsChunkSub = this.voiceStreaming.ttsBinaryChunk$.subscribe((buf) => void this.playWsTtsChunk(buf));
      await this.voiceStreaming.start(this.voiceIngressConfig!, { sharedMediaStream: this.stream });
      // Signal that the voice proxy is now live — suppresses tiledesk-server TTS.
      this._isWssVoiceActive$.next(true);
      this._sessionOn = true;
      this._refreshVoicePhase();
      this.logger.info('[VoiceService] WSS voice session started (no local VAD)');
    } catch (e) {
      this.wsControlSub?.unsubscribe();
      this.wsControlSub = undefined;
      this.ttsChunkSub?.unsubscribe();
      this.ttsChunkSub = undefined;
      this.voiceIngressConfig = null;
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = undefined;
      }
      this.audioContext?.close();
      this.audioContext = undefined;
      this.analyser = undefined;
      this.dataArray = undefined;
      throw e;
    }
  }

  /** VAD + segmenti (nessun ingresso WSS). */
  private async startLegacyVadSession(options: VoiceSessionStartOptions): Promise<void> {
    await this.vadService.ensureOnnxRuntimeEnv();

    this.stream = await navigator.mediaDevices.getUserMedia(this.sessionConstraints);
    this.initAudioAnalyser(this.stream);

    const vadDefaults = getDefaultRealTimeVADOptions('legacy');

    this.vad = await this.vadService.createMicVad({
      getStream: async () => this.stream as MediaStream,
      pauseStream: vadDefaults.pauseStream,
      resumeStream: async () => {
        this.stream = await navigator.mediaDevices.getUserMedia(this.sessionConstraints);
        this.stream.getAudioTracks().forEach((track) => { track.enabled = !this._micMuted$.getValue(); });
        this.initAudioAnalyser(this.stream);
        return this.stream;
      },
      onSpeechStart: () => {
        this.logger.log('[VoiceService] speech start');
        this.speechStartSubject.next();
        this.startMediaRecorderSegment();
      },
      onSpeechEnd: () => {
        this.logger.log('[VoiceService] speech end');
        this.speechEndSubject.next();
        this.stopMediaRecorderSegment();
        // Pause VAD immediately — new recordings are blocked until the TTS response cycle completes.
        this.isWaitingForResponse = true;
        this._isAcquisitionBlocked$.next(true);
        this.setResponseSafetyTimeout();
        void this.vad?.pause();
      },
      minSpeechMs: 480,
      redemptionMs: 800,//1920,
      preSpeechPadMs: 960,
    });

    await this.vad.start();
    this._sessionOn = true;
    this._refreshVoicePhase();

    // 🔁 start volume loop
    this.startVolumeLoop();

    // 🎙️ gate segments while TTS is playing; resume VAD when TTS cycle completes
    this.ttsGateSub = this.ttsPlayback.isTTSPlaying$.subscribe((playing) => {
      this.isTTSActive = playing;
      if (playing) {
        this._turnSpeaking = true;
        this._refreshVoicePhase();
      }
      this.logger.log('[VoiceService] TTS gate', playing ? 'closed (bot speaking)' : 'open (listening)');
      if (!playing && this.isWaitingForResponse) {
        this.resumeVadAfterResponse();
      }
    });
  }

  private onWsControl(msg: VoiceWsControlMessage): void {
    this.logger.log('[VoiceService] ← ws-control', msg.event, msg);
    switch (msg.event) {
      case 'session_started':
        this._bargeInEnabled = msg.bargeIn === true;
        this._applyDuckSettings(msg.bargeInDuck);
        this.logger.log('[VoiceService] session_started', { requestId: msg.requestId ?? '', bargeIn: this._bargeInEnabled });
        if (this._bargeInEnabled) void this._initBargeInVad();
        break;
      case 'listening':
        // Proxy confirmed it is in LISTENING state — unblock the UI and resume
        // the MediaRecorder. Recording was paused on 'thinking' and must only
        // restart here, after TTS playback has fully completed and the proxy
        // is confirmed ready to receive audio again.
        if (this._listeningFallbackTimer !== null) {
          clearTimeout(this._listeningFallbackTimer);
          this._listeningFallbackTimer = null;
        }
        // If TTS never arrived (edge case) the keyboard sound would still be looping — stop it.
        this._stopKeyboardSound();
        this._ttsSkipTurn = false;
        this._isAcquisitionBlocked$.next(false);
        this.voiceStreaming.resumeRecording();
        this._stopBargeInMonitoring();
        this.logger.log('[VoiceService] listening – acquisition unblocked, recording resumed');
        break;
      case 'transcript': {
        const text = typeof msg.text === 'string' ? msg.text : '';
        const isFinal = !!msg.isFinal;
        // Guard: if the proxy has already moved to PROCESSING (thinking) or SPEAKING,
        // this transcript is a stale in-flight STT result. Discard it so it cannot
        // override the blocked acquisition state or reach any downstream subscriber.
        // 'thinking' is stronger than 'transcript' — state must not regress.
        if (this._isAcquisitionBlocked$.value) {
          this.logger.warn('[VoiceService] transcript discarded – arrived after thinking/speaking (stale STT result)', { text, isFinal });
          break;
        }
        this.logger.log('[VoiceService] transcript', { text, isFinal });
        this.voiceTranscriptSubject.next({ text, isFinal });
        this._onTranscriptForIdle(isFinal);
        break;
      }
      case 'thinking':
        // Block acquisition UI while the bot processes the utterance.
        // Pause the MediaRecorder so no audio chunks are sent to the proxy
        // during PROCESSING state. Recording resumes only after the proxy
        // confirms LISTENING (i.e. after TTS playback has fully finished).
        this._turnSpeaking = false;
        this._isAcquisitionBlocked$.next(true);
        this.voiceStreaming.pauseRecording();
        this._stopBargeInMonitoring();
        // Play keyboard typing sound to mask the silence while the bot generates its response.
        this._startKeyboardSound();
        this.logger.log('[VoiceService] thinking – acquisition blocked, recording paused', { activeTtsSources: this._activeTtsSources });
        break;
      case 'speaking': {
        this._isAcquisitionBlocked$.next(true);
        // Do NOT mute the microphone. The MediaStream is captured with
        // echoCancellation: true, so the browser's AEC filters out the bot's
        // speaker output before it reaches the MediaRecorder. Audio keeps
        // flowing to the proxy so Flux can fire StartOfTurn when the user
        // speaks, enabling server-side barge-in detection.
        this._cancelAllTtsAudio();
        // Sound blocked by the browser: this answer is not played (its text is still shown).
        this._ttsSkipTurn = this._ttsAudioBlocked;
        if (this._ttsSkipTurn) {
          this.logger.warn('[VoiceService] speaking – sound blocked by the browser, the answer is not played');
        }
        // Reset TTS scheduling so new chunks play from now, not a stale future time.
        this.ttsNextPlayTime = this.ttsPlayContext?.currentTime ?? 0;
        // Reset expected end time for new TTS stream
        this._ttsExpectedEndTime = 0;
        const preview = typeof msg.text === 'string' ? msg.text.slice(0, 80) : '';
        this.logger.log('[VoiceService] speaking – acquisition blocked, TTS text preview', { preview });
        if (this._bargeInEnabled) {
          // Barge-in: stream the mic while the bot speaks (paused on 'thinking') so the
          // proxy can hear the user talk over it. Echo cancellation keeps the bot's own
          // voice out; the UI stays in 'bot speaking' and transcripts stay discarded.
          this.voiceStreaming.resumeRecording();
          this._botSpeaking = true;
          this._restoreTtsVolume();
          void this._bargeInVad?.start();
        }
        // Keep keyboard sound going (or start it as a fallback if 'thinking' was missed)
        // until the first TTS audio chunk actually starts playing.
        this._startKeyboardSound();
        // Emit the text being spoken so UI can display it alongside the audio.
        if (typeof msg.text === 'string' && msg.text) {
          this.voiceTtsTextSubject.next(msg.text);
          this._startTtsKaraoke(msg.text);
        }
        break;
      }
      case 'done':
        // all the audio of the answer is in: the karaoke now knows its real length
        this._kAudioDone = true;
        if (this._ttsSkipTurn || this._ttsAudioBlocked) {
          // Nothing was played (sound blocked by the browser): back to listening at once.
          this._ttsSkipTurn = false;
          this._flushTtsUnblock(false);
          break;
        }
        // Do not unblock immediately — the audio binary may still be decoding/playing.
        // _activeTtsSources tracks pending sources; when the last one ends, acquisition unblocks.
        if (this._activeTtsSources > 0) {
          this._unblockAfterTts = true;
          // Calculate safety timer based on expected audio end time.
          // Add 5 seconds buffer for network/decode latency.
          // Minimum 5 seconds, maximum 300 seconds for very long messages.
          const remainingMs = Math.max(0, this._ttsExpectedEndTime - Date.now());
          const safetyMs = Math.min(this.bufferTime, Math.max(5000, remainingMs + 5000));
          if (this._unblockSafetyTimer !== null) clearTimeout(this._unblockSafetyTimer);
          this._unblockSafetyTimer = setTimeout(() => this._flushTtsUnblock(true), safetyMs);
          this.logger.log('[VoiceService] done – TTS still pending, waiting for all sources to end', { 
            activeTtsSources: this._activeTtsSources,
            expectedEndInMs: remainingMs,
            safetyTimerMs: safetyMs
          });
        } else {
          // No audio sources tracked yet, but binary TTS chunks may still be in-flight
          // (WebSocket binary frames can arrive after the JSON 'done' control message).
          // Set _unblockAfterTts so that _onTtsSourceEnded() triggers _flushTtsUnblock
          // naturally when those chunks finish playing, instead of relying solely on the
          // safety timer (which would delay unblock by 10 s even when audio ends sooner).
          this._unblockAfterTts = true;
          this.logger.log('[VoiceService] done – no active sources yet, arming unblock for in-flight chunks');
          // Safety timer as last resort in case no chunks arrive at all.
          if (this._unblockSafetyTimer !== null) clearTimeout(this._unblockSafetyTimer);
          this._unblockSafetyTimer = setTimeout(() => this._flushTtsUnblock(true), 10000);
        }
        break;
      case 'barge_in':
        this._ttsSkipTurn = false;
        // The user spoke over the bot: the proxy has stopped TTS and is back in LISTENING.
        // Drop all scheduled/in-flight audio and any pending unblock for this turn — it was
        // interrupted, not completed, so no tts_playback_complete. The 'listening' event the
        // proxy sends right after unblocks the UI.
        this._cancelAllTtsAudio();
        this._stopKeyboardSound();
        this._stopBargeInMonitoring();
        this._unblockAfterTts = false;
        if (this._unblockSafetyTimer !== null) {
          clearTimeout(this._unblockSafetyTimer);
          this._unblockSafetyTimer = null;
        }
        this.logger.log('[VoiceService] barge_in – TTS cancelled, waiting for listening');
        break;
      case 'error': {
        const errorMsg = typeof msg.message === 'string' ? msg.message : 'Voice session error';
        this.logger.error('[VoiceService] WSS error', errorMsg);
        this._wsError$.next(errorMsg);
        break;
      }
      default:
        this.logger.warn('[VoiceService] unhandled ws-control event', msg.event);
        break;
    }
  }

  /**
   * Chunk TTS: ogni buffer deve essere decodificabile da `decodeAudioData` (es. segmento WebM/Opus completo).
   *
   * Decode-race fix: multiple chunks decode concurrently; a smaller/later chunk can finish
   * decoding before a larger/earlier one, which would cause the AudioBufferSourceNode to be
   * scheduled out of arrival order (e.g. "manuale" before "scrittura").  To prevent this, each
   * chunk is assigned a monotonic sequence number on arrival and stored in _ttsDecodedPending
   * after decoding.  _drainTtsDecodedBuffers() only advances the schedule when the next
   * expected sequence slot is present, guaranteeing arrival-order playback regardless of decode speed.
   */
  private async playWsTtsChunk(buf: ArrayBuffer): Promise<void> {
    if (this._ttsSkipTurn || this._ttsAudioBlocked) {
      // Sound blocked by the browser: the chunk is not played; 'done' ends the turn at once.
      this.logger.log('[VoiceService] TTS chunk not played – sound blocked by the browser', { bytes: buf.byteLength });
      return;
    }
    // Assign arrival-order sequence number SYNCHRONOUSLY before any await.
    const seq = this._ttsChunkSeq++;
    // Capture the current generation BEFORE the synchronous increment so that
    // if _cancelAllTtsAudio() fires (incrementing _ttsGeneration) while this
    // decode is in-flight, the mismatch is detected and the stale chunk is discarded.
    const capturedGeneration = this._ttsGeneration;
    // Increment SYNCHRONOUSLY before any await so the 'done' event handler (which arrives
    // on the next WebSocket message — a different event-loop tick) sees a non-zero count.
    this._activeTtsSources++;
    this.logger.log('[VoiceService] TTS chunk received', { seq, bytes: buf.byteLength, activeTtsSources: this._activeTtsSources });
    try {
      if (!this.ttsPlayContext || this.ttsPlayContext.state === 'closed') {
        this.ttsPlayContext = new AudioContext();
        // All TTS sources go through one gain node so barge-in can duck the bot's voice.
        this._ttsGain = this.ttsPlayContext.createGain();
        this._ttsGain.connect(this.ttsPlayContext.destination);
        this._tapTtsLevel(this.ttsPlayContext, this._ttsGain);
        this.ttsNextPlayTime = this.ttsPlayContext.currentTime;
        this.logger.info('[VoiceService] TTS AudioContext created');
      }
      const ctx = this.ttsPlayContext;
      const audioBuf = await ctx.decodeAudioData(buf.slice(0));
      // Stale-chunk guard: barge_in or a new speaking event called _cancelAllTtsAudio()
      // which incremented _ttsGeneration. Discard this decoded buffer so no audio plays
      // for a turn that was already cancelled, and undo the counter increment.
      if (this._ttsGeneration !== capturedGeneration) {
        this._activeTtsSources = Math.max(0, this._activeTtsSources - 1);
        this.logger.log('[VoiceService] TTS chunk discarded – stale generation', { seq, capturedGeneration, currentGeneration: this._ttsGeneration });
        return;
      }
      // Store the decoded buffer under its arrival sequence number and attempt to
      // flush any contiguous run of decoded buffers in order.
      this._ttsDecodedPending.set(seq, audioBuf);
      this._drainTtsDecodedBuffers();
    } catch (e) {
      // Advance the scheduler past this failed slot so subsequent decoded chunks are
      // not blocked waiting for a slot that will never be filled.
      if (seq === this._ttsScheduledSeq) {
        this._ttsScheduledSeq++;
        this._drainTtsDecodedBuffers();
      }
      this._onTtsSourceEnded();
      this.logger.warn('[VoiceService] TTS chunk decode failed', { seq }, e);
    }
  }

  /**
   * Schedules decoded TTS buffers in strict arrival order.
   * Called after every successful decode. Drains the _ttsDecodedPending map
   * starting at _ttsScheduledSeq, stopping as soon as the next slot is missing
   * (i.e. that chunk is still decoding or failed).
   */
  private _drainTtsDecodedBuffers(): void {
    const ctx = this.ttsPlayContext;
    if (!ctx) return;
    while (this._ttsDecodedPending.has(this._ttsScheduledSeq)) {
      const audioBuf = this._ttsDecodedPending.get(this._ttsScheduledSeq)!;
      this._ttsDecodedPending.delete(this._ttsScheduledSeq);
      this._ttsScheduledSeq++;

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(this._ttsGain ?? ctx.destination);
      const t0 = Math.max(ctx.currentTime, this.ttsNextPlayTime);
      src.start(t0);
      this.ttsNextPlayTime = t0 + audioBuf.duration;
      // Track the expected end time in wall-clock time (ms) for safety timer calculation.
      const audioEndDelayMs = (this.ttsNextPlayTime - ctx.currentTime) * 1000;
      this._ttsExpectedEndTime = Date.now() + audioEndDelayMs;
      const isFirstChunk = this._activeTtsSourceNodes.length === 0;
      this._activeTtsSourceNodes.push(src);
      if (this._kWords.length > 0) {
        // karaoke: the words start with the first sound and last as long as the audio queued
        if (this._kAudioStart === null) {
          this._kAudioStart = t0;
        }
        this._kAudioEnd = this.ttsNextPlayTime;
      }
      if (isFirstChunk) {
        // First real audio about to play — stop the keyboard typing sound immediately.
        this._stopKeyboardSound();
        this._turnSpeaking = true;
        this._refreshVoicePhase();
        this.logger.info('[VoiceService] TTS playback started', { durationS: audioBuf.duration.toFixed(3), startsAtS: t0.toFixed(3) });
      }
      this.logger.log('[VoiceService] TTS chunk scheduled', { seq: this._ttsScheduledSeq - 1, durationS: audioBuf.duration.toFixed(3), startsAtS: t0.toFixed(3), activeTtsSources: this._activeTtsSources, expectedEndInMs: audioEndDelayMs.toFixed(0) });
      src.onended = () => this._onTtsSourceEnded(src);
    }
  }

  /** A passive analyser on the TTS gain node, for getOutputLevel(); playback never depends on it. */
  private _tapTtsLevel(ctx: AudioContext, gain: GainNode): void {
    try {
      if (typeof ctx.createAnalyser !== 'function') {
        return;
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      gain.connect(analyser);
      this._ttsAnalyser = analyser;
      this._ttsLevelData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch (e) {
      this._ttsAnalyser = undefined;
      this._ttsLevelData = undefined;
      this.logger.log('[VoiceService] TTS level analyser not available', e);
    }
  }

  private _onTtsSourceEnded(src?: AudioBufferSourceNode): void {
    this._activeTtsSources = Math.max(0, this._activeTtsSources - 1);
    if (src) {
      const idx = this._activeTtsSourceNodes.indexOf(src);
      if (idx !== -1) { this._activeTtsSourceNodes.splice(idx, 1); }
    }
    this.logger.log('[VoiceService] TTS source ended', { activeTtsSources: this._activeTtsSources, unblockPending: this._unblockAfterTts });
    if (this._activeTtsSources === 0) {
      this.logger.info('[VoiceService] TTS playback ended – all sources finished');
      console.log('[VoiceService] TTS audio finished playing');
    }
    if (this._unblockAfterTts && this._activeTtsSources === 0) {
      this._flushTtsUnblock(false);
    }
  }

  /**
   * Immediately stops all currently playing/scheduled TTS audio sources.
   * Called when a new `speaking` event arrives (new bot turn) to prevent overlap with
   * the previous turn's audio, and during `stopSession`.
   * Clears `onended` callbacks BEFORE stopping so that `_onTtsSourceEnded` is NOT
   * invoked for cancelled nodes (avoiding spurious `sendPlaybackComplete` calls).
   * Also increments `_ttsGeneration` so any in-flight `decodeAudioData` promises
   * can detect that their result is stale and discard the decoded buffer.
   */
  private _cancelAllTtsAudio(): void {
    this._ttsGeneration++;
    if (this._unblockSafetyTimer !== null) {
      clearTimeout(this._unblockSafetyTimer);
      this._unblockSafetyTimer = null;
    }
    for (const src of this._activeTtsSourceNodes) {
      src.onended = null;
      try { src.stop(); } catch { /* already ended — ignore */ }
    }
    this._activeTtsSourceNodes = [];
    this._activeTtsSources = 0;
    this._unblockAfterTts = false;
    this._ttsExpectedEndTime = 0;
    // Reset ordered-scheduling state so the next speaking turn starts fresh.
    this._ttsChunkSeq = 0;
    this._ttsScheduledSeq = 0;
    this._ttsDecodedPending.clear();
    this._stopTtsKaraoke(true);
    this.logger.log('[VoiceService] TTS cancelled – all audio sources stopped');
  }

  private _flushTtsUnblock(fromSafetyTimer = false): void {
    this._unblockAfterTts = false;
    this._activeTtsSources = 0;
    if (this._unblockSafetyTimer !== null) {
      clearTimeout(this._unblockSafetyTimer);
      this._unblockSafetyTimer = null;
    }
    if (fromSafetyTimer) {
      this.logger.warn('[VoiceService] TTS unblock: safety timer fired – forcing playback complete');
    } else {
      this.logger.log('[VoiceService] TTS unblock: all sources ended, sending playback complete');
    }
    this._stopTtsKaraoke(true);
    // Signal the proxy that TTS playback is complete. The proxy will transition
    // to LISTENING and send a 'listening' event back; the mic resumes and the UI
    // unblocks only then — so the user sees 'listening' exactly when the stream
    // is open, not before.
    // Start a fallback timer: if the proxy does not respond with 'listening' within
    // 3 seconds (network hiccup, server race, etc.) force-unblock so the user is
    // never left stuck. The timer is cancelled immediately if 'listening' arrives.
    this.voiceStreaming.sendPlaybackComplete();
    if (this._listeningFallbackTimer !== null) clearTimeout(this._listeningFallbackTimer);
    this._listeningFallbackTimer = setTimeout(() => {
      this._listeningFallbackTimer = null;
      this.logger.warn('[VoiceService] listening fallback timer fired – proxy did not respond, force-unblocking');
      this._isAcquisitionBlocked$.next(false);
      this.voiceStreaming.resumeRecording();
    }, 3000);
  }

  // ── Barge-in: duck, then confirm ──────────────────────────────────────────

  /** The flow's volume-drop settings for this session; anything missing or invalid keeps the default. */
  private _applyDuckSettings(duck: VoiceWsControlMessage['bargeInDuck']): void {
    const valid = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
    this._duckGain = valid(duck?.volume, 100) ? duck.volume / 100 : VoiceService.TTS_DUCK_GAIN;
    this._duckReleaseMs = valid(duck?.releaseMs) ? duck.releaseMs : VoiceService.DUCK_RELEASE_MS;
    this._duckMaxMs = valid(duck?.maxMs) ? duck.maxMs : VoiceService.DUCK_MAX_MS;
  }

  /** Load the local VAD on the session's microphone (barge-in flows only). */
  private async _initBargeInVad(): Promise<void> {
    if (this._bargeInVad || !this.stream) return;
    const vad = await this.vadService.createMicVad({
      getStream: async () => this.stream as MediaStream,
      // The microphone is shared with the proxy upload: pausing the VAD must not stop it.
      pauseStream: async () => undefined,
      resumeStream: async () => this.stream as MediaStream,
      onSpeechStart: () => this._onBargeInSpeechStart(),
      onSpeechEnd: () => this._onBargeInSpeechEnd(),
      onVADMisfire: () => this._restoreTtsVolume(),
      minSpeechMs: 250,
      redemptionMs: 600,
    });
    if (!this._bargeInEnabled) {
      // The session ended while the model was loading.
      await vad.destroy();
      return;
    }
    this._bargeInVad = vad;
    if (this._botSpeaking) void vad.start();
    this.logger.log('[VoiceService] barge-in local VAD ready');
  }

  private _onBargeInSpeechStart(): void {
    if (!this._bargeInEnabled || !this._botSpeaking) return;
    this._clearDuckReleaseTimer();
    if (this._ttsDucked) return;
    this._ttsDucked = true;
    this._applyTtsGain(this._duckGain);
    this._duckMaxTimer = setTimeout(() => this._restoreTtsVolume(), this._duckMaxMs);
    this.logger.log('[VoiceService] barge-in: user speaking over the bot – TTS ducked');
  }

  private _onBargeInSpeechEnd(): void {
    if (!this._ttsDucked) return;
    this._clearDuckReleaseTimer();
    // No barge_in yet: the proxy may still be transcribing. Give it a moment, then give up.
    this._duckReleaseTimer = setTimeout(() => this._restoreTtsVolume(), this._duckReleaseMs);
  }

  private _restoreTtsVolume(): void {
    this._clearDuckReleaseTimer();
    if (this._duckMaxTimer !== null) {
      clearTimeout(this._duckMaxTimer);
      this._duckMaxTimer = null;
    }
    if (!this._ttsDucked) return;
    this._ttsDucked = false;
    this._applyTtsGain(1);
    this.logger.log('[VoiceService] barge-in: not confirmed – TTS volume restored');
  }

  private _clearDuckReleaseTimer(): void {
    if (this._duckReleaseTimer !== null) {
      clearTimeout(this._duckReleaseTimer);
      this._duckReleaseTimer = null;
    }
  }

  /** The bot's turn is over (listening, thinking, barge_in, stop): stop watching for speech. */
  private _stopBargeInMonitoring(): void {
    this._botSpeaking = false;
    this._restoreTtsVolume();
    void this._bargeInVad?.pause();
  }

  private _applyTtsGain(value: number): void {
    const gain = this._ttsGain;
    const ctx = this.ttsPlayContext;
    if (!gain || !ctx) return;
    // A 30 ms time constant: fast enough to feel instant, smooth enough not to click.
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
  }

  // ── WSS TTS Karaoke helpers ───────────────────────────────────────────────

  private _startTtsKaraoke(text: string): void {
    this._stopTtsKaraoke(false);
    this._kText = text;
    const rawWords = text.trim().split(/\s+/).filter((w) => w.length > 0);
    if (rawWords.length === 0) return;
    this._kEstimate = Math.max(1, rawWords.length * VoiceService.KARAOKE_SECONDS_PER_WORD);
    this._kAudioStart = null;
    this._kAudioEnd = 0;
    this._kAudioDone = false;
    this._kWords = rawWords.map((w) => ({ text: w, start: 0, end: 0, state: 'future' as const }));
    this._layoutKaraoke(this._kEstimate);
    this._kLastActiveIndex = -2;
    this._rafKaraokeLoop();
  }

  /** The length of the answer: the audio queued once 'done' has come, never less than the estimate before. */
  private _karaokeDuration(): number {
    const queued = this._kAudioStart === null ? 0 : Math.max(0, this._kAudioEnd - this._kAudioStart);
    return this._kAudioDone && queued > 0 ? queued : Math.max(this._kEstimate, queued);
  }

  /** Spreads the words over the duration by their length (a long word takes longer to say). */
  private _layoutKaraoke(duration: number): void {
    this._kDuration = duration;
    const total = this._kWords.reduce((sum, w) => sum + w.text.length + 1, 0) || 1;
    let acc = 0;
    for (const w of this._kWords) {
      w.start = (acc / total) * duration;
      acc += w.text.length + 1;
      w.end = (acc / total) * duration;
    }
  }

  private _stopTtsKaraoke(markAllPast: boolean): void {
    if (this._kRafId !== undefined) {
      cancelAnimationFrame(this._kRafId);
      this._kRafId = undefined;
    }
    if (markAllPast && this._kWords.length > 0) {
      this._kWords.forEach((w) => { w.state = 'past'; });
      this._voiceTtsKaraokeSubject.next({
        text: this._kText,
        words: this._kWords.map(({ text, state }) => ({ text, state })),
        activeIndex: -1,
      });
      this._kWords = [];
      this._kText = '';
    }
  }

  private _rafKaraokeLoop(): void {
    this._kRafId = undefined;
    // before the first sound no word is said yet
    const started = this._kAudioStart !== null;
    const duration = this._karaokeDuration();
    if (duration !== this._kDuration) {
      this._layoutKaraoke(duration);
    }
    const elapsed = started ? (this.ttsPlayContext?.currentTime ?? 0) - (this._kAudioStart as number) : -1;
    let activeIndex = -1;

    this._kWords.forEach((w, i) => {
      if (elapsed >= w.end) {
        w.state = 'past';
      } else if (elapsed >= w.start && elapsed < w.end) {
        w.state = 'active';
        activeIndex = i;
      } else {
        w.state = 'future';
      }
    });

    if (activeIndex !== this._kLastActiveIndex) {
      this._kLastActiveIndex = activeIndex;
      this._voiceTtsKaraokeSubject.next({
        text: this._kText,
        words: this._kWords.map(({ text, state }) => ({ text, state })),
        activeIndex,
      });
    }

    // goes on until the audio has played to the end (more chunks may still come before 'done')
    if (this._kWords.length > 0 && (!started || !this._kAudioDone || elapsed < duration)) {
      this._kRafId = requestAnimationFrame(() => this._rafKaraokeLoop());
    }
  }

  // ─────────────────────────────────────────────────────────────────────────

  // ── Keyboard typing-indicator sound helpers ───────────────────────────────
  /**
   * Starts the keyboard sound on loop to mask silence while the bot is
   * generating its response. No-op if already playing.
   * Only called during WSS voice sessions (voice-proxy mode).
   */
  private _startKeyboardSound(): void {
    if (this._keyboardSoundEl) return; // already playing
    const file = this.globals.keyboardSoundFile ?? 'keyboard.mp3';
    const src = /^https?:\/\//i.test(file)
      ? file
      : `${this.globals.baseLocation}/assets/sounds/${file}`;
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = Math.min(1, Math.max(0, this.globals.keyboardSoundVolume));
    audio.play().catch((e) => this.logger.warn('[VoiceService] keyboard sound play failed', e));
    this._keyboardSoundEl = audio;
    this.logger.log('[VoiceService] keyboard sound started', { src, volume: audio.volume });
  }

  /** Stops and discards the keyboard typing sound. No-op if not playing. */
  private _stopKeyboardSound(): void {
    if (!this._keyboardSoundEl) return;
    this._keyboardSoundEl.pause();
    this._keyboardSoundEl.currentTime = 0;
    this._keyboardSoundEl = null;
    this.logger.log('[VoiceService] keyboard sound stopped');
  }
  // ─────────────────────────────────────────────────────────────────────────

  async stopSession(options?: { discardInProgressSegment?: boolean}): Promise<{ voiceIngressResultUrl: string | null }> {
    const discard = options?.discardInProgressSegment === true;
    this.logger.info('[VoiceService] stopSession', { discard, isWssVoiceActive: this._isWssVoiceActive$.getValue() });
    this._sessionOn = false;
    this._turnSpeaking = false;
    this._refreshVoicePhase();
    this._clearIdle();
    this._lastPartialTranscriptAt = 0;
    this.setMicMuted(false);

    this.wsControlSub?.unsubscribe();
    this.wsControlSub = undefined;
    this.ttsChunkSub?.unsubscribe();
    this.ttsChunkSub = undefined;
    this._bargeInEnabled = false;
    this._stopBargeInMonitoring();
    const bargeInVad = this._bargeInVad;
    this._bargeInVad = undefined;
    try {
      // MicVAD.destroy() throws if the VAD was never started (the bot never spoke).
      await bargeInVad?.destroy();
    } catch (e) {
      this.logger.warn('[VoiceService] barge-in local VAD destroy failed', e);
    }

    try {
      if (this.ttsPlayContext && this.ttsPlayContext.state !== 'closed') {
        await this.ttsPlayContext.close();
      }
    } catch {
      /* ignore */
    }
    this._cancelAllTtsAudio();
    this._releaseSoundUnlock();
    this._ttsAudioBlocked = false;
    this._ttsSkipTurn = false;
    this.ttsPlayContext = undefined;
    this._ttsGain = undefined;
    this._ttsAnalyser = undefined;
    this._ttsLevelData = undefined;
    this.ttsNextPlayTime = 0;
    this._stopKeyboardSound();

    let voiceIngressResultUrl: string | null = null;
    if (this.voiceIngressConfig) {
      try {
        const { resultUrl } = await this.voiceStreaming.stop({discard: true, awaitServerResultUrl: true});
        voiceIngressResultUrl = resultUrl ?? null;
      } catch (e) {
        this.logger.log('[VoiceService] stopSession voiceStreaming.stop', e);
      }
      this._isWssVoiceActive$.next(false);
      this.voiceIngressConfig = null;
    }

    if (this.mediaRecorder) {
      if (discard) {
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.ondataavailable = null;
      }
      if (this.mediaRecorder.state === 'recording') {
        this.mediaRecorder.stop();
      }
    }

    this.mediaRecorder = undefined;
    this.audioChunks = [];

    if (this.vad) {
      try {
        await this.vad.pause();
        await this.vad.destroy();
      } catch (e) {
        this.logger.log('[VoiceService] stopSession VAD cleanup', e);
      }
      this.vad = undefined;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = undefined;
    }

    // 🎧 cleanup audio context
    if (this.volumeRafId) {
      cancelAnimationFrame(this.volumeRafId);
      this.volumeRafId = undefined;
    }
    this.audioContext?.close();
    this.audioContext = undefined;
    this.analyser = undefined;
    this.dataArray = undefined;

    this.volumeSubject.next(0);

    this.onRecordingComplete = undefined;

    // 🎙️ release TTS gate subscription
    this.ttsGateSub?.unsubscribe();
    this.ttsGateSub = undefined;
    this.isTTSActive = false;

    // 🚫 clear acquisition gate
    clearTimeout(this.responseTimeoutId);
    this.responseTimeoutId = undefined;
    this.isWaitingForResponse = false;
    if (this._listeningFallbackTimer !== null) {
      clearTimeout(this._listeningFallbackTimer);
      this._listeningFallbackTimer = null;
    }
    this._isAcquisitionBlocked$.next(false);

    return { voiceIngressResultUrl };
  }

  /**
   * Scarta il segmento WebM in corso (nessun upload/STT) senza chiudere VAD, mic o sessione.
   * Lo stream resta in ascolto per il prossimo `onSpeechStart`.
   */
  discardCurrentRecordingSegment(): void {
    if (!this.vad) {
      return;
    }
    if (this.mediaRecorder) {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.ondataavailable = null;
      if (this.mediaRecorder.state === 'recording') {
        this.mediaRecorder.stop();
      }
    }
    this.mediaRecorder = undefined;
    this.audioChunks = [];
    this.logger.log('[VoiceService] discarded in-progress segment (legacy VAD)');
  }

  /**
   * 🔄 RESUME VAD AFTER RESPONSE
   * Called when isTTSPlaying$ goes false while isWaitingForResponse is true,
   * or by the safety timeout if no TTS response arrives within 30 s.
   */
  private resumeVadAfterResponse(): void {
    this.isWaitingForResponse = false;
    clearTimeout(this.responseTimeoutId);
    this.responseTimeoutId = undefined;
    this._isAcquisitionBlocked$.next(false);
    if (this.vad) {
      this.vad.start().catch((e) => this.logger.log('[VoiceService] VAD resume error', e));
    }
  }

  /**
   * ⏱️ SAFETY TIMEOUT
   * Forces VAD re-enable after 30 s in case no TTS response ever arrives.
   */
  private setResponseSafetyTimeout(): void {
    clearTimeout(this.responseTimeoutId);
    this.responseTimeoutId = setTimeout(() => {
      this.logger.log('[VoiceService] safety timeout: re-enabling VAD acquisition');
      this.resumeVadAfterResponse();
    }, 30_000);
  }

  /**
   * The browser keeps the audio contexts of a page nobody has touched yet suspended (autoplay policy).
   * Checked once at the start of the session, on the microphone's context: if it cannot run, the answers
   * are not played (see _ttsAudioBlocked) until the first touch or key, here or in the page of the widget.
   */
  private async _checkSoundAllowed(): Promise<void> {
    this._releaseSoundUnlock();
    this._ttsAudioBlocked = false;
    this._ttsSkipTurn = false;
    const ctx = this.audioContext;
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') {
      return;
    }
    await Promise.race([
      ctx.resume().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, VoiceService.AUDIO_CHECK_MS)),
    ]);
    if ((ctx.state as AudioContextState) === 'running') {
      return;
    }
    this._ttsAudioBlocked = true;
    this.logger.warn('[VoiceService] sound blocked by the browser until the first touch: the answers are not played, the session stays listening');
    this._armSoundUnlock();
  }

  /** First touch or key (in the widget or in its page): resumes the audio contexts, the next answers are played. */
  private _armSoundUnlock(): void {
    const events = ['pointerdown', 'keydown', 'touchend'];
    const docs: Document[] = [document];
    try {
      const parentDoc = window.parent && window.parent !== window ? window.parent.document : null;
      if (parentDoc) { docs.push(parentDoc); }
    } catch {
      /* page of another origin: only the widget listens */
    }
    const unlock = () => {
      const contexts = [this.audioContext, this.ttsPlayContext].filter((c): c is AudioContext => !!c && c.state === 'suspended');
      void Promise.all(contexts.map((c) => c.resume().catch(() => undefined))).then(() => {
        if (this.audioContext && this.audioContext.state !== 'running') {
          return;
        }
        this._ttsAudioBlocked = false;
        this._releaseSoundUnlock();
        this.logger.info('[VoiceService] sound unlocked by a touch: the next answers are played');
      });
    };
    docs.forEach((d) => events.forEach((e) => d.addEventListener(e, unlock, true)));
    this._audioUnlockCleanup = () => docs.forEach((d) => events.forEach((e) => d.removeEventListener(e, unlock, true)));
  }

  private _releaseSoundUnlock(): void {
    this._audioUnlockCleanup?.();
    this._audioUnlockCleanup = undefined;
  }

  /**
   * 🎧 AUDIO ANALYSER INIT
   */
  private initAudioAnalyser(stream: MediaStream): void {
    if (!stream?.getAudioTracks?.()?.length) {
      this.logger.log('[VoiceService] initAudioAnalyser: no audio track on stream, skipping analyser');
      return;
    }

    this.audioContext = new AudioContext();

    const source = this.audioContext.createMediaStreamSource(stream);

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;

    const bins = this.analyser.frequencyBinCount;
    this.dataArray = new Uint8Array(new ArrayBuffer(bins));

    source.connect(this.analyser);
  }

  /**
   * 🔁 VOLUME LOOP
   */
  private startVolumeLoop(): void {
    const tick = () => {
      if (!this.analyser || !this.dataArray) {
        return; // Stop the loop if analyser is cleaned up
      }

      this.analyser.getByteFrequencyData(
        this.dataArray as Parameters<AnalyserNode['getByteFrequencyData']>[0],
      );

      let sum = 0;
      for (let i = 0; i < this.dataArray.length; i++) {
        sum += this.dataArray[i];
      }

      const volume = sum / this.dataArray.length;

      this.volumeSubject.next(volume);

      this.volumeRafId = requestAnimationFrame(tick);
    };

    this.volumeRafId = requestAnimationFrame(tick);
  }

  /**
   * 🎙️ RECORD SEGMENT START
   */
  private startMediaRecorderSegment(): void {
    if (this.mediaRecorder?.state === 'recording') return;
    if (!this.stream) return;

    this.audioChunks = [];

    this.mediaRecorder = new MediaRecorder(this.stream, {
      mimeType: VOICE_RECORDING_MIME,
    });

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    this.mediaRecorder.start();
  }

  /**
   * 🛑 RECORD SEGMENT STOP
   */
  private stopMediaRecorderSegment(): void {
    if (!this.mediaRecorder) return;

    this.mediaRecorder.stop();

    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.audioChunks, {
        type: VOICE_RECORDING_MIME,
      });

      void this.finalizeSegment(blob, VOICE_RECORDING_MIME);
    };
  }

  /**
   * 🧠 FINALIZE SEGMENT (STT optional)
   */
  private async finalizeSegment(blob: Blob, mimeType: string): Promise<void> {
    const base: VoiceSegmentPayload = { blob, mimeType };

    const runStt =
      this.enableTranscription &&
      !!this.speechToText &&
      blob.size > 0;

    if (!runStt) {
      this.emitSegmentPayload(base);
      return;
    }

    try {
      const { text } = await this.speechToText.transcribe({
        audio: blob,
        mimeType,
      });

      this.emitSegmentPayload({ ...base, transcript: text });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.log('[VoiceService] transcription failed', msg);

      this.emitSegmentPayload({
        ...base,
        transcriptionError: msg,
      });
    }
  }

  /**
   * 📡 EMIT RESULT
   */
  private emitSegmentPayload(payload: VoiceSegmentPayload): void {
    if (this.isTTSActive) {
      this.logger.log('[VoiceService] segment suppressed — TTS is playing');
      return;
    }

    this.logger.log('[VoiceService] segment ready', payload.transcript ?? payload.transcriptionError ?? payload.blob.size);

    this.audioSegmentSubject.next(payload);

    this.onRecordingComplete?.(payload);
  }

}
