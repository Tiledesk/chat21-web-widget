import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { ConversationAudioRecorderComponent } from './conversation-audio-recorder.component';
import { ThemeService } from 'src/app/providers/theme.service';

describe('ConversationAudioRecorderComponent', () => {
  let component: ConversationAudioRecorderComponent;
  let fixture: ComponentFixture<ConversationAudioRecorderComponent>;
  let stopListeners: { stop?: () => void; data?: (e: { data: Blob }) => void };
  let track: { stop: jasmine.Spy };
  let mediaRecorderInstance: {
    start: jasmine.Spy;
    stop: jasmine.Spy;
    mimeType: string;
    addEventListener: jasmine.Spy;
  };

  beforeEach(async () => {
    stopListeners = {};
    mediaRecorderInstance = {
      start: jasmine.createSpy('start'),
      stop: jasmine.createSpy('stop').and.callFake(() => {
        const fn = stopListeners.stop;
        if (fn) {
          fn();
        }
      }),
      mimeType: 'audio/webm',
      addEventListener: jasmine.createSpy('addEventListener').and.callFake((ev: string, fn: any) => {
        if (ev === 'stop') {
          stopListeners.stop = fn;
        }
        if (ev === 'dataavailable') {
          stopListeners.data = fn;
        }
      }),
    };

    track = { stop: jasmine.createSpy('trackStop') };
    const stream = {
      getTracks: () => [track],
    };

    spyOn(window.navigator.mediaDevices, 'getUserMedia').and.returnValue(Promise.resolve(stream as any));
    (window as any).MediaRecorder = jasmine.createSpy('MediaRecorder').and.returnValue(mediaRecorderInstance);

    await TestBed.configureTestingModule({
      declarations: [ConversationAudioRecorderComponent],
      // chat-icon and chat-audio belong to other modules: not under test here
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ConversationAudioRecorderComponent);
    component = fixture.componentInstance;
    component.translationMap = new Map();
    component.stylesMap = new Map();
    spyOn(component.startRecordingEvent, 'emit');
    spyOn(component.endRecordingEvent, 'emit');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('startRecording', () => {
    it('should preventDefault on touchstart', fakeAsync(() => {
      const ev = { type: 'touchstart', preventDefault: jasmine.createSpy('pd') } as any;
      component.startRecording(ev);
      tick();
      expect(ev.preventDefault).toHaveBeenCalled();
      expect(component.startRecordingEvent.emit).toHaveBeenCalled();
    }));

    it('should request microphone and start MediaRecorder on mousedown', fakeAsync(() => {
      const ev = new MouseEvent('mousedown');
      component.startRecording(ev);
      tick();
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: true });
      expect(mediaRecorderInstance.start).toHaveBeenCalled();
      expect(component.isRecording).toBe(true);
    }));

    it('should log when getUserMedia fails', fakeAsync(() => {
      (navigator.mediaDevices.getUserMedia as jasmine.Spy).and.returnValue(Promise.reject(new Error('denied')));
      spyOn(console, 'error');
      component.startRecording(new MouseEvent('mousedown'));
      tick();
      expect(console.error).toHaveBeenCalled();
    }));
  });

  describe('stopRecording', () => {
    it('should discard very short press without stopping recorder', fakeAsync(() => {
      component.startTime = Date.now();
      component.stopRecording(new MouseEvent('mouseup'));
      tick(400);
      expect(mediaRecorderInstance.stop).not.toHaveBeenCalled();
    }));

    it('should stop recorder after long press', fakeAsync(() => {
      component.mediaRecorder = mediaRecorderInstance as any;
      component.isRecording = true;
      component.startTime = Date.now() - 600;
      component.stopRecording(new MouseEvent('mouseup'));
      tick(400);
      expect(mediaRecorderInstance.stop).toHaveBeenCalled();
    }));

    it('should close the microphone when released before it opened (quick click, permission prompt)', fakeAsync(() => {
      component.startRecording(new MouseEvent('mousedown'));
      component.stopRecording(new MouseEvent('mouseup'));
      tick();
      expect((window as any).MediaRecorder).not.toHaveBeenCalled();
      expect(track.stop).toHaveBeenCalled();
      expect(component.startRecordingEvent.emit).not.toHaveBeenCalled();
      expect(component.isRecording).toBe(false);
    }));

    it('should stop and discard a recording shorter than 500ms', fakeAsync(() => {
      spyOn(component.deleteRecordingEvent, 'emit');
      component.startRecording(new MouseEvent('mousedown'));
      tick();
      component.startTime = Date.now();
      component.stopRecording(new MouseEvent('mouseup'));
      tick(400);
      expect(mediaRecorderInstance.stop).toHaveBeenCalled();
      expect(track.stop).toHaveBeenCalled();
      expect(component.deleteRecordingEvent.emit).toHaveBeenCalledWith(null);
      expect(component.endRecordingEvent.emit).not.toHaveBeenCalled();
      expect(component.audioUrl).toBeNull();
      expect(component.isRecording).toBe(false);
    }));

    it('should draw the preview waveform in the theme accent (a canvas cannot read var())', fakeAsync(() => {
      const theme = TestBed.inject(ThemeService);
      spyOn(theme, 'readToken').and.returnValue('#123456');
      component.startRecording(new MouseEvent('mousedown'));
      tick();
      component.startTime = Date.now() - 600;
      component.stopRecording(new MouseEvent('mouseup'));
      tick(400);
      expect(component.endRecordingEvent.emit).toHaveBeenCalled();
      expect(theme.readToken).toHaveBeenCalledWith('--td-accent');
      expect(component.waveColor).toBe('#123456');
    }));

    it('should preventDefault on touchend', () => {
      const ev = { type: 'touchend', preventDefault: jasmine.createSpy('pd') } as any;
      component.stopRecording(ev);
      expect(ev.preventDefault).toHaveBeenCalled();
    });
  });

  describe('deleteRecording', () => {
    it('should reset state and emit', () => {
      spyOn(component.deleteRecordingEvent, 'emit');
      component.audioUrl = {} as any;
      component.audioBlob = new Blob();
      component.deleteRecording();
      expect(component.audioUrl).toBeNull();
      expect(component.audioBlob).toBeNull();
      expect(component.deleteRecordingEvent.emit).toHaveBeenCalledWith(null);
    });
  });

  describe('sendMessage', () => {
    it('should emit blob and clear url when recording exists', () => {
      spyOn(component.sendRecordingEvent, 'emit');
      const b = new Blob(['a'], { type: 'audio/webm' });
      component.audioBlob = b;
      component.audioUrl = {} as any;
      component.sendMessage();
      expect(component.sendRecordingEvent.emit).toHaveBeenCalledWith(b);
      expect(component.audioUrl).toBeNull();
    });

    it('should no-op when there is no audioUrl', () => {
      spyOn(component.sendRecordingEvent, 'emit');
      component.audioUrl = null;
      component.sendMessage();
      expect(component.sendRecordingEvent.emit).not.toHaveBeenCalled();
    });
  });

  describe('press to start, press again to stop (keyboard, screen readers: WCAG 2.1.1)', () => {
    const keyboardClick = () => new MouseEvent('click', { detail: 0 });

    it('a click without the mouse starts, the next one stops', fakeAsync(() => {
      component.onToggleClick(keyboardClick());
      tick();
      expect(component.isRecording).toBe(true);
      expect(component.startRecordingEvent.emit).toHaveBeenCalledWith('toggle');
      component.startTime = Date.now() - 2000;
      component.onToggleClick(keyboardClick());
      tick(400);
      expect(mediaRecorderInstance.stop).toHaveBeenCalled();
    }));

    it('the click after a mouse press-and-hold changes nothing', fakeAsync(() => {
      component.onToggleClick(new MouseEvent('click', { detail: 1 }));
      tick();
      expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    }));

    it('Space held down still records as hold, and its click does not restart', fakeAsync(() => {
      component.onSpaceDown(new KeyboardEvent('keydown', { key: ' ' }));
      tick();
      expect(component.startRecordingEvent.emit).toHaveBeenCalledWith('hold');
      component.startTime = Date.now() - 2000;
      component.onSpaceUp(new KeyboardEvent('keyup', { key: ' ' }));
      component.onToggleClick(keyboardClick());
      tick(400);
      expect(mediaRecorderInstance.stop).toHaveBeenCalled();
      expect((navigator.mediaDevices.getUserMedia as jasmine.Spy).calls.count()).toBe(1);
    }));
  });
});
