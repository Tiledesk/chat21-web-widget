import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, ViewContainerRef, ChangeDetectionStrategy, inject } from '@angular/core';
import { error } from 'console';
import { FILE_SIZE_LIMIT, LOCALSTORAGE_KEYS } from 'src/app/utils/constants';
import { Globals } from 'src/app/utils/globals';
import { checkAcceptedFile } from 'src/app/utils/utils';
import { MessageModel } from 'src/chat21-core/models/message';
import { UploadModel } from 'src/chat21-core/models/upload';
import { ConversationHandlerService } from 'src/chat21-core/providers/abstract/conversation-handler.service';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { TypingService } from 'src/chat21-core/providers/abstract/typing.service';
import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { TYPE_MSG_FILE, TYPE_MSG_IMAGE, TYPE_MSG_TEXT } from 'src/chat21-core/utils/constants';
import { convertColorToRGBA, isAllowedUrlInText, isEmoji } from 'src/chat21-core/utils/utils';
import { findAndRemoveEmoji, isImage } from 'src/chat21-core/utils/utils-message';
import { ProjectModel } from 'src/models/project';
import { Subscription } from 'rxjs';
import { VoicePhase, VoiceService } from 'src/app/providers/voice/voice.service';
import { VoiceLayout } from 'src/app/utils/globals';
import { translatedLabel } from 'src/app/utils/utils';
import { voiceIdleText, voiceLabel, voiceStatusText } from 'src/app/utils/voice-labels';
import { VoiceStreamingSessionConfig } from 'src/app/providers/voice/voice-streaming.types';
import { TtsAudioPlaybackCoordinator } from 'src/app/providers/tts-audio-playback-coordinator.service';
import { VoiceAutoStartService } from 'src/app/providers/voice/voice-auto-start.service';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';

