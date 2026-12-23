import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit,
  Optional, Output, ViewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { translatedLabel } from 'src/app/utils/utils';
import { voiceLabel, voiceStatusText } from 'src/app/utils/voice-labels';
import { VoiceOrbComponent, VoiceOrbState } from '../voice-orb/voice-orb.component';

/** What the dot of the state shows: grey while connecting or muted, animated in the other phases */
export type VoiceDotPhase = 'connecting' | 'muted' | 'listening' | 'thinking' | 'speaking' | 'off';

/**
 * v2 immersive voice mode (specs 3.6, voiceLayout 'immersive'): the conversation gives way to the sphere,
 * in the middle of the free room and as large as it allows; at the bottom the state and only the last line
 * said (room kept for four lines, the last ones when longer, so the sphere never moves), then the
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
  /** Only the last line: the user's words while listening, the agent's while it speaks */
  lastLine = '';
  /** The last line is longer than its four lines: the first ones fade at the top */
  lineOverflow = false;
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

  /** A new last line; once it is drawn, whether it needs more than its four lines */
  private setLastLine(text: string): void {
    this.lastLine = text;
    if (this.overflowFrame !== null || typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.overflowFrame = requestAnimationFrame(() => {
      this.overflowFrame = null;
      this.updateLineOverflow();
    });
  }

  /** The text sits at the bottom of its box and overflows at the top (not scrollable): compare the heights */
  updateLineOverflow(): void {
    const box = this.lineBox?.nativeElement;
    const text = this.lineText?.nativeElement;
    this.lineOverflow = !!box && !!text && text.offsetHeight > box.clientHeight + 1;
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
    return voiceStatusText(this.translationMap, { connecting: this.connecting, phase: this.phase, muted: this.muted });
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
