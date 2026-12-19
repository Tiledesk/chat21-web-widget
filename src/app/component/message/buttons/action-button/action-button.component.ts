import { Component, ElementRef, EventEmitter, Input, OnInit, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { getColorBck } from 'src/chat21-core/utils/utils-user';

@Component({
    selector: 'chat-action-button-attachment',
    templateUrl: './action-button.component.html',
    styleUrls: ['./action-button.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ActionButtonComponent implements OnInit {

  @Input() button: any;
  @Input() isConversationArchived: boolean = false;
  @Input() fontSize: string;
  @Input() backgroundColor: string;
  @Input() textColor: string;
  @Input() hoverBackgroundColor: string;
  @Input() hoverTextColor: string;
  @Output() onButtonClicked = new EventEmitter();

  public type: string = "action"
  constructor(private elementRef: ElementRef) { }

  ngOnInit() {
  }

  ngOnChanges(changes: SimpleChanges){
    //decomment if element should have same color of themeColor and fregroundColor
    if(this.fontSize) this.elementRef.nativeElement.querySelector('.action').style.setProperty('--buttonFontSize', this.fontSize);
    if(this.backgroundColor) this.elementRef.nativeElement.querySelector('.action').style.setProperty('--buttonBackgroundColor', this.backgroundColor);
    if(this.textColor) this.elementRef.nativeElement.querySelector('.action').style.setProperty('--buttonTextColor', this.textColor);
    if(this.hoverBackgroundColor) this.elementRef.nativeElement.querySelector('.action').style.setProperty('--hoverBackgroundColor', this.hoverBackgroundColor);
    if(this.hoverTextColor) this.elementRef.nativeElement.querySelector('.action').style.setProperty('--hoverTextColor', this.hoverTextColor);
    
  }

  onMouseOver(event){
    // if(this.themeColor) this.elementRef.nativeElement.querySelector('.action').style.background = this.themeColor
    // if(this.foregroundColor) this.elementRef.nativeElement.querySelector('.action').style.color = this.foregroundColor
  }

  onMouseOut(event){
    // this.elementRef.nativeElement.querySelector('.action').style.color = '';
    // this.elementRef.nativeElement.querySelector('.action').style.background = ''
  }

  actionButtonAction(){
    // archived conversation: the button is disabled (aria-disabled), also from the keyboard
    if (this.isConversationArchived) { return; }
    if ( this.button && this.button.action && this.button.action !== '') {
      const spanCheck = this.elementRef.nativeElement.querySelector('.action');
      if (spanCheck) {
        // const item = domRepresentation[0] as HTMLInputElement;
        if (!spanCheck.classList.contains('active')) {
          spanCheck.classList.add('active');
        }
        setTimeout(function() {
          if (spanCheck.classList.contains('active')) {
            spanCheck.classList.remove('active');
          }
        }, 400);
      }
      const event = { target: this, currentTarget: this}
      this.onButtonClicked.emit(event);
    }
  }

}
