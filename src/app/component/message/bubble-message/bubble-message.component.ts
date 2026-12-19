import { Component, EventEmitter, HostBinding, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable, Subscription } from 'rxjs';
import { map, startWith } from 'rxjs/operators';
import { DomSanitizer } from '@angular/platform-browser';
import { MessageModel } from 'src/chat21-core/models/message';
import { MESSAGE_TYPE_MINE, MESSAGE_TYPE_OTHERS, TYPE_MSG_URL_PREVIEW } from 'src/chat21-core/utils/constants';
import { convertColorToRGBA } from 'src/chat21-core/utils/utils';
import { JsonSourcesParserService, UrlPreviewDisplayFields } from 'src/app/providers/json-sources-parser.service';
import { calcImageSize, isAudio, isAudioTTS, isFile, isFrame, isImage, isJsonSources, messageType } from 'src/chat21-core/utils/utils-message';
import { getColorBck } from 'src/chat21-core/utils/utils-user';
import { DisplayAttachment, getAttachments, getAttachmentsCaption } from 'src/chat21-core/utils/utils-attachments';
import { VoiceService } from 'src/app/providers/voice/voice.service';
import { JsonSourceItem } from '../json-sources/json-sources.component';
import { VoiceTtsKaraokeWord } from 'src/app/providers/voice/voice-streaming.types';

