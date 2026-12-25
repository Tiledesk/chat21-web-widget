import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { EventsService } from './../../../providers/events.service';

import { ConversationFooterComponent } from './../conversation-footer/conversation-footer.component';
import { VoiceImmersiveComponent } from '../voice-immersive/voice-immersive.component';

// tslint:disable-next-line:max-line-length
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild, ChangeDetectionStrategy } from '@angular/core';



// models
import { MessageModel } from 'src/chat21-core/models/message';
import { ConversationModel } from 'src/chat21-core/models/conversation';

// utils
import { v4 as uuidv4 } from 'uuid';
import { HEADER_MENU_OPTION, LOCALSTORAGE_KEYS, MAX_ATTACHMENTS, UID_SUPPORT_GROUP_MESSAGES } from 'src/app/utils/constants';
import { PendingAttachment } from 'src/chat21-core/utils/utils-attachments';
import { CHANNEL_TYPE, INFO_MESSAGE_TYPE, MSG_STATUS_SENT, TYPE_MSG_TEXT } from 'src/chat21-core/utils/constants';
import { getDateDifference } from 'src/chat21-core/utils/utils';
import { isJustRecived, isUserBanned } from 'src/chat21-core/utils/utils-message';
import { clearStoredRecipientId } from 'src/chat21-core/utils/recipient-id-storage';

// Import the resized event model

import { DomSanitizer } from '@angular/platform-browser';

import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { StarRatingWidgetService } from 'src/app/providers/star-rating-widget.service';
import { Globals, isVoiceAutoStartOn } from 'src/app/utils/globals';
import { VOICE_AUTO_START_WAIT_MS } from 'src/app/providers/voice/voice-auto-start.service';
import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';
import { ArchivedConversationsHandlerService } from 'src/chat21-core/providers/abstract/archivedconversations-handler.service';
import { ConversationHandlerBuilderService } from 'src/chat21-core/providers/abstract/conversation-handler-builder.service';
import { ConversationHandlerService } from 'src/chat21-core/providers/abstract/conversation-handler.service';
import { ConversationsHandlerService } from 'src/chat21-core/providers/abstract/conversations-handler.service';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { TypingService } from 'src/chat21-core/providers/abstract/typing.service';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { TiledeskRequestsService } from 'src/chat21-core/providers/tiledesk/tiledesk-requests.service';
import { ConversationContentComponent } from '../conversation-content/conversation-content.component';
import { checkAcceptedFile } from 'src/app/utils/utils';
import { computeConversationBadgeState } from 'src/app/utils/conversation-sender-classifier';
// import { TranslateService } from '@ngx-translate/core';

