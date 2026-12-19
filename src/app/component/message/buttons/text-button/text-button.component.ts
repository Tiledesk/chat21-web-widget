import { Component, ElementRef, EventEmitter, Input, OnInit, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';


@Component({
    selector: 'chat-text-button-attachment',
    templateUrl: './text-button.component.html',
    styleUrls: ['./text-button.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class TextButtonComponent implements OnInit {

  @Input() button: any;
  @Input() isConversationArchived: boolean;
  @Input() fontSize: string;
  @Input() backgroundColor: string;
  @Input() textColor: string;
  @Input() hoverBackgroundColor: string;
  @Input() hoverTextColor: string;
  @Output() onButtonClicked = new EventEmitter();

  public type: string = "text"
  constructor(private elementRef: ElementRef) { }

  ngOnInit() {
  }

  ngOnChanges(changes: SimpleChanges){
    //decomment if element should have same color of themeColor and fregroundColor
    if(this.fontSize) this.elementRef.nativeElement.querySelector('.text').style.setProperty('--buttonFontSize', this.fontSize);
    if(this.backgroundColor) this.elementRef.nativeElement.querySelector('.text').style.setProperty('--buttonBackgroundColor', this.backgroundColor);
    if(this.textColor) this.elementRef.nativeElement.querySelector('.text').style.setProperty('--buttonTextColor', this.textColor);
    if(this.hoverBackgroundColor) this.elementRef.nativeElement.querySelector('.text').style.setProperty('--buttonHoverBackgroundColor', this.hoverBackgroundColor);
    if(this.hoverTextColor) this.elementRef.nativeElement.querySelector('.text').style.setProperty('--buttonHoverTextColor', this.hoverTextColor);
  }

  onMouseOver(event){
    // if(this.backgroundColor) this.elementRef.nativeElement.querySelector('.text').style.background = this.textColor
    // if(this.textColor) this.elementRef.nativeElement.querySelector('.text').style.color = this.backgroundColor
  }

  onMouseOut(event){
    // this.elementRef.nativeElement.querySelector('.text').style.color = '';
    // this.elementRef.nativeElement.querySelector('.text').style.background = ''
  }

  actionButtonText(){
    // archived conversation: the button is disabled (aria-disabled), also from the keyboard
    if (this.isConversationArchived) { return; }
    const event = { target: this, currentTarget: this}
    this.onButtonClicked.emit(event)
  }

}
