import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit,
  Optional, Output, ViewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { VoiceTtsKaraokeFrame, VoiceTtsKaraokeWord } from 'src/app/providers/voice/voice-streaming.types';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { translatedLabel } from 'src/app/utils/utils';
import { voiceIdleText, voiceLabel, voiceStatusText } from 'src/app/utils/voice-labels';
import { VoiceOrbComponent, VoiceOrbState } from '../voice-orb/voice-orb.component';

/** What the dot of the state shows: grey while connecting or muted, animated in the other phases */
export type VoiceDotPhase = 'connecting' | 'muted' | 'listening' | 'thinking' | 'speaking' | 'off';

/** The box of the last line: four lines of 22px */
const LINE_HEIGHT = 22;
const VISIBLE_LINES = 4;

/**
 * v2 immersive voice mode (specs 3.6, voiceLayout 'immersive'): the conversation gives way to the sphere,
 * in the middle of the free room and as large as it allows; at the bottom the state and only the last line
 * said (room kept for four lines, the last ones when longer, so the sphere never moves; the agent's answer
 * starts from its first lines and moves up one line at a time with the voice), then the
 * microphone (red when muted) and "Termina", which brings back the chat and its composer.
 * The session stays in the composer (conversation-footer): this screen only shows it and asks to end it.
 */
