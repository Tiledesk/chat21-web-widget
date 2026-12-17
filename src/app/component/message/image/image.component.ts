import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { saveAs } from 'file-saver';
import { openImageLightbox } from 'src/app/utils/image-lightbox';

@Component({
    selector: 'chat-image',
    templateUrl: './image.component.html',
    styleUrls: ['./image.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ImageComponent implements OnInit {

  @Input() metadata: any;
  @Input() width: any;
  @Input() height: any;
  @Output() onElementRendered = new EventEmitter<{element: string, status: boolean}>();

  loading: boolean = true
  tooltipMessage: string;

  
  constructor() { }

  ngOnInit() {
  }

  onLoaded(event){
    this.loading = false
    this.onElementRendered.emit({element: "image", status:true})
  }

  downloadImage(url: string, fileName: string) {
    // console.log('Image COMP - IMAGE URL ', url); 
    // console.log('Image COMP - IMAGE FILENAME ', fileName); 
    fileName? null: fileName = decodeURIComponent(decodeURIComponent(url).split('/').pop())
    // const a: any = document.createElement('a');
    // a.href = this.sanitizer.bypassSecurityTrustUrl(url);
    // a.download = fileName;
    // document.body.appendChild(a);
    // a.style = 'display: none';
    // a.click();
    // a.remove();
    saveAs(url, fileName);
    // this.onClickImage()
  }

  /** Apre l'immagine a tutto schermo dentro il widget (sfondo bianco, chiudi in alto a destra). */
  onClickImage(){
    openImageLightbox(this.metadata?.src, this.metadata?.name, this.tooltipMessage);
  }

}
