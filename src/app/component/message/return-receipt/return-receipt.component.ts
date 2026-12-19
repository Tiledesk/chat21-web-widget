import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { MSG_STATUS_RETURN_RECEIPT, MSG_STATUS_SENT, MSG_STATUS_SENT_SERVER } from '../../../utils/constants';

@Component({
    selector: 'chat-return-receipt',
    templateUrl: './return-receipt.component.html',
    styleUrls: ['./return-receipt.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ReturnReceiptComponent implements OnInit {

  @Input() status: number;
  @Input() translationMap: Map<string, string>;

  // ========== begin:: set icon status message
  MSG_STATUS_SENT = MSG_STATUS_SENT;
  MSG_STATUS_SENT_SERVER = MSG_STATUS_SENT_SERVER;
  MSG_STATUS_RETURN_RECEIPT = MSG_STATUS_RETURN_RECEIPT;
  // ========== end:: icon status message

  constructor() { }

  ngOnInit() {
  }

  /**
   * Text alternative of the ticks (WCAG 1.1.1). It is an aria-label on role="img": the change of
   * state is not read aloud again inside the message log, only when the user reaches the message.
   */
  get statusLabel(): string | null {
    const t = this.translationMap;
    if (!this.status) { return t?.get('MESSAGE_STATUS_SENDING') || 'Sending'; }
    if (this.status == MSG_STATUS_SENT || this.status == MSG_STATUS_SENT_SERVER) { return t?.get('MESSAGE_STATUS_SENT') || 'Sent'; }
    if (this.status == MSG_STATUS_RETURN_RECEIPT) { return t?.get('MESSAGE_STATUS_DELIVERED') || 'Delivered'; }
    return null; // no tick is drawn for the other states
  }

}
