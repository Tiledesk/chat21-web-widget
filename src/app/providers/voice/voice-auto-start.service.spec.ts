import { fakeAsync, tick } from '@angular/core/testing';
import { VoiceAutoStartService } from './voice-auto-start.service';

describe('VoiceAutoStartService (voiceAutoStart: first message waits for the voice session)', () => {
  let service: VoiceAutoStartService;
  beforeEach(() => { service = new VoiceAutoStartService(); });

  it('resolves when the composer settles the conversation', fakeAsync(() => {
    let done = false;
    service.whenSettled('conv-1', 15000).then(() => done = true);
    tick(1000);
    expect(done).toBe(false);
    service.settle('conv-1');
    tick();
    expect(done).toBe(true);
  }));

  it('resolves at once if already settled', fakeAsync(() => {
    service.settle('conv-1');
    let done = false;
    service.whenSettled('conv-1', 15000).then(() => done = true);
    tick();
    expect(done).toBe(true);
  }));

  it('never waits longer than the timeout', fakeAsync(() => {
    let done = false;
    service.whenSettled('conv-1', 15000).then(() => done = true);
    tick(14999);
    expect(done).toBe(false);
    tick(1);
    expect(done).toBe(true);
  }));

  it('another conversation does not release the wait', fakeAsync(() => {
    let done = false;
    service.whenSettled('conv-1', 15000).then(() => done = true);
    service.settle('conv-2');
    tick();
    expect(done).toBe(false);
    tick(15000);
    expect(done).toBe(true);
  }));
});
