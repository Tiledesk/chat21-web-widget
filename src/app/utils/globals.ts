import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../environments/environment';

/** CONSTANTS */
import { CHANNEL_TYPE } from 'src/chat21-core/utils/constants';

/** MODELS */
import { DepartmentModel } from 'src/models/department';
import { ProjectModel } from 'src/models/project';
import { UserAgent } from 'src/models/userAgent';

/** UTILS FUNCTIONS */
import { avatarPlaceholder, detectIfIsMobile, getParameterByName, setColorFromString } from 'src/app/utils/utils';
import { ConversationModel } from 'src/chat21-core/models/conversation';
import { convertColorToRGBA } from 'src/chat21-core/utils/utils';
import { Rule } from 'src/models/rule';
import { BRAND_BASE_INFO } from './utils-resources';

/** v2 voice mode: the conversation with the voice inside the composer, or the particle sphere on its own screen */
export type VoiceLayout = 'compact' | 'immersive';

/** Any value but 'immersive' (case and spaces ignored) is the compact layout, the default. */
export function toVoiceLayout(value: unknown): VoiceLayout {
  return typeof value === 'string' && value.trim().toLowerCase() === 'immersive' ? 'immersive' : 'compact';
}

/** voiceIdleTimeout: seconds (a number or a numeric text); anything else, zero or less is 0, that is off. */
export function toVoiceIdleTimeout(value: unknown): number {
  const seconds = typeof value === 'number' ? value
    : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

/**
 * voiceAutoStart: the single conversation opens already in voice mode (no press on the voice button) and its
 * first message goes to the bot with voice_mode true. Only with singleConversation and the voice button on.
 */
export function isVoiceAutoStartOn(g: { voiceAutoStart?: boolean, singleConversation?: boolean, showAudioStreamFooterButton?: boolean } | null | undefined): boolean {
  return !!g && g.voiceAutoStart === true && g.singleConversation === true && g.showAudioStreamFooterButton === true;
}

@Injectable({
    providedIn: 'root'
  })
export class Globals {

  // ============ BEGIN: SET FUNCTION BY UTILS ==============//
  // getParameterByName = getParameterByName;
  // convertColorToRGBA = convertColorToRGBA;
  // ============ BEGIN: SET INTERNAL PARAMETERS ==============//

  project = new ProjectModel();
  senderId: string;
  tenant: string;
  channelType: string;
  default_settings: any;
  isMobile: boolean;
  isLogged: boolean;
  soundEnabled: boolean;
  /**
   * True while the microphone is recording (audio message recorder or voice stream, also while connecting):
   * the chat sounds (new message beep) are muted, so they don't disturb the user or end up in the recording.
   */
  isMicrophoneInUse = false;
  /** Volume for the keyboard typing-indicator sound during voice sessions. Range 0.0–1.0. */
  keyboardSoundVolume: number;
  /**
   * Filename (local) or absolute URL (remote) for the keyboard typing-indicator sound.
   * Local: bare filename resolved against `baseLocation + '/assets/sounds/'` (e.g. `'keyboard.mp3'`).
   * Remote: full URL starting with `http://` or `https://`.
   */
  keyboardSoundFile: string;
  BUILD_VERSION: string;
  baseLocation: string;
  availableAgents: Array<UserAgent> = [];
  
  attributes: any;
  preChatFormJson: any; // *******  new ********
  token: string;
  tiledeskToken: string;
  firebaseToken: string;
  lang: string;
  conversationsBadge: number;
  /**@deprecated */
  activeConversation: ConversationModel;
  
  isOpenStartRating: boolean;
  departments: DepartmentModel[];
  departmentSelected: DepartmentModel;
  departmentDefault: any;
  isOpenMenuOptions: boolean;
  isOpenPrechatForm: boolean;

  botsRules: Rule[];

  // areAgentsAvailable = false;
  areAgentsAvailableText: string;
  availableAgentsStatus = false; // indica quando è impostato lo stato degli agenti nel subscribe
  displayEyeCatcherCard: string;

  firstOpen = true;
  departmentID = null;
  privacyApproved = false;

  // ============ BEGIN: LABELS ==============//
  LABEL_PLACEHOLDER: string;
  LABEL_START_NW_CONV: string;
  LABEL_SELECT_TOPIC: string;
  LABEL_COMPLETE_FORM: string;
  LABEL_FIELD_NAME: string;
  LABEL_ERROR_FIELD_NAME: string;
  LABEL_FIELD_EMAIL: string;
  LABEL_ERROR_FIELD_EMAIL: string;
  LABEL_WRITING: string;
  LABEL_SEND_NEW_MESSAGE: string;
  AGENT_NOT_AVAILABLE: string;
  AGENT_AVAILABLE: string;
  GUEST_LABEL: string;
  ALL_AGENTS_OFFLINE_LABEL: string;
  CALLOUT_TITLE_PLACEHOLDER: string;
  CALLOUT_MSG_PLACEHOLDER: string;
  ALERT_LEAVE_CHAT: string;
  YES: string;
  NO: string;
  BUTTON_CLOSE_TO_ICON: string;
  BUTTON_EDIT_PROFILE: string;
  DOWNLOAD_TRANSCRIPT: string;
  RATE_CHAT: string;
  WELCOME_TITLE: string;
  WELCOME_MSG: string;
  WELCOME: string;
  OPTIONS: string;
  SOUND_ON: string;
  SOUND_OFF: string;
  LOGOUT: string;
  CUSTOMER_SATISFACTION: string;
  YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE: string;
  YOUR_RATING: string;
  WRITE_YOUR_OPINION: string;
  SUBMIT: string;
  THANK_YOU_FOR_YOUR_EVALUATION: string;
  YOUR_RATING_HAS_BEEN_RECEIVED: string;
  CLOSE: string;
  PREV_CONVERSATIONS: string;
  BACK: string;
  YOU: string;
  SHOW_ALL_CONV: string;
  START_A_CONVERSATION: string;
  NO_CONVERSATION: string;
  SEE_PREVIOUS: string;
  WAITING_TIME_FOUND: string;
  WAITING_TIME_NOT_FOUND: string;
  CLOSED: string;
  LABEL_PREVIEW: string;
  BUTTON_OPEN_CHAT: string;

  // ============ BEGIN: EXTERNAL PARAMETERS ==============//
  autoStart: boolean;
  startHidden: boolean;
  isShown: boolean;
  isOpen: boolean;
  startFromHome: boolean;
  projectid: string;
  preChatForm: boolean; 
  align: string;
  calloutTimer: number;
  calloutTitle: string;
  calloutMsg: string;
  calloutStaus: boolean;
  userFullname: string;
  userEmail: string;
  widgetTitle: string;
  fullscreenMode: boolean;
  themeColor: string;
  themeColorOpacity: number;
  themeForegroundColor: string;
  colorGradient: string;
  colorGradient180: string;
  allowTranscriptDownload: boolean;
  poweredBy: string;
  logoChat: string;
  welcomeTitle: string;
  welcomeMsg: string;
  recipientId: string;
  newlyCreatedConversationId: string;
  newConversationStart: boolean;
  recipientFullname: string;
  //  userId: string;
  //  userToken: string;
  marginX: string;
  marginY: string;
  mobileMarginX: string;
  mobileMarginY: string;
  launcherWidth: string;
  launcherHeight: string;
  baloonImage: string;
  baloonShape: string;
  isLogEnabled: boolean;
  openExternalLinkButton: boolean;
  hideHeaderConversation: boolean
  embed: boolean;
  hideHeaderCloseButton: boolean;
  hideHeaderConversationOptionsMenu: boolean;
  hideCloseConversationOptionMenu: boolean;
  hideSettings: boolean;
  filterByRequester: boolean;
  persistence;
  windowContext;

  showWaitTime: boolean;
  showAvailableAgents: boolean;
  showLogoutOption: boolean;
  supportMode: boolean;

  customAttributes: any;
  showAllConversations: boolean;
  /** v2 home: suggested questions under "Nuova conversazione" (off by default) */
  showSuggestedQuestions: boolean;
  /** the questions to suggest; for now only from tiledeskSettings (where they come from is still to decide) */
  suggestedQuestions: string[];
  /** v2 voice mode layout: 'compact' (in the composer, default) or 'immersive' (the particle sphere) */
  voiceLayout: VoiceLayout;
  /** v2 voice: the single conversation starts in voice mode, first message included (off by default) */
  voiceAutoStart: boolean;
  /** v2 voice: the session ends by itself after these seconds without messages while listening (0 = off, default) */
  voiceIdleTimeout: number;
  /** a suggested question picked in the home: sent as the first message of the new conversation (not a setting) */
  pendingFirstMessage: string;
  /** the new conversation the picked question belongs to (set when it is created): never sent anywhere else */
  pendingFirstMessageRecipient: string;
  //  privacyField: string;
  jwt: string;

  isOpenNewMessage: boolean;
  dynamicWaitTimeReply: boolean; // *******  new ********
  logLevel: string; // *******  new ********

  bubbleSentBackground: string; // *******  new ********
  bubbleSentTextColor: string; // *******  new ********
  bubbleReceivedBackground: string; // *******  new ********
  bubbleReceivedTextColor: string; // *******  new ********
  fontSize: string; // *******  new ********
  fontFamily: string; // *******  new ********
  buttonFontSize: string; // *******  new ********
  buttonBackgroundColor: string // *******  new ********
  buttonTextColor: string // *******  new ********
  buttonHoverBackgroundColor: string // *******  new ********
  buttonHoverTextColor: string // *******  new ********
  singleConversation: boolean; // *******  new ********
  restartConversation: boolean; // *******  new ********
  nativeRating: boolean; // *******  new ********
  showInfoMessage: Array<string>; // *******  new ********
  typingLocation: string; // *******  new ********
  allowReopen: boolean; // *******  new ********
  // continueConversationBeforeTime: number; // *******  new ********
  participants: Array<string>; // *******  new ********
  whatsappNumber: string; // *******  new ********
  messangerPageTitle: string; // *******  new ********
  telegramUsername: string; // *******  new ********
  fileUploadAccept: string; // *******  new ********
  disconnetTime: number; // *******  new ********

  onPageChangeVisibilityMobile: 'open' | 'close' | 'last'; // *******  new ********
  onPageChangeVisibilityDesktop: 'open' | 'close' | 'last'; // *******  new ********
  displayOnMobile: boolean; // *******  new ********
  displayOnDesktop: boolean; // *******  new ********

  hiddenMessage: string; // *******  new ********
  isDevMode: boolean; // *******  new ********

  showEmojiFooterButton: boolean // *******  new ********
  showAttachmentFooterButton: boolean // *******  new ********
  showAudioRecorderFooterButton: boolean // *******  new ********
  showAudioStreamFooterButton: boolean // *******  new ********

  allowedOnSpecificUrl: boolean // *******  new ********
  allowedOnSpecificUrlList: Array<string> // *******  new ********
  hasCalloutInWidgetConfig: boolean; // *******  new ********

  fontFamilySource: string; // *******  new ********
  cssSource: string; // *******  new ********

  size: 'min' | 'max' | 'top'; // *******  new ********

  closeChatInConversation: boolean; // *******  new ********
  constructor(
  ) { }


  /**
   * 1: initParameters
   */
  initDefafultParameters() {
    let wContext: any = window;
    if (window.frameElement && window.frameElement.getAttribute('tiledesk_context') === 'parent') {
      wContext = window.parent;
    }
    const windowcontextFromWindow = getParameterByName(window, 'windowcontext');
    if (windowcontextFromWindow !== null && windowcontextFromWindow === 'window.parent') {
      wContext = window.parent;
    }
    // this.parameters['windowContext'] = windowContext;
    this.windowContext = wContext;

    // ============ BEGIN: SET EXTERNAL PARAMETERS ==============//
    this.baseLocation = 'https://widget.tiledesk.com/v2';
    this.autoStart = false;
    /** start Authentication and startUI */
    this.startHidden = false;
    /** show/hide all widget -> js call: showAllWidget */
    this.isShown = true;
    /** show/hide window widget -> js call: hideAllWidget */
    this.isOpen = false;
    /** start from Home or Conversation */
    this.startFromHome = true;
    /** check open/close modal prechatform if g.preChatForm is true: closed until startUI() / onNewConversation() open it */
    this.isOpenPrechatForm = false;
    /** show/hide all rating chat */
    this.isOpenStartRating = false;
    /** The TileDesk project id. Find your TileDesk ProjectID in the
     TileDesk Dashboard under the Widget menu. */
    this.projectid = '';
    /** You can require customers to enter information like name and email
    before sending a chat message by enabling the Pre-Chat form. Permitted
    values: true, false. The default value is false. */
    this.preChatForm = false;
    /** if it is true, the chat window is automatically open when the
     widget is loaded. Permitted values: true, false. Default value : false */
    this.align = '';
    /** Proactively open the chat windows to increase the customer engagement.
    Permitted values: -1 (Disabled), 0 (Immediatly) or a positive integer value.
    For exmaple: 5 (After 5 seconds), 10 (After 10 seconds). */
    this.calloutTimer = -1;
    /** title box callout */
    this.calloutTitle = '';
    /** stato callout (shown only first time) */
    this.calloutMsg = '';
    /** message box callout */
    this.calloutStaus = true;
    /** userFullname: Current user fullname. Set this parameter to specify
    the visitor fullname. */
    this.userFullname = '';
    /** Current user email address. Set this parameter to specify the visitor
    email address.  */
    this.userEmail = '';
    /** Set the widget title label shown in the widget header. Value type : string.
    The default value is Tiledesk. */
    this.widgetTitle = '';
    /** The user can decide whether or not to share the 
    * average response time of his team (if 'dynamicWaitTimeReply' is 
    * false the WAITING_TIME_NOT_FOUND will always be displayed) 
    * is set to true for backward compatibility with old projects */
    this.dynamicWaitTimeReply = true;  
    /** Hide the close button in the widget header. Permitted values: true,
    false. The default value is false. */
    this.hideHeaderCloseButton = false;

    /** if it is true, the chat window is open in fullscreen mode. Permitted
    values: true, false. Default value : false */
    this.fullscreenMode = false;
    /** allows you to change the main widget's color
    (color of the header, color of the launcher button,
    other minor elements). Permitted values: Hex color
    codes, e.g. #87BC65 and RGB color codes, e.g. rgb(135,188,101) */
    this.themeColor = convertColorToRGBA('#0056BA', 100); // --td-accent v2 (v1 #1359BD, then #2B50E8, before the redesign #2a6ac1)
    /**allows you to change opacity in background headers component 
    * Permitted values: [0..1] */
    this.themeColorOpacity = 100
    /** allows you to change text and icons' color.
    Permitted values: Hex color codes, e.g. #425635 and RGB color
    codes, e.g. rgb(66,86,53) */
    this.themeForegroundColor = convertColorToRGBA('#ffffff', 100);
    /** allows the user to download the chat transcript. The download button appears
    when the chat is closed by the operator. Permitter values: true, false.
    Default value: false */
    this.allowTranscriptDownload = false;
    /** link nel footer widget */
    this.poweredBy = BRAND_BASE_INFO.POWERED_BY;
    /** url img logo */
    this.logoChat = BRAND_BASE_INFO.LOGO_CHAT;
    /** set margin left or rigth widget  */
    this.marginX = '20px';
    /** set margin bottom widget */
    this.marginY = '20px';
    /** set margin left or rigth widget for mobile */
    this.mobileMarginX = '0px';
    /** set margin bottom widget for mobile*/
    this.mobileMarginY = '0px';
    /** set launcher width widget  */
    this.launcherWidth = '56px' // was 60px (mockup main.html)
    /** set launcher height widget  */
    this.launcherHeight = '56px' // was 60px (mockup main.html)
    /** set launcher baloon widget image: require SVG url  */
    this.baloonImage='';
    /** set launcher balon widget shape: can set corner by corner   */
    this.baloonShape = '50%';
    // this.parameters['isLogEnabled'] = false;
    this.openExternalLinkButton = true;
    /** Hide the header conversation Permitted values: true,
    false. The default value is false. */
    this.hideHeaderConversation= false;
    /** Embed mode, for a widget inside a page area or an iframe: opens straight into a conversation,
    without the conversation header and without "Powered by", full size. It turns on singleConversation,
    hideHeaderConversation, fullscreenMode, onPageChangeVisibilityDesktop/Mobile = 'open' and empties
    poweredBy. Permitted values: true, false.
    The default value is false. */
    this.embed = false;
    /** Hide the close button in the widget header. Permitted values: true,
    false. The default value is false. */
    this.hideHeaderCloseButton = false;
    /** set global log. Permitted values: true, false. The default value is false.   */
    this.isLogEnabled = false;
    /** enable to hide/show upper-right header conversation options menu */
    this.openExternalLinkButton = true;
    /** enable to close a conversation from upper-right header menu  */
    this.hideHeaderConversationOptionsMenu = false;
    /** enable to hide/show options menu in conversation detail header */
    this.hideCloseConversationOptionMenu = false;
    /** enable to hide/show options menu in home component */
    this.hideSettings = false;
    /** show conversations with conversation.attributes.requester_id == user.uid */
    this.filterByRequester = false;
    /** set the auth persistence */
    this.persistence = 'local';
    /** set the preChatForm Json as default if preChatFormCustomFieldsEnabled is false or not exist */
    this.preChatFormJson = [{name: "userFullname", type:"text", mandatory:true, label:"LABEL_FIELD_NAME"},{name:"userEmail", type:"text", mandatory:true, regex:"/^(?=.{1,254}$)(?=.{1,64}@)[-!#$%&'*+/0-9=?A-Z^_`a-z{|}~]+(.[-!#$%&'*+/0-9=?A-Z^_`a-z{|}~]+)*@[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/", label:"LABEL_FIELD_EMAIL", errorLabel:"LABEL_ERROR_FIELD_EMAIL"}]
    /** set the background of bubble sent message */
    this.bubbleSentBackground = convertColorToRGBA('#0056BA', 100); // --td-accent v2 (v1 #1359BD, then #2B50E8, before the redesign #2a6ac1)
    /** set the text color of bubble sent message */
    this.bubbleSentTextColor = convertColorToRGBA('#ffffff', 100); //'#ffffff'
    /** set the background of bubble received message */
    this.bubbleReceivedBackground= convertColorToRGBA('#F4F6FA', 100); // --td-surface-2 (was #f5f5f5)
    /** set the text color of bubble received message */
    this.bubbleReceivedTextColor = convertColorToRGBA('#292929', 100); // --td-text v2 (v1 #1A2234, before #06132b)
    /** set the text size of bubble messages */
    this.fontSize = '1.4em'
    /** set the text family of bubble messages */
    this.fontFamily = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" // --td-font-body (was 'Roboto','Google Sans', Helvetica, Arial, sans-serif)
    /** set the text size of attachment-buttons */
    this.buttonFontSize = '15px'
    /** set the backgroundColor of attachment-buttons */
    this.buttonBackgroundColor = convertColorToRGBA('#ffffff', 100)
    /** set the text color of attachment-buttons */
    this.buttonTextColor = convertColorToRGBA('#0056BA', 100) // --td-accent v2 (v1 #1359BD, then #2B50E8, before the redesign #2a6ac1)
    /** set the text size of attachment-buttons */
    this.buttonHoverBackgroundColor = convertColorToRGBA('#0056BA', 100) // --td-accent v2 (v1 #1359BD, then #2B50E8, before the redesign #2a6ac1)
    /** set the text size of attachment-buttons */
    this.buttonHoverTextColor = convertColorToRGBA('#ffffff', 100);
    /** set the single conversation mode for the widget */
    this.singleConversation = false;
    /** allow you to always restart a new converazioe */
    this.restartConversation = false;
    /** set if native rating componet has to be shown */
    this.nativeRating = true;
    /** disable or show bubble info message 'MEMBER_JOINED_CHAT' */
    this.showInfoMessage = 'MEMBER_JOINED_GROUP'.split(',').map(key => { return key.trim()});
    /** set the location of typing indicator (header or content) */
    this.typingLocation = 'content'
    /** enable the user to reopen a closed conversation */
    // this.continueConversationBeforeTime = 48;
    /** enable user to continue archived confersation before the value time from last timeout message */
    this.allowReopen = false;
    /** enable user to talk with specific chat-bots/humans */
    this.participants = [];
    /**enable user to set a whatsapp business number to chat with */
    this.whatsappNumber = '';
    /**enable user to set a facebook messanger page to chat with */
    this.messangerPageTitle = ''
    /**enable user to set a telegram number to chat with */
    this.telegramUsername = ''
    /** files the visitor can attach when the project has no allowedUploadExtentions (Dashboard > Widget):
     *  the same default as tiledesk-server (routes/filesp.js, CHAT_FILES_ALLOW_LIST), so the widget never
     *  offers a file the server then refuses (was "image/*,.pdf,.txt,.mp3,.xls,.xlsx") */
    this.fileUploadAccept = ".jpg,.jpeg,.png,.gif,.pdf,.txt"
    /**enable auto disconnect from messaging after a defined amount of time (s)*/
    this.disconnetTime = 0

    this.showWaitTime = true;

    this.showAvailableAgents = true;
    // this.parameters['availableAgents'] = [];

    this.showLogoutOption = false;

    this.isOpenNewMessage = false;
    this.showAllConversations = true;
    this.showSuggestedQuestions = false;
    this.suggestedQuestions = [];
    this.voiceLayout = 'compact';
    this.voiceAutoStart = false;
    this.voiceIdleTimeout = 0;
    this.pendingFirstMessage = null;
    this.pendingFirstMessageRecipient = null;

    //WIDGET VISIBILITY - desktop
    this.displayOnDesktop = true
    this.onPageChangeVisibilityDesktop ='close'
    //WIDGET VISIBILITY - mobile
    this.displayOnMobile = true
    this.onPageChangeVisibilityMobile = 'close'

    /**set an hidden message to show when conversation starts */
    this.hiddenMessage = null
    /** show/hide emoji option in footer chat-detail page */
    this.showEmojiFooterButton = true;
    /** show/hide attachment option in footer chat-detail page */
    this.showAttachmentFooterButton = true;
    /** show/hide rec audio option in footer chat-detail page */
    this.showAudioRecorderFooterButton = true;
    /** show/hide stream audio option in footer chat-detail page */
    this.showAudioStreamFooterButton = false;
    /** enabled to set a list of pattern url able to load the widget **/
    this.allowedOnSpecificUrl = false
    /** set a list of pattern url able to load the widget */
    this.allowedOnSpecificUrlList = [];
    /** true when server widget config has `callout` node */
    this.hasCalloutInWidgetConfig = false;
    /** set widget size from 3 different positions: min, max, top */
    this.size = 'min';
    /** remote CSS override URL (from window.tiledeskSettings.cssSource only) */
    this.cssSource = '';
    /** enable to close the chat in conversation */
    this.closeChatInConversation = false;
    // ============ END: SET EXTERNAL PARAMETERS ==============//


    // ============ BEGIN: SET INTERNAL PARAMETERS ==============//
    /** name tenant ex: tilechat */
    this.tenant = environment.firebaseConfig.tenant;
    /** channelType: group/direct  */
    this.channelType = CHANNEL_TYPE.GROUP;
    /** settings for pass variables to js */                                                
    this.default_settings = {};
    /** detect is mobile : detectIfIsMobile() */                                         
    this.isMobile = false;
    /** detect is logged */
    this.isLogged = false;
    
    this.BUILD_VERSION = 'v.' + environment.version;

    this.soundEnabled = true;
    this.keyboardSoundVolume = 0.0; //0.3;
    this.keyboardSoundFile = 'keyboard.mp3';

    this.conversationsBadge = 0;

    this.isOpenMenuOptions = false;

    this.displayEyeCatcherCard = 'none';
    // ============ END: SET INTERNAL PARAMETERS ==============//

    this.supportMode = true;

    this.newConversationStart = true;

    this.isDevMode = false;

  }


  /**
   * @param attributes
   */
  initialize() {
    this.createDefaultSettingsObject();
    this.setParameter('isMobile', detectIfIsMobile(this.windowContext));
    this.setParameter('attributes', this.attributes);
    this.setProjectParameters();
  }

  /** */
  public setProjectParameters() {
    let projectName = this.project.name;
    if (this.widgetTitle && this.widgetTitle !== '') {
      projectName = this.widgetTitle;
    }
    this.project.customization(
      projectName,
      this.logoChat,
      avatarPlaceholder(projectName),
      setColorFromString(projectName),
      this.welcomeTitle,
      this.welcomeMsg
    );
    // console.log('this.project::::: ', this.project);
  }

  /**
   * 1: setDefaultSettings
   */
  createDefaultSettingsObject() {
    this.default_settings = {
      'align': this.align,
      'allowReopen': this.allowReopen,
      'allowTranscriptDownload': this.allowTranscriptDownload,
      'autoStart': this.autoStart,
      'baloonShape': this.baloonShape, 'baloonImage': this.baloonImage,
      'bubbleSentBackground' : this.bubbleSentBackground, 'bubbleSentTextColor': this.bubbleSentTextColor,   
      'bubbleReceivedBackground': this.bubbleReceivedBackground, 'bubbleReceivedTextColor': this.bubbleReceivedTextColor,
      'buttonBackgroundColor': this.buttonBackgroundColor, 'buttonTextColor': this.buttonTextColor, 'buttonFontSize': this.buttonFontSize,
      'buttonHoverBackgroundColor': this.buttonHoverBackgroundColor, 'buttonHoverTextColor': this.buttonHoverTextColor,
      'calloutTitle': this.calloutTitle, 'calloutMsg': this.calloutMsg,
      'calloutTimer': this.calloutTimer, 'calloutStaus': this.calloutStaus,
      'channelType': this.channelType,
      'closeChatInConversation': this.closeChatInConversation,
      'dynamicWaitTimeReply': this.dynamicWaitTimeReply,
      'fontSize': this.fontSize, 'fontFamily': this.fontFamily, 
      'fullscreenMode': this.fullscreenMode,
      'filterByRequester': this.filterByRequester,
      'hideHeaderConversationOptionsMenu': this.hideHeaderConversationOptionsMenu, 'hideHeaderCloseButton': this.hideHeaderCloseButton,
      'hideCloseConversationOptionMenu': this.hideCloseConversationOptionMenu, 'hideHeaderConversation': this.hideHeaderConversation,
      'embed': this.embed,
      'hideSettings': this.hideSettings,
      'isLogEnabled': this.isLogEnabled,
      'isOpen': this.isOpen, 'isShown': this.isShown,
      'jwt': this.jwt,
      'logLevel': this.logLevel,
      'logoChat': this.logoChat,
      'lang': this.lang, 
      'lancherWidth': this.launcherWidth, 'lancherHeight': this.launcherHeight,
      'marginX': this.marginX, 'marginY': this.marginY,
      'mobileMarginX': this.mobileMarginX, 'mobileMarginY': this.mobileMarginY,
      'nativeRating': this.nativeRating,
      'openExternalLinkButton': this.openExternalLinkButton, 
      'participants':this.participants,
      'persistence': this.persistence,
      'poweredBy': this.poweredBy,
      'preChatForm': this.preChatForm, 'preChatFormJson': this.preChatFormJson,
      'projectid': this.projectid,
      'recipientId': this.recipientId,
      'restartConversation': this.restartConversation,
      'showAllConversations': this.showAllConversations, 'showAvailableAgents': this.showAvailableAgents,
      'showSuggestedQuestions': this.showSuggestedQuestions,
      'voiceLayout': this.voiceLayout,
      'voiceAutoStart': this.voiceAutoStart,
      'voiceIdleTimeout': this.voiceIdleTimeout,
      'showAttachmentFooterButton': this.showAttachmentFooterButton, 'showEmojiFooterButton': this.showEmojiFooterButton, 
      'showInfoMessage': this.showInfoMessage, 'showWaitTime': this.showWaitTime, 
      'showLogoutOption': this.showLogoutOption,
      'singleConversation': this.singleConversation,
      'soundEnabled': this.soundEnabled, 
      'startHidden': this.startHidden, 'startFromHome': this.startFromHome, 
      'tenant': this.tenant, 
      'themeColor': this.themeColor, 'themeColorOpacity': this.themeColorOpacity, 'themeForegroundColor': this.themeForegroundColor,
      'typingLocation': this.typingLocation, 
      'userEmail': this.userEmail, 'userFullname': this.userFullname, 
      'widgetTitle': this.widgetTitle,
      'welcomeMsg': this.welcomeMsg, 'welcomeTitle': this.welcomeTitle, 
    };
  }


  setColorWithGradient() {
    this.colorGradient = 'linear-gradient(' + this.themeColor + ', ' + convertColorToRGBA(this.themeColor, this.themeColorOpacity) + ')';
    // vertical: the theme color at the top, its lighter variant at the bottom (180deg; it was
    // 180grad, i.e. 162deg, a diagonal that on a wide header looked left to right)
    this.colorGradient180 = 'linear-gradient(180deg, ' + this.themeColor + ', ' + convertColorToRGBA(this.themeColor, this.themeColorOpacity) + ')';
    this.bubbleSentBackground = 'linear-gradient( 135grad, ' + this.bubbleSentBackground + ', ' + convertColorToRGBA(this.bubbleSentBackground, 80) + ')';
  }


  setParentBodyStyleMobile(isOpen: boolean, isMobile: boolean){
    if(isOpen && isMobile){
      //block body scroll
      // window.parent.document.body.style.height = '100vh';
      window.parent.document.body.style.setProperty('height', '0', 'important')
      window.parent.document.body.style.setProperty('width', '100%', 'important')
      window.parent.document.body.style.setProperty('overflow-y', 'hidden', 'important')
      window.parent.document.body.style.setProperty('position', 'fixed', 'important')
    }else if(!isOpen && isMobile){
      //reset body style
      window.parent.document.body.style.removeProperty('height')
      window.parent.document.body.style.removeProperty('width')
      window.parent.document.body.style.removeProperty('overflow-y')
      window.parent.document.body.style.removeProperty('position')
    }
  }

  setElementStyle(isOpen: boolean){
    const divTiledeskWidget = this.windowContext.document.getElementById('tiledeskdiv');
    const chat21conversationsEL = document.getElementById('chat21-conversations')

    //customize shadow for 'tiledeskdiv' and 'chat21-conversations'
    if(isOpen && divTiledeskWidget){
      setTimeout(() => {
        divTiledeskWidget.classList.add('shadow')
        chat21conversationsEL.classList.add('shadow')
      }, 1000);
    } else if(!isOpen && divTiledeskWidget){
      divTiledeskWidget.classList.remove('shadow')
      chat21conversationsEL.classList.remove('shadow')
    }


    //customize border-radius for 'chat21-conversations'
    if(isOpen && this.isMobile && chat21conversationsEL){
      chat21conversationsEL.classList.add('isMobile')
    } else if(!isOpen && chat21conversationsEL){
      chat21conversationsEL.classList.remove('isMobile')
    }


    // On mobile, force fullscreen while open regardless of stored `size`.
    if(isOpen && this.isMobile && divTiledeskWidget){
      divTiledeskWidget.classList.remove('min-size')
      divTiledeskWidget.classList.remove('max-size')
      divTiledeskWidget.classList.remove('top-size')
      divTiledeskWidget.classList.add('fullscreen')
      divTiledeskWidget.style.left = '0px'
      divTiledeskWidget.style.right = '0px'
      divTiledeskWidget.style.top = '0px'
      divTiledeskWidget.style.bottom = '0px'
      divTiledeskWidget.style.width = '100%'
      divTiledeskWidget.style.height = '100%'
      divTiledeskWidget.style.maxWidth = 'none'
      divTiledeskWidget.style.maxHeight = 'none'
    } else if(!isOpen && this.isMobile && divTiledeskWidget){
      divTiledeskWidget.classList.remove('fullscreen')
      divTiledeskWidget.style.removeProperty('top')
      divTiledeskWidget.style.removeProperty('width')
      divTiledeskWidget.style.removeProperty('height')
      divTiledeskWidget.style.removeProperty('max-width')
      divTiledeskWidget.style.removeProperty('max-height')
      divTiledeskWidget.style.bottom = this.mobileMarginY
      if (this.align === 'left') {
        divTiledeskWidget.style.left = this.mobileMarginX
        divTiledeskWidget.style.removeProperty('right')
      } else {
        divTiledeskWidget.style.right = this.mobileMarginX
        divTiledeskWidget.style.removeProperty('left')
      }
    }

    //customize position for 'tiledeskdiv' for desktop if fullscreenMode is not active
    if(isOpen && !this.isMobile && !this.fullscreenMode && divTiledeskWidget && this.size){
      divTiledeskWidget.classList.add(this.size + '-size')
    }


  }

  setWidgetPreviewContainerSize(width: number, height: number){
    const divTiledeskWidget = this.windowContext.document.querySelector('.messagePreview');
    
    let headerPadding = 10
    let style = getComputedStyle(divTiledeskWidget)
    // console.log('computedddd', style.getPropertyValue('--messagePreviewHeight'))
    let currentHeight = +style.getPropertyValue('--messagePreviewHeight').substring(0, style.getPropertyValue('--messagePreviewHeight').length -2)
    this.windowContext.document.documentElement.style.setProperty('--messagePreviewHeight', currentHeight + height + headerPadding + 'px');
  }


  /**
   *
   * @param val
   */
  public setIsOpen(val: boolean) {
    // console.log('setIsOpen', val);
    this.isOpen = val;
    this.setParentBodyStyleMobile(val, this.isMobile)
    this.setElementStyle(val)
  }

  /**
   *
   * @param key
   * @param val
   */
  public setParameter(key: string, val: any, storage?: boolean) {
    // storage = true;
    this[key] = val;
    const obj = {'key': key, 'val': val};
  }

  /**
   *
   * @param key
   * @param val
   */
  public setAttributeParameter(key: string, val: any) {
    this.attributes[key] = val;
    this.setParameter('attributes', this.attributes, true);
  }

}