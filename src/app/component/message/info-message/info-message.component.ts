import { Component, Input, OnInit, ChangeDetectionStrategy, Optional } from '@angular/core';
import { MessageModel } from '../../../../chat21-core/models/message';
import { LoggerService } from '../../../../chat21-core/providers/abstract/logger.service';
import { LoggerInstance } from '../../../../chat21-core/providers/logger/loggerInstance';
import { CustomTranslateService } from '../../../../chat21-core/providers/custom-translate.service';
import { INFO_MESSAGE_TYPE } from '../../../../chat21-core/utils/constants';
import { infoMessageType } from '../../../../chat21-core/utils/utils-message';

@Component({
    selector: 'chat-info-message',
    templateUrl: './info-message.component.html',
    styleUrls: ['./info-message.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class InfoMessageComponent implements OnInit {

  @Input() message: MessageModel
  @Input() baseLocation: string

  public message_text: string
  /** true quando una persona (non un bot né il sistema) entra nella conversazione */
  public isMemberJoined = false
  public memberId: string
  public memberName: string
  public memberJoinedText: string
  private logger: LoggerService = LoggerInstance.getInstance()

  constructor(@Optional() private customTranslateService: CustomTranslateService) { }

  ngOnInit() {
    this.logger.debug('[INFO-COMP] message ', this.message)
    // Fixes the bug: if a snippet of code is pasted and sent it is not displayed correctly info message
    if(this.message && this.message.text) {
      var regex = /<br\s*[\/]?>/gi;
      this.message.text = this.message.text.replace(regex, "\n")
      // this.message.text = replaceEndOfLine(this.message.text);
      this.logger.debug('[INFO-COMP] message .text  ', this.message.text )
    }
    this.setMemberJoined()
  }

  /** Scheda «nome + si è unito alla conversazione» quando entra una persona */
  private setMemberJoined() {
    this.isMemberJoined = false
    if (!this.message?.attributes?.messagelabel || infoMessageType(this.message) !== INFO_MESSAGE_TYPE.MEMBER_JOINED_GROUP) {
      return
    }
    const params = this.message.attributes.messagelabel.parameters || {}
    const memberId: string = params.member_id
    if (!memberId || memberId.startsWith('bot_') || memberId.startsWith('system')) {
      return
    }
    const labels = this.customTranslateService?.translateLanguage(['MEMBER_JOINED_TEXT', 'MEMBER_JOINED_FALLBACK_NAME']) || new Map<string, string>()
    const fromParts = [params.firstname, params.lastname].filter(p => typeof p === 'string' && p.trim()).join(' ').trim()
    const fullname = typeof params.fullname === 'string' && params.fullname.trim() !== memberId ? params.fullname.trim() : ''
    this.memberId = memberId
    this.memberName = fromParts || fullname || labels.get('MEMBER_JOINED_FALLBACK_NAME') || 'Un operatore'
    this.memberJoinedText = labels.get('MEMBER_JOINED_TEXT') || 'joined the conversation'
    this.isMemberJoined = true
  }

}
