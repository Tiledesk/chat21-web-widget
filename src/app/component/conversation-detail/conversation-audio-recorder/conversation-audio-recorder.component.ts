import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ThemeService } from 'src/app/providers/theme.service';

/** Waveform colour when the theme token cannot be read (a canvas cannot resolve var()). */
const WAVE_COLOR_FALLBACK = '#0056BA'; // --td-accent v2 (v1 #1359BD)

@Component({
    selector: 'chat-audio-recorder',
    templateUrl: './conversation-audio-recorder.component.html',
    styleUrls: ['./conversation-audio-recorder.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConversationAudioRecorderComponent {

  @Input() stylesMap: Map<string, string>;
  @Input() translationMap: Map<string, string>;
  /** 'hold': mouse, touch or Space held down; 'toggle': one press to start, one to stop (Enter, screen readers, switches) */
  @Output() startRecordingEvent = new EventEmitter<'hold' | 'toggle'>();
  @Output() deleteRecordingEvent = new EventEmitter<void>();
  @Output() endRecordingEvent = new EventEmitter<Blob | null>();
  @Output() sendRecordingEvent = new EventEmitter<Blob | null>();

  mediaRecorder: MediaRecorder | null = null;
  audioChunks: Blob[] = [];
  audioBlob: Blob | null = null;
  audioUrl: SafeUrl | null = null;

  isRecording = false;
  rawAudioUrl: string | null = null;
  isPlaying: boolean = false;
  startTime: number;
  /** Real colour for the preview waveform, read from the theme (accent). */
  waveColor = WAVE_COLOR_FALLBACK;

  private readonly themeService = inject(ThemeService);
  /** The button was released before the microphone opened (quick click, permission prompt). */
  private releasedEarly = false;
  /** The recording was too short: stop the microphone and throw it away. */
  private discardOnStop = false;
  /** how the current recording was started */
  private startMode: 'hold' | 'toggle' = 'hold';
  /** getUserMedia asked, the microphone is not open yet */
  private startPending = false;
  /** Space held down: its keyup also makes a click, which must not toggle */
  private spaceHeldAt = 0;

  

  constructor(private sanitizer: DomSanitizer) {}


  startRecording(event: Event) {
    if (event.type === 'mousedown' || event.type === 'touchstart') {
      this.startMode = 'hold';
    }
    // console.log('startRecording');
    if (event.type === 'touchstart') {
      event.preventDefault(); // Blocca il successivo mousedown
    }

    this.startTime = Date.now();
    this.releasedEarly = false;
    this.discardOnStop = false;
    this.startPending = true;
    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(stream => {
        this.startPending = false;
        // released before the microphone opened: nothing to record, close it at once
        if (this.releasedEarly) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        this.audioChunks = [];

        this.mediaRecorder = new MediaRecorder(stream);
        this.mediaRecorder.start();
        this.isRecording = true;
        this.startRecordingEvent.emit(this.startMode);
        this.mediaRecorder.addEventListener('dataavailable', (event) => {
          if (event.data && event.data.size > 0) {
            this.audioChunks.push(event.data);
          }
        });

        this.mediaRecorder.addEventListener('stop', () => {
          // ✅ MIME REALE del recorder
          const mimeType = this.mediaRecorder.mimeType;
          this.audioBlob = new Blob(this.audioChunks, {
            type: mimeType
          });

          // ⭐ chiude microfono
          stream.getTracks().forEach(track => track.stop());

          // too short: discard it and tell the footer, which leaves the recording state
          if (this.discardOnStop) {
            this.discardOnStop = false;
            this.audioChunks = [];
            this.audioBlob = null;
            this.deleteRecordingEvent.emit(null);
            return;
          }

          this.audioChunks = [];
          this.waveColor = this.themeService.readToken('--td-accent') || WAVE_COLOR_FALLBACK;
          this.rawAudioUrl = URL.createObjectURL(this.audioBlob);
          this.audioUrl = this.sanitizer.bypassSecurityTrustUrl(this.rawAudioUrl);
          this.endRecordingEvent.emit(this.audioBlob);
        });
      })
      .catch(error => {
        this.startPending = false;
        console.error('Errore nell’accesso al microfono:', error);
      });
  }

  stopRecording(event: Event) {

    if (event.type === 'touchend') {
      event.preventDefault(); // Previene il mouseup successivo
    }

    // the microphone is not open yet: make sure it closes as soon as it does
    if (!this.isRecording) {
      this.releasedEarly = true;
      return;
    }

    let endTime = Date.now();
    let time = endTime - this.startTime;
    if(time > 500){
      setTimeout(() => {
        if (this.mediaRecorder) {
          this.mediaRecorder.stop();
          this.isRecording = false;
        }
      }, 300);
      
    } else {
      // before: the recorder kept running and the microphone stayed on
      this.discardOnStop = true;
      if (this.mediaRecorder) {
        this.mediaRecorder.stop();
      }
      this.isRecording = false;
      this.audioUrl = null;
      this.isPlaying = false;
      this.rawAudioUrl = null;
      this.audioBlob = null;
    }

   
  }

  /** Space held down records, released stops (as the mouse) */
  onSpaceDown(event: Event) {
    if (event instanceof KeyboardEvent && event.repeat) {
      return;
    }
    this.spaceHeldAt = Date.now();
    if (!this.isRecording && !this.startPending) {
      this.startMode = 'hold';
      this.startRecording(event);
    }
  }

  onSpaceUp(event: Event) {
    this.spaceHeldAt = Date.now();
    if (this.isRecording || this.startPending) {
      this.stopRecording(event);
    }
  }

  /**
   * A click that does not come from the mouse (Enter, screen readers, switch devices: detail 0)
   * starts the recording, the next one stops it (WCAG 2.1.1, 2.5.2). Mouse and touch keep
   * press-and-hold: their click (detail >= 1) is ignored here.
   */
  onToggleClick(event: MouseEvent) {
    if (event.detail !== 0) {
      return;
    }
    // the click that follows the keyup of a held Space
    if (Date.now() - this.spaceHeldAt < 300) {
      return;
    }
    if (this.isRecording || this.startPending) {
      this.stopRecording(event);
    } else {
      this.startMode = 'toggle';
      this.startRecording(event);
    }
  }

  deleteRecording() {
    this.audioUrl = null;
    this.isPlaying = false;
    this.rawAudioUrl = null;
    this.audioUrl = null;
    this.audioBlob = null;
    this.deleteRecordingEvent.emit(null);
  }

  sendMessage(){
    if (this.audioUrl) {
      this.sendRecordingEvent.emit(this.audioBlob);
      this.audioUrl = null;
    }
  }

}