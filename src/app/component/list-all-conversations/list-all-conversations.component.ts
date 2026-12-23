import { AfterViewInit, Component, ElementRef, EventEmitter, Input, IterableDiffers, OnDestroy, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Subscription } from 'rxjs';

// services
import { LoggerInstance } from 'src//chat21-core/providers/logger/loggerInstance';
import { Globals } from 'src/app/utils/globals';
import { compareValues, convertMessage, openPoweredByLink, translatedLabel } from 'src/app/utils/utils';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';

// models
import { ConversationModel } from 'src/chat21-core/models/conversation';

@Component({
    selector: 'chat-list-all-conversations',
    templateUrl: './list-all-conversations.component.html',
    styleUrls: ['./list-all-conversations.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})


export class ListAllConversationsComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('afallconv') private afallconv: ElementRef;
  @ViewChild('listBody') private listBody: ElementRef<HTMLElement>;
  @ViewChild('closedList', { read: ElementRef }) private closedList: ElementRef<HTMLElement>;
  // ========= begin:: Input/Output values ============//
  @Input() listConversations: Array<ConversationModel>;
  @Input() archivedConversations: Array<ConversationModel>;
  @Input() stylesMap: Map<string, string>;
  @Output() onConversationSelected = new EventEmitter<ConversationModel>();
  @Output() onCloseWidget = new EventEmitter();     // back: returns to the page before (the name is the old one)
  @Output() onClosePanel = new EventEmitter();      // the close button of the bar: closes the panel
  @Output() onNewConversation = new EventEmitter(); // the button at the bottom
  // ========= end:: Input/Output values ============//


  // ========= begin:: dichiarazione funzioni ======= //
  convertMessage = convertMessage;
  openPoweredByLink = openPoweredByLink;
  label = (key: string, fallback = '') => translatedLabel(this.translationMap, key, fallback);
  // ========= end:: dichiarazione funzioni ========= //

  // ========= begin:: sottoscrizioni ======= //
  subscriptions: Subscription[] = []; /** */


  // ========= begin:: variabili del componente ======= //
  allConversations: Array<ConversationModel>;
  // the rows shown: the open conversations first, then the closed ones, filtered by the search
  openConversations: Array<ConversationModel> = [];
  closedConversations: Array<ConversationModel> = [];
  searchText = '';
  /** the list is scrolled: a rule shows under the search (the edge the rows go under) */
  isListScrolled = false;
  translationMap: Map<string, string>;

  LABEL_START_NW_CONV: string;
  translationMapConversation: Map<string, string>;
  iterableDifferListConv: any;
  iterableDifferListArchivedConv: any;
  // ========= end:: variabili del componente ======== //
  private logger: LoggerService = LoggerInstance.getInstance();
  
  constructor(public g: Globals,
              private iterableDiffers: IterableDiffers,
              private customTranslateService: CustomTranslateService,) {
      this.iterableDifferListConv = this.iterableDiffers.find([]).create(null);
      this.iterableDifferListArchivedConv = this.iterableDiffers.find([]).create(null);
  }

  ngOnInit() {
    this.initialize();

  }

  ngAfterViewInit() {
    setTimeout(() => {
      if (this.afallconv) {
        this.afallconv.nativeElement.focus();
      }
    }, 1000);
  }

  ngDoCheck() {
    let changesListConversation = this.iterableDifferListConv.diff(this.listConversations);
    let changesListArchivedConversation = this.iterableDifferListArchivedConv.diff(this.archivedConversations);
    if (changesListConversation || changesListArchivedConversation) {
        this.concatAndOrderArray();
    }
  }

  public initTranslations() {
    const keysConversation = ['CLOSED', 'UNREAD_MESSAGES'];
    this.translationMapConversation = this.customTranslateService.translateLanguage(keysConversation);
    this.translationMap = this.customTranslateService.translateLanguage(['PREV_CONVERSATIONS', 'SEARCH_CONVERSATIONS', 'CONVERSATIONS_OPEN', 'CONVERSATIONS_CLOSED', 'CLOSED_CONVERSATIONS', 'NO_CONVERSATIONS_FOUND']);
  }

  initialize() {
    this.logger.debug('[LISTALLCONVERSATIONS] initialize');
    this.initTranslations();
    this.LABEL_START_NW_CONV = this.g.LABEL_START_NW_CONV; // is used ?? LABEL_START_NW_CONV there isn't in the template
    // this.subscriptions = [];
    this.allConversations = [];

    //this.conversationsService.initialize(this.senderId, this.tenant);
    // this.conversations = this.conversationsService.allConversations;
    // this.conversationsHandlerService = this.chatManager.conversationsHandlerService;
    // this.archivedConversationsService = this.chatManager.archivedConversationsService;
    // this.listConversations = this.conversationsHandlerService.conversations
    // this.archivedConversations = this.archivedConversationsService.archivedConversations;
    // this.conversationsService.checkListConversations();
    // this.conversationsService.checkListArchivedConversations();
    this.logger.debug('[LISTALLCONVERSATIONS] listconversations', this.listConversations, this.archivedConversations)
    this.concatAndOrderArray();
  }

  /**
   * 1 - concat array conversations
   * 2 - order array
   * 3 - aggiorno stato conversazione
   */
  concatAndOrderArray() {
    let TEMP;
    if (this.listConversations && this.listConversations.length > 0 ) {
      if ( this.archivedConversations && this.archivedConversations.length > 0 ) {
        TEMP = this.listConversations.concat(this.archivedConversations);
      } else {
        TEMP = this.listConversations;
      }
    } else if ( this.archivedConversations && this.archivedConversations.length > 0 ) {
      TEMP = this.archivedConversations;
    }
    if (!TEMP) { this.applyFilter(); return; }
    const result = [];
    const map = new Map();
    
    for (const item of TEMP) {
      if (!map.has(item.uid)) {
        map.set(item.uid, true);    // set any value to Map
        result.push(item);
      }
    }
    this.allConversations = result;
    this.allConversations.sort(compareValues('timestamp', 'desc'));
    this.logger.debug('[LISTALLCONVERSATIONS] concatAndOrderArray ', this.allConversations);
    this.applyFilter();
    // this.obsAllConversations.next(this.allConversations);
  }

  /** Splits the conversations in open and closed and keeps the ones that match the search. */
  applyFilter() {
    const query = normalizeForSearch(this.searchText);
    const matches = (conv: ConversationModel) => !query ||
      normalizeForSearch(conv?.sender_fullname).includes(query) ||
      normalizeForSearch(conv?.recipient_fullname).includes(query) ||
      normalizeForSearch(conv?.last_message_text).includes(query);
    const rows = (this.allConversations || []).filter(matches);
    this.openConversations = rows.filter(conv => !conv.archived);
    this.closedConversations = rows.filter(conv => conv.archived);
  }

  /** title of the "Conversazioni chiuse" row (v2); the short "Chiuse" of before if the key is missing */
  closedRowLabel(): string {
    return this.label('CLOSED_CONVERSATIONS', this.label('CONVERSATIONS_CLOSED', 'Closed conversations'));
  }

  // ========= begin:: ACTIONS ============//
  /**
   * The "Conversazioni chiuse" row: scrolls the list so the row and the closed conversations under it
   * come to the top. Only the list scrolls (no scrollIntoView: it would move the page around the widget
   * too); without animation when the user asks for reduced motion.
   */
  showClosedConversations() {
    const body = this.listBody?.nativeElement;
    const closed = this.closedList?.nativeElement;
    if (!body || !closed) { return; }
    const row = closed.previousElementSibling as HTMLElement | null;
    const rowHeight = row ? row.getBoundingClientRect().height : 0;
    const top = body.scrollTop + closed.getBoundingClientRect().top - body.getBoundingClientRect().top - rowHeight;
    const reduce = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = Math.max(0, top);
    if (typeof body.scrollTo === 'function') {
      body.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' });
    } else {
      body.scrollTop = target;
    }
  }

  onListScroll(el: HTMLElement) {
    const scrolled = !!el && el.scrollTop > 0;
    if (scrolled !== this.isListScrolled) {
      this.isListScrolled = scrolled;
    }
  }

  onSearch(text: string) {
    this.searchText = text || '';
    this.applyFilter();
  }

  /** Escape clears the search; on an empty search it does nothing here */
  onSearchEscape(event: Event) {
    if (this.searchText) {
      event.stopPropagation();
      this.onSearch('');
    }
  }

  returnClosePage() {
    this.onCloseWidget.emit();
  }

  closePanel() {
    this.onClosePanel.emit();
  }

  newConversation() {
    this.onNewConversation.emit();
  }

  onConversationSelectedFN(conversation: ConversationModel){
    this.logger.debug('[LISTALLCONVERSATIONS] openConversationByID: ', conversation);
    if (conversation) {
      // this.conversationsService.updateIsNew(conversation);
      this.onConversationSelected.emit(conversation);
    }
  }

  onImageLoadedFN(conversation: ConversationModel){
    this.logger.debug('[LISTALLCONVERSATIONS] onImageLoadedFN', conversation)
  }

  onConversationLoadedFN(conversation: ConversationModel){
    this.logger.debug('[LISTALLCONVERSATIONS] onConversationLoadedFN', conversation)
  }

  // private openConversationByID(conversation) {
  //   this.logger.debug('openConversationByID: ', conversation]);
  //   if ( conversation ) {
  //     // this.conversationsService.updateIsNew(conversation);
  //     this.onConversationSelected.emit(conversation);
  //   }
  // }

  /** */
  // getUrlImgProfile(uid?: string): string {
  //   const baseLocation = this.g.baseLocation;
  //   if (!uid || uid === 'system' ) {
  //       return baseLocation + IMG_PROFILE_BOT;
  //     } else if (uid === 'error') {
  //       return baseLocation + IMG_PROFILE_DEFAULT;
  //   } else {
  //       return baseLocation + IMG_PROFILE_DEFAULT;
  //   }
  // }
  // ========= end:: ACTIONS ============//


  // ========= begin:: DESTROY ALL SUBSCRIPTIONS ============//
    /** elimino tutte le sottoscrizioni */
    ngOnDestroy() {
      this.logger.debug('[LISTALLCONVERSATIONS] ngOnDestroy ->list conv subscriptions', this.subscriptions);
      //this.unsubscribe();
    }

   /** */
   unsubscribe() {
       this.subscriptions.forEach(function (subscription) {
           subscription.unsubscribe();
       });
       this.subscriptions = [];
       this.allConversations = [];
       this.listConversations = [];
       this.archivedConversations = [];
   }
   // ========= end:: DESTROY ALL SUBSCRIPTIONS ============//

}

/** Lower case and without accents, so "perche" finds "perché". */
function normalizeForSearch(text: string | undefined): string {
  return (text || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
