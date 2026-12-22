import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { VoiceWaveComponent } from './voice-wave.component';

describe('VoiceWaveComponent (v2 compact voice mode)', () => {
  let fixture: ComponentFixture<VoiceWaveComponent>;
  let component: VoiceWaveComponent;
  let level = 0;

  const reducedMotion = (on: boolean) => {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: on } as MediaQueryList) : real(q));
  };

  beforeEach(async () => {
    level = 0;
    await TestBed.configureTestingModule({
      declarations: [VoiceWaveComponent],
      providers: [{ provide: VoiceService, useValue: { getInputLevel: () => level } }],
    }).compileComponents();
    fixture = TestBed.createComponent(VoiceWaveComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  const bars = () => Array.from(fixture.nativeElement.querySelectorAll('.td-voice-wave__bar')) as HTMLElement[];

  it('15 bars, hidden from screen readers, flat and still when not active', () => {
    fixture.detectChanges();
    expect(bars().length).toBe(15);
    expect(fixture.nativeElement.querySelector('.td-voice-wave').getAttribute('aria-hidden')).toBe('true');
    expect(component.isAnimating).toBe(false);
    expect(bars()[7].style.transform).toBe('scaleY(0.18)');
  });

  it('active: follows the microphone level in an animation frame; stops when not active', (done) => {
    reducedMotion(false);
    component.active = true;
    fixture.detectChanges();
    expect(component.isAnimating).toBe(true);
    level = 1;
    setTimeout(() => {
      const middle = parseFloat(bars()[7].style.transform.replace('scaleY(', ''));
      expect(middle).toBeGreaterThan(0.3);
      fixture.componentRef.setInput('active', false);
      fixture.detectChanges();
      expect(component.isAnimating).toBe(false);
      done();
    }, 200);
  });

  it('reduced motion: a still shape while active, no animation frames', () => {
    reducedMotion(true);
    component.active = true;
    fixture.detectChanges();
    expect(component.isAnimating).toBe(false);
    expect(bars()[7].style.transform).not.toBe('scaleY(0.18)');
  });
});
