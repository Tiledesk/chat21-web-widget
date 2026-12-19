import { resolvePhoto } from 'src/app/utils/photo-cache';
import { Component, EventEmitter, Input, IterableDiffers, OnInit, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { ConversationModel } from '../../../chat21-core/models/conversation';
import { LoggerService } from '../../../chat21-core/providers/abstract/logger.service';
import { LoggerInstance } from '../../../chat21-core/providers/logger/loggerInstance';
import { avatarPlaceholder, convertMessage, setColorFromString } from '../../utils/utils';

@Component({
    selector: 'chat-list-conversations',
    templateUrl: './list-conversations.component.html',
    styleUrls: ['./list-conversations.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ListConversationsComponent implements OnInit {

  // ========= begin:: Input/Output values ============//
  @Input() listConversations: Array<ConversationModel>;
  @Input() limit?: number
  @Input() stylesMap: Map<string, string>;
  @Input() translationMap: Map< string, string>;
  @Input() showClosedIcon = true;   // all conversations: the "Chiuse" section already says it
  @Output() onConversationSelected = new EventEmitter<ConversationModel>();
  @Output() onImageLoaded = new EventEmitter<ConversationModel>();
  @Output() onConversationLoaded = new EventEmitter<ConversationModel>();
  // ========= end:: Input/Output values ============//

  // ========= begin:: dichiarazione funzioni ======= //
  convertMessage = convertMessage;
  setColorFromString = setColorFromString;
  avatarPlaceholder = avatarPlaceholder;
  // ========= end:: dichiarazione funzioni ========= //

  iterableDifferListConv: any;
  private logger: LoggerService = LoggerInstance.getInstance();

  empDifferMap: Map<string, any> = new Map<string, any>();
  empMap = new Map<string, ConversationModel>();
  arrayDiffer: any;

  uidConvSelected: string;
  imageLoadedMap: Map<string, boolean> = new Map<string, boolean>();
  private photoRequested = new Set<string>();
  constructor(private iterableDiffers: IterableDiffers) {
      this.iterableDifferListConv = this.iterableDiffers.find([]).create(null);
      
    }

  ngOnInit() {
    this.logger.debug('[LISTCONVERSATIONS] ngOnInit', this.listConversations);
  }

  ngOnChanges(changes: SimpleChanges){

  }

  public openConversationByID(conversation) {
    this.logger.debug('[LISTCONVERSATIONS] openConversationByID: ', conversation);
    if ( conversation ) {
      // this.conversationsService.updateIsNew(conversation);
      // this.conversationsService.updateConversationBadge();
      this.uidConvSelected = conversation.uid
      this.onConversationSelected.emit(conversation);
    }
  }

  ngAfterViewInit() {
    this.logger.debug('[LISTCONVERSATIONS] ---ngAfterViewInit---: listConversations ', this.listConversations);
  }

  ngDoCheck() {
    let changesListConversation = this.iterableDifferListConv.diff(this.listConversations);

  }

  /**
   * Verifica se l'immagine esiste e si carica correttamente
   */
  /**
   * Name of a row for screen readers (WCAG 1.3.1, 4.1.2): what the row shows, in one sentence.
   * "Giulia, 2 minuti fa: Ciao, come posso aiutarti?, 3 non letti, Chiusa"
   */
  rowLabel(conversation: ConversationModel, timeAgo: string): string {
    if (!conversation) { return ''; }
    const parts: string[] = [];
    const head = [conversation.sender_fullname, timeAgo].filter(p => !!p && String(p).trim()).join(', ');
    parts.push(conversation.last_message_text ? (head ? head + ': ' : '') + conversation.last_message_text : head);
    if (conversation.is_new) {
      const unread = this.translationMap?.get('UNREAD_MESSAGES') || 'unread';
      parts.push(conversation.badge ? conversation.badge + ' ' + unread : unread);
    }
    if (conversation.archived && this.showClosedIcon) {
      const closed = this.translationMap?.get('CLOSED');
      if (closed) { parts.push(closed); }
    }
    return parts.filter(p => !!p).join(', ');
  }

  isImageLoaded(conversation: ConversationModel): boolean {
    if (!conversation?.image) {
      return false;
    }
    if (!this.imageLoadedMap.has(conversation.uid)) {
      this.loadPhoto(conversation);
    }
    return this.imageLoadedMap.get(conversation.uid) === true;
  }

  /** Photo of a row, asked once for the whole widget and remembered for 24 hours (utils/photo-cache).
   *  Always answered asynchronously, so the row never changes during the same change detection. */
  private loadPhoto(conversation: ConversationModel) {
    if (this.photoRequested.has(conversation.uid)) return;
    this.photoRequested.add(conversation.uid);
    resolvePhoto(conversation.image).then(ok => ok ? this.onImageLoad(conversation) : this.onImageError(conversation));
  }

  /**
   * Gestisce il caricamento riuscito dell'immagine
   */
  onImageLoad(conversation: ConversationModel) {
    if (conversation?.uid && conversation?.image) {
      this.imageLoadedMap.set(conversation.uid, true);
    }
  }

  /**
   * Gestisce l'errore di caricamento dell'immagine
   */
  onImageError(conversation: ConversationModel) {
    if (conversation?.uid) {
      this.imageLoadedMap.set(conversation.uid, false);
    }
  }


}
