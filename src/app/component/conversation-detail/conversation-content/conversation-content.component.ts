import { ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnInit, OnDestroy, Output, SimpleChanges, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Subscription } from 'rxjs';
import { MAX_WIDTH_IMAGES, MSG_STATUS_RETURN_RECEIPT, MSG_STATUS_SENT, MSG_STATUS_SENT_SERVER } from 'src/app/utils/constants';
import { MessageModel } from 'src/chat21-core/models/message';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { UploadService } from 'src/chat21-core/providers/abstract/upload.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { MESSAGE_TYPE_INFO, MESSAGE_TYPE_MINE, MESSAGE_TYPE_OTHERS } from 'src/chat21-core/utils/constants';
import { ThemeService } from 'src/app/providers/theme.service';
import { chatbotIds, isHumanAgentMessage } from 'src/app/utils/human-agent-message';
import { translatedLabel } from 'src/app/utils/utils';
import { isCarousel, isEmojii, isFirstMessage, isFrame, isImage, isInfo, isLastMessage, isMine, isSameSender, messageType } from 'src/chat21-core/utils/utils-message';

/** Same value as the --td-text default, used until the token can be read. */
const AI_TEXT_COLOR_FALLBACK = '#0D0D0D';

@Component({
    selector: 'chat-conversation-content',
    templateUrl: './conversation-content.component.html',
    styleUrls: ['./conversation-content.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConversationContentComponent implements OnInit, OnDestroy {
  @ViewChild('scrollMe') public scrollMe: ElementRef;
  
  @Input() messages: MessageModel[]
  @Input() senderId: string;
  @Input() baseLocation: string;
  @Input() isConversationArchived: boolean;
  @Input() isTypings: boolean;
  @Input() idUserTypingNow: string;
  @Input() nameUserTypingNow: string;
  @Input() typingLocation: string;
  @Input() showThinkingMessage: boolean;
  @Input() lastServerSenderKind: 'bot' | 'human' | null;
  @Input() fullscreenMode: boolean;
  @Input() isStreamAudioActive: boolean;
  @Input() translationMap: Map< string, string>;
  @Input() stylesMap: Map<string, string>;
  @Output() onBeforeMessageRender = new EventEmitter();
  @Output() onAfterMessageRender = new EventEmitter();
  @Output() onMenuOptionShow = new EventEmitter<boolean>();
  @Output() onEmojiiPickerShow = new EventEmitter<boolean>()
  @Output() onAttachmentButtonClicked = new EventEmitter();
  @Output() onScrollContent = new EventEmitter();

  // ========= begin:: gestione scroll view messaggi ======= //
  startScroll = true; // indica lo stato dello scroll: true/false -> è in movimento/ è fermo
  idDivScroll = 'c21-contentScroll'; // id div da scrollare
  isScrolling = false;
  isIE = /msie\s|trident\//i.test(window.navigator.userAgent);
  firstScroll = true;
  // ========= end:: gestione scroll view messaggi ======= //

  // ========= begin:: dichiarazione funzioni ======= //
  isCarousel = isCarousel;
  // ========= end:: dichiarazione funzioni ======= //

  // ========== begin:: set icon status message ======= //
  MSG_STATUS_SENT = MSG_STATUS_SENT;
  MSG_STATUS_SENT_SERVER = MSG_STATUS_SENT_SERVER;
  MSG_STATUS_RETURN_RECEIPT = MSG_STATUS_RETURN_RECEIPT;
  // ========== end:: icon status message ======= //


  // ========== begin:: check message type functions ======= //
  isMine = isMine;
  isInfo = isInfo;
  messageType = messageType;
  isEmojii = isEmojii;
  isImage = isImage;
  isFrame = isFrame;

  MESSAGE_TYPE_INFO = MESSAGE_TYPE_INFO;
  MESSAGE_TYPE_MINE = MESSAGE_TYPE_MINE;
  MESSAGE_TYPE_OTHERS = MESSAGE_TYPE_OTHERS;
  // ========== end:: check message type functions ======= //

  urlBOTImage = 'https://s3.eu-west-1.amazonaws.com/tiledesk-widget/dev/2.0.4-beta.7/assets/images/avatar_bot_tiledesk.svg'
  uploadProgress: number;
  showUploadProgress: boolean = false;
  fileType: string;
  private logger: LoggerService = LoggerInstance.getInstance();
  private uploadSub?: Subscription;
  /**
   * Message UIDs already on screen when the current stream-audio session started.
   * Word-stream / karaoke must never replay on these, even if they are still
   * the last incoming bubble and `isJustRecived` is still true.
   */
  private streamAnimFrozenUids = new Set<string>();
  private streamAnimSessionActive = false;

  /** Text color of the AI messages: the --td-ai-message-text token (--td-text, or the customer's received text color), as a real color for the sub-components that need one. */
  aiTextColor: string = AI_TEXT_COLOR_FALLBACK;
  /** Text color of the user's messages: the --td-user-message-text token (--td-text on the light tint, or the customer's sent text color). */
  userTextColor: string = AI_TEXT_COLOR_FALLBACK;

  constructor(private cdref: ChangeDetectorRef,
              private uploadService: UploadService,
              private themeService: ThemeService) { }

  ngOnInit() {
    this.listenToUploadFileProgress();
  }

  ngOnDestroy() {
    this.uploadSub?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges){
    // text colors come from the design tokens (--td-bubble-*-text), written by ThemeService:
    // nothing to write here any more. Re-read the AI text color in case the theme changed.
    if (changes['stylesMap']) {
      this.aiTextColor = this.themeService.readToken('--td-ai-message-text') || AI_TEXT_COLOR_FALLBACK;
      this.userTextColor = this.themeService.readToken('--td-user-message-text') || this.stylesMap?.get('bubbleSentTextColor') || AI_TEXT_COLOR_FALLBACK;
    }
  }

  /**
   * True when the message comes from an AI agent (bot): it is shown as plain text, without
   * bubble (unless the customer customized the received bubble color) and, in the narrow
   * panel, without avatar. Human operators keep bubble and avatar. Cached per message object: the template calls it often.
   */
  /**
   *
   * @param message
   */
  getMetadataSize(metadata): any {
    if(metadata.width === undefined){
      metadata.width= '100%'
    }
    if(metadata.height === undefined){
      metadata.height = MAX_WIDTH_IMAGES
    }
    // const MAX_WIDTH_IMAGES = 300;
    const sizeImage = {
        width: metadata.width,
        height: metadata.height
    };
    //   that.g.wdLog(['message::: ', metadata);
    if (metadata.width && metadata.width > MAX_WIDTH_IMAGES) {
        const rapporto = (metadata['width'] / metadata['height']);
        sizeImage.width = MAX_WIDTH_IMAGES;
        sizeImage.height = MAX_WIDTH_IMAGES / rapporto;
    }
    return sizeImage;
  }


  // ENABLE HTML SECTION 'FILE PENDING UPLOAD'
  listenToUploadFileProgress() {
    this.uploadSub = this.uploadService.BSStateUpload.subscribe((data: any) => {
      this.logger.debug('[CONV-CONTENT] BSStateUpload', data);
      // && data.type.startsWith("application")
      if (data) { 
          data.upload === 100 || isNaN(data.upload)? this.showUploadProgress = false : this.showUploadProgress = true
          this.uploadProgress = data.upload
          this.fileType = 'file'
          this.scrollToBottom()
        }
    });
  }


  // ========= begin:: functions scroll position ======= //
 
  // LISTEN TO SCROLL POSITION
  onScroll(event): void {
    this.startScroll = false;
    if (this.scrollMe) {
      const divScrollMe = this.scrollMe.nativeElement;
      const checkContentScrollPositionIsEnd = this.checkContentScrollPosition(divScrollMe);
      if (checkContentScrollPositionIsEnd) {
        this.onScrollContent.emit(true)
        //this.showBadgeScroollToBottom = false;
        //this.NUM_BADGES = 0;
      } else {
        this.onScrollContent.emit(false)
        //this.showBadgeScroollToBottom = true;
      }
    }
  }

  /**
   *
   */
  checkContentScrollPosition(divScrollMe?): boolean {
    if(!divScrollMe){
      divScrollMe = this.scrollMe.nativeElement
    }
    if (divScrollMe.scrollHeight - divScrollMe.scrollTop <= (divScrollMe.clientHeight + 40)) {
      this.logger.debug('[CONV-CONTENT] - SONO ALLA FINE');
      return true;
    } else {
      this.logger.debug('[CONV-CONTENT] - NON SONO ALLA FINE');
      return false;
    }
  }

  /**
   * scrollo la lista messaggi all'ultimo
   * chiamato in maniera ricorsiva sino a quando non risponde correttamente
  */

 scrollToBottom(withoutAnimation?: boolean) {
  const that = this;
  try {
    that.isScrolling = true;
    const objDiv = document.getElementById(that.idDivScroll) as HTMLElement;
    setTimeout(function () {

      if (that.isIE === true || withoutAnimation === true || that.firstScroll === true) {
        objDiv.parentElement.classList.add('withoutAnimation');
      } else {
        objDiv.parentElement.classList.remove('withoutAnimation');
      }
      objDiv.parentElement.scrollTop = objDiv.scrollHeight;
      objDiv.style.opacity = '1';
      that.firstScroll = false;
      // Keep parent state in sync even when scroll is programmatic.
      // Without this, the "scroll to bottom" button/badge can remain visible
      // because (scroll) event might not fire reliably for programmatic scrollTop.
      that.onScrollContent.emit(true);
    }, 0);
  } catch (err) {
    this.logger.error('[CONV-CONTENT] scrollToBottom > Error :' + err);
  }
  that.isScrolling = false;
 }

  // ========= END:: functions scroll position ======= //
  isLastMessage(idMessage: string):boolean {
    return isLastMessage(this.messages, idMessage)
    // if (idMessage === this.messages[this.messages.length - 1].uid) {
    //   return true;
    // }
    // return false;
  }

  /** Latest bot/incoming message in the thread (not the last row if the user just replied). */
  isLastIncomingMessage(message: MessageModel): boolean {
    if (!message?.uid || !this.messages?.length) {
      return false;
    }
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const candidate = this.messages[i];
      if (this.messageType(this.MESSAGE_TYPE_OTHERS, candidate)) {
        return candidate.uid === message.uid;
      }
    }
    return false;
  }

  /**
   * True only for a bot message that arrived after the current stream-audio
   * session started, and only while it is still the last incoming bubble.
   */
  /** v2 voice: a message of the user written by the voice session (the proxy sends it with voice_mode) */
  isVoiceTranscribed(message: MessageModel): boolean {
    return message?.attributes?.['voice_mode'] === true && !!message?.text;
  }

  get voiceTranscribedLabel(): string {
    return translatedLabel(this.translationMap, 'VOICE_TRANSCRIBED', 'Transcribed from voice');
  }

  canPlayIncomingStreamAnimation(message: MessageModel): boolean {
    this.syncStreamAnimSnapshot();
    if (!this.isStreamAudioActive || !message?.uid) {
      return false;
    }
    if (this.streamAnimFrozenUids.has(message.uid)) {
      return false;
    }
    return this.isLastIncomingMessage(message);
  }

  private syncStreamAnimSnapshot(): void {
    if (!this.isStreamAudioActive) {
      this.streamAnimSessionActive = false;
      this.streamAnimFrozenUids.clear();
      return;
    }
    if (!this.streamAnimSessionActive) {
      this.streamAnimSessionActive = true;
      this.streamAnimFrozenUids = new Set(
        (this.messages ?? [])
          .map((m) => m?.uid)
          .filter((uid): uid is string => !!uid)
      );
    }
  }

  // ========== human agent messages: bubble, name above the first, avatar beside the last ========== //
  private botIdsFor: MessageModel[] = null;
  private botIdsLength = -1;
  private botIds = new Set<string>();

  /** A person (agent), not the chatbot: shown in a bubble with the avatar on the left (mockup conversazione). */
  isHumanAgent(message: MessageModel): boolean {
    if (this.botIdsFor !== this.messages || this.botIdsLength !== (this.messages?.length ?? 0)) {
      this.botIds = chatbotIds(this.messages);
      this.botIdsFor = this.messages;
      this.botIdsLength = this.messages?.length ?? 0;
    }
    return isHumanAgentMessage(message, this.botIds);
  }

  /** The next message is not from the same sender: the agent's avatar goes beside this bubble. */
  isLastOfSenderGroup(senderId: string, index: number): boolean {
    const next = this.messages?.[index + 1];
    return !(senderId && next && next.sender === senderId);
  }

  /** The agent's name without the spaces the server can leave ("Dariodepa75  "). */
  senderName(message: MessageModel): string {
    return (message?.sender_fullname || '').toString().trim();
  }

  /** a person (operator), not the chatbot, with a name: its name is shown above its first message (WCAG 1.3.1) */
  isHumanSender(message: MessageModel): boolean {
    return !!this.senderName(message) && this.isHumanAgent(message);
  }

  isSameSender(senderId, index):boolean{
    return isSameSender(this.messages, senderId, index)
    // if(senderId && this.messages[index - 1] && (senderId === this.messages[index - 1].sender)){
    //   return true;
    // }
    // return false;
  }


  isFirstMessage(senderId, index):boolean{
    return isFirstMessage(this.messages, senderId, index)
    // if(senderId && index == 0 && this.messages[index] && (this.messages[index] !== senderId)){
    //   return true;
    // }
    // return false;
  }

  hideOutsideElements(){
    this.onMenuOptionShow.emit(false)
    this.onEmojiiPickerShow.emit(false)
  }


  // ========= begin:: event emitter function ============//

  onAttachmentButtonClickedFN(event: any){
    this.onAttachmentButtonClicked.emit(event)
  }

  onBeforeMessageRenderFN(event){
    //decommentare se in html c'è solamente component tiledesk-text
    //const messageOBJ = { message: this.message, sanitizer: this.sanitizer, messageEl: event.messageEl, component: event.component}
    this.onBeforeMessageRender.emit(event)
  }

  onAfterMessageRenderFN(event){
    this.onAfterMessageRender.emit(event)
  }

  onElementRenderedFN(event){
    const elementRendered = event;
    if (elementRendered.status && this.scrollMe) {
      const divScrollMe = this.scrollMe.nativeElement;
      const checkContentScrollPosition = this.checkContentScrollPosition(divScrollMe);
      this.scrollToBottom() // SCROLLO SEMPRE
      // if (!checkContentScrollPosition) { // SE NON SONO ALLA FINE, SCROLLO CONTENT
      // }
 
    }
  }

  // printMessage(message, messageEl, component) {
  //   const messageOBJ = { message: message, sanitizer: this.sanitizer, messageEl: messageEl, component: component}
  //   this.onBeforeMessageRender.emit(messageOBJ)
  //   const messageText = message.text;
  //   this.onAfterMessageRender.emit(messageOBJ)
  //   // this.triggerBeforeMessageRender(message, messageEl, component);
  //   // const messageText = message.text;
  //   // this.triggerAfterMessageRender(message, messageEl, component);
  //   return messageText;
  // }

  // ========= END:: event emitter function ============//

}
