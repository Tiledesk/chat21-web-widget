import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { MAX_ATTACHMENTS, MIN_WIDTH_IMAGES } from 'src/app/utils/constants';
import { formatFileSize, isImageMime, PendingAttachment } from 'src/chat21-core/utils/utils-attachments';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';

@Component({
    selector: 'chat-conversation-attachment-preview',
    templateUrl: './conversation-preview.component.html',
    styleUrls: ['./conversation-preview.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ConversationPreviewComponent implements OnInit, OnChanges {
  @ViewChild('divPreview') public scrollMe: ElementRef;

  @Input() textInputTextArea: string;
  @Input() attachments: PendingAttachment[] = [];
  @Input() baseLocation: string;
  @Input() translationMap: Map< string, string>;
  @Input() stylesMap: Map<string, string>;
  @Input() fileUploadAccept: string;
  @Output() onSendAttachment = new EventEmitter<any>();
  @Output() onCloseModalPreview = new EventEmitter();
  /** altri file scelti dall'anteprima (stesso controllo di tipo, dimensione e numero del footer) */
  @Output() onAddAttachments = new EventEmitter<File[]>();
  /** indice dell'allegato da togliere */
  @Output() onRemoveAttachment = new EventEmitter<number>();

  public hideHeaderCloseButton: Boolean = false;
  readonly MAX_ATTACHMENTS = MAX_ATTACHMENTS;
  /** allegati pronti per la vista (miniature, nome, estensione, dimensione) */
  public items: Array<{ name: string, isImage: boolean, src: any, ext: string, size: string, metadata: any }> = [];
  public selectedIndex = 0;
  public sizeImage: { width: number, height: number };

  /**TEXT AREA PARAMETER */
  // public textInputTextArea: string = '';
  public isFilePendingToLoad: boolean = false;
  public HEIGHT_DEFAULT = '20px';
  public currentHeight: number = 0;


  // ========= begin:: gestione scroll view messaggi ======= //
  startScroll = true; // indica lo stato dello scroll: true/false -> è in movimento/ è fermo
  idDivScroll = 'c21-contentScroll-preview'; // id div da scrollare
  isScrolling = false;
  isIE = /msie\s|trident\//i.test(window.navigator.userAgent);
  firstScroll = true;
  // ========= end:: gestione scroll view messaggi ======= //

  public logger: LoggerService = LoggerInstance.getInstance()
  constructor(private sanitizer: DomSanitizer) { }

  ngOnInit() {
    this.logger.log('[LOADER-PREVIEW-PAGE] Hello!', this.textInputTextArea);
    this.setFocusOnId('chat21-main-message-context-preview')
    this.buildItems();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['attachments'] && !changes['attachments'].firstChange) {
      const prevLength = changes['attachments'].previousValue?.length ?? 0;
      this.buildItems();
      // nuovi file aggiunti: si mostra il primo dei nuovi
      if (this.items.length > prevLength) {
        this.select(prevLength);
      }
    }
  }

  get selected() {
    return this.items[this.selectedIndex];
  }

  get canAddMore(): boolean {
    return this.items.length < MAX_ATTACHMENTS;
  }

  private buildItems() {
    this.items = (this.attachments || []).map(att => {
      const type: string = att.metadata?.type || att.file?.type || '';
      const name: string = att.metadata?.name || att.file?.name || '';
      const isSvg = type.startsWith('image') && type.includes('svg');
      const isImage = isImageMime(type) || isSvg;
      const src = isSvg ? this.sanitizer.bypassSecurityTrustUrl(att.metadata.src) : att.metadata?.src;
      const dot = name.lastIndexOf('.');
      return {
        name,
        isImage,
        src,
        ext: dot > 0 ? name.substring(dot + 1) : '',
        size: formatFileSize(att.metadata?.size ?? att.file?.size),
        metadata: { ...att.metadata, src },
      };
    });
    if (this.selectedIndex >= this.items.length) {
      this.selectedIndex = Math.max(0, this.items.length - 1);
    }
    this.updateSize();
  }

  select(index: number) {
    if (index < 0 || index >= this.items.length) return;
    this.selectedIndex = index;
    this.updateSize();
  }

  remove(index: number, event?: Event) {
    event?.stopPropagation();
    this.onRemoveAttachment.emit(index);
  }

  onAddFiles(event: any) {
    const files: File[] = Array.from(event?.target?.files ?? []);
    if (files.length > 0) {
      this.onAddAttachments.emit(files);
    }
    // permette di scegliere di nuovo lo stesso file
    if (event?.target) {
      event.target.value = '';
    }
  }

  private updateSize() {
    const item = this.selected;
    this.sizeImage = item?.isImage ? this.getMetadataSize({ ...item.metadata }) : undefined;
  }

  /**
   *
   * @param metadata 
   * @return width, height
   */
  getMetadataSize(metadata): {width, height} {
    const MAX_WIDTH_IMAGES_PREVIEW = 230
    const MAX_HEIGHT_IMAGES_PREIEW = 150
    
    if(metadata.width === undefined){
      metadata.width= MAX_WIDTH_IMAGES_PREVIEW
    }
    if(metadata.height === undefined){
      metadata.height = MAX_WIDTH_IMAGES_PREVIEW
    }
    // const MAX_WIDTH_IMAGES = 300;
    
    const sizeImage = {
        width: metadata.width,
        height: metadata.height
    };
    
    // SCALE IN WIDTH --> for horizontal images
    if (metadata.width && metadata.width > MAX_WIDTH_IMAGES_PREVIEW) {
      const ratio = (metadata['width'] / metadata['height']);
      sizeImage.width = metadata.width = MAX_WIDTH_IMAGES_PREVIEW;
      sizeImage.height = metadata.height = MAX_WIDTH_IMAGES_PREVIEW / ratio;
    } else if(metadata.width && metadata.width <= 55){
      const ratio = (metadata['width'] / metadata['height']);
      sizeImage.width = MIN_WIDTH_IMAGES;
      sizeImage.height = MIN_WIDTH_IMAGES / ratio;
    }

    // SCALE IN HEIGHT --> for vertical images
    if(metadata.height && metadata.height > MAX_HEIGHT_IMAGES_PREIEW){
      const ratio = (metadata['height'] / metadata['width']);
      sizeImage.width = MAX_HEIGHT_IMAGES_PREIEW / ratio;
      sizeImage.height = MAX_HEIGHT_IMAGES_PREIEW ;
    }
    
    return sizeImage; // h.toString();
  }


  /** -------- TEXT AREA METHODS: BEGIN ----------- */
  onTextAreaChange(){
    this.resizeInputField();
    this.resizeModalHeight()
  }

  setFocusOnId(id) {
    setTimeout(function () {
        const textarea = document.getElementById(id);
        if (textarea) {
            textarea.setAttribute('value', '');
            textarea.focus();
        }
    }, 500);
  }

  resizeInputField() {
    try {
      const target = document.getElementById('chat21-main-message-context-preview') as HTMLInputElement;
      target.style.height = '100%';
      if (target.value === '\n') {
        target.value = '';
        target.style.height = this.HEIGHT_DEFAULT;
      } else if (target.scrollHeight > target.offsetHeight) {
        target.style.height = target.scrollHeight + 2 + 'px';
        target.style.minHeight = this.HEIGHT_DEFAULT;

      } else {
        target.style.height = this.HEIGHT_DEFAULT;
      }
    } catch (e) {
      this.logger.error('[LOADER-PREVIEW-PAGE] > Error :' + e);
    }
  }


  resizeModalHeight(){
    try{
      const textarea = document.getElementById('chat21-main-message-context-preview') as HTMLInputElement;
      const height = +textarea.style.height.substring(0, textarea.style.height.length - 2);
      
      if(height > 20 && height < 110){
        this.scrollMe.nativeElement.style.height = 'calc(39% + ' + (height - 20)+'px'
        // document.getElementById('chat21-button-send-preview').style.right = '18px'
        // this.scrollToBottom()
      } else if(height <= 20) {
        this.scrollMe.nativeElement.style.height = '39%'
      } else if(height > 110){
        // document.getElementById('chat21-button-send-preview').style.right = '18px'
      }


    } catch (e) {
      this.logger.error('[LOADER-PREVIEW-PAGE] > Error :' + e);
    }
  }

  private restoreTextArea() {
    this.resizeInputField();
    const textArea = (<HTMLInputElement>document.getElementById('chat21-main-message-context-preview'));
    this.textInputTextArea = ''; // clear the textarea
    if (textArea) {
      textArea.value = '';  // clear the textarea
      textArea.placeholder = this.translationMap.get('LABEL_PLACEHOLDER');  // restore the placholder
      this.logger.debug('[LOADER-PREVIEW-PAGE] AppComponent:restoreTextArea::restoreTextArea::textArea:', 'restored');
    } else {
      this.logger.error('[LOADER-PREVIEW-PAGE] restoreTextArea::textArea:', 'not restored');
    }
    this.setFocusOnId('chat21-main-message-context-preview');
  }

  /**
   * Single keyboard handler for the preview textarea:
   * - Enter (no modifier)               -> send the attachment with the typed message
   * - Shift / Alt / Ctrl / Meta + Enter -> insert a newline (default browser behavior)
   * - Escape                            -> close the preview modal
   * Tab navigation is handled by CDK cdkTrapFocus on the dialog wrapper.
   * @param event
   */
  onkeydown(event: KeyboardEvent) {
    const keyCode = event.which || event.keyCode;

    if (keyCode === 27) { // Esc
      this.onClickClose();
      return;
    }

    if (keyCode === 13) { // ENTER
      const hasModifier = event.metaKey || event.shiftKey || event.altKey || event.ctrlKey;
      if (hasModifier) {
        return;
      }

      event.preventDefault();
      const target = document.getElementById('chat21-main-message-context-preview') as HTMLInputElement;
      if (target) {
        this.textInputTextArea = target.value;
      }
      // gli allegati sono già il contenuto: si invia anche senza didascalia
      if (this.items.length > 0) {
        this.onSendAttachment.emit(this.textInputTextArea);
        this.restoreTextArea();
      }
      return;
    }
  }

  /** Component-level Esc handler to close the modal even when focus is not on the textarea. */
  @HostListener('keydown.escape', ['$event'])
  onHostEscape(event: Event){
    event.preventDefault();
    event.stopPropagation();
    this.onClickClose();
  }

  onPaste(event){
    this.resizeInputField();
    this.logger.debug('[LOADER-PREVIEW] onPaste', event)
    
  }

  onClickClose(){
    this.logger.debug('[LOADER-PREVIEW] onCLose')
    this.onCloseModalPreview.emit()
  }

  onSendPressed(event){
    this.logger.debug('[LOADER-PREVIEW] onSendPressed', event)
    if (this.items.length === 0) return;
    this.onSendAttachment.emit(this.textInputTextArea)
  }

  // =========== BEGIN: event emitter function ====== //
  onImageRenderedFN(event){
    this.isFilePendingToLoad = false
  }
  // =========== END: event emitter function ====== //
}
