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
  @Output() startRecordingEvent = new EventEmitter<void>();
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

  

  constructor(private sanitizer: DomSanitizer) {}


  startRecording(event: Event) {
    // console.log('startRecording');
    if (event.type === 'touchstart') {
      event.preventDefault(); // Blocca il successivo mousedown
    }

    this.startTime = Date.now();
    this.releasedEarly = false;
    this.discardOnStop = false;
    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(stream => {
        // released before the microphone opened: nothing to record, close it at once
        if (this.releasedEarly) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        this.audioChunks = [];

        this.mediaRecorder = new MediaRecorder(stream);
        this.mediaRecorder.start();
        this.isRecording = true;
        this.startRecordingEvent.emit();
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