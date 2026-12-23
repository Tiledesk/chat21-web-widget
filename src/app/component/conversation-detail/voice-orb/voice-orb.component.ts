import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy,
  Optional, SimpleChanges, ViewChild,
} from '@angular/core';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { prefersReducedMotion } from '../voice-wave/voice-wave.component';

/** The four states of the sphere (specs 4.1). */
export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Particle {
  /** distance from the centre, 0 to 1 */
  r0: number;
  angle: number;
  /** radius of the dot, css px */
  size: number;
  seed: number;
}

const STATES: VoiceOrbState[] = ['idle', 'listening', 'thinking', 'speaking'];
const IDLE = 0;
const LISTENING = 1;
const THINKING = 2;
const SPEAKING = 3;

/** Transitions of specs 4.2, in ms; any other pair takes 240 ms. */
const TRANSITION_MS: { [pair: string]: number } = {
  'idle>listening': 240,
  'listening>thinking': 320,
  'thinking>speaking': 200,
  'speaking>listening': 240,
};
const DEFAULT_TRANSITION_MS = 240;
/** Opening: the dots leave the centre in 400 ms, the outer ones 120 ms after the inner ones. */
const OPEN_MS = 400;
const OPEN_STAGGER_MS = 120;
/** Closing: the dots collapse to the centre and fade in 300 ms. */
const CLOSE_MS = 300;
const FALLBACK_COLOR = '#0056BA';

/**
 * v2 immersive voice mode (specs 3.6, 4.1, 4.2): a cloud of 170 dots on one canvas, in the accent color.
 * - idle: slow breath of the whole cloud (4.5 s, 1.00 to 1.03), dots still, accent at 30%;
 * - listening: the dots move outwards with the microphone level, from the edge (0.90 to 1.18), 45%;
 * - thinking: slow rotation (2.8 s a turn), no breath, 55%;
 * - speaking: waves from the centre to the edge every 0.9 s with the level of the voice played
 *   (0.95 to 1.22), full accent in the centre and 30% at the edge.
 * Every change is interpolated (no jumps); the levels come from VoiceService, read in an animation frame
 * outside Angular. With reduced motion the sphere is drawn still and redrawn only when the state changes.
 */
@Component({
  selector: 'chat-voice-orb',
  template: '<canvas #canvas class="td-voice-orb__canvas" aria-hidden="true"></canvas>',
  styleUrls: ['./voice-orb.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class VoiceOrbComponent implements AfterViewInit, OnChanges, OnDestroy {

  static readonly PARTICLE_COUNT = 170;

  @Input() state: VoiceOrbState = 'idle';

  @ViewChild('canvas') private canvasRef: ElementRef<HTMLCanvasElement>;

  readonly particles: Particle[] = makeParticles(VoiceOrbComponent.PARTICLE_COUNT);

  private ctx: CanvasRenderingContext2D | null = null;
  private size = 200;
  /** the dots grow with the sphere (square root of its size against the 200px of the specs) */
  private dotScale = 1;
  private resizeObserver?: ResizeObserver;
  private color = FALLBACK_COLOR;
  private reducedMotion = false;
  private rafId: number | null = null;
  private lastFrame = 0;

  /** weight of each state, blended during a transition */
  private weights = [1, 0, 0, 0];
  private fromWeights = [1, 0, 0, 0];
  private targetIndex = IDLE;
  private transitionStart = 0;
  private transitionMs = DEFAULT_TRANSITION_MS;

  private rotation = 0;
  private levelIn = 0;
  private levelOut = 0;
  private openStart = 0;
  private closeStart: number | null = null;
  private closeDone: (() => void) | null = null;

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly zone: NgZone,
    @Optional() private readonly voiceService: VoiceService | null,
  ) {}

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    this.ctx = canvas?.getContext?.('2d') ?? null;
    this.applySize();
    this.observeSize();
    this.readColor();
    this.reducedMotion = prefersReducedMotion();
    this.targetIndex = indexOf(this.state);
    this.weights = oneHot(this.targetIndex);
    this.fromWeights = this.weights.slice();
    this.openStart = now();
    if (this.reducedMotion) {
      this.drawStill();
    } else {
      this.start();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['state'] || !this.ctx) {
      return;
    }
    const next = indexOf(this.state);
    if (next === this.targetIndex) {
      return;
    }
    const pair = `${STATES[this.targetIndex]}>${STATES[next]}`;
    this.fromWeights = this.weights.slice();
    this.targetIndex = next;
    this.transitionStart = now();
    this.transitionMs = TRANSITION_MS[pair] ?? DEFAULT_TRANSITION_MS;
    this.readColor();
    if (this.reducedMotion) {
      this.weights = oneHot(next);
      this.drawStill();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.stop();
    this.closeDone?.();
    this.closeDone = null;
  }

  /** True when the animation loop is running (for tests). */
  get isAnimating(): boolean {
    return this.rafId !== null;
  }

  /** Plays the closing (dots collapse to the centre in 300 ms); resolves at once with reduced motion. */
  collapse(): Promise<void> {
    if (this.reducedMotion || this.rafId === null) {
      return Promise.resolve();
    }
    if (this.closeStart === null) {
      this.closeStart = now();
    }
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };
      this.closeDone = finish;
      // the frames can be throttled (hidden tab): never wait longer than the closing itself
      setTimeout(finish, CLOSE_MS + 60);
    });
  }

  /**
   * The canvas follows the size of the host (the immersive screen makes it as large as the room allows):
   * true when the size has changed. A new size clears the canvas: the next frame draws it again.
   */
  private applySize(): boolean {
    const canvas = this.canvasRef?.nativeElement;
    const next = Math.round(this.host.nativeElement.clientWidth || this.size || 200);
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const px = Math.round(next * dpr);
    if (!canvas || next <= 0 || (next === this.size && canvas.width === px)) {
      return false;
    }
    this.size = next;
    this.dotScale = Math.max(0.7, Math.min(1.8, Math.sqrt(next / 200)));
    canvas.width = px;
    canvas.height = px;
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  /** Without ResizeObserver the size read at the start stays (as before). */
  private observeSize(): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.applySize() && this.reducedMotion) {
          this.drawStill();
        }
      });
      this.resizeObserver.observe(this.host.nativeElement);
    });
  }

  private start(): void {
    if (this.rafId !== null || typeof requestAnimationFrame !== 'function' || !this.ctx) {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.lastFrame = now();
      const tick = () => {
        const t = now();
        const dt = Math.min(64, t - this.lastFrame);
        this.lastFrame = t;
        this.frame(t, dt);
        if (this.closeStart !== null && t - this.closeStart >= CLOSE_MS) {
          this.closeDone?.();
          this.closeDone = null;
        }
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

  private readColor(): void {
    try {
      const value = getComputedStyle(this.host.nativeElement).getPropertyValue('--td-accent').trim();
      this.color = value || FALLBACK_COLOR;
    } catch {
      this.color = FALLBACK_COLOR;
    }
  }

  /** One frame of the animation: blend the states, follow the levels, draw. */
  private frame(t: number, dt: number): void {
    // state weights
    const p = this.transitionMs > 0 ? clamp((t - this.transitionStart) / this.transitionMs) : 1;
    const k = easeInOut(p);
    const target = oneHot(this.targetIndex);
    this.weights = this.fromWeights.map((from, i) => from + (target[i] - from) * k);

    // levels: fast attack, slower release
    const inRaw = this.voiceService?.getInputLevel?.() ?? 0;
    const outRead = this.voiceService?.getOutputLevel?.();
    // without a reading of the voice played (legacy sessions) a gentle pulse stands in for it
    const outRaw = outRead === null || outRead === undefined ? 0.35 + 0.15 * Math.sin(t / 143) : outRead;
    this.levelIn = follow(this.levelIn, Math.min(1, inRaw * 1.4), dt);
    this.levelOut = follow(this.levelOut, Math.min(1, outRaw * 1.2), dt);

    // rotation slows to zero with the weight of "thinking" (a turn every 2.8 s)
    this.rotation = (this.rotation + (dt / 2800) * Math.PI * 2 * this.weights[THINKING]) % (Math.PI * 2);

    this.draw(t, false);
  }

  private drawStill(): void {
    this.draw(now(), true);
  }

  private draw(t: number, still: boolean): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const w = this.weights;
    const size = this.size;
    const cx = size / 2;
    const radius = size * 0.4;
    const sec = t / 1000;

    const scale = still ? 1 : (
      w[IDLE] * (1.015 + 0.015 * Math.sin((sec / 4.5) * Math.PI * 2)) +
      w[LISTENING] * (0.9 + 0.28 * this.levelIn) +
      w[THINKING] * 1 +
      w[SPEAKING] * (0.95 + 0.27 * this.levelOut)
    );
    const closing = this.closeStart === null || still ? 0 : clamp((t - this.closeStart) / CLOSE_MS);
    const closeFactor = 1 - easeIn(closing);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = this.color;
    for (const particle of this.particles) {
      // opening: from the centre, the outer dots later
      let open = 1;
      if (!still) {
        const delay = particle.r0 * OPEN_STAGGER_MS;
        open = easeOut(clamp((t - this.openStart - delay) / (OPEN_MS - OPEN_STAGGER_MS)));
      }
      let displacement = 0;
      if (!still) {
        // listening: outwards from the edge with the microphone
        const jitter = 0.6 + 0.4 * Math.sin(sec * 7 + particle.seed * 6.283);
        displacement += w[LISTENING] * this.levelIn * (0.04 + 0.16 * particle.r0 * particle.r0) * jitter;
        // speaking: a wave from the centre to the edge every 0.9 s
        const phase = ((sec / 0.9 - particle.r0 * 0.55) % 1 + 1) % 1;
        const wave = Math.pow(Math.max(0, Math.cos(phase * Math.PI * 2)), 4);
        displacement += w[SPEAKING] * this.levelOut * 0.14 * wave;
      }
      const r = particle.r0 * (1 + displacement) * scale * open * closeFactor * radius;
      const angle = particle.angle + this.rotation;
      const x = cx + Math.cos(angle) * r;
      const y = cx + Math.sin(angle) * r;

      const alphaSpeaking = 1 - 0.7 * particle.r0;
      let alpha = w[IDLE] * 0.3 + w[LISTENING] * 0.45 + w[THINKING] * 0.55 + w[SPEAKING] * alphaSpeaking;
      // a little depth: the inner dots a bit stronger
      alpha = Math.min(1, alpha * (0.8 + 0.4 * (1 - particle.r0)));
      alpha *= Math.min(1, open * 1.5) * closeFactor;
      if (alpha <= 0.01) {
        continue;
      }
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, particle.size * (0.9 + 0.2 * (1 - particle.r0)) * this.dotScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function indexOf(state: VoiceOrbState): number {
  const i = STATES.indexOf(state);
  return i < 0 ? IDLE : i;
}

function oneHot(index: number): number[] {
  return STATES.map((_, i) => (i === index ? 1 : 0));
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOut(v: number): number {
  return 1 - Math.pow(1 - v, 3);
}

function easeIn(v: number): number {
  return v * v * v;
}

function easeInOut(v: number): number {
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
}

/** Moves towards the target: about 60 ms going up, 160 ms coming down. */
function follow(current: number, target: number, dt: number): number {
  const tau = target > current ? 60 : 160;
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

/** Evenly spread dots on a disc (Vogel's spiral) with a small fixed jitter: the same cloud every time. */
export function makeParticles(count: number): Particle[] {
  let seed = 7;
  const random = () => {
    // mulberry32
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const golden = Math.PI * (3 - Math.sqrt(5));
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const r0 = clamp(Math.sqrt((i + 0.5) / count) + (random() - 0.5) * 0.06);
    particles.push({
      r0,
      angle: i * golden + (random() - 0.5) * 0.3,
      size: 1 + random() * 1 + (1 - r0) * 0.6,
      seed: random(),
    });
  }
  return particles;
}
