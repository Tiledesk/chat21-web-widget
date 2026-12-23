import { Component, EventEmitter, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { Globals } from '../../utils/globals';

import { AppStorageService } from '../../../chat21-core/providers/abstract/app-storage.service';
// vedi: https://angular.io/guide/animations

@Component({
    selector: 'chat-launcher-button',
    templateUrl: './launcher-button.component.html',
    styleUrls: ['./launcher-button.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})

export class LauncherButtonComponent implements OnInit {
  @Output() onButtonClicked = new EventEmitter<boolean>();

  constructor(
    public g: Globals,
    public appStorageService: AppStorageService
  ) {
  }

  ngOnInit() {
  }

  /** "Open chat", plus the unread count when there is one (the badge itself is aria-hidden). */
  launcherAriaLabel(): string {
    const label = this.g.BUTTON_OPEN_CHAT || 'Open chat';
    const unread = this.g.conversationsBadge;
    return unread > 0 ? `${label} (${unread})` : label;
  }

  openCloseWidget() {
    const isLogged = this.g.isLogged;
    if (isLogged === true) {
      // this.g.isOpen = !this.g.isOpen;
      // this.g.setIsOpen(!this.g.isOpen);
      // this.appStorageService.setItem(LOCALSTORAGE_KEYS.IS_OPEN, this.g.isOpen);
     
    } 
    this.onButtonClicked.emit( this.g.isOpen );
  }

}