@Component({
    selector: 'chat-bubble-message',
    templateUrl: './bubble-message.component.html',
    styleUrls: ['./bubble-message.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class BubbleMessageComponent implements OnInit, OnChanges, OnDestroy {

  @Input() message: MessageModel;
  @Input() isSameSender: boolean;
  @Input() fontColor: string;
  @Input() stylesMap: Map<string, string>;
  @Input() translationMap: Map<string, string>;
  /** When true, a newly-arrived bot text message reveals its words one by one. */
  @Input() streamOnArrival = false;
  /**
   * True only for the latest incoming (bot) message. Karaoke / word-stream
   * must not replay on older bubbles that happen to share the same text.
   */
  @Input()
  set isLastIncoming(value: boolean) {
    this._isLastIncoming = !!value;
    this._isLastIncoming$.next(this._isLastIncoming);
  }
  get isLastIncoming(): boolean {
    return this._isLastIncoming;
  }
  private _isLastIncoming = false;
  private readonly _isLastIncoming$ = new BehaviorSubject<boolean>(false);
  /**
   * Once this bubble has been shown as static text, never start word-stream /
   * karaoke on it. Prevents replay when stream-audio is toggled on later.
   */
  _hasRenderedStatic = false;
  /** One-shot flag: set once in ngOnChanges, never reverts so animation isn't replayed. */
  _isStreaming = false;
  /** Precomputed word list; rebuilt only when the message text changes. */
  _streamingWords: Array<{ word: string; index: number }> = [];
  /** Live karaoke word states driven by voiceTtsKaraoke$ during an active WSS session. */
  _wssKaraokeWords$?: Observable<VoiceTtsKaraokeWord[]>;

  private _kSub?: Subscription;
  @Output() onBeforeMessageRender = new EventEmitter();
  @Output() onAfterMessageRender = new EventEmitter();
  @Output() onElementRendered = new EventEmitter<{ element: string; status: boolean }>();

  @HostBinding('class.no-background') get hostNoBackground() { return this.jsonSources !== null && this.jsonSources.length > 0; }
  @HostBinding('class.json-resources') get hostIsJsonResources() { return this.jsonSources !== null && this.jsonSources.length > 0; }
  @HostBinding('class.hidden-bubble') get hostHiddenBubble() { return !this.hasRenderableContent(); }

  hasRenderableContent(): boolean {
    const msg = this.message;
    if (!msg) return false;
    if (isImage(msg) || isFile(msg) || isFrame(msg) || isAudio(msg)) return true;
    if (this.showAttachments) return true;
    if (this.jsonSources && this.jsonSources.length > 0) return true;
    // For url_preview messages, `text` may carry the raw JSON payload (not display text):
    // if sources parsing yielded nothing, the bubble must stay hidden.
    if (this.isUrlPreviewMessage) return false;
    return !!(msg.text && String(msg.text).trim().length > 0);
  }

  ngOnInit() {
    // If this TTS message arrived while the voice proxy was active, mark it so
    // audio-sync never replays it after the session ends.
    if (isAudioTTS(this.message) && this.voiceService.isWssVoiceActive && this.message?.uid) {
      this.voiceService.markProxyHandled(this.message.uid);
    }

    // Set up karaoke observable for TTS messages during WSS sessions.
    if (isAudioTTS(this.message) && this.message?.text) {
      const text = this.message.text;
      const rawWords = text.trim().split(/\s+/).filter((w) => w.length > 0);
      // Always start as 'past' (fully visible). The karaoke RAF loop will drive
      // words through future→active→past for the current speaking turn; using
      // 'future' here would dimm old/history messages the moment voice opens.
      const initialWords: VoiceTtsKaraokeWord[] = rawWords.map((w) => ({ text: w, state: 'past' as const }));

      this._wssKaraokeWords$ = combineLatest([
        this.voiceService.voiceTtsKaraoke$.pipe(
          startWith({ text, words: initialWords, activeIndex: -1 }),
        ),
        this._isLastIncoming$,
      ]).pipe(
        map(([frame, isLast]) =>
          !this._hasRenderedStatic && isLast && frame.text === text
            ? (frame.words as VoiceTtsKaraokeWord[])
            : initialWords,
        ),
      );
    }
  }

  ngOnDestroy(): void {
    this._kSub?.unsubscribe();
    this._kSub = undefined;
  }

  /** allegati di `attributes.attachments` (anche email in entrata) */
  attachmentsList: DisplayAttachment[] = [];
  /**
   * Griglia degli allegati: con 2+ allegati, oppure con 1 quando il messaggio non ha
   * un metadata da mostrare (es. email in entrata). Con 1 allegato di chat resta il rendering di sempre.
   */
  showAttachments = false;
  /**
   * Testo mostrato: con la griglia solo la didascalia, senza la lista "Attachments:".
   * Getter (non campo) perché il testo può cambiare sullo stesso oggetto messaggio.
   */
  get displayText(): string {
    const text = this.message?.text ?? '';
    return this.showAttachments ? getAttachmentsCaption(text) : text;
  }

  readonly isImage = isImage;
  readonly isFile = isFile;
  readonly isFrame = isFrame;
  readonly isAudio = isAudio;
  readonly isAudioTTS = isAudioTTS;
  readonly isJsonSources = isJsonSources;
  readonly messageType = messageType;
  readonly convertColorToRGBA = convertColorToRGBA;
  readonly MESSAGE_TYPE_MINE = MESSAGE_TYPE_MINE;
  readonly MESSAGE_TYPE_OTHERS = MESSAGE_TYPE_OTHERS;

  sizeImage: { width: number; height: number } = { width: 0, height: 0 };
  fullnameColor: string = '';
  jsonSources: JsonSourceItem[] | null = null;
  isUrlPreviewMessage = false;
  jsonSourcesDisplayFields?: UrlPreviewDisplayFields;
  jsonSourcesBackgroundColor?: string;

  private urlPreviewReqId = 0;

  constructor(
    public sanitizer: DomSanitizer,
    public voiceService: VoiceService,
    private jsonSourcesParser: JsonSourcesParserService
  ) {}

  ngOnChanges(changes?: SimpleChanges): void {
    this.attachmentsList = getAttachments(this.message);
    this.showAttachments = this.attachmentsList.length >= 2 ||
      (this.attachmentsList.length === 1 && !isImage(this.message) && !isFile(this.message) && !isAudio(this.message));

    if (this.message?.metadata && typeof this.message.metadata === 'object') {
      this.sizeImage = calcImageSize(this.message.metadata);
    }

    this.fullnameColor = this.fontColor
      ? convertColorToRGBA(this.fontColor, 65)
      : this.fullnameColor;

    if (this.message?.sender_fullname?.trim()) {
      this.fullnameColor = getColorBck(this.message.sender_fullname);
    }

    // Already-visible bubbles must stay static when stream-audio is toggled on.
    if (this.message && !this.streamOnArrival) {
      this._hasRenderedStatic = true;
    }

    // Freeze previous bubbles as static text so CSS word-in does not replay.
    if (this._isStreaming && !this.streamOnArrival) {
      this._isStreaming = false;
    }

    const streamToggledOnExistingBubble = !!(
      changes?.['streamOnArrival'] &&
      changes['streamOnArrival'].currentValue === true &&
      changes['streamOnArrival'].previousValue !== true &&
      !changes['message']
    );

    // One-shot: only a message that arrives while stream is already allowed
    // may play the word-in animation. Toggling stream on a bubble that was
    // already on screen must never start it.
    if (
      !this._hasRenderedStatic &&
      !this._isStreaming &&
      !streamToggledOnExistingBubble &&
      this.streamOnArrival &&
      this.isLastIncoming &&
      this.messageType(this.MESSAGE_TYPE_OTHERS, this.message) &&
      !this.isAudio(this.message) &&
      !this.isAudioTTS(this.message) &&
      this.message?.type !== 'html'
    ) {
      this._isStreaming = true;
      this._streamingWords = (this.displayText ?? '')
        .trim()
        .split(/\s+/)
        .filter(w => w.length > 0)
        .map((word, index) => ({ word, index }));
      if (this.message) {
        this.message.isJustRecived = false;
      }
    }

    // Reset on every message change: we must not "leak" sources across different messages.
    this.jsonSources = null;
    this.jsonSourcesDisplayFields = undefined;
    this.jsonSourcesBackgroundColor = undefined;
    // One-shot: activate word streaming for newly-arrived bot text messages during a voice session.
    // Reset isJustRecived so the animation never replays on subsequent change detection cycles.
    if (
      !this._isStreaming &&
      this.streamOnArrival &&
      this.message?.isJustRecived === true &&
      this.messageType(this.MESSAGE_TYPE_OTHERS, this.message) &&
      !this.isAudio(this.message) &&
      !this.isAudioTTS(this.message) &&
      this.message?.type !== 'html'
    ) {
      this._isStreaming = true;
      this._streamingWords = (this.message.text ?? '')
        .trim()
        .split(/\s+/)
        .filter(w => w.length > 0)
        .map((word, index) => ({ word, index }));
      this.message.isJustRecived = false;
    }

    if (this.message?.type !== TYPE_MSG_URL_PREVIEW) {
      this.jsonSources = null;
      return;
    }

    // url_preview payload can live on message root OR inside metadata/attributes depending on the integration.
    const urlPreviewPayload = this.jsonSourcesParser.getUrlPreviewPayload(this.message);
    this.isUrlPreviewMessage = !!urlPreviewPayload;
    if (urlPreviewPayload) {
      // displayFields / previewBackgroundColor may travel on the root, the metadata
      // OR the attributes container depending on how the backend serializes the
      // message. Resolve them with an explicit fallback so we always pick them up.
      this.jsonSourcesDisplayFields = this.firstDefined<UrlPreviewDisplayFields>(
        urlPreviewPayload.displayFields,
        (this.message as any)?.displayFields,
        (this.message as any)?.metadata?.displayFields,
        (this.message as any)?.attributes?.displayFields,
      );
      this.jsonSourcesBackgroundColor = this.firstDefined<string>(
        urlPreviewPayload.previewBackgroundColor,
        (this.message as any)?.previewBackgroundColor,
        (this.message as any)?.metadata?.previewBackgroundColor,
        (this.message as any)?.attributes?.previewBackgroundColor,
      );
      this.loadJsonSourcesFromUrlPreviewMessage();
    }
  }

  trackWord(_index: number, item: { word: string; index: number }): number {
    return item.index;
  }

  trackKaraokeWord(index: number): number {
    return index;
  }
  
  private firstDefined<T>(...values: Array<T | undefined>): T | undefined {
    return values.find((v) => v !== undefined && v !== null);
  }

  private async loadJsonSourcesFromUrlPreviewMessage(): Promise<void> {
    // Protect the UI from out-of-order async responses when the input `message` changes quickly.
    const reqId = ++this.urlPreviewReqId;
    // 1) Parse-only, so the UI can render immediately (no url-preview calls).
    const baseSources = this.jsonSourcesParser.parseBaseFromMessage(this.message);
    this.jsonSources = baseSources;

    // 2) Enrich in background via url-preview, then merge missing fields.
    const enriched = await this.jsonSourcesParser.enrichSources(baseSources);
    if (reqId !== this.urlPreviewReqId) return;
    this.jsonSources = enriched;
  }

  onBeforeMessageRenderFN(event: any): void {
    this.onBeforeMessageRender.emit({ message: this.message, sanitizer: this.sanitizer, messageEl: event.messageEl, component: event.component });
  }

  onAfterMessageRenderFN(event: any): void {
    this.onAfterMessageRender.emit({ message: this.message, sanitizer: this.sanitizer, messageEl: event.messageEl, component: event.component });
  }

  onElementRenderedFN(event: any): void {
    this.onElementRendered.emit({ element: event.element, status: event.status });
  }
}
