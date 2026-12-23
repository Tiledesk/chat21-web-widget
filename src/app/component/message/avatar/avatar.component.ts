import { knownPhoto, resolvePhoto } from 'src/app/utils/photo-cache';
import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ImageRepoService } from '../../../../chat21-core/providers/abstract/image-repo.service';
@Component({
    selector: 'chat-avatar-image',
    templateUrl: './avatar.component.html',
    styleUrls: ['./avatar.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AvatarComponent implements OnInit {

  @Input() senderID: string;
  @Input() senderFullname: string;
  @Input() baseLocation: string;
  url: string;
  constructor(private imageRepoService: ImageRepoService) { }

  ngOnInit() {
    if(this.senderID){
      if(this.senderID.indexOf('bot_') !== -1 || this.senderFullname.toLowerCase().includes('bot')){
        this.url =  this.baseLocation +'/assets/images/tommy_bot_tiledesk.svg'
      }else if( this.senderID.indexOf('bot_') == -1){
        this.url =  this.baseLocation +'/assets/images/chat_human_avatar.svg'
      }
      let url = this.imageRepoService.getImagePhotoUrl(this.senderID)
      // photo memory (utils/photo-cache): a known answer is used at once, with no request
      const known = knownPhoto(url)
      if (known !== undefined) {
        if (known) this.url = url
        return
      }
      this.checkImageExists(url, (existImage)=> {
        existImage? this.url = url: null; 
      })
    }
    
  }

  onBotImgError(event){
    event.target.src = this.baseLocation +'/assets/images/tommy_bot_tiledesk.svg'
  }
  onHumanImgError(event) {
    event.target.src = this.baseLocation + "/assets/images/chat_human_avatar.svg"
  }

  onLoadedBot(event){
    // console.log('LOADED Bot avatar image...')
  }

  onLoadedHuman(event){
    // console.log('LOADED Bot human image...')
  }


  /** Asks the photo once for the whole widget and remembers the answer for 24 hours (utils/photo-cache). */
  checkImageExists(imageUrl, callBack) {
    resolvePhoto(imageUrl).then(callBack);
  }

}
