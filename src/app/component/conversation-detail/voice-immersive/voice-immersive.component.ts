import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit,
  Optional, Output, ViewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { translatedLabel } from 'src/app/utils/utils';
import { voiceLabel, voiceStatusText } from 'src/app/utils/voice-labels';
import { VoiceOrbComponent, VoiceOrbState } from '../voice-orb/voice-orb.component';

/**
 * v2 immersive voice mode (specs 3.6, voiceLayout 'immersive'): the conversation gives way to the sphere,
 * with the state and only the last line said under it (room kept for five lines, so the sphere never moves);
 * at the bottom "Oppure scrivi un messaggio", the microphone and "Termina".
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
  @Input() poweredBy: string;
  /** "Termina": the session has to end, back to the chat with its history */
  @Output() onEnd = new EventEmitter<void>();
  /** "Oppure scrivi un messaggio": end the session and go to the composer */
  @Output() onWrite = new EventEmitter<void>();
  @Output() onPoweredByClick = new EventEmitter<Event>();

  @ViewChild(VoiceOrbComponent) private orb: VoiceOrbComponent;
  @ViewChild('endButton') private endButton: ElementRef<HTMLButtonElement>;

  phase: VoicePhase = 'off';
  muted = false;
  /** Only the last line: the user's words while listening, the agent's while it speaks */
  lastLine = '';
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
          this.lastLine = text;
        }
      }),
      service.voiceTtsText$?.subscribe((text) => {
        if (text) {
          this.lastLine = text;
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

  get labelWrite(): string {
    return translatedLabel(this.translationMap, 'VOICE_WRITE_INSTEAD', 'Or write a message');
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

  async write(): Promise<void> {
    if (await this.leave()) {
      this.onWrite.emit();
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
