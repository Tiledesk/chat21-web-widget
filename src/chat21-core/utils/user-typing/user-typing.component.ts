import { Component, OnInit, OnDestroy, Input, ElementRef, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'user-typing',
    templateUrl: './user-typing.component.html',
    styleUrls: ['./user-typing.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UserTypingComponent implements OnInit, OnDestroy {

  // @Input() idConversation: string;
  // @Input() idCurrentUser: string;
  // @Input() isDirect: boolean;
  @Input() typingLocation: string = 'content'
  @Input() translationMap: Map<string, string>;
  @Input() color: string;
  @Input() idUserTypingNow: string;
  @Input() nameUserTypingNow: string;
  /** text for screen readers in place of "<name> is writing" (e.g. "thinking") */
  @Input() statusText: string;
  // @Input() membersConversation: [string];

  constructor(private elementRef: ElementRef ) { }

  /** */
  ngOnInit() {
    this.elementRef.nativeElement.style.setProperty('--bubbleReceivedBackgroundColor', this.color);
  }

  /** */
  ngOnDestroy() {
    // this.unsubescribeAll();
  }


}