@Component({
    selector: 'chat-conversation-footer',
    templateUrl: './conversation-footer.component.html',
    styleUrls: ['./conversation-footer.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConversationFooterComponent implements OnInit, OnChanges, OnDestroy {

  @Input() conversationWith: string;
  @Input() attributes: string;
  @Input() senderId: string;
  @Input() tenant: string;
  @Input() project: ProjectModel;
  @Input() channelType: string;
  @Input() userFullname: string;
  @Input() userEmail: string;
  @Input() showAttachmentFooterButton: boolean;
  @Input() showEmojiFooterButton: boolean;
  @Input() showAudioRecorderFooterButton: boolean;
  @Input() showAudioStreamFooterButton: boolean;
  /** v2 voice mode: 'compact' (wave and transcript in the composer) or 'immersive' (the conversation shows the sphere) */
  @Input() voiceLayout: VoiceLayout = 'compact';
  /** v2 voiceAutoStart: every conversation opened here starts in voice mode, as if the voice button were pressed */
  @Input() voiceAutoStart = false;
  // @Input() showContinueConversationButton: boolean;
  @Input() closeChatInConversation: boolean;
  @Input() isConversationArchived: boolean;
  @Input() hideTextAreaContent: boolean;
  @Input() hideTextReply: boolean;
  @Input() isMobile: boolean;
  @Input() isEmojiiPickerShow: boolean;
  @Input() footerMessagePlaceholder: string;
  @Input() fileUploadAccept: string;
  @Input() dropEvent: Event;
  @Input() poweredBy: string;
  @Input() stylesMap: Map<string, string>
  @Input() translationMap: Map< string, string>;
  @Output() onEmojiiPickerShow = new EventEmitter<boolean>();
  @Output() onBeforeMessageSent = new EventEmitter();
  @Output() onAfterSendMessage = new EventEmitter<MessageModel>();
  @Output() onChangeTextArea = new EventEmitter<any>();
  @Output() onAttachmentFileButtonClicked = new EventEmitter<any>();
  @Output() onNewConversationButtonClicked = new EventEmitter();
  @Output() onStreamAudioActiveChange = new EventEmitter<boolean>();
  @Output() onStreamAudioConnectingChange = new EventEmitter<boolean>();
  /** v2 voiceAutoStart: the composer has tried to open the voice session of this conversation (opened or not) */
  @Output() onVoiceAutoStartSettled = new EventEmitter<string>();
  /** v2 voiceIdleTimeout: no messages for that time while listening, the session has to end ("Termina") */
  @Output() onVoiceIdleTimeout = new EventEmitter<void>();
  @Output() onCloseChatButtonClicked = new EventEmitter();

  @ViewChild('chat21_file') public chat21_file: ElementRef;
  // @ViewChild('emojii_container', {read: ViewContainerRef}) selector;
  @ViewChild('emoji_mart_container', {read: ViewContainerRef}) public divEmojiiContainer: ViewContainerRef;
  // ========= begin:: send image ======= //
  selectedFiles: FileList;
  isFilePendingToUpload: Boolean = false;
  arrayFilesLoad: Array<any> = [];
  isFileSelected: Boolean = false;
  HEIGHT_DEFAULT = '22px'; // one text line, v2 15/22 (was 20px): keep in step with the line-height in the scss
  // ========= end:: send image ========= //

  // isNewConversation = true;
  isStartRec: boolean = false;
  /**
   * What the user had typed before pressing "Parla". The voice session uses textInputTextArea for the
   * live transcript and empties it at the end: the draft is put back when the session closes.
   */
  private draftBeforeVoice = '';
  /** Seconds since the audio recording started, shown next to the red dot. */
  recordingSeconds = 0;
  private recordingTimer: ReturnType<typeof setInterval> | null = null;
  isStopRec: boolean = false;
  textInputTextArea: string;
  conversationHandlerService: ConversationHandlerService

  isImage = isImage

  showEmojiPicker: boolean = false; //To show/hide emoji picker
  loadPickerModule: boolean = true;
  emojiiOptions = {
    emojiPerLine : 9,
    totalFrequentLines: 1,
    showPreview: false,
    darkMode: false,
    enableSearch: false,
    include: [ 'recent', 'people', 'nature', 'activity', 'flags']
  }

  showAlertEmoji: boolean = false

  /** Stream audio UI: icona equalizer → X; alert con onde animate sopra il footer */
  isStreamAudioActive = false;
  /** True while the WebSocket session is being established (between click and session_started). */
  isStreamAudioConnecting = false;
  /** True while the bot's TTS audio is playing — mic segments are suppressed, spectrum turns grey. */
  isBotSpeaking = false;
  private readonly voiceAutoStartService = inject(VoiceAutoStartService);

  /** Sottoscrizione ai segmenti audio (VAD → WebM) dal {@link VoiceService}. */
  private voiceAudioSubscription?: Subscription;
  /** Sottoscrizione a `transcript` finale dalla WSS. */
  private voiceTranscriptSubscription?: Subscription;
  /** Sottoscrizione al volume audio (real-time) dal {@link VoiceService}. */
  private voiceVolumeSubscription?: Subscription;
  /** Sottoscrizione allo stato TTS (bot sta parlando). */
  private botSpeakingSub?: Subscription;
  /** Passato a {@link StreamAudioSpectrumComponent} per disegnare la linea spettro. */
  currentVolume = 0;
  /** Live transcript of the user utterance, shown in the voice panel until the utterance is sent (bot processing). */
  lastVoiceTranscript = '';

  /** v2 voice: listening, thinking or speaking, from the VoiceService (see initVoice) */
  voicePhase: VoicePhase = 'off';
  /** v2 voice: the user has muted the microphone (the session stays on) */
  micMuted = false;
  private voicePhaseSub?: Subscription;
  private micMutedSub?: Subscription;
  /** v2 voiceIdleTimeout: the last seconds before the session ends for lack of messages (null otherwise) */
  voiceIdleSecondsLeft: number | null = null;
  private voiceIdleSubs: Subscription[] = [];

  get voiceStatusLabel(): string {
    // without a phase from the service, "blocked" stands for thinking, as before
    const phase: VoicePhase = this.voicePhase !== 'off' ? this.voicePhase : (this.isBotSpeaking ? 'thinking' : 'listening');
    return voiceStatusText(this.translationMap, {
      connecting: this.isStreamAudioConnecting && !this.isStreamAudioActive,
      phase,
      muted: this.micMuted,
      idleSecondsLeft: this.voiceIdleSecondsLeft,
    });
  }

  /** v2 voiceIdleTimeout: what a screen reader hears once when the countdown starts (the seconds are not read out) */
  get voiceIdleNotice(): string {
    return voiceIdleText(this.translationMap, VoiceService.IDLE_WARNING_SECONDS);
  }

  /** v2: the dark pill that ends the voice session */
  get voiceEndLabel(): string {
    return voiceLabel(this.translationMap, 'VOICE_END', translatedLabel(this.translationMap, 'CLOSE', 'End'));
  }

  get voiceMuteLabel(): string {
    return this.micMuted
      ? translatedLabel(this.translationMap, 'VOICE_UNMUTE', 'Unmute microphone')
      : translatedLabel(this.translationMap, 'VOICE_MUTE', 'Mute microphone');
  }

  /** v2: mute or unmute the microphone without ending the session */
  toggleMicMute(): void {
    if (!this.isStreamAudioActive) {
      return;
    }
    this.voiceService.setMicMuted?.(!this.micMuted);
  }

  get maxAttachmentLabel(): string {
    const template = this.translationMap?.get('MAX_ATTACHMENT')
      || `Max allowed size {{FILE_SIZE_LIMIT}}Mb`;
    return template.replace(/\{\{FILE_SIZE_LIMIT\}\}/g, String(this.file_size_limit));
  }

  file_size_limit = FILE_SIZE_LIMIT;
  attachmentTooltip: string = '';
  isErrorNetwork: boolean = false;


  convertColorToRGBA = convertColorToRGBA;
  private logger: LoggerService = LoggerInstance.getInstance()
  constructor(
    private chatManager: ChatManager,
    private typingService: TypingService,
    private uploadService: UploadService,
    private voiceService: VoiceService,
    private ttsPlayback: TtsAudioPlaybackCoordinator,
    private tiledeskAuthService: TiledeskAuthService,
    private appStorageService: AppStorageService,
    public g: Globals,
  ) {}

  ngOnInit() {
    // this.updateAttachmentTooltip();
  }

  ngOnChanges(changes: SimpleChanges){
    if(changes['conversationWith'] && changes['conversationWith'].currentValue !== undefined){
      this.conversationHandlerService = this.chatManager.getConversationHandlerByConversationId(this.conversationWith);
      // another conversation: the draft typed in the previous one does not come back
      this.draftBeforeVoice = '';
      this.isStreamAudioActive = false;
      this.syncMicrophoneInUse();
      const stopped = this.stopVoice();
      if (this.voiceAutoStart) {
        const conversationWith = this.conversationWith;
        void stopped.then(() => this.autoStartVoice(conversationWith), () => this.autoStartVoice(conversationWith));
      }
    }
    if(changes['hideTextReply'] && changes['hideTextReply'].currentValue !== undefined){
      this.restoreTextArea();
    }

    if(changes['dropEvent'] && changes['dropEvent'].currentValue !== undefined){
      this.onDrop(this.dropEvent)
    }

    // if(changes['translationMap'] && changes['translationMap'].currentValue !== undefined){
    //   this.updateAttachmentTooltip();
    // }

  }
  
  ngAfterViewInit() {
    this.logger.log('[CONV-FOOTER] --------ngAfterViewInit: conversation-footer-------- '); 
    // setTimeout(() => {
      this.showEmojiPicker = true
    // }, 500);
    // this.updateAttachmentTooltip();
  }


  // updateAttachmentTooltip() {
  //   // Use setTimeout to wait for the async translation map to be populated
  //   setTimeout(() => {
  //     this.logger.log('[CONV-FOOTER] updateAttachmentTooltip - translationMap:', this.translationMap);
  //     if (this.translationMap && this.translationMap.has('MAX_ATTACHMENT')) {
  //       const template = this.translationMap.get('MAX_ATTACHMENT');
  //       this.logger.log('[CONV-FOOTER] MAX_ATTACHMENT template:', template);
  //       // this.attachmentTooltip = template.replace('{{file_size_limit}}', this.file_size_limit.toString());
  //       this.logger.log('[CONV-FOOTER] attachmentTooltip:', this.attachmentTooltip);
  //     } else {
  //       this.logger.log('[CONV-FOOTER] MAX_ATTACHMENT not found in translationMap');
  //     }
  //   }, 500);
  // }

  /**
   * Stream voce: con `voiceIngress` solo WSS (no VAD) — transcript + TTS dal server.
   * Senza ingresso WSS: VAD + upload per segmento.
   */
  async initVoice() {
    this.voiceAudioSubscription?.unsubscribe();
    this.voiceVolumeSubscription?.unsubscribe();
    this.botSpeakingSub?.unsubscribe();
    this.voiceTranscriptSubscription?.unsubscribe();

    const voiceIngress = this.buildVoiceIngressStreamConfig();
    this.voiceAudioSubscription = undefined;
    this.voiceTranscriptSubscription = this.voiceService.voiceTranscript$.subscribe(({ text }) => {
      // Guard: stop accepting transcript text once the proxy is processing (thinking/speaking)
      if (text && !this.isBotSpeaking) {
        this.textInputTextArea = text;
        this.lastVoiceTranscript = text;
        // The proxy publishes the user utterance to Chat21 via AMQP on utterance-end;
        // no sendMessage call is needed here — doing so would produce duplicate messages.
      }
    });

    this.voiceVolumeSubscription = this.voiceService.volume$.subscribe((volume) => {
      this.currentVolume = volume;
    });
    this.botSpeakingSub = this.voiceService.isAcquisitionBlocked$.subscribe((blocked) => {
      this.isBotSpeaking = blocked;
      if (blocked) {
        // Proxy has started thinking/speaking: the utterance has been sent and now appears
        // as a message bubble, so clear its preview from the textarea and from the voice panel
        this.textInputTextArea = '';
        this.lastVoiceTranscript = '';
      }
    });
    this.voicePhaseSub?.unsubscribe();
    this.micMutedSub?.unsubscribe();
    this.voicePhaseSub = this.voiceService.voicePhase$?.subscribe((phase) => { this.voicePhase = phase; });
    this.micMutedSub = this.voiceService.micMuted$?.subscribe((muted) => { this.micMuted = muted; });
    this.subscribeVoiceIdle();
    await this.voiceService.startSession(voiceIngress ? { voiceIngressStream: voiceIngress } : {});
  }

  private buildVoiceIngressStreamConfig(): VoiceStreamingSessionConfig | null {
    const token = this.tiledeskAuthService.getTiledeskToken() ?? '';
    const sender = this.tiledeskAuthService.getCurrentUser()?.uid ?? '';
    const recipient = this.conversationWith ?? '';
    if (!token || !sender || !recipient) {
      this.logger.warn('[CONV-FOOTER] buildVoiceIngressStreamConfig: missing required fields', {
        hasToken: !!token,
        hasSender: !!sender,
        hasRecipient: !!recipient,
      });
      return null;
    }
    const { recipientFullname, attributes, channelType } = this.buildSendMessageContext({voice_mode: true});
    this.logger.log('[CONV-FOOTER] buildVoiceIngressStreamConfig', { sender, recipient, channelType });
    return {
      token,
      sender,
      recipient,
      // Use Deepgram multilingual code-switching so the model detects the spoken
      // language from the audio stream regardless of browser locale.
      // Source: https://developers.deepgram.com/docs/multilingual-code-switching
      lang: 'multi',
      text: '',
      type: 'text',
      recipient_fullname: recipientFullname ?? '',
      sender_fullname: recipientFullname ?? '',
      attributes: attributes ?? {},
      metadata: '',
      channel_type: channelType ?? '',
    };
  }

  /**
   * Merge `attributes` di componente con `additional_attributes` e risolve `recipientFullname` come in sendMessage.
   */
  private buildSendMessageContext(additional_attributes?: any) {
    let recipientFullname = this.translationMap.get('GUEST_LABEL');
    const g_attributes = this.attributes;
    const storedAttributes = <any>{};
    if (g_attributes) {
      for (const [key, value] of Object.entries(g_attributes)) {
        storedAttributes[key] = value;
      }
    }
    storedAttributes['voice_mode'] = false;

    const attributes = <any>{};
    for (const [key, value] of Object.entries(storedAttributes)) {
      attributes[key] = value;
    }
    if (additional_attributes) {
      for (const [key, value] of Object.entries(additional_attributes)) {
        attributes[key] = value;
        if (Object.prototype.hasOwnProperty.call(storedAttributes, key)) {
          storedAttributes[key] = value;
        }
      }
    }
    const senderId = this.senderId;
    const projectid = this.project.id;
    const channelType = this.channelType;
    const userFullname = this.userFullname;
    const userEmail = this.userEmail;
    const conversationWith = this.conversationWith;

    if (userFullname) {
      recipientFullname = userFullname;
    } else if (userEmail) {
      recipientFullname = userEmail;
    } else if (attributes && attributes['userFullname']) {
      recipientFullname = attributes['userFullname'];
    } else {
      recipientFullname = this.translationMap.get('GUEST_LABEL');
    }

    this.g.setParameter('attributes', storedAttributes);
    this.attributes = storedAttributes;
    this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(storedAttributes));

    return {
      recipientFullname,
      attributes,
      senderId,
      projectid,
      channelType,
      conversationWith,
    };
  }
  async stopVoice(options?: { discardInProgressSegment?: boolean }) {
    // Stop all active TTS audio immediately and reveal all text.
    this.ttsPlayback.stopAll();

    this.voiceAudioSubscription?.unsubscribe();
    this.voiceAudioSubscription = undefined;

    this.voiceTranscriptSubscription?.unsubscribe();
    this.voiceTranscriptSubscription = undefined;

    this.voiceVolumeSubscription?.unsubscribe();
    this.voiceVolumeSubscription = undefined;

    this.botSpeakingSub?.unsubscribe();
    this.botSpeakingSub = undefined;
    this.isBotSpeaking = false;

    this.voicePhaseSub?.unsubscribe();
    this.voicePhaseSub = undefined;
    this.micMutedSub?.unsubscribe();
    this.micMutedSub = undefined;
    this.voicePhase = 'off';
    this.micMuted = false;
    this.voiceIdleSubs.forEach((s) => s?.unsubscribe());
    this.voiceIdleSubs = [];
    this.voiceIdleSecondsLeft = null;

    await this.voiceService.stopSession(options);
    if (this.translationMap && this.project) {
      this.buildSendMessageContext();
    }
    this.currentVolume = 0;
    this.restoreDraftAfterVoice();
    this.lastVoiceTranscript = '';
    this.syncMicrophoneInUse();
  }

  /** Puts back what the user had typed before the voice session (empty if nothing). */
  private restoreDraftAfterVoice() {
    const draft = this.draftBeforeVoice;
    this.draftBeforeVoice = '';
    this.textInputTextArea = draft;
    if (draft) {
      // the textarea comes back after change detection: size it for a multi-line draft
      setTimeout(() => this.resizeInputField());
    }
  }

  /** Keeps {@link Globals.isMicrophoneInUse} in sync: while recording or in voice mode the chat sounds are muted. */
  private syncMicrophoneInUse() {
    this.g.isMicrophoneInUse = !!(this.isStartRec || this.isStreamAudioActive || this.isStreamAudioConnecting);
  }

  /**
   * Messaggio in arrivo da un altro mittente mentre lo stream è attivo: con VAD legacy scarta il segmento in corso.
   * Con sola sessione WSS non ha effetto sul mic (nessun recorder a segmenti locale).
   */
  /** v2 voiceIdleTimeout: the countdown for the state line, and the end of the time without messages */
  private subscribeVoiceIdle(): void {
    this.voiceIdleSubs.forEach((s) => s?.unsubscribe());
    this.voiceIdleSubs = [
      this.voiceService.idleSecondsLeft$?.subscribe((seconds) => { this.voiceIdleSecondsLeft = seconds; }),
      this.voiceService.idleTimeout$?.subscribe(() => this.onVoiceIdleTimeout.emit()),
    ];
  }

  /** v2 voiceIdleTimeout: a message received during the voice session, the time without messages starts again */
  noteVoiceActivity(): void {
    this.voiceService?.noteVoiceActivity?.();
  }

  interruptStreamDueToPeerMessage(): void {
    if (!this.isStreamAudioActive) {
      return;
    }
    this.logger.log('[CONV-FOOTER] discard recording segment: incoming message from peer (stream stays on)');
    try {
      this.voiceService.discardCurrentRecordingSegment();
    } catch (e) {
      this.logger.error('[CONV-FOOTER] interruptStreamDueToPeerMessage', e);
    }
  }

  ngOnDestroy() {
    this.stopRecordingTimer();
    void this.stopVoice();
    this.g.isMicrophoneInUse = false;
  }

  // ========= begin:: functions send image ======= //
  // START LOAD IMAGE //
  /** load the selected image locally and open the pop up preview */
  detectFiles(event) {
    this.logger.log('[CONV-FOOTER] detectFiles: ', event);
    if (event) {
        this.selectedFiles = event.target.files;
        this.logger.log('[CONV-FOOTER] AppComponent:detectFiles::selectedFiles', this.selectedFiles);
        // this.onAttachmentButtonClicked.emit(this.selectedFiles)
        if (this.selectedFiles == null) {
          this.isFilePendingToUpload = false;
        } else {
          this.isFilePendingToUpload = true;
        }
        this.logger.log('[CONV-FOOTER] AppComponent:detectFiles::selectedFiles::isFilePendingToUpload', this.isFilePendingToUpload);
        this.logger.log('[CONV-FOOTER] fileChange: ', event.target.files);
        if (event.target.files.length <= 0) {
          this.isFilePendingToUpload = false;
        } else {
          this.isFilePendingToUpload = true;
        }
        
        const that = this;
        if (event.target.files && event.target.files[0]) {
          const nameFile = event.target.files[0].name;
          const typeFile = event.target.files[0].type;
          const size = event.target.files[0].size;

          const canUploadFile = checkAcceptedFile(nameFile, typeFile, this.fileUploadAccept)
          if(!canUploadFile){
            this.logger.error('[IMAGE-UPLOAD] detectFiles: can not upload current file type--> NOT ALLOWED', this.fileUploadAccept)
            this.isFilePendingToUpload = false;
            return;
          }
          
          const reader = new FileReader();
            // that.logger.debug('[CONV-FOOTER] OK preload: ', nameFile, typeFile, reader);
            reader.addEventListener('load', function () {
              that.logger.debug('[CONV-FOOTER] addEventListener load', reader.result);
              that.isFileSelected = true;
              // se inizia con image
              if (typeFile.startsWith('image') && !typeFile.includes('svg')) {
                const imageXLoad = new Image;
                that.logger.debug('[CONV-FOOTER] onload ', imageXLoad);
                imageXLoad.src = reader.result.toString();
                imageXLoad.title = nameFile;
                imageXLoad.onload = function () {
                  that.logger.debug('[CONV-FOOTER] onload image');
                  // that.arrayFilesLoad.push(imageXLoad);
                  const uid = (new Date().getTime()).toString(36); // imageXLoad.src.substring(imageXLoad.src.length - 16);
                  that.arrayFilesLoad[0] = { uid: uid, file: imageXLoad, type: typeFile, size: size };
                  that.logger.debug('[CONV-FOOTER] OK: ', that.arrayFilesLoad[0]);
                  // SEND MESSAGE
                  that.loadFile();
                };
              } else {
                that.logger.debug('[CONV-FOOTER] onload file');
                const fileXLoad = {
                  src: reader.result.toString(),
                  title: nameFile
                };
                // that.arrayFilesLoad.push(imageXLoad);
                const uid = (new Date().getTime()).toString(36); // imageXLoad.src.substring(imageXLoad.src.length - 16);
                that.arrayFilesLoad[0] = { uid: uid, file: fileXLoad, type: typeFile, size: size };
                that.logger.debug('[CONV-FOOTER] OK: ', that.arrayFilesLoad[0]);
                // SEND MESSAGE
                that.loadFile();
              }
            }, false);

            if (event.target.files[0]) {
              reader.readAsDataURL(event.target.files[0]);
              that.logger.debug('[CONV-FOOTER] reader-result: ', event.target.files[0]);
            }
        }
    }
  }

  


  loadFile() {
    this.logger.log('[CONV-FOOTER] that.fileXLoad: ', this.arrayFilesLoad);
        // at the moment I only manage the upload of one image at a time
        if (this.arrayFilesLoad[0] && this.arrayFilesLoad[0].file) {
            const fileXLoad = this.arrayFilesLoad[0].file;
            const uid = this.arrayFilesLoad[0].uid;
            const type = this.arrayFilesLoad[0].type;
            const size = this.arrayFilesLoad[0].size;
            if(size > this.file_size_limit * 1024 * 1024){
              this.logger.error('[CONV-FOOTER] file size is greater than the limit: ', size, this.file_size_limit * 1024 * 1024);
              this.showErrorNetwork();
              return;
            }
            this.logger.log('[CONV-FOOTER] that.fileXLoad: ', type);
            let metadata;
            if (type.startsWith('image') && !type.includes('svg')) {
                metadata = {
                    'name': fileXLoad.title,
                    'src': fileXLoad.src,
                    'width': fileXLoad.width,
                    'height': fileXLoad.height,
                    'type': type,
                    'uid': uid,
                    'size': size
                };
            } else {
                metadata = {
                    'name': fileXLoad.title,
                    'src': fileXLoad.src,
                    'type': type,
                    'uid': uid,
                    'size': size
                };
            }
            this.logger.log('[CONV-FOOTER] metadata -------> ', metadata);
            // this.scrollToBottom();
            // 1 - aggiungo messaggio localmente
            // this.addLocalMessageImage(metadata);
            // 2 - carico immagine
            const file = this.selectedFiles.item(0);
            this.onAttachmentFileButtonClicked.emit({attachments: [{metadata, file}], message: this.textInputTextArea}) //GABBBBBBBB
            this.restoreTextArea();
            this.chat21_file.nativeElement.value = ''; //BUG-FIXED: allow you to re-load the same previous file
            // this.uploadSingle(metadata, file); 
            // this.isSelected = false;
        }
    }


    private showErrorNetwork() {
      // posso anche passare solo keyMessage, nel caso non voglio passare un messaggio custom posso passare message e params(se il messaggio possiede dei parametri),
      //window.dispatchEvent(new CustomEvent('tooltipErrorMessage', { detail: { error: true, message: 'File size is greater than the limit {{file_size_limit}}', keyMessage: null, params: { file_size_limit: this.file_size_limit } } }));
      window.dispatchEvent(new CustomEvent('tooltipErrorMessage', { detail: { error: true,  keyMessage: 'MAX_ATTACHMENT' } }));
      setTimeout(() => {
        this.isFilePendingToUpload = false;
        this.hideTextReply = false;
        window.dispatchEvent(new CustomEvent('tooltipErrorMessage', { detail: { error: false, message: '', keyMessage: null } }));
      }, 5000);
    }

    uploadSingle(metadata, file, messageText?: string) {
      const that = this;
      try {
        const send_order_btn = <HTMLInputElement>document.getElementById('chat21-start-upload-doc');
        send_order_btn.disabled = true;
      } catch (error) {
        that.logger.log('[CONV-FOOTER] error::', error);
      }
      that.logger.log('[CONV-FOOTER] AppComponent::uploadSingle::', metadata, file);
      // const file = this.selectedFiles.item(0);
      const currentUpload = new UploadModel(file);
      // const uploadTask = this.upSvc.pushUpload(currentUpload);
      // uploadTask.then(snapshot => {
      //     return snapshot.ref.getDownloadURL();   // Will return a promise with the download link
      // }).then(downloadURL => {
      //     that.logger.log('[CONV-FOOTER] AppComponent::uploadSingle:: downloadURL', downloadURL]);

      //     metadata.src = downloadURL;
      //     let type_message = TYPE_MSG_TEXT;
      //     let message = 'File: ' + metadata.src;
      //     if (metadata.type.startsWith('image')) {
      //         type_message = TYPE_MSG_IMAGE;
      //         message = ''; // 'Image: ' + metadata.src;
      //     }
      //     that.sendMessage(message, type_message, metadata);
      //     that.isFilePendingToUpload = false;
      //     // return downloadURL;
      // }).catch(error => {
      //   // Use to signal error if something goes wrong.
      //   console.error(`AppComponent::uploadSingle:: Failed to upload file and get link - ${error}`);
      // });
      // this.resetLoadImage();
      
      this.uploadService.uploadFile(this.senderId, currentUpload).then(data => {
        that.logger.log('[CONV-FOOTER] AppComponent::uploadSingle:: downloadURL', data);
        that.logger.log(`[CONV-FOOTER] Successfully uploaded file and got download link - ${data}`);

        metadata.src = data.src;
        metadata.downloadURL = data.downloadURL;
        let type_message = TYPE_MSG_TEXT;
        // let message = 'File: ' + metadata.src;
        let message = `[${metadata.name}](${metadata.src})`
        if (metadata.type.startsWith('image') && !metadata.type.includes('svg')) {
          /** CASE IMAGE */
          type_message = TYPE_MSG_IMAGE;
          // message = '';
          message = messageText 
        } else if(metadata.type.startsWith('audio')){
          /** CASE AUDIO */
          type_message = TYPE_MSG_FILE
          message = ''
        }else if ((metadata.type.startsWith('image') && metadata.type.includes('svg')) || !metadata.type.startsWith('image')){
          /** CASE FILE */  
          type_message = TYPE_MSG_FILE
          message = message + '\n' + messageText
        } else if (!metadata.type.startsWith('image')){
          /** CASE FILE */  
          type_message = TYPE_MSG_FILE
          message = message + '\n' + messageText
        }
        that.sendMessage(message, type_message, metadata);
        that.chat21_file.nativeElement.value = ''; //BUG-FIXED: allow you to re-load the same previous file
        that.isFilePendingToUpload = false;
        // return downloadURL;
      }).catch(error => {
        // Use to signal error if something goes wrong.
        that.logger.error(`[CONV-FOOTER] uploadSingle:: Failed to upload file and get link - ${error}`);
        that.isFilePendingToUpload = false;
      });
      that.logger.log('[CONV-FOOTER] reader-result: ', file);
    }

  /**
   * sending message
   * @param msg
   * @param type
   * @param metadata
   * @param additional_attributes
   */
  sendMessage(msg: string, type: string, metadata?: any, additional_attributes?: any) { // sponziello

    (metadata) ? metadata = metadata : metadata = '';
    this.onEmojiiPickerShow.emit(false)
    this.logger.log('[CONV-FOOTER] SEND MESSAGE: ', msg, type, metadata, additional_attributes);

    let check = this.checkForEmojii(this.textInputTextArea)
    if(!check){
      return;
    }

    if (msg && msg.trim() !== '' || type === TYPE_MSG_IMAGE || type === TYPE_MSG_FILE ) {

      // msg = htmlEntities(msg);
      // msg = replaceEndOfLine(msg);
      // msg = msg.trim();

      const {
        recipientFullname,
        attributes,
        senderId,
        projectid,
        channelType,
        conversationWith,
      } = this.buildSendMessageContext(additional_attributes);

      this.onBeforeMessageSent.emit({
        senderFullname: recipientFullname,
        text: msg,
        type: type,
        metadata: metadata,
        conversationWith: conversationWith,
        recipientFullname: recipientFullname,
        attributes : attributes,
        projectid: projectid,
        channelType: channelType
      })
        
      this.conversationHandlerService = this.chatManager.getConversationHandlerByConversationId(this.conversationWith);
      const messageSent = this.conversationHandlerService.sendMessage(
        msg,
        type,
        metadata,
        conversationWith,
        recipientFullname,
        senderId,
        recipientFullname,
        channelType ,    
        attributes
      );

      this.onAfterSendMessage.emit(messageSent)
      // this.isNewConversation = false;

      this.restoreTextArea();
    }
  }

  private restoreTextArea() {
    const textArea = (<HTMLInputElement>document.getElementById('chat21-main-message-context'));
    this.textInputTextArea = '';
    if (textArea) {
      textArea.value = '';
      textArea.placeholder = this.translationMap.get('LABEL_PLACEHOLDER');
      if(textArea.style.height > this.HEIGHT_DEFAULT){
        document.getElementById('chat21-button-send').style.removeProperty('right')
      }
      this.logger.log('[CONV-FOOTER] AppComponent:restoreTextArea::restoreTextArea::textArea:', 'restored');
    }
    this.setFocusOnId('chat21-main-message-context');
    this.isStopRec= false;
    this.resizeInputField();
  }

  /**
   * resize the textarea
   * called whenever the content of the textarea changes
   * set 'typing' state
   */
  resizeInputField() {
    try {
      const target = document.getElementById('chat21-main-message-context') as HTMLInputElement;
      // tslint:disable-next-line:max-line-length
      target? target.style.height = '100%': null;
      if (target && target.value === '\n') {
        this.textInputTextArea = ''; // clear the textarea
        target.value = '';
        target.style.height = this.HEIGHT_DEFAULT;
      } else if (target && target.scrollHeight > target.offsetHeight) {
        target.style.height = target.scrollHeight + 2 + 'px';
        target.style.minHeight = this.HEIGHT_DEFAULT;
      } else if (target) {
        target.style.height = this.HEIGHT_DEFAULT;
        // segno sto scrivendo
        // target.offsetHeight - 15 + 'px';
      }
      //this.setWritingMessages(target.value);
      this.onChangeTextArea.emit({textAreaEl: target, minHeightDefault: this.HEIGHT_DEFAULT})
    } catch (e) {
      this.logger.error('[CONV-FOOTER] > Error :' + e);
    }
  }



  onStartRecording() {
    this.isStartRec = true;
    this.isStopRec = false;
    this.startRecordingTimer();
    this.syncMicrophoneInUse();
  }

  onDeleteRecording(){
    this.isStartRec = false;
    this.isStopRec = false;
    this.stopRecordingTimer();
    this.syncMicrophoneInUse();
  }

  onEndRecording(audioBlob: Blob | null) {
    this.isStartRec = false;
    this.isStopRec = true;
    this.stopRecordingTimer();
    this.syncMicrophoneInUse();
  }

  /** m:ss for the recording timer. */
  formatRecordingTime(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
  }

  private startRecordingTimer() {
    this.stopRecordingTimer();
    this.recordingSeconds = 0;
    this.recordingTimer = setInterval(() => this.recordingSeconds++, 1000);
  }

  private stopRecordingTimer() {
    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }
  }



  onSendRecording(audioBlob: Blob | null) {
    this.isStartRec = false;
    this.stopRecordingTimer();
    this.syncMicrophoneInUse();
    if (audioBlob) {
      this.prepareAndUpload(audioBlob);
      // this.convertBlobToBase64(audioBlob);
      this.isStopRec = false;
    } else {
      this.isStopRec = false;
    }
  }

  prepareAndUpload(audioBlob: Blob, text: string = '') {

    this.isFilePendingToUpload = true;
    
    // ⭐ NON modificare il MIME
    const mimeType = audioBlob.type;

    const size = audioBlob.size;
    const uid = Date.now().toString(36);

    // estensione coerente col MIME REALE
    let ext = 'mp3';
    const fileName = `audio-${uid}.${ext}`;
  
    const file = new File([audioBlob], fileName, {
      type: mimeType,
      lastModified: Date.now()
    });
  
    // ✅ metadata SENZA base64
    const metadata = {
      name: fileName,
      type: 'audio/mp3',
      uid: uid,
      size: size
    };
    
    this.logger.log('[UPLOAD] metadata:', metadata);
  
    // stesso metodo che già usi
    this.uploadSingle(metadata, file, text);
  }

  // Funzione per convertire Blob in Base64 usando FileReader
  async convertBlobToBase64(audioBlob: Blob) {
    let that = this;
    if (audioBlob) {
      this.isFilePendingToUpload = true;
    } else {
      this.isFilePendingToUpload = false;
    }
    const type = audioBlob.type;
    const size = audioBlob.size;
    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    //reader.addEventListener('load', function () {
    reader.onloadend = () => {
      that.isFileSelected = true;
      // const base64data = reader.result as string;
      that.logger.log('[CONV-FOOTER] onload file');
      const fileXLoad = {
        src: reader.result.toString(),
        title: 'audio-file'
      };
      const uid = (new Date().getTime()).toString(36);
      that.arrayFilesLoad[0] = { uid: uid, file: fileXLoad, type: type, size: size };
      that.logger.log('[CONV-FOOTER] OK: ', that.arrayFilesLoad[0]);
      // SEND MESSAGE
      let metadata = {
        'name': 'audio-file',
        'src': fileXLoad.src,
        'type': type,
        'uid': uid,
        'size': size
      };
      
      const file = new File([audioBlob], "audio-file.mp3", {
        type: audioBlob.type,     
        lastModified: Date.now()
      });

      that.uploadSingle(metadata, file, '');
    };
    //}, false);
  }


  checkForEmojii(text){
    //remove emojii only if "emojii" exist and is set to false
    if(!this.showEmojiFooterButton){
      this.showAlertEmoji = isEmoji(text);
      if(this.showAlertEmoji){
        return false
      }
      this.showAlertEmoji = false;
      return true
    }
    this.showAlertEmoji = false;
    return true
  }
  

  onTextAreaChange(){
    this.resizeInputField()
    this.setWritingMessages(this.textInputTextArea)

    //reset alert to defalt values before checking again
    this.showAlertEmoji= false;
    let check = this.checkForEmojii(this.textInputTextArea)
    if(!check){
      return;
    }
  }

  onSendPressed(event) {
    this.logger.log('[CONV-FOOTER] onSendPressed:event', event);
    event.preventDefault();
    if(this.showAlertEmoji){
      return; 
    }
    this.logger.log('[CONV-FOOTER] AppComponent::onSendPressed::isFilePendingToUpload:', this.isFilePendingToUpload);
    if (this.isFilePendingToUpload) {
      this.logger.log('[CONV-FOOTER] AppComponent::onSendPressed', 'is a file');
      // its a file
      this.loadFile();
      this.isFilePendingToUpload = false;
      // disabilito pulsanti
      this.logger.log('[CONV-FOOTER] AppComponent::onSendPressed::isFilePendingToUpload:', this.isFilePendingToUpload);
    } else {
      if ( this.textInputTextArea && this.textInputTextArea.length > 0 ) {
        this.logger.log('[CONV-FOOTER] AppComponent::onSendPressed', 'is a message');
        // its a message
        if (this.textInputTextArea.trim() !== '') {
          //   that.logger.log('[CONV-FOOTER] sendMessage -> ', this.textInputTextArea);
          // this.resizeInputField();
          // this.messagingService.sendMessage(msg, TYPE_MSG_TEXT);
          // this.setDepartment();
          // this.textInputTextArea = replaceBr(this.textInputTextArea);
          this.sendMessage(this.textInputTextArea, TYPE_MSG_TEXT);
          // this.restoreTextArea();
        }
        // restore the text area
        // this.restoreTextArea();
      }
    }
  }

  /**
   * voiceAutoStart: opens the voice session of the conversation without a press on the voice button (same path
   * as the button). Always tells the {@link VoiceAutoStartService} it is done, so the first message of a new
   * conversation, waiting for it, leaves.
   */
  private async autoStartVoice(conversationWith: string) {
    try {
      const canStart = !!conversationWith && conversationWith === this.conversationWith
        && this.showAudioStreamFooterButton === true && !this.isConversationArchived && !this.hideTextAreaContent
        && !this.isStreamAudioActive && !this.isStreamAudioConnecting;
      this.logger.log('[CONV-FOOTER] autoStartVoice', { conversationWith, canStart });
      if (canStart) {
        await this.onStreamPressed(new Event('voice-auto-start'));
      }
    } catch (e) {
      this.logger.error('[CONV-FOOTER] autoStartVoice failed', e);
    } finally {
      this.voiceAutoStartService.settle(conversationWith);
      this.onVoiceAutoStartSettled.emit(conversationWith);
    }
  }

  async onStreamPressed(event: Event) {
    this.logger.log('[CONV-FOOTER] onStreamPressed:event', event);
    event.preventDefault();
    if (this.showAlertEmoji) {
      return;
    }
    // Treat a click during connecting as a cancel request (same as turning off).
    const turningOn = !this.isStreamAudioActive && !this.isStreamAudioConnecting;
    this.logger.log('[CONV-FOOTER] onStreamPressed', { turningOn });
    if (turningOn) {
      // keep what was typed: the session overwrites the text box with the transcript
      this.draftBeforeVoice = this.textInputTextArea || '';
      this.isStreamAudioConnecting = true;
      this.syncMicrophoneInUse();
      this.onStreamAudioConnectingChange.emit(true);
      try {
        this.currentVolume = 0;
        await this.initVoice();
        this.isStreamAudioActive = true;
      } catch (e) {
        this.logger.error('[CONV-FOOTER] onStreamPressed: initVoice failed', e);
        this.isStreamAudioActive = false;
        this.ttsPlayback.cancelAll();
        this.restoreDraftAfterVoice();
      } finally {
        this.isStreamAudioConnecting = false;
        this.onStreamAudioConnectingChange.emit(false);
      }
    } else {
      await this.stopVoice();
      this.isStreamAudioActive = false;
      // Close-stream-button clicked: stop any playing/queued TTS audio.
      this.ttsPlayback.cancelAll();
      this.isStreamAudioConnecting = false;
      this.onStreamAudioConnectingChange.emit(false);
    }
    this.syncMicrophoneInUse();
    this.onStreamAudioActiveChange.emit(this.isStreamAudioActive);
    this.logger.log('[CONV-FOOTER] isStreamAudioActive', this.isStreamAudioActive);
  }

  async onEmojiiPickerClicked(){
    // if(this.loadPickerModule){
    //   this.loadPickerModule = false;
    //   // this.divEmojiiContainer.clear();
    //   this.vcref.clear();
    //   const { PickerModule } = await import("@ctrl/ngx-emoji-mart");
    //   import('../conversation-emojii/conversation-emojii.component').then(({ConversationEmojiiComponent})=> {
    //     // const instance = this.divEmojiiContainer.createComponent(ConversationEmojiiComponent);
    //     // // this.divEmojiiContainer.createEmbeddedView(instance.hostView)
    //     // this.divEmojiiContainer.insert(instance.hostView);
    //     // this.divEmojiiContainer = this.selector.createComponent(ConversationEmojiiComponent);
    //     let greetcomp = this.vcref.createComponent(
    //       this.cfr.resolveComponentFactory(ConversationEmojiiComponent)
    //     );
    //     greetcomp.instance.var = 'ssssss'
    //   });
    //   // this.divEmojiiContainer.nativeElement.insertAdjacentHTML('afterbegin', '<emoji-mart id="emoji-mart"' +
    //   // //  '*ngIf="showEmojiPicker"'+
    //   //  'class="emoji-mart"'+
    //   // '[showPreview]="emojiiOptions?.showPreview"'+
    //   // // '[color]="stylesMap?.get("themeColor")"' +
    //   // '[perLine]="emojiiOptions?.emojiPerLine"'+
    //   // '[totalFrequentLines]="emojiiOptions?.totalFrequentLines"'+
    //   // '[enableSearch]="emojiiOptions?.enableSearch"'+
    //   // '[darkMode]="emojiiOptions?.darkMode"'+
    //   // '[include]="emojiiOptions?.include"'+
    //   // '(emojiSelect)="addEmoji($event)">'+
    //   // '</emoji-mart>')

    // }
    //OPEN EMOJII PICKER
    this.onEmojiiPickerShow.emit(!this.isEmojiiPickerShow)
  }

  addEmoji(event){
    this.onEmojiiPickerShow.emit(false); //de-activate emojii picker on select

    let check = this.checkForEmojii(this.textInputTextArea)
    if(!check){
      return;
    }

    this.textInputTextArea = this.textInputTextArea.trimStart() + event.emoji.native + " "
    this.setFocusOnId('chat21-main-message-context')
  }


  openNewConversation(){
    this.onNewConversationButtonClicked.emit();
  }

  onCloseChat(event){
    this.onCloseChatButtonClicked.emit();
  }

  // onContinueConversation(){
  //   this.hideTextAreaContent = false;
  //   this.onBackButton.emit(false)
  //   this.restoreTextArea()
  // }

  setFocusOnId(id) {
    if(!this.isMobile){
      setTimeout(function () {
        const textarea = document.getElementById(id);
        if (textarea) {
            //   that.logger.log('[CONV-FOOTER] 1--------> FOCUSSSSSS : ', textarea);
            textarea.setAttribute('value', '');
            textarea.focus();
        }
      }, 500);
    }
    
  }

  removeFocusOnId(id){
    const textarea = document.getElementById(id);
    if (textarea) {
        textarea.blur()
    }
  }

  /**
   *
   * @param str
   */
  setWritingMessages(str) {
    this.typingService.setTyping(this.conversationWith, str, this.senderId, this.userFullname )
  }

  /**
   * Single keyboard handler for the message textarea.
   *
   * - Enter (no modifier)               -> send message
   * - Shift / Alt / Ctrl / Meta + Enter -> insert a newline (default browser behavior)
   * - Tab                               -> prevented, to keep focus inside the chat
   *
   * Modifier check is intentionally on `keydown` because `keypress` is deprecated
   * and does not consistently fire for modifier combos across browsers.
   * @param event
   */
  onkeydown(event: KeyboardEvent) {
    const keyCode = event.which || event.keyCode;

    if (keyCode === 13) { // ENTER
      const hasModifier = event.metaKey || event.shiftKey || event.altKey || event.ctrlKey;
      if (hasModifier) {
        // Let the textarea insert a newline on its own (do not preventDefault).
        return;
      }

      // Plain Enter -> send the message
      event.preventDefault();

      if (this.showAlertEmoji) {
        return;
      }

      const target = document.getElementById('chat21-main-message-context') as HTMLInputElement;
      if (target) {
        this.textInputTextArea = target.value;
      }

      if (this.textInputTextArea && this.textInputTextArea.trim() !== '') {
        this.sendMessage(this.textInputTextArea, TYPE_MSG_TEXT);
      }
      return;
    }

    if (keyCode === 9) { // TAB
      event.preventDefault();
    }
  }
  
  onPaste(event){
    this.resizeInputField()
    const items = (event.clipboardData || event.originalEvent.clipboardData).items;
    let file = null;
    this.logger.log('[CONV-FOOTER] onPaste items ', items);
    for (const item of items) {
      this.logger.log('[CONV-FOOTER] onPaste item ', item);
      this.logger.log('[CONV-FOOTER] onPaste item.type ', item.type);
      if (item.type.startsWith("image")) {
        // SEND TEXT MESSAGE IF EXIST
        // if(this.textInputTextArea){
        //   this.logger.log('[CONV-FOOTER] onPaste texttt ', this.textInputTextArea);
        //   this.sendMessage(this.textInputTextArea, TYPE_MSG_TEXT)
        // }

        try {
          this.restoreTextArea();
        } catch(e) {
          this.logger.error('[CONV-FOOTER] onPaste - error while restoring textArea:',e)
        }
        
        this.logger.log('[CONV-FOOTER] onPaste item.type', item.type);
        file = item.getAsFile();
        const data = {target: new ClipboardEvent('').clipboardData || new DataTransfer()};
        data.target.items.add(new File([file], file.name, { type: file.type }));
        this.logger.log('[CONV-FOOTER] onPaste data', data);
        this.logger.log('[CONV-FOOTER] onPaste file ', file);
        this.detectFiles(data)
      }
    }
  }

  onDrop(event){
    const items = event.dataTransfer.files;
    let file = null;
    this.logger.log('[CONV-FOOTER] onDrop items ', items);
    for (const item of items) {
      this.logger.log('[CONV-FOOTER] onDrop item ', item);
      this.logger.log('[CONV-FOOTER] onDrop item.type ', item.type);

      const data = {target: {files: new DataTransfer()}}
      data.target.files = items
      this.logger.log('[CONV-FOOTER] onDrop data', data);
      this.logger.log('[CONV-FOOTER] onDrop file ', file);
      this.detectFiles(data)
    }
  }



  managePoweredBy(event: Event){
    event.stopPropagation();
    this.segmentLogoClick()
    let target = (event.target as Element) || (event.srcElement as Element) || (event.currentTarget as Element)
    if(target.parentElement.tagName === 'A' && target.parentElement.hasAttribute('href')){
     window.open(target.parentElement.getAttribute('href'), '_blank')
    }
  }


  private segmentLogoClick(){
    let that = this
    if(window['analytics']){
      try {
        window['analytics'].page("Widget Conversation Page, LogoClick", {});
      } catch (err) {
        this.logger.error('Event:Signed In [page] error', err);
      }
  
      try {
        window['analytics'].identify(that.senderId, {
          name: that.userFullname,
          email: that.userEmail,
          logins: 5,
        });
      } catch (err) {
        this.logger.error('Event:LogoClick [identify] error', err);
      }
      // Segments
      try {
        window['analytics'].track('LogoClick', {
          "username": that.userFullname,
          "userId": that.userEmail,
          "attributes": that.attributes
        });
      } catch (err) {
        this.logger.error('Event:LogoClick [track] error', err);
      }
    }
  }

}