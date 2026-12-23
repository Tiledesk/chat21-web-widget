import { Component, EventEmitter, Input, OnChanges, Output, ChangeDetectionStrategy } from '@angular/core';
import { DisplayAttachment, formatFileSize } from 'src/chat21-core/utils/utils-attachments';
import { openImageLightbox } from 'src/app/utils/image-lightbox';

/**
 * Allegati multipli di un messaggio (`attributes.attachments`): griglia di immagini
 * (1, 2, 2×2 con "+N") e schede dei file con nome, estensione e dimensione.
 */
@Component({
    selector: 'chat-attachments',
    templateUrl: './attachments.component.html',
    styleUrls: ['./attachments.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AttachmentsComponent implements OnChanges {

  /** quante immagini mostrare prima del riquadro "+N" */
  static readonly MAX_VISIBLE_IMAGES = 4;

  @Input() attachments: DisplayAttachment[] = [];
  @Input() translationMap: Map<string, string>;
  @Output() onElementRendered = new EventEmitter<{ element: string; status: boolean }>();

  images: DisplayAttachment[] = [];
  files: Array<DisplayAttachment & { ext: string; sizeLabel: string }> = [];
  expanded = false;
  private renderedNotified = false;

  ngOnChanges(): void {
    const list = this.attachments || [];
    this.images = list.filter(a => a.isImage);
    this.files = list.filter(a => !a.isImage).map(a => {
      const dot = (a.name || '').lastIndexOf('.');
      return { ...a, ext: dot > 0 ? a.name.substring(dot + 1) : '', sizeLabel: formatFileSize(a.size) };
    });
    this.renderedNotified = false;
    if (this.images.length === 0) {
      this.notifyRendered();
    }
  }

  /** immagini visibili: con più di 4 si mostrano le prime 4 e l'ultima porta "+N" */
  get visibleImages(): DisplayAttachment[] {
    if (this.expanded || this.images.length <= AttachmentsComponent.MAX_VISIBLE_IMAGES) {
      return this.images;
    }
    return this.images.slice(0, AttachmentsComponent.MAX_VISIBLE_IMAGES);
  }

  get hiddenCount(): number {
    return this.expanded ? 0 : Math.max(0, this.images.length - AttachmentsComponent.MAX_VISIBLE_IMAGES);
  }

  /** classe della griglia in base al numero di immagini visibili */
  get gridClass(): string {
    const n = this.visibleImages.length;
    if (n <= 1) return 'grid-1';
    if (n === 2) return 'grid-2';
    if (n === 3) return 'grid-3';
    return 'grid-4';
  }

  onImageClick(image: DisplayAttachment, index: number) {
    if (this.hiddenCount > 0 && index === AttachmentsComponent.MAX_VISIBLE_IMAGES - 1) {
      this.expanded = true;
      return;
    }
    // come le immagini singole: si apre a tutto schermo dentro il widget, non in un'altra scheda
    openImageLightbox(image.src, image.name, this.translationMap?.get('CLOSE'));
  }

  onImageLoaded() {
    this.notifyRendered();
  }

  private notifyRendered() {
    if (this.renderedNotified) return;
    this.renderedNotified = true;
    this.onElementRendered.emit({ element: 'attachments', status: true });
  }
}