@Component({
  selector: 'chat-voice-immersive',
  templateUrl: './voice-immersive.component.html',
  styleUrls: ['./voice-immersive.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class VoiceImmersiveComponent implements OnInit, AfterViewInit, OnDestroy {

  /** True until the session is on (microphone and proxy) */
  @Input() connecting = false;
  @Input() translationMap: Map<string, string>;
  /** "Termina": the session has to end, back to the chat with its history */
  @Output() onEnd = new EventEmitter<void>();

  @ViewChild(VoiceOrbComponent) private orb: VoiceOrbComponent;
  @ViewChild('endButton') private endButton: ElementRef<HTMLButtonElement>;
  @ViewChild('lineBox') private lineBox: ElementRef<HTMLElement>;
  @ViewChild('lineText') private lineText: ElementRef<HTMLElement>;

  phase: VoicePhase = 'off';
  muted = false;
  /** voiceIdleTimeout: the last seconds before the session ends for lack of messages (null otherwise) */
  idleSecondsLeft: number | null = null;
  /** Only the last line: the user's words while listening, the agent's while it speaks */
  lastLine = '';
  /** The last line is longer than its four lines: the first ones fade at the top */
  lineOverflow = false;
  /**
   * The agent's answer while it is spoken (karaoke of the voice service), word by word: the text then starts
   * at the top of the box and moves up one line at a time, so the word being said is on the last line shown.
   * Null for the user's words and with no karaoke: the text sits at the bottom, the last four lines shown.
   */
  karaokeWords: VoiceTtsKaraokeWord[] | null = null;
  /** How far the answer has moved up (whole lines of 22px) */
  scrollOffset = 0;
  private overflowFrame: number | null = null;
  private leaving = false;
  private subscriptions: Subscription[] = [];

  constructor(@Optional() private readonly voiceService: VoiceService | null) {}

  ngOnInit(): void {
    const service = this.voiceService;
    if (!service) {
      return;
    }
    this.phase = service.voicePhase ?? 'off';
    this.muted = service.isMicMuted === true;
    this.subscriptions.push(
      service.voicePhase$?.subscribe((phase) => { this.phase = phase; }),
      service.micMuted$?.subscribe((muted) => { this.muted = muted; }),
      service.idleSecondsLeft$?.subscribe((seconds) => { this.idleSecondsLeft = seconds; }),
      service.voiceTranscript$?.subscribe(({ text }) => {
        if (text) {
          this.setLastLine(text);
        }
      }),
      service.voiceTtsText$?.subscribe((text) => {
        if (text) {
          this.setLastLine(text);
        }
      }),
      service.voiceTtsKaraoke$?.subscribe((frame) => this.onKaraokeFrame(frame)),
    );
  }

  ngAfterViewInit(): void {
    // the voice button that opened this screen is now under it: the focus moves to "Termina"
    setTimeout(() => this.endButton?.nativeElement?.focus(), 0);
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((s) => s?.unsubscribe());
    this.subscriptions = [];
    if (this.overflowFrame !== null) {
      cancelAnimationFrame(this.overflowFrame);
      this.overflowFrame = null;
    }
  }

  /** A new last line, at the bottom of its box until the karaoke of the agent's voice takes it */
  private setLastLine(text: string): void {
    this.lastLine = text;
    this.karaokeWords = null;
    this.scrollOffset = 0;
    this.scheduleLineLayout();
  }

  /** Only the karaoke of the line shown: the words said and to say, then where the text has to be */
  private onKaraokeFrame(frame: VoiceTtsKaraokeFrame): void {
    if (!frame?.text || frame.text !== this.lastLine || !frame.words?.length) {
      return;
    }
    this.karaokeWords = frame.words.map(({ text, state }) => ({ text, state }));
    this.scheduleLineLayout();
  }

  /** Once the text is drawn: its overflow at the bottom, or how far the answer moves up */
  private scheduleLineLayout(): void {
    if (this.overflowFrame !== null || typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.overflowFrame = requestAnimationFrame(() => {
      this.overflowFrame = null;
      if (this.karaokeWords) {
        this.updateReadingScroll();
      } else {
        this.updateLineOverflow();
      }
    });
  }

  /** The text sits at the bottom of its box and overflows at the top (not scrollable): compare the heights */
  updateLineOverflow(): void {
    const box = this.lineBox?.nativeElement;
    const text = this.lineText?.nativeElement;
    this.lineOverflow = !!box && !!text && text.offsetHeight > box.clientHeight + 1;
  }

  /**
   * The answer starts at the top of the box: the line of the last word said (the first word before the sound)
   * stays the last one shown, so the text moves up by the lines past the fourth. It never moves back down
   * during an answer: the words are only said, never unsaid.
   */
  updateReadingScroll(): void {
    const words = this.karaokeWords;
    const text = this.lineText?.nativeElement;
    if (!words || !text) {
      return;
    }
    let index = 0;
    words.forEach((w, i) => {
      if (w.state !== 'future') {
        index = i;
      }
    });
    const span = text.querySelectorAll<HTMLElement>('.td-voice-immersive__word')[index];
    if (!span) {
      return;
    }
    const line = Math.floor((span.offsetTop + 1) / LINE_HEIGHT);
    this.scrollOffset = Math.max(this.scrollOffset, Math.max(0, line - (VISIBLE_LINES - 1)) * LINE_HEIGHT);
    this.lineOverflow = this.scrollOffset > 0;
  }

  get dotPhase(): VoiceDotPhase {
    if (this.connecting) {
      return 'connecting';
    }
    if (this.phase === 'listening' && this.muted) {
      return 'muted';
    }
    return this.phase;
  }

  get orbState(): VoiceOrbState {
    if (this.connecting || this.phase === 'off') {
      return 'idle';
    }
    if (this.phase === 'listening' && this.muted) {
      return 'idle';
    }
    return this.phase;
  }

  get statusLabel(): string {
    return voiceStatusText(this.translationMap, {
      connecting: this.connecting, phase: this.phase, muted: this.muted, idleSecondsLeft: this.idleSecondsLeft,
    });
  }

  /** voiceIdleTimeout: what a screen reader hears once when the countdown starts (the seconds are not read out) */
  get idleNotice(): string {
    return voiceIdleText(this.translationMap, VoiceService.IDLE_WARNING_SECONDS);
  }

  get labelConversation(): string {
    return translatedLabel(this.translationMap, 'VOICE_CONVERSATION', 'Voice conversation');
  }

  get labelEnd(): string {
    return voiceLabel(this.translationMap, 'VOICE_END', 'End');
  }

  get labelMute(): string {
    return this.muted
      ? translatedLabel(this.translationMap, 'VOICE_UNMUTE', 'Unmute microphone')
      : translatedLabel(this.translationMap, 'VOICE_MUTE', 'Mute microphone');
  }

  toggleMute(): void {
    if (this.connecting) {
      return;
    }
    this.voiceService?.setMicMuted?.(!this.muted);
  }

  async end(): Promise<void> {
    if (await this.leave()) {
      this.onEnd.emit();
    }
  }

  /** The dots collapse to the centre (300 ms) before the screen goes; only once. */
  private async leave(): Promise<boolean> {
    if (this.leaving) {
      return false;
    }
    this.leaving = true;
    try {
      await this.orb?.collapse();
    } catch {
      /* the closing is only a picture: never block the end of the session */
    }
    return true;
  }
}
