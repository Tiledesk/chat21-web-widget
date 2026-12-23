import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { makeParticles, VoiceOrbComponent } from './voice-orb.component';

describe('VoiceOrbComponent (v2 immersive voice mode)', () => {
  let fixture: ComponentFixture<VoiceOrbComponent>;
  let component: VoiceOrbComponent;

  const reducedMotion = (on: boolean) => {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: on } as MediaQueryList) : real(q));
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [VoiceOrbComponent],
      providers: [{ provide: VoiceService, useValue: { getInputLevel: () => 0.5, getOutputLevel: () => 0.5 } }],
    }).compileComponents();
    fixture = TestBed.createComponent(VoiceOrbComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('170 dots on a disc, the same cloud every time', () => {
    const a = makeParticles(170);
    const b = makeParticles(170);
    expect(a.length).toBe(170);
    expect(a).toEqual(b);
    expect(a.every((p) => p.r0 >= 0 && p.r0 <= 1 && p.size > 0)).toBe(true);
  });

  it('one canvas hidden from screen readers, animated in its own frames', () => {
    reducedMotion(false);
    fixture.detectChanges();
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas).toBeTruthy();
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(canvas.width).toBeGreaterThan(0);
    expect(component.isAnimating).toBe(true);
  });

  it('draws in every state without errors', (done) => {
    reducedMotion(false);
    fixture.detectChanges();
    const states = ['listening', 'thinking', 'speaking', 'idle'] as const;
    let i = 0;
    const next = () => {
      if (i === states.length) {
        expect(component.isAnimating).toBe(true);
        done();
        return;
      }
      fixture.componentRef.setInput('state', states[i++]);
      fixture.detectChanges();
      setTimeout(next, 60);
    };
    next();
  });

  it('reduced motion: drawn still, no animation frames, collapse resolves at once', async () => {
    reducedMotion(true);
    fixture.detectChanges();
    expect(component.isAnimating).toBe(false);
    fixture.componentRef.setInput('state', 'speaking');
    fixture.detectChanges();
    expect(component.isAnimating).toBe(false);
    await expectAsync(component.collapse()).toBeResolved();
  });

  it('collapse resolves after the closing (300 ms)', async () => {
    reducedMotion(false);
    fixture.detectChanges();
    const start = performance.now();
    await component.collapse();
    expect(performance.now() - start).toBeGreaterThanOrEqual(250);
  });

  it('follows the size of its host: a larger room, a larger canvas', async () => {
    reducedMotion(true);
    const host = fixture.nativeElement as HTMLElement;
    host.style.width = '200px';
    host.style.height = '200px';
    fixture.detectChanges();
    const canvas = host.querySelector('canvas') as HTMLCanvasElement;
    const dpr = window.devicePixelRatio || 1;
    expect(canvas.width).toBe(Math.round(200 * dpr));
    host.style.width = '360px';
    host.style.height = '360px';
    await new Promise((r) => setTimeout(r, 80));
    expect(canvas.width).toBe(Math.round(360 * dpr));
    expect(canvas.height).toBe(Math.round(360 * dpr));
  });

  it('without ResizeObserver keeps the size read at the start', () => {
    reducedMotion(true);
    const saved = (window as any).ResizeObserver;
    (window as any).ResizeObserver = undefined;
    try {
      expect(() => fixture.detectChanges()).not.toThrow();
      const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
      expect(canvas.width).toBeGreaterThan(0);
    } finally {
      (window as any).ResizeObserver = saved;
    }
  });

  it('stops its frames when destroyed', () => {
    reducedMotion(false);
    fixture.detectChanges();
    fixture.destroy();
    expect(component.isAnimating).toBe(false);
  });
});