@Component({
    selector: 'chat-conversation',
    templateUrl: './conversation.component.html',
    styleUrls: ['./conversation.component.scss'],
    // tslint:disable-next-line:use-host-property-decorator
    host: { '(window:resize)': 'onResize($event)' },
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConversationComponent implements OnInit, AfterViewInit, OnChanges {
  @ViewChild('afConversationComponent') private afConversationComponent: ElementRef; // l'ID del div da scrollare
  @ViewChild('mydialog') mydialog: ElementRef;

  // @HostListener('window:resize', ['$event'])
  // ========= begin:: Input/Output values
  // @Input() elRoot: ElementRef;
  @Input() conversationId: string;
  @Input() stylesMap: Map<string, string>;
  @Input() isOpen: boolean;
  @Input() senderId: string;    // uid utente ex: JHFFkYk2RBUn87LCWP2WZ546M7d2
  @Input() isConversationArchived: boolean;
  @Output() onBackHome = new EventEmitter();
  @Output() onCloseWidget = new EventEmitter();
  @Output() onSoundChange = new EventEmitter();
  @Output() onConversationClosed = new EventEmitter<string>()
  @Output() onSignOut = new EventEmitter();
  @Output() onBeforeMessageSent = new EventEmitter();
  @Output() onAfterSendMessage = new EventEmitter<MessageModel>();
  @Output() onNewConversationInit = new EventEmitter();
  @Output() onBeforeMessageRender = new EventEmitter();
  @Output() onAfterMessageRender = new EventEmitter();
  @Output() onNewMessageCreated = new EventEmitter();
  @Output() onNewConversationButtonClicked = new EventEmitter();
  // ========= end:: Input/Output values

  // projectid: string;   // uid progetto passato come parametro getVariablesFromSettings o getVariablesFromAttributeHtml
  // channelType: string; // tipo di conversazione ( group / direct ) a seconda che recipientId contenga o meno 'group'
  // writingMessage = '';    // messaggio sta scrivendo...
  // isTypings = false;
  conversation: ConversationModel
  conversationWith: string;
  isMenuShow = false;
  isEmojiiPickerShow: boolean = false;
  
  isButtonsDisabled = true;
  // isConversationArchived = false;
  hideFooterTextReply: boolean = false;
  hideTextAreaContent: boolean = false;
  footerMessagePlaceholder: string = '';
  textInputTextArea: string;
  isTrascriptDownloadEnabled = false;
  // showContinueConversationButton: boolean = false
  // ========= begin:: gestione scroll view messaggi ======= //
  //startScroll = true; // indica lo stato dello scroll: true/false -> è in movimento/ è fermo
  isScrolling = false;
  idDivScroll = 'c21-contentScroll'; // id div da scrollare
  showBadgeScroollToBottom = false;
  messagesBadgeCount = 0;
  // ========= end:: gestione scroll view messaggi ======= //


  // ========= begin:: send image ======= //
  selectedFiles: FileList;
  // isFilePendingToUpload: Boolean = false;
  arrayFilesLoad: Array<any>;
  isFileSelected: Boolean = false;

  isOpenAttachmentPreview: Boolean = false;
  attachments: PendingAttachment[]

  // availableAgentsStatus = false; // indica quando è impostato lo stato degli agenti nel subscribe
  messages: Array<MessageModel> = [];

  // Temporary "thinking" state after a client message is sent.
  public showThinkingMessage: boolean = false;

  // Badge "ultimo messaggio ricevuto dal server" (bot/umano)
  public showLastServerSenderBadge: boolean = false;
  public lastServerSenderKind: 'bot' | 'human' | null = null;
  public lastServerSenderBadgeText: string = '';
  // Diagnostics/internal state: kind of the latest *server* message (including system).
  public latestServerMessageKind: 'bot' | 'human' | 'system' | 'unknown' = 'unknown';


  CLIENT_BROWSER: string = navigator.userAgent;

  // devo inserirle nel globals
  subscriptions: Array<any> = [];
  private unsubscribe$: Subject<void> = new Subject<void>();
  showMessageWelcome: boolean;

  // ========= begin::agent availability
  // public areAgentsAvailableText: string;
  // public areAgentsAvailable: Boolean = false;
  // ========= end::agent availability


  isIE = /msie\s|trident\//i.test(window.navigator.userAgent);
  firstScroll = true;

  // ========== begin:: DRAG & DROP =======  
  isHovering: boolean = false
  dropEvent: Event
  // ========== end:: DRAG & DROP =======

  translationMapHeader: Map<string, string>;
  translationMapFooter: Map<string, string>;
  translationMapContent: Map<string, string>;
  translationMapPreview: Map<string, string>;
  translationMapCloseChatDialog: Map<string, string>;

  // ========== begin:: typying =======
  public isTypings = false;
  public isDirect = false;
  public idUserTypingNow: string;
  public nameUserTypingNow: string;
  private setTimeoutWritingMessages;
  membersConversation = ['SYSTEM'];
  // ========== end:: typying =======

  // ========== begin:: stream audio ======= //
  public isStreamAudioActive = false;
  public isStreamAudioConnecting = false;
  /**
   * v2 voiceAutoStart with the immersive layout: the sphere screen is on from the first frame of the
   * conversation, before the composer opens the voice session (no chat in between); off once the composer
   * has tried (opened or not, see onVoiceAutoStartSettled), never later than the first message waits.
   */
  public voiceAutoStartPending = false;
  private voiceAutoStartPendingTimer?: ReturnType<typeof setTimeout>;
  // ========== end:: stream audio ======= //

  @ViewChild(ConversationFooterComponent) conversationFooter: ConversationFooterComponent
  @ViewChild(ConversationContentComponent) conversationContent: ConversationContentComponent
  @ViewChild(VoiceImmersiveComponent) private voiceImmersive?: VoiceImmersiveComponent
  conversationHandlerService: ConversationHandlerService
  conversationsHandlerService: ConversationsHandlerService
  archivedConversationsHandlerService: ArchivedConversationsHandlerService

  public isButtonUrl: boolean = false;
  public buttonClicked: any;
  public startTime: Date = new Date(); 
  private logger: LoggerService = LoggerInstance.getInstance();

  constructor(
    //public el: ElementRef,
    public g: Globals,
    public starRatingWidgetService: StarRatingWidgetService,
    public sanitizer: DomSanitizer,
    // public appComponent: AppComponent,
    public appStorageService: AppStorageService,
    public conversationHandlerBuilderService: ConversationHandlerBuilderService,
    public appConfigService: AppConfigService,
    private customTranslateService: CustomTranslateService,
    private chatManager: ChatManager,
    public typingService: TypingService,
    private tiledeskRequestService: TiledeskRequestsService,
    private changeDetectorRef: ChangeDetectorRef,
    private elementRef: ElementRef,
    private events: EventsService
  ) { }

  onResize(event){
    this.logger.debug('[CONV-COMP] resize event', event)
  }

  ngOnInit() {
    // this.initAll();
    this.logger.debug('[CONV-COMP] ngOnInit: ', this.senderId);
    this.showMessageWelcome = false;
    // voiceAutoStart + immersive: the sphere from the first frame (the conversation id comes later, in initAll)
    this.armVoiceAutoStartPending();
    // const subscriptionEndRenderMessage = this.appComponent.obsEndRenderMessage.subscribe(() => {
    //   this.ngZone.run(() => {
    //     // that.scrollToBottom();
    //   });
    // });
    // this.subscriptions.push(subscriptionEndRenderMessage);
    // this.attributes = this.setAttributes();
    // this.getTranslation();
    this.translations();
    //this.initAll();

  }

  public translations() {
    const keysHeader = [
      //'LABEL_AVAILABLE',
      //'LABEL_NOT_AVAILABLE',
      //'LABEL_TODAY',
      //'LABEL_TOMORROW',
      //'LABEL_TO',
      'LABEL_LAST_ACCESS',
      //'ARRAY_DAYS',
      //'LABEL_ACTIVE_NOW',
      'LABEL_WRITING',
      'BUTTON_CLOSE_TO_ICON', 
      'OPTIONS', 
      'PREV_CONVERSATIONS',
      'SOUND_OFF',
      'SOUND_ON',
      'DOWNLOAD_TRANSCRIPT',
      'BACK',
      'CLOSE',
      'MAXIMIZE',
      'MINIMIZE',
      'CENTER',
      'CLOSE_CHAT',
      'RESTART',
      'LOGOUT',
      'OPEN_DETAIL',
      'OPEN_IN_NEW_WINDOW'
    ];

    const keysFooter = [
      'LABEL_PLACEHOLDER',
      'GUEST_LABEL',
      'LABEL_START_NW_CONV',
      'CONTINUE',
      'EMOJI_NOT_ELLOWED',
      'ATTACHMENT',
      'EMOJI',
      'BUTTON_ATTACH_FILE',
      'BUTTON_SEND_MESSAGE',
      'BUTTON_RECORD_AUDIO',
      'BUTTON_DELETE_AUDIO',
      'BUTTON_SEND_AUDIO',
      'BUTTON_PLAY_AUDIO',
      'BUTTON_PAUSE_AUDIO',
      'SKIP_TO_COMPOSER',
      'CLOSE_CHAT',
      'CLOSE',
      'VOICE_CONNECTING',
      'VOICE_LISTENING',
      'VOICE_PROCESSING',
      'VOICE_SPEAKING',
      'VOICE_END',
      'VOICE_MUTE',
      'VOICE_UNMUTE',
      'VOICE_MUTED',
      'VOICE_IDLE_ENDING',
      'VOICE_WRITE_INSTEAD',
      'VOICE_CONVERSATION',
      'STREAM_AUDIO',
      'STREAM_AUDIO_SHORT',
      'AUDIO_RECORDING_RELEASE',
      'AUDIO_RECORDING_PRESS_TO_STOP',
      'MAX_ATTACHMENT'
    ];

    const keysContent = [
      'INFO_SUPPORT_USER_ADDED_SUBJECT',
      'INFO_SUPPORT_USER_ADDED_YOU_VERB',
      'INFO_SUPPORT_USER_ADDED_COMPLEMENT',
      'INFO_SUPPORT_USER_ADDED_VERB',
      'INFO_SUPPORT_CHAT_REOPENED',
      'INFO_SUPPORT_CHAT_CLOSED',
      'INFO_A_NEW_SUPPORT_REQUEST_HAS_BEEN_ASSIGNED_TO_YOU',
      'INFO_SUPPORT_LEAD_UPDATED',
      'INFO_SUPPORT_MEMBER_LEFT_GROUP',
      'INFO_SUPPORT_LIVE_PAGE',
      'LABEL_TODAY',
      'LABEL_TOMORROW',
      'LABEL_LOADING',
      'LABEL_THINKING',
      'LABEL_TO',
      'ARRAY_DAYS',
      'CONVERSATION_LOG_LABEL',
      'BUTTON_SCROLL_TO_BOTTOM',
      'CAROUSEL_PREVIOUS',
      'CAROUSEL_NEXT',
      'CAROUSEL_LABEL',
      'CAROUSEL_SLIDE_LABEL',
      'MESSAGE_SENDER_YOU',
      'LABEL_WRITING',
      'IMAGE_NOT_AVAILABLE',
      'MESSAGE_STATUS_SENDING',
      'MESSAGE_STATUS_SENT',
      'MESSAGE_STATUS_DELIVERED',
      'ATTACHMENTS_LABEL',
      'CLOSE',
      'VOICE_TRANSCRIBED'
    ];

    const keysPreview= [
      'BACK', 
      'CLOSE',
      'LABEL_PLACEHOLDER',
      'LABEL_PREVIEW',
      'BUTTON_CLOSE_PREVIEW',
      'BUTTON_SEND_MESSAGE',
      'BUTTON_ADD_ATTACHMENT',
      'BUTTON_REMOVE_ATTACHMENT'
    ];

    const keysCloseChatDialog= [
      'BACK', 
      'CLOSE',
      'CLOSE_CHAT',
      'CONFIRM_CLOSE_CHAT'
    ];

    
    this.translationMapHeader = this.customTranslateService.translateLanguage(keysHeader);
    this.translationMapFooter = this.customTranslateService.translateLanguage(keysFooter);
    this.translationMapContent = this.customTranslateService.translateLanguage(keysContent);
    this.translationMapPreview = this.customTranslateService.translateLanguage(keysPreview);
    this.translationMapCloseChatDialog = this.customTranslateService.translateLanguage(keysCloseChatDialog)
  }

  ngAfterViewInit() {
    this.logger.debug('[CONV-COMP] --------ngAfterViewInit: conversation-------- ');
    // this.storageService.setItem('activeConversation', this.conversation.uid);
    
    // --------------------------- //
    // after animation intro
    setTimeout(() => {
      this.initAll();
      // this.setFocusOnId('chat21-main-message-context');
      //this.updateConversationBadge();

      // this.g.currentConversationComponent = this;
      if (this.g.newConversationStart === true) {
        this.onNewConversationComponentInit();
        this.g.newConversationStart = false;
      }
      this.setSubscriptions();
      if (this.afConversationComponent) {
        this.afConversationComponent.nativeElement.focus();
      }
      // Sync initial "scroll to bottom" button/badge visibility.
      // The state is normally driven by real scroll events, but on first render
      // we might not get any scroll event -> stale UI.
      setTimeout(() => {
        try {
          const isAtBottom = this.conversationContent?.checkContentScrollPosition();
          if (typeof isAtBottom === 'boolean') {
            this.onScrollContent(isAtBottom);
          }
        } catch (e) {
          this.logger.error('[CONV-COMP] initial scroll state sync error:', e);
        }
      }, 0);
      this.isButtonsDisabled = false;
    }, 300);
  }

  ngAfterViewChecked(){
    this.changeDetectorRef.detectChanges();
  }

  ngOnChanges(changes: SimpleChanges) {
    this.logger.debug('[CONV-COMP] onChagnges', changes)
    if(this.stylesMap){
      this.elementRef.nativeElement.style.setProperty('--themeColor', this.stylesMap.get('themeColor'))
      this.elementRef.nativeElement.style.setProperty('--foregroundColor', this.stylesMap.get('foregroundColor'))
    }
    if (this.isOpen === true) {
      //this.updateConversationBadge();
      // this.scrollToBottom();
    }
    // CHECK if conversationId is changed and re-build component
    if(changes && 
        changes['conversationId'] && 
        changes['conversationId'].previousValue !== undefined && 
        (changes['conversationId'].previousValue !== changes['conversationId'].currentValue) &&
        changes['conversationId'].currentValue
      ){
      this.logger.debug("[CONV-COMP] UID CHANGESSSS", changes['conversationId'])
      this.ngOnDestroy();
      this.ngOnInit();
      this.ngAfterViewInit();
    }
  }

  updateConversationBadge() {
    this.logger.debug('[CONV-COMP] updateConversationBadge', this.conversationId, this.isConversationArchived)
    if(this.isConversationArchived && this.conversationId && this.archivedConversationsHandlerService){
      this.archivedConversationsHandlerService.setConversationRead(this.conversationId)
    }
    if (!this.isConversationArchived && this.conversationId && this.conversationsHandlerService) {
      this.conversationsHandlerService.setConversationRead(this.conversationId)
      const badgeNewConverstionNumber = this.conversationsHandlerService.countIsNew()
      this.g.setParameter('conversationsBadge', badgeNewConverstionNumber);
    }

  }

  /**
   * Backward-compat wrappers: keep component API stable while delegating
   * the sender classification logic to a pure utility module.
   */
  private refreshLastServerSenderBadge() {
    const state = computeConversationBadgeState(this.messages || [], this.senderId);
    this.latestServerMessageKind = state.latestServerMessageKind;
    this.lastServerSenderKind = state.latestNonSystemResponderKind;
    this.showLastServerSenderBadge = state.showBadge;
    this.lastServerSenderBadgeText = state.badgeText;
  }

  // (Implementation moved to src/app/utils/conversation-sender-classifier.ts)


  /**
   * do per scontato che this.userId esiste!!!
   */
  async initAll() {

    this.logger.debug('[CONV-COMP] ------ 2: setConversation ------ ');
    this.setConversation();

    this.logger.debug('[CONV-COMP] ------ 3: connectConversation ------ ');
    // this.connectConversation();
    await this.initConversationHandler();

    // After loading/connecting, compute "ultimo messaggio ricevuto dal server"
    // (excluding messages sent by the client).
    this.refreshLastServerSenderBadge();

    this.logger.debug('[CONV-COMP] ------ 4: initializeChatManager ------ ');
    //this.initializeChatManager();

    // sponziello, commentato
    // this.logger.debug('[CONV-COMP] ------ 5: setAvailableAgentsStatus ------ ');
    // this.setAvailableAgentsStatus();

    // this.logger.debug('[CONV-COMP] ------ 5: updateConversationbage ------ ');
    // this.updateConversationBadge();

    
    // this.getConversationDetail((isConversationArchived) => {
    //   this.logger.debug('[CONV-COMP] ------ 6: updateConversationbage ------ ');
    //   this.updateConversationBadge();
    //   return;
    // }) //check if conv is archived or not
    // this.checkListMessages();

    this.logger.debug('[CONV-COMP] ------ 5: getConversationDetail ------ ', this.conversationId);
    await this.getConversationDetail();
    
    
    this.logger.debug('[CONV-COMP] ------ 6: updateConversationBadge ------ ');
    this.updateConversationBadge();

    if(this.g.customAttributes){
      this.updateUserInfo(this.g.customAttributes)
    }

    this.logger.debug('[CONV-COMP] ------ 7: initializeTyping()', this.conversationId)
    this.initializeTyping();
  }

  /**
   * @description get detail of conversation by uid and then return callback with conversation status
   * @param callback
   * @returns isConversationArchived (status conversation archived: boolean) 
   */
  getConversationDetail_old(callback:(isConversationArchived: boolean)=>void){
    // if(!this.isConversationArchived){ 
    //get conversation from 'conversations' firebase node
    this.logger.debug('[CONV-COMP] getConversationDetail: isConversationArchived???', this.isConversationArchived, this.conversationWith)
    this.conversationsHandlerService.getConversationDetail(this.conversationWith, (conv)=>{
      this.logger.debug('[CONV-COMP] getConversationDetail: conversationsHandlerService ', this.conversationWith, conv, this.isConversationArchived)
      if(conv){
        this.conversation = conv;
        // let duration = getDateDifference(new Date(+this.conversation.timestamp * 1000) , new Date(1661439632 * 1000))
        this.isConversationArchived = false;
        callback(this.isConversationArchived)
      }
      if(!conv){
        //get conversation from 'archivedconversations' firebase node
        this.logger.debug('[CONV-COMP] getConversationDetail: conv not exist --> search in archived list', this.isConversationArchived, this.conversationWith)
        this.archivedConversationsHandlerService.getConversationDetail(this.conversationWith, (conv)=>{
          this.logger.debug('[CONV-COMP] getConversationDetail: archivedConversationsHandlerService', this.conversationWith, conv, this.isConversationArchived)
          if(conv){
            this.conversation = conv;
            this.isConversationArchived = true;
            /**calc time difference between now and last conversation timestamp to allow "Continue" button */
            // let duration = getDateDifference(this.conversation.timestamp, Date.now())
            // duration.hours < this.g.continueConversationBeforeTime? this.showContinueConversationButton = true: this.showContinueConversationButton = false
            callback(this.isConversationArchived)
          }else if(!conv) {
            callback(null);
          }
        })
      }
    });
  }

  /**
   * @description get detail of conversation by uid and then return callback with conversation status
   * @param callback
   * @returns isConversationArchived (status conversation archived: boolean) 
   */
  async getConversationDetail(): Promise<boolean | null> {
    this.logger.debug('[CONV-COMP] getConversationDetail: isConversationArchived???', this.isConversationArchived, this.conversationWith);
  
    const conv = await new Promise<any>((resolve) => {
      this.conversationsHandlerService.getConversationDetail(this.conversationWith, resolve);
    });

    if (conv) {
      this.logger.debug('[CONV-COMP] getConversationDetail: conversationsHandlerService ', this.conversationWith, conv, this.isConversationArchived);
      this.conversation = conv;
      this.isConversationArchived = false;
      return this.isConversationArchived;
    }
  
    this.logger.debug('[CONV-COMP] getConversationDetail: conv not exist --> search in archived list', this.isConversationArchived, this.conversationWith);
  
    const archivedConv = await new Promise<any>((resolve) => {
      this.archivedConversationsHandlerService.getConversationDetail(this.conversationWith, resolve);
    });
  
    if (archivedConv) {
      this.logger.debug('[CONV-COMP] getConversationDetail: archivedConversationsHandlerService', this.conversationWith, archivedConv, this.isConversationArchived);
      this.conversation = archivedConv;
      this.isConversationArchived = true;
      return this.isConversationArchived;
    }

    //   //FALLBACK TO TILEDESK
    let requestsFetchFailed = false;
    const requests_list = await this.tiledeskRequestService.getMyRequests().catch(err => {
      this.logger.error('[CONV-COMP] getConversationDetail: error getting request from Tiledesk', err);
      requestsFetchFailed = true;
      return { requests: [] }
    });
    if (requestsFetchFailed) {
      this.isConversationArchived = true;
      return this.isConversationArchived;
    }

    if (requests_list && requests_list.requests.length > 0) {
      this.logger.debug('[CONV-COMP] getConversationDetail: request exist on Tiledesk', requests_list);
      const conversation = requests_list.requests.find((request) => request.request_id === this.conversationId);
      if (conversation) {
        this.isConversationArchived = false;
        return this.isConversationArchived;
      }
      this.logger.debug('[CONV-COMP] getConversationDetail: request NOT EXIST on Tiledesk', requests_list);
      this.isConversationArchived = true;
      return this.isConversationArchived;
    }

    const isNewlyCreated = !!this.g.newlyCreatedConversationId && this.g.newlyCreatedConversationId === this.conversationId;
    if (isNewlyCreated) {
      // Brand-new conversation that hasn't sent its first message yet (no request
      // record exists server-side until then): keep compose box open.
      this.isConversationArchived = false;
      return null;
    }

    // Restored conversation not found in live list, archived list, or Tiledesk's request list
    // (e.g. deleted from DB by retention): mark as archived and clear stored recipientId.
    this.isConversationArchived = true;
    clearStoredRecipientId(this.appStorageService);
    return this.isConversationArchived;
  }

  /**
    * this.g.recipientId:
    * this.g.senderId:
    * this.g.channelType:
    * this.g.tenant
    * 1 - setto channelTypeTEMP ( group / direct )
    *    a seconda che recipientId contenga o meno 'group'
    * 2 - setto conversationWith
    * 2 - setto conversationWith
    *    uguale a recipientId se esiste
    *    uguale al senderId nel this.storageService se esiste
    *    generateUidConversation
  */
  private setConversation() {
    const recipientId = this.g.recipientId;
    const channelType = this.g.channelType;
    this.logger.debug('[CONV-COMP] setConversation recipientId::: ', recipientId, channelType, this.g.recipientId);
    if ( !recipientId ) { this.g.setParameter('recipientId', this.setRecipientId()); }
    if ( !channelType ) { this.g.setParameter('channelType', this.setChannelType()); }
    const previousConversationWith = this.conversationWith;
    this.conversationWith = recipientId as string;
    if (this.conversationWith !== previousConversationWith) {
      this.armVoiceAutoStartPending();
    }
    this.logger.debug('[CONV-COMP] setConversation conversation::: ', this.conversation);
    if (!this.conversation) {
      // this.conversation = new ConversationModel(
      //   recipientId,
      //   {},
      //   channelType,
      //   true,
      //   '',
      //   recipientId,
      //   this.g.recipientFullname,
      //   this.senderId,
      //   this.g.userFullname,
      //   '0',
      //   0,
      //   TYPE_MSG_TEXT,
      //   '',
      //   '',
      //   '',
      //   '',
      //   0,
      //   false
      //   );
      this.conversation = new ConversationModel(
        recipientId,
        this.g.attributes,
        channelType,
        this.g.recipientFullname,
        this.conversationWith,
        recipientId,
        this.g.recipientFullname,
        '',
        true,
        '',
        '',
        this.senderId,
        '',
        this.g.userFullname,
        '0',
        '',
        true,
        '',
        '',
        false,
        'text',
        false)
    }
  }


  /**
   *
   */
  private setRecipientId() {
    let recipientIdTEMP: string;
    const senderId = this.senderId;
    recipientIdTEMP = this.appStorageService.getItem(senderId);
    if (!recipientIdTEMP) {
      // questa deve essere sincrona!!!!
      // recipientIdTEMP = UID_SUPPORT_GROUP_MESSAGES + uuidv4(); >>>>>OLD 
      recipientIdTEMP = UID_SUPPORT_GROUP_MESSAGES + this.g.projectid + '-' + uuidv4().replace(/-/g, '');
      this.logger.debug('[CONV-COMP] recipitent', recipientIdTEMP)
      //recipientIdTEMP = this.messagingService.generateUidConversation(senderId);
    }
    return recipientIdTEMP;
  }

  /**
   *
   */
  private setChannelType() {
    let channelTypeTEMP = CHANNEL_TYPE.GROUP;
    const projectid = this.g.projectid;
    if (this.g.recipientId && this.g.recipientId.indexOf('group') !== -1) {
      channelTypeTEMP = CHANNEL_TYPE.GROUP;
    } else if (!projectid) {
      channelTypeTEMP = CHANNEL_TYPE.DIRECT;
    }
    return channelTypeTEMP;
  }


   /**
   * recupero da chatManager l'handler
   * se NON ESISTE creo un handler e mi connetto e lo memorizzo nel chatmanager
   * se ESISTE mi connetto
   * carico messaggi
   * attendo x sec se nn arrivano messaggi visualizzo msg welcome
   */
  async initConversationHandler() {
    const tenant = this.g.tenant;
    this.messages = [];
    //TODO-GAB: da sistemare loggedUser in firebase-conversation-handler.service
    const loggedUser = { uid: this.senderId}
    const conversationWithFullname = this.g.recipientFullname; // TODO-GAB: risulta null a questo punto
    this.logger.debug('[CONV-COMP] initconversation NEWWW', loggedUser, conversationWithFullname, tenant)
    this.showMessageWelcome = false;
    const handler: ConversationHandlerService = this.chatManager.getConversationHandlerByConversationId(this.conversationWith);
    this.logger.debug('[CONV-COMP] DETTAGLIO CONV - handler **************', handler, this.conversationWith);
    if (!handler) {
      this.conversationHandlerService = this.conversationHandlerBuilderService.build();
      await this.conversationHandlerService.initialize(
        this.conversationWith,
        conversationWithFullname,
        loggedUser,
        tenant,
        this.translationMapContent,
        this.g.showInfoMessage
      );
      this.conversationHandlerService.connect();
      this.logger.debug('[CONV-COMP] DETTAGLIO CONV - NEW handler **************', this.conversationHandlerService);
      this.messages = this.conversationHandlerService.messages;
      
      /* SEND FIRST MESSAGE if preChatForm has 'firstMessage' key */ 
      this.sendFirstMessagePreChatForm()
      // this.sendLivePage()

      this.logger.debug('[CONV-COMP] DETTAGLIO CONV - messages **************', this.messages);
      this.chatManager.addConversationHandler(this.conversationHandlerService);

      // attendo un secondo e poi visualizzo il messaggio se nn ci sono messaggi
      const that = this;
      setTimeout( () => {
        if (!that.messages || that.messages.length === 0) {
          //this.showIonContent = true;
          that.showMessageWelcome = true;
          // that.sendFirstMessage()
          that.logger.debug('[CONV-COMP] setTimeout ***', that.showMessageWelcome);
        }
      }, 8000);

    } else {
      this.logger.debug('[CONV-COMP] NON ENTRO ***', this.conversationHandlerService, handler);
      this.conversationHandlerService = handler;
      this.messages = this.conversationHandlerService.messages;
      // sicuramente ci sono messaggi
      // la conversazione l'ho già caricata precedentemente
      // mi arriva sempre notifica dell'ultimo msg (tramite BehaviorSubject)
      // scrollo al bottom della pagina
    }
    this.logger.debug('[CONV-COMP] CONVERSATION MESSAGES ' + this.messages );

    //retrive active and archived conversations-handler service
    this.conversationsHandlerService = this.chatManager.conversationsHandlerService
    this.archivedConversationsHandlerService = this.chatManager.archivedConversationsService

  }

  /**
   *  se nel preChatForm c'è una chiave 'firstMessage'
   *  e la conversazione non ha altri messaggi, invio il firstMessage
   *  del preChatForm appena compilato
   */
  sendFirstMessagePreChatForm(){
    setTimeout(() => {
      if(this.messages && this.messages.length === 0){
        this.logger.debug('[CONV-COMP] sendFirstMessage: messages + attributes ',this.messages, this.g.attributes)
        if(this.g.attributes && this.g.attributes.preChatForm && this.g.attributes.preChatForm.firstMessage){
          const firstMessage = this.g.attributes.preChatForm.firstMessage
          this.conversationFooter.sendMessage(firstMessage, TYPE_MSG_TEXT, this.g.attributes) 
        }
        // v2 home: the suggested question picked, sent as the user's message (as if typed), only in the
        // new conversation it was picked for
        if (this.isPendingFirstMessageMine()) {
          this.conversationFooter.sendMessage(this.g.pendingFirstMessage, TYPE_MSG_TEXT)
        }
      }
      // sent or not (the conversation already had messages), it is not sent a second time
      if (this.isPendingFirstMessageMine()) {
        this.g.pendingFirstMessage = null
        this.g.pendingFirstMessageRecipient = null
      }
    }, 1000);
  }

  /** a picked suggested question waits for this conversation (the new one created for it) */
  private isPendingFirstMessageMine(): boolean {
    return !!this.g.pendingFirstMessage && !!this.conversationWith && this.g.pendingFirstMessageRecipient === this.conversationWith;
  }

  /**
   * allow widget to send Live info about the current page where the user is located (sourcePage and sourceTitle)
   *  NOT IN USE
   */
  sendLivePage(){
    setTimeout(() => {
      const message= 'Moved to: [' + this.g.attributes.sourceTitle + '](' +  this.g.attributes.sourcePage + ')'
      const attributes={
        subtype: 'info/support',
        messagelabel: {key: INFO_MESSAGE_TYPE.LIVE_PAGE}
      }
      this.logger.debug('[CONV-COMP] sendLivePage --> attributes+message', attributes, message)
      this.conversationFooter.sendMessage(message, TYPE_MSG_TEXT, null, attributes);
    }, 1000);
    
  }


  initializeTyping() {
    this.logger.debug('[CONV-COMP] membersconversation', this.membersConversation)
    this.membersConversation.push(this.senderId)
    //this.setSubscriptions();
    this.typingService.isTyping(this.conversationId, this.senderId, this.isDirect);
    
  }

  /** */
  subscribeTypings(data: any) {
    const that = this;
    try {
      const key = data.uidUserTypingNow;
      const waitTime = data.waitTime
      this.nameUserTypingNow = null;
      this.idUserTypingNow = null;

      if (data.nameUserTypingNow) {
        this.nameUserTypingNow = data.nameUserTypingNow;
      }
      if (data.uidUserTypingNow){
        this.idUserTypingNow = data.uidUserTypingNow
      }
      this.logger.debug('[CONV-COMP] subscribeTypings data:', data);
      const userTyping = this.membersConversation.includes(key);
      if ( !userTyping && key) {
        this.isTypings = true;
        setTimeout(function () {
          that.conversationContent.scrollToBottom();
        }, 0);
        // clearTimeout(this.setTimeoutWritingMessages);
        this.setTimeoutWritingMessages = setTimeout(() => {
            that.isTypings = false;
        }, waitTime);
        // this.initiTimeout(waitTime)
      }
    } catch (error) {
      this.logger.error('[CONV-COMP] error: ', error);
    }

  }

  initiTimeout(waitTime){
    const that = this;
    this.setTimeoutWritingMessages = setTimeout(() => {
      that.isTypings = false;
    }, waitTime);
  }

  resetTimeout(){
    this.isTypings = false
    this.setTimeoutWritingMessages = null;
    clearTimeout(this.setTimeoutWritingMessages)
  }

  /**
   * imposto le sottoscrizioni
   * 1 - conversazione chiusa (CHAT CHIUSA)
   * 2 - nuovo messaggio
   */
  setSubscriptions() {
    const that = this;
    let subscribtion: any;
    let subscribtionKey: string;

    subscribtionKey = 'starRating';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if (!subscribtion) {
      this.starRatingWidgetService.setOsservable(false);
      // CHIUSURA CONVERSAZIONE (ELIMINAZIONE UTENTE DAL GRUPPO)
      // tslint:disable-next-line:max-line-length
      this.logger.debug('[CONV-COMP] setSubscriptions!!!! StartRating', this.starRatingWidgetService.obsCloseConversation.value);
      subscribtion = this.starRatingWidgetService.obsCloseConversation.pipe(takeUntil(this.unsubscribe$)).subscribe(isOpenStartRating => {
        this.logger.debug('[CONV-COMP] startratingggg', isOpenStartRating)
        that.g.setParameter('isOpenStartRating', isOpenStartRating);
        if (isOpenStartRating === false) {
          this.logger.debug('[CONV-COMP] NOT OPEN StartRating **');
        } else if (isOpenStartRating === true) {
          this.logger.debug('[CONV-COMP] OPEN StartRating **');
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }


    subscribtionKey = 'messageAdded';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if (!subscribtion) {
      this.logger.debug('[CONV-COMP] ***** add messageAdded *****',  this.conversationHandlerService);
      subscribtion = this.conversationHandlerService.messageAdded.pipe(takeUntil(this.unsubscribe$)).subscribe((msg: MessageModel) => {
        this.logger.debug('[CONV-COMP] ***** DETAIL messageAdded *****', msg);
        if (msg) {
          if (msg.sender !== this.senderId) {
            this.showThinkingMessage = false;
          }

          if (this.isStreamAudioActive && msg.sender !== this.senderId) {
            this.conversationFooter?.interruptStreamDueToPeerMessage();
            // voiceIdleTimeout: a message received, the time without messages starts again
            this.conversationFooter?.noteVoiceActivity();
          }

          that.newMessageAdded(msg);
          // Update badge based on the latest message received from the server.
          // We rely on `messages` being kept in-sync by the conversation handler.
          that.refreshLastServerSenderBadge();
          this.checkMessagesLegntForTranscriptDownloadMenuOption();
          this.resetTimeout();
          
          /** publish onMessageCreated only if status is >= 100 */
          if(msg.status >= MSG_STATUS_SENT){
            this.onNewMessageCreated.emit(msg)
          }
          // this.updateLeadInfo(msg);
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'conversationsRemoved';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if(!subscribtion){

      subscribtion = this.chatManager.conversationsHandlerService.conversationRemoved.pipe(takeUntil(this.unsubscribe$)).subscribe((conversation) => {
        this.logger.debug('[CONV-COMP] ***** DATAIL conversationsRemoved *****', conversation, this.conversationWith, this.isConversationArchived);
        if(conversation && conversation.uid === this.conversationWith){
          this.isConversationArchived = true;
          this.g.nativeRating? this.starRatingWidgetService.setOsservable(true): null; //if nativeRating is true, open starRatingComponent, otherwize do nothing
          this.g.nativeRating? null: this.onConversationClosed.emit(conversation.uid) //if nativeRating is false, when conversation in archived -> manually back to home
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'conversationsChanged';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if(!subscribtion){

      subscribtion = this.chatManager.conversationsHandlerService.conversationChanged.pipe(takeUntil(this.unsubscribe$)).subscribe((conversation) => {
        this.logger.debug('[CONV-COMP] ***** DATAIL conversationsChanged *****', conversation, this.conversationWith, this.isConversationArchived);
        if(conversation && conversation.recipient === this.g.senderId && isUserBanned(conversation)){
          return;
        }
        if(conversation && conversation.sender !== this.senderId){
          const checkContentScrollPosition = that.conversationContent.checkContentScrollPosition();
          if(checkContentScrollPosition && conversation.is_new){ //update conversation if scroolToBottom is to the end
            this.logger.debug('[CONV-COMP] updateConversationBadge...')
            that.updateConversationBadge();
          }
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'conversationsAdded';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if(!subscribtion){

      subscribtion = this.chatManager.conversationsHandlerService.conversationChanged.pipe(takeUntil(this.unsubscribe$)).subscribe((conversation) => {
        this.logger.debug('[CONV-COMP] ***** DATAIL conversationsChanged *****', conversation, this.conversationWith, this.isConversationArchived);
        if(conversation && conversation.recipient === this.conversationId){
          this.isConversationArchived = false
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'messageWait';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if (!subscribtion) {
      this.logger.debug('[CONV-COMP] ***** add messageWait *****',  this.conversationHandlerService);
      subscribtion = this.conversationHandlerService.messageWait.pipe(takeUntil(this.unsubscribe$)).subscribe((data: any) => {
        this.logger.debug('[CONV-COMP] ***** DETAIL messageWait *****', data);
        if (data && data.waitTime && data.waitTime !== 0) {
          const isTypingUid = data.uid; //support-group-...
          if (this.conversationId === isTypingUid) {
            that.subscribeTypings(data);
          }
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'messageInfo';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if (!subscribtion) {
      this.logger.debug('[CONV-COMP] ***** add messageInfo *****',  this.conversationHandlerService);
      subscribtion = this.conversationHandlerService.messageInfo.pipe(takeUntil(this.unsubscribe$)).subscribe((data: any) => {
        this.logger.debug('[CONV-COMP] ***** DETAIL messageInfo *****', data);
        if(data){
          this.updateLeadInfo(data)
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'conversationTyping';
    subscribtion = this.subscriptions.find(item => item.key === subscribtionKey);
    if (!subscribtion) {
      subscribtion =  this.typingService.BSIsTyping.pipe(takeUntil(this.unsubscribe$)).subscribe((data: any) => {
        this.logger.debug('[CONV-COMP] ***** BSIsTyping *****', data);
        if (data) {
          const isTypingUid = data.uid; //support-group-...
          if (this.conversationId === isTypingUid) {
            that.subscribeTypings(data);
          }
        }
      });
      const subscribe = {key: subscribtionKey, value: subscribtion };
      this.subscriptions.push(subscribe);
    }

    subscribtionKey = 'lastMessage:attachmentButtonClicked';
    this.events.subscribe('lastMessage:attachmentButtonClicked', (event: any) => {
        this.logger.debug('[CONV-COMP] ***** lastMessage:attachmentButtonClicked *****', event);
        if (event) {
          const conversationUid = event.message.conversation_with; //support-group-...
          if(this.conversationId === conversationUid){
            this.onAttachmentButtonClicked(event)
          }
        }
    });


  }

  checkMessagesLegntForTranscriptDownloadMenuOption(){
    if(this.messages.length > 1 && this.g.allowTranscriptDownload){
      this.isTrascriptDownloadEnabled = true
    }
  }
  // NUOVO MESSAGGIO!!
  /**
   * se:          non sto già scrollando oppure il messaggio l'ho inviato io -> scrollToBottom
   * altrimenti:  se esiste scrollMe (div da scrollare) verifico la posizione
   *  se:         sono alla fine della pagina scrollo alla fine
   *  altrimenti: aumento il badge
   */
  newMessageAdded(msg){
    const that = this;
    const senderId = that.senderId;
    if (msg.sender === senderId) { //caso in cui sender manda msg
      that.logger.debug('[CONV-COMP] *A1-------');
      setTimeout(function () {
        that.conversationContent.scrollToBottom();
      }, 200);
    } else if (msg.sender !== senderId) { //caso in cui operatore manda msg
      const checkContentScrollPosition = that.conversationContent.checkContentScrollPosition();
      if (checkContentScrollPosition) {
        that.logger.debug('[CONV-COMP] *A2-------');
        // https://developer.mozilla.org/it/docs/Web/API/Element/scrollHeight
        setTimeout(function () {
          that.conversationContent.scrollToBottom();
        }, 200);
      } else {
        that.logger.debug('[CONV-COMP] *A3-------');
        that.messagesBadgeCount++;
        // that.soundMessage(msg.timestamp);
      }

      // check if sender can reply --> set footer active/disabled
      if(msg.attributes && msg.attributes['disableInputMessage']){
        this.hideFooterTextReply = msg.attributes['disableInputMessage']
        
      } else if (msg.attributes && !msg.attributes['disableInputMessage']) {
        this.hideFooterTextReply = false
      }

      // check if footer text placebolder exist --> set new footer text placeholder
      if(msg.attributes && msg.attributes['inputMessagePlaceholder']) {
        this.footerMessagePlaceholder = msg.attributes['inputMessagePlaceholder']
      }else {
        this.footerMessagePlaceholder = '';
      }

      //check if redirect message is present inside message object 
      if(msg.type === 'redirect' && isJustRecived(this.startTime.getTime(), msg.timestamp)){
        let button = { link: msg.metadata.src, target: msg.metadata.target}
        this.openLink(button)
      }
    }

  }

  updateLeadInfo(msg){
    //check if user has changed userFullname and userEmail
    if (msg.attributes && msg.attributes['updateUserFullname']) {
      const userFullname = msg.attributes['updateUserFullname'];
      this.logger.debug('[CONV-COMP] newMessageAdded --> updateUserFullname', userFullname)
      this.g.setAttributeParameter('userFullname', userFullname);
      this.g.setParameter('userFullname', userFullname);
      this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(this.g.attributes));
    }
    if (msg.attributes && msg.attributes['updateUserEmail']) {
      const userEmail = msg.attributes['updateUserEmail'];
      this.logger.debug('[CONV-COMP] newMessageAdded --> userEmail', userEmail)
      this.g.setAttributeParameter('userEmail', userEmail);
      this.g.setParameter('userEmail', userEmail);
      this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(this.g.attributes));
    }
  }

  updateUserInfo(customAttributes){
    if (customAttributes && customAttributes['userFullname']) {
      const userFullname = customAttributes['userFullname'];
      this.logger.debug('[CONV-COMP] updateUserInfo --> userFullname', userFullname)
      this.g.setAttributeParameter('userFullname', userFullname);
      this.g.setParameter('userFullname', userFullname);
    }
    if (customAttributes && customAttributes['userEmail']) {
      const userEmail = customAttributes['userEmail'];
      this.logger.debug('[CONV-COMP] updateUserInfo --> userEmail', userEmail)
      this.g.setAttributeParameter('userEmail', userEmail);
      this.g.setParameter('userEmail', userEmail);
    }
    this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(this.g.attributes));
  }

  

 /**
  * Programmatically moves keyboard focus to the message composer textarea.
  * Wired to the visible-on-focus skip link in conversation.component.html (WCAG 2.4.1 Bypass Blocks).
  */
 skipToCompose() {
   try {
     const textarea = document.getElementById('chat21-main-message-context') as HTMLTextAreaElement | null;
     if (textarea) {
       textarea.focus();
     }
   } catch(e) {
     this.logger.warn('[CONV-COMP] skipToCompose error', e);
   }
 }

 scrollToBottom() {
  this.conversationContent.scrollToBottom();
  // const that = this;
  //  try {
  //   that.isScrolling = true;
  //   const objDiv = document.getElementById(that.idDivScroll) as HTMLElement;
  //   // const element = objDiv[0] as HTMLElement;
  //   setTimeout(function () {

  //     if (that.isIE === true || withoutAnimation === true || that.firstScroll === true) {
  //       objDiv.parentElement.classList.add('withoutAnimation');
  //     } else {
  //       objDiv.parentElement.classList.remove('withoutAnimation');
  //     }
  //     objDiv.parentElement.scrollTop = objDiv.scrollHeight;
  //     objDiv.style.opacity = '1';
  //     that.firstScroll = false;
  //   }, 0);
  // } catch (err) {
  //   that.g.wdLog(['> Error :' + err]);
  // }
  // that.isScrolling = false;
 }

  // ========= end:: functions scroll position ======= //


  // =========== BEGIN: event emitter function ====== //
  /** CALLED BY: conv-header component */
  onBackHomeFN() {
    //this.storageService.removeItem(LOCALSTORAGE_KEYS.ACTIVE_CONVERSATION);
    //this.g.setParameter('activeConversation', null, false);
    this.onBackHome.emit();
  }
  /** CALLED BY: conv-header component */
  onCloseWidgetFN() {
    //this.g.setParameter('activeConversation', null, false);
    /** remove Min/Max/fullscreen css classes */
    var tiledeskDiv = this.g.windowContext.window.document.getElementById('tiledeskdiv') 
    tiledeskDiv.classList.remove('max-size')
    tiledeskDiv.classList.remove('min-size')
    tiledeskDiv.classList.remove('top-size')

    this.onCloseWidget.emit();
  }
  /** CALLED BY: conv-header component */
  onSoundChangeFN(soundEnabled){
    this.onSoundChange.emit(soundEnabled)
  }
  /** CALLED BY: conv-header component */
  onCloseChat(){
    this.logger.debug('[CONV-COMP] close chat with uid ', this.conversation.uid, this.conversationId)
    this.mydialog.nativeElement.showModal();
    // this.isClosingConversation = false;
    this.isMenuShow = false
  }
  /** CALLED BY: confirm-close modal component */
  onCloseDialog(event: {type: string, data: any}){
    this.logger.debug('[CONV-COMP] onCloseDialog data returned ', event)
    switch(event.type){
      case 'back':
        this.mydialog.nativeElement.close()
        break;
      case 'confirm':
        this.tiledeskRequestService.closeSupportGroup(this.conversationId).then(data => {
          if(data === 'closed'){
            this.mydialog.nativeElement.close();
            clearStoredRecipientId(this.appStorageService);
            this.logger.debug('[CONV-COMP] chat closed successfully with uid ', this.conversationId) 
          }
        }).catch(error => {
          this.logger.error('[CONV-COMP] ERROR while closing chat with id: ', this.conversationId, error)
        })
        break;
    }
    
    
  }

  /** CALLED BY: conv-header component */
  onRestartChat(){
    //restart SAME conversation calling /start againg
    let attributes = {
      subtype: 'info',
      action: 'start',
      ... this.g.attributes
    }
    this.conversationFooter.sendMessage('/start', TYPE_MSG_TEXT, null, attributes) 

    // this.hideTextAreaContent = true
  }
  /** CALLED BY: conv-header component */
  onWidgetSizeChange(mode: any){
    if (this.g?.isMobile) {
      this.g.fullscreenMode = true;
      this.g.size = 'max';
      this.isMenuShow = false;
      return;
    }

    const normalize = (val: any): 'min' | 'max' | 'top' => {
      const v = (typeof val === 'string') ? val.toLowerCase().trim() : '';
      return (v === 'min' || v === 'max' || v === 'top') ? (v as any) : 'min';
    };

    const normalizedMode = normalize(mode);
    const tiledeskDiv = this.g.windowContext?.window?.document?.getElementById('tiledeskdiv');
    if(!tiledeskDiv){
      this.g.size = normalizedMode;
      this.isMenuShow = false;
      return;
    }

    this.g.size = normalizedMode;
    const parent = tiledeskDiv.parentElement as HTMLElement | null;
    if(normalizedMode==='max'){
        this.restoreInlinePositionStylesForPopup(tiledeskDiv);
        tiledeskDiv.classList.add('max-size')
        tiledeskDiv.classList.remove('min-size')
        tiledeskDiv.classList.remove('top-size')
        if(parent) parent.classList.remove('overlay--popup');
    } else if(normalizedMode==='min'){
        this.restoreInlinePositionStylesForPopup(tiledeskDiv);
        tiledeskDiv.classList.add('min-size')
        tiledeskDiv.classList.remove('max-size')
        tiledeskDiv.classList.remove('top-size')
        if(parent) parent.classList.remove('overlay--popup');
    } else if(normalizedMode=== 'top'){
        // Remove inline positioning so CSS can control centering without needing `!important`.
        // this.clearInlinePositionStylesForPopup(tiledeskDiv);
        tiledeskDiv.classList.add('top-size')
        tiledeskDiv.classList.remove('max-size')
        tiledeskDiv.classList.remove('min-size')
        if(parent) parent.classList.add('overlay--popup');
    }

    // Persist user-driven size changes so, when `size` is not specified via URL/settings,
    // GlobalSettingsService can restore it from storage (it already loads `size` from storage).
    try{
      this.appStorageService.setItem(LOCALSTORAGE_KEYS.SIZE, normalizedMode);
    }catch(e){
      this.logger.warn('[CONV-COMP] onWidgetSizeChange > cannot persist size', e);
    }

    this.isMenuShow = false;
  }

  // private clearInlinePositionStylesForPopup(tiledeskDiv: HTMLElement) {
  //   tiledeskDiv.style.removeProperty('left');
  //   tiledeskDiv.style.removeProperty('right');
  //   tiledeskDiv.style.removeProperty('top');
  //   tiledeskDiv.style.removeProperty('bottom');
  // }

  private restoreInlinePositionStylesForPopup(tiledeskDiv: HTMLElement) {
    const marginX = this.g.isMobile ? this.g.mobileMarginX : this.g.marginX;
    const marginY = this.g.isMobile ? this.g.mobileMarginY : this.g.marginY;

    if (this.g.align === 'left') {
      tiledeskDiv.style.left = marginX;
      tiledeskDiv.style.removeProperty('right');
    } else {
      tiledeskDiv.style.right = marginX;
      tiledeskDiv.style.removeProperty('left');
    }
    tiledeskDiv.style.bottom = marginY;
    tiledeskDiv.style.removeProperty('top');
  }


  /** CALLED BY: conv-header component */
  onSignOutFN(event){
    this.onSignOut.emit(true)
  }

  /** CALLED BY: conv-header conv-content component */
  onMenuOptionClick(event){
    switch(event){
      case HEADER_MENU_OPTION.LOGOUT:
        this.onSignOut.emit(true)
        break;
      case HEADER_MENU_OPTION.VOLUME_ON:{
        let soundEnabled = true
        this.onSoundChange.emit(soundEnabled)
        break;
      }
      case HEADER_MENU_OPTION.VOLUME_OFF:{
        let soundEnabled = false
        this.onSoundChange.emit(soundEnabled)
        break;
      }
      case HEADER_MENU_OPTION.TRANSCRIPT:
        break;
      case HEADER_MENU_OPTION.CLOSE:
        this.onCloseChat()
        break;
      case HEADER_MENU_OPTION.DETAIL:
        //TODO
        break;
      case HEADER_MENU_OPTION.RESTART:
        this.onRestartChat()
        break;
      case HEADER_MENU_OPTION.MAXIMIZE:
        this.onWidgetSizeChange('max')
        break;
      case HEADER_MENU_OPTION.MINIMIZE:
        this.onWidgetSizeChange('min')
        break;
      case HEADER_MENU_OPTION.TOP:
        this.onWidgetSizeChange('top')
        break;
    }
  }
  /** CALLED BY: conv-header conv-content component */
  onMenuOption(event:boolean){
    this.isMenuShow = event;
    this.conversationFooter.removeFocusOnId('chat21-main-message-context')
  }

  /** CALLED BY: conv-content component */
  onBeforeMessageRenderFN(event){
    this.onBeforeMessageRender.emit(event)
  }
  /** CALLED BY: conv-content component */
  onAfterMessageRenderFN(event){
    this.onAfterMessageRender.emit(event)
  }
  /** CALLED BY: conv-content component */
  onAttachmentButtonClicked(event: any) {
    this.logger.debug('[CONV-COMP] eventbutton', event)
    if (!event || !event.target.type) {
      return;
    }
    switch (event.target.type) {
      case 'url':
        try {
          this.openLink(event.target.button);
        } catch (err) {
          this.logger.error('[CONV-COMP] url > Error :' + err);
        }
        return;
      case 'action':
        try {
          this.actionButton(event.target.button);
        } catch (err) {
          this.logger.error('[CONV-COMP] action > Error :' + err);
        }
        return false;
      case 'text':
        try{
          const text = event.target.button.value
          const metadata = { 'button': true };
          this.conversationFooter.sendMessage(text, TYPE_MSG_TEXT, metadata);
        }catch(err){
          this.logger.error('[CONV-COMP] text > Error :' + err);
        }
      default: return;
    }
  }

  /** CALLED BY: conv-content component */
  onScrollContent(event: boolean){
    this.showBadgeScroollToBottom = !event;
    this.logger.debug('[CONV-COMP] scroool eventtt', event)
    //se sono alla fine (showBadgeScroollBottom === true) allora imposto messageBadgeCount a 0
    if(!this.showBadgeScroollToBottom){
      this.messagesBadgeCount = 0;
      this.updateConversationBadge();
    }
    
  }

  /** CALLED BY: conv-internal-frame component */
  onOpenExternalFrame(event){
    window.open(event.link, '_blank');
  }
  /** CALLED BY: conv-internal-frame component */
  onCloseInternalFrame(event){
    this.isButtonUrl = false
    this.buttonClicked = null;
    this.restoreDefaultWidgetSize();
  }

  /** CALLED BY: conv-preview component */
  onSendAttachment(messageText: string){
    this.isOpenAttachmentPreview = false
    // tutti gli allegati in un solo messaggio (attributes.attachments)
    this.conversationFooter.uploadAttachments(this.attachments || [], messageText)
  }
  /** CALLED BY: conv-preview component: altri file scelti dall'anteprima */
  onAddAttachments(files: FileList | File[]){
    this.conversationFooter.detectFiles({ target: { files } })
  }
  /** CALLED BY: conv-preview component: toglie un allegato; se non ne restano chiude l'anteprima */
  onRemoveAttachment(index: number){
    this.attachments = (this.attachments || []).filter((_, i) => i !== index)
    if (this.attachments.length === 0) {
      this.onCloseModalPreview()
    }
  }
  /** CALLED BY: conv-preview component */
  onCloseModalPreview(){
    this.isOpenAttachmentPreview = false
    this.conversationFooter.isFilePendingToUpload = false;
    this.logger.debug('[CONV-COMP] onCloseModalPreview::::', this.isOpenAttachmentPreview, this.conversationFooter)
  }
  
  /** CALLED BY: conv-footer conv-content component */
  onEmojiiPickerShow(event:boolean){
    this.isEmojiiPickerShow = event
  }
  /** CALLED BY: conv-footer component */
  onBeforeMessangeSentFN(messageModel){
    this.onBeforeMessageSent.emit(messageModel)
  }
  /** CALLED BY: conv-footer component */ 
  onAfterSendMessageFN(message: MessageModel){
    // Manage thinking state only for messages sent by the current client.
    // Do not force-hide here for other message types/events.
    this.logger.debug('[CONV-COMP] onAfterSendMessageFN::::')
    if (message && message.sender === this.senderId) {
      this.logger.debug('[CONV-COMP] onAfterSendMessageFN:::: message', message)
      // if (this.shouldShowThinkingForBot()) {
      //   this.logger.debug('[CONV-COMP] shouldShowThinkingForBot::::', true)
      //   this.startThinkingMessage();
      // } else {
      //   this.logger.debug('[CONV-COMP] shouldShowThinkingForBot::::', false)
      //   this.showThinkingMessage = false;
      // }
      this.showThinkingMessage = true;
    }
    this.onAfterSendMessage.emit(message)
  }
  /** CALLED BY: conv-footer component */ 
  onChangeTextArea(event){
    if(event && event.textAreaEl){
      const scrollDiv = this.conversationContent.scrollMe
      const height = +event.textAreaEl.style.height.substring(0, event.textAreaEl.style.height.length - 2);
      if(height > 20 && height < 110){
        scrollDiv.nativeElement.style.height = 'calc(100% - ' + (height - 20)+'px'
        // document.getElementById('chat21-button-send').style.right = '18px'
        this.scrollToBottom()
      } else if(height <= 20) {
        scrollDiv.nativeElement.style.height = '100%'
      } else if(height > 110){
        // document.getElementById('chat21-button-send').style.right = '18px'
      }
    }
  }
  /** CALLED BY: conv-footer component */
  onAttachmentFileButtonClicked(event: any){
    this.logger.debug('[CONV-COMP] onAttachmentButtonClicked::::', event)
    if (this.isOpenAttachmentPreview && this.attachments?.length) {
      // anteprima già aperta (aggiungi, trascina o incolla): si accoda fino al massimo
      const merged = [...this.attachments, ...(event.attachments || [])]
      if (merged.length > MAX_ATTACHMENTS) {
        window.dispatchEvent(new CustomEvent('tooltipErrorMessage', { detail: { error: true, keyMessage: 'MAX_ATTACHMENTS_COUNT' } }));
        setTimeout(() => window.dispatchEvent(new CustomEvent('tooltipErrorMessage', { detail: { error: false, message: '', keyMessage: null } })), 5000);
      }
      this.attachments = merged.slice(0, MAX_ATTACHMENTS)
    } else {
      this.attachments = event.attachments
      this.textInputTextArea= event.message
    }
    this.logger.debug('[CONV-COMP] onAttachmentButtonClicked::::', this.textInputTextArea)
    this.isOpenAttachmentPreview = true
  }
  /** CALLED BY: conv-footer floating-button component */
  onNewConversationButtonClickedFN(event){
    this.logger.debug('[CONV-COMP] floating onNewConversationButtonClicked')
    this.onNewConversationButtonClicked.emit()
  }

  /** CALLED BY: conv-footer streaming audio button */
  onStreamAudioActiveChange(event: boolean){
    const changed = this.isStreamAudioActive !== event
    this.isStreamAudioActive = event
    if (changed) this.keepLastMessageVisibleOnVoiceLayoutChange()
  }
  /** CALLED BY: conv-footer when connecting state changes */
  /** v2 voiceAutoStart: the single conversation opens already in voice mode (see isVoiceAutoStartOn) */
  get voiceAutoStartOn(): boolean {
    return isVoiceAutoStartOn(this.g);
  }

  /** v2 immersive voice mode: the sphere screen is on while the voice session is (connecting included) */
  get isVoiceImmersive(): boolean {
    return this.g?.voiceLayout === 'immersive' && !!this.g?.showAudioStreamFooterButton
      && (this.isStreamAudioActive || this.isStreamAudioConnecting || this.voiceAutoStartPending);
  }

  /** v2 voiceAutoStart + immersive: the sphere waits for the session the composer is about to open */
  private armVoiceAutoStartPending() {
    clearTimeout(this.voiceAutoStartPendingTimer);
    this.voiceAutoStartPending = this.voiceAutoStartOn && this.g?.voiceLayout === 'immersive';
    if (this.voiceAutoStartPending) {
      this.voiceAutoStartPendingTimer = setTimeout(() => this.onVoiceAutoStartSettled(this.conversationWith), VOICE_AUTO_START_WAIT_MS);
    }
  }

  /** CALLED BY: conv-footer, voiceAutoStart has tried to open the voice session of the conversation */
  onVoiceAutoStartSettled(conversationWith: string) {
    if (conversationWith !== this.conversationWith) {
      return;
    }
    clearTimeout(this.voiceAutoStartPendingTimer);
    this.voiceAutoStartPendingTimer = undefined;
    this.voiceAutoStartPending = false;
  }

  /**
   * "Termina" (or "Oppure scrivi un messaggio") on the sphere screen: the session ends as with the voice
   * button, the chat comes back with its history; the focus goes to the voice button or to the composer.
   */
  async onVoiceImmersiveEnd(writeInstead: boolean) {
    if (this.isStreamAudioActive || this.isStreamAudioConnecting) {
      await this.conversationFooter?.onStreamPressed(new Event('click'));
    }
    setTimeout(() => {
      if (writeInstead) {
        this.skipToCompose();
        return;
      }
      (document.getElementById('chat21-button-stream') as HTMLElement | null)?.focus();
    }, 0);
  }

  /**
   * v2 voiceIdleTimeout: no messages for that time while listening, so the session ends as with "Termina":
   * in the immersive layout the sphere closes and the chat comes back, in the compact one the composer.
   */
  async onVoiceIdleTimeout() {
    if (this.isVoiceImmersive && this.voiceImmersive) {
      await this.voiceImmersive.end();
      return;
    }
    if (this.isStreamAudioActive || this.isStreamAudioConnecting) {
      await this.conversationFooter?.onStreamPressed(new Event('voice-idle'));
    }
  }

  onStreamAudioConnectingChange(event: boolean){
    const changed = this.isStreamAudioConnecting !== event
    this.isStreamAudioConnecting = event
    if (changed) this.keepLastMessageVisibleOnVoiceLayoutChange()
  }
  /**
   * Entering or leaving voice mode changes the layout: the sheet gets shorter to make room
   * for the voice panel (or longer again), and the bubbles switch to full width without avatars.
   * The scroll position is not updated by the browser, so the last messages would end up cut
   * under the panel: scroll to the bottom, without animation, once the new layout is rendered.
   */
  private keepLastMessageVisibleOnVoiceLayoutChange(){
    this.conversationContent?.scrollToBottom(true)
  }
  /** CALLED BY: conv-footer component */
  onCloseChatButtonClickedFN(event){
    this.logger.debug('[CONV-COMP] onCloseChatButtonClicked::::', event)
    this.onCloseChat()
  }
  // =========== END: event emitter function ====== //

  /**
   * True quando è visibile il pulsante chiudi stream (`.close-stream-button`, `isStreamAudioActive`).
   * Solo in quel caso il bottom del foglio include `--chat-footer-stream-button-height`.
   */
  closeStreamButtonActiveForSheetBottom(): boolean {
    return !!(this.g?.showAudioStreamFooterButton && (this.isStreamAudioActive || this.isStreamAudioConnecting));
  }

  openInputFiles() {
    alert('ok');
    if (document.getElementById('chat21-file')) {
     const docInput = document.getElementById('chat21-file');
     docInput.style.display = 'block';
    }
  }



  // ========= begin:: DESTROY ALL SUBSCRIPTIONS ============//
  /** elimino tutte le sottoscrizioni */
  ngOnDestroy() {
    this.logger.debug('[CONV-COMP] ngOnDestroy ------------------> this.subscriptions', this.subscriptions);
    clearTimeout(this.voiceAutoStartPendingTimer);
    //this.storageService.removeItem(LOCALSTORAGE_KEYS.ACTIVE_CONVERSATION);
    this.isConversationArchived = false;
    this.hideTextAreaContent = false;
    this.showThinkingMessage = false;
    this.conversationFooter.textInputTextArea='';
    this.hideFooterTextReply = false;
    this.footerMessagePlaceholder = '';
    this.unsubscribe();
  }

  /** */
  unsubscribe() {
    this.logger.debug('[CONV-COMP] ******* unsubscribe *******');
    this.unsubscribe$.next();
    this.unsubscribe$.complete();
    this.chatManager.conversationsHandlerService.conversationRemoved.next(null)
    this.conversationHandlerService.messageWait.next(null)
    this.typingService.BSIsTyping.next(null)

    // TODO-GAB: da verificare se eliminarlo
    this.subscriptions.forEach(function (subscription) {
      subscription.value.unsubscribe();
    });
    this.subscriptions = [];
    this.subscriptions.length = 0;
    //this.messagingService.unsubscribeAllReferences();
    this.logger.debug('[CONV-COMP]this.subscriptions', this.subscriptions);
  }
  // ========= end:: DESTROY ALL SUBSCRIPTIONS ============//

  private onIncreaseWith(){
    try{
      const tiledeskDiv = this.g.windowContext.window.document.getElementById('tiledeskdiv') 
      tiledeskDiv.classList.add('max-size')
      const chat21conversations = document.getElementById('chat21-conversations')
      chat21conversations.style.borderRadius = '16px'
      // tiledeskDiv.style.width = '696px'
      // tiledeskDiv.style.maxHeight = '712px'
    }catch(e){
      this.logger.error('[CONV-COMP] onIncreaseWith > Error :' + e);
    }
  }

  private restoreDefaultWidgetSize(){
    try{
      const tiledeskDiv = this.g.windowContext.window.document.getElementById('tiledeskdiv') 
      tiledeskDiv.classList.remove('max-size')
      tiledeskDiv.classList.remove('min-size')
      // tiledeskDiv.style.width = '376px'
      // tiledeskDiv.style.maxHeight = '620px'
    }catch(e){
      this.logger.error('[CONV-COMP] restoreDefaultWidgetSize > Error :' + e);
    }
  }
  

  /** */
  private openLink(event: any) {
    const link = event.link ? event.link : '';
    const target = event.target ? event.target : '';
    // this.onIncreaseWith()
    if (target === 'self') {
      // window.open(link, '_self');
      this.isButtonUrl= true;
      this.buttonClicked = event
      
    } else if (target === 'parent') {
      window.open(link, '_parent');
    } else {
      window.open(link, '_blank');
    }
  }

  /** */
  private actionButton(event: any) {
    const action = event.action ? event.action : '';
    const message = event.value ? event.value : '';
    const subtype = event.show_echo ?  '' : 'info';

    const attributes = {
      action: action,
      subtype: subtype
    };
    this.conversationFooter.sendMessage(message, TYPE_MSG_TEXT, null, attributes);
    this.logger.debug('[CONV-COMP] > action :');
  }


  // ========= START:: TRIGGER FUNCTIONS ============//
  private onNewConversationComponentInit() {
    this.logger.debug('[CONV-COMP] ------- onNewConversationComponentInit ------- ');
    this.setConversation();
    // this.connectConversation();
    const newConvId = this.conversationWith;
    const default_settings = this.g.default_settings;
    const appConfigs = this.appConfigService.getConfig();

    this.onNewConversationInit.emit({ global: this.g, default_settings: default_settings, newConvId: newConvId, appConfigs: appConfigs })
  }
  // ========= END:: TRIGGER FUNCTIONS ============//


  drop(event){
    event.preventDefault()
    event.stopPropagation()

    this.logger.log('[CONV-COMP] ----> FILE - DROP ev ', event)
    const fileList = event.dataTransfer.files
    this.logger.log('[CONV-COMP] ----> FILE - DROP ev.dataTransfer.files ',fileList)
    this.isHovering = false
    if (fileList.length > 0) {
      const file: File = fileList[0]
      this.logger.log('[CONV-COMP] ----> FILE - DROP file ', file)

      var mimeType = fileList[0].type
      this.logger.log('[CONV-COMP] ----> FILE - DROP mimeType files ', mimeType)

      this.dropEvent = event
      
    }
  }

  allowDrop(event: any) {
    event.preventDefault();
    event.stopPropagation();
    this.logger.log('[CONV-COMP] ----> FILE - (dragover) allowDrop ev ', event)
    this.isHovering = true
  }

  drag(event){
    event.preventDefault();
    this.logger.log('[CONV-COMP] ----> FILE - (dragleave) drag ev ', event)
    if (event.dataTransfer && event.dataTransfer.files) {
      const files = event.dataTransfer.files;
      const nameFile = files[0].name;
      const typeFile = files[0].type;
      const canUploadFile = checkAcceptedFile(nameFile, typeFile, this.g.fileUploadAccept)
      if(!canUploadFile){
        this.logger.error('[IMAGE-UPLOAD] detectFiles: can not upload current file type--> NOT ALLOWED', this.g.fileUploadAccept)
        return;
      }
    }
    event.stopPropagation()
    this.isHovering = false
  }

}

