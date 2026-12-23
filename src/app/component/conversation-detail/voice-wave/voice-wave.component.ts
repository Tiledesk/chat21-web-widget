import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy,
  Optional, QueryList, SimpleChanges, ViewChildren,
} from '@angular/core';
import { VoiceService } from 'src/app/providers/voice/voice.service';

/** Height of a bar at rest, as a share of the full height. */
const REST = 0.18;

/**
 * v2 compact voice mode (specs 3.6): the monochrome wave in the composer.
 * While {@link active} the bars follow the real level of the microphone (VoiceService.getInputLevel),
 * read in its own animation frame outside Angular; otherwise they rest flat.
 * With reduced motion the bars never move: a still shape while active.
 */
@Component({
  selector: 'chat-voice-wave',
  templateUrl: './voice-wave.component.html',
  styleUrls: ['./voice-wave.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class VoiceWaveComponent implements AfterViewInit, OnChanges, OnDestroy {

  static readonly BAR_COUNT = 15;

  /** True while the user's turn is on and the microphone is not muted. */
  @Input() active = false;

  @ViewChildren('bar') private barEls: QueryList<ElementRef<HTMLElement>>;

  readonly bars = Array.from({ length: VoiceWaveComponent.BAR_COUNT }, (_, i) => i);
  /** Taller in the middle, lower at the ends. */
  readonly envelope = this.bars.map((i) => 0.45 + 0.55 * Math.sin(Math.PI * (i + 0.5) / VoiceWaveComponent.BAR_COUNT));

  private scales = this.bars.map(() => REST);
  private rafId: number | null = null;
  private viewReady = false;

  constructor(
    private readonly zone: NgZone,
    @Optional() private readonly voiceService: VoiceService | null,
  ) {}

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.update();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['active'] && this.viewReady) {
      this.update();
    }
  }

  ngOnDestroy(): void {
    this.stop();
  }

  /** True when the loop is running (for tests). */
  get isAnimating(): boolean {
    return this.rafId !== null;
  }

  private update(): void {
    if (!this.active) {
      this.stop();
      this.apply(this.bars.map(() => REST));
      return;
    }
    if (prefersReducedMotion()) {
      this.stop();
      this.apply(this.envelope.map((e) => REST + 0.3 * e));
      return;
    }
    this.start();
  }

  private start(): void {
    if (this.rafId !== null || typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      const tick = (now: number) => {
        const level = this.voiceService?.getInputLevel?.() ?? 0;
        const t = now / 1000;
        const next = this.scales.map((scale, i) => {
          const ripple = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 9 + i * 1.7));
          const target = REST + (1 - REST) * Math.min(1, level * 1.6) * this.envelope[i] * ripple;
          return scale + (target - scale) * 0.3;
        });
        this.apply(next);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  private stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private apply(scales: number[]): void {
    this.scales = scales;
    this.barEls?.forEach((el, i) => {
      el.nativeElement.style.transform = `scaleY(${scales[i].toFixed(3)})`;
    });
  }
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch {
    return false;
  }
}
