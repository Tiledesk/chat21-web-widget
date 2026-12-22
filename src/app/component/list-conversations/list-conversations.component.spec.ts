import { TranslatorService } from './../../providers/translator.service';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ListConversationsComponent } from './list-conversations.component';
import { DateAgoPipe } from '../../pipe/date-ago.pipe';
import { NGXLogger } from 'ngx-logger';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';

describe('ListConversationsComponent', () => {
  let component: ListConversationsComponent;
  let fixture: ComponentFixture<ListConversationsComponent>;
  let ngxlogger: NGXLogger;
  let customLogger = new CustomLogger(ngxlogger)
  
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ ListConversationsComponent, DateAgoPipe ],
      providers:[
        TranslatorService
      ],
      schemas: [NO_ERRORS_SCHEMA]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ListConversationsComponent);
    component = fixture.componentInstance;
    LoggerInstance.setInstance(customLogger)
    let logger = LoggerInstance.getInstance()
    component['logger']= logger
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // a closed conversation with unread messages: the count goes left of the clock, never on it
  it('puts the unread count left of the clock of a closed conversation', () => {
    const row = (archived: boolean) => ({
      uid: archived ? 'c-closed' : 'c-open', sender_fullname: 'Tasko', last_message_text: 'Ciao',
      timestamp: Date.now(), type: 'text', is_new: true, badge: 2, archived, color: '#e91e63', avatar: 'T'
    });
    component.translationMap = new Map([['CLOSED', 'Chiusa']]);
    component.listConversations = [row(true), row(false)] as any;
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.c21-item-conversation');
    const closedBadge: HTMLElement = rows[0].querySelector('.c21-divBudge');
    const openBadge: HTMLElement = rows[1].querySelector('.c21-divBudge');
    expect(rows[0].querySelector('.c21-icon-archived-chat')).toBeTruthy();
    expect(closedBadge.classList).toContain('c21-divBudge--before-clock');
    expect(rows[0].querySelector('.c21-msg').classList).toContain('c21-msg--two-marks');
    expect(openBadge.classList).not.toContain('c21-divBudge--before-clock');
    expect(rows[1].querySelector('.c21-icon-archived-chat')).toBeNull();
  });

  // WCAG 1.3.1 / 4.1.2: the name of a row says what the row shows
  it('reads the unread count next to the badge, and leaves the row name to its visible text', () => {
    component.translationMap = new Map([['UNREAD_MESSAGES', 'non letti']]);
    const conv: any = { sender_fullname: 'Giulia', last_message_text: 'Ciao', is_new: true, badge: 3 };
    expect(component.unreadLabel(conv)).toBe('3 non letti');
    expect(component.unreadLabel({ ...conv, badge: 0 })).toBe('non letti');
    expect(component.unreadLabel({ ...conv, is_new: false })).toBe('');
  });

  // v2, all conversations: closed rows greyed with a check; off by default (home and other lists as before)
  it('greys the closed rows only with closedStyle', () => {
    const root = () => fixture.nativeElement.querySelector('#c21-app-list-conversations') as HTMLElement;
    component.translationMap = new Map([['CLOSED', 'Chiusa']]);
    component.listConversations = [{ uid: 'c', sender_fullname: 'A', last_message_text: 'x', timestamp: Date.now(), type: 'text', archived: true, avatar: 'A' }] as any;
    fixture.detectChanges();
    expect(component.closedStyle).toBeFalse();
    expect(root().classList).not.toContain('td-conv-list--closed');
    component.closedStyle = true;
    fixture.detectChanges();
    expect(root().classList).toContain('td-conv-list--closed');
    expect(fixture.nativeElement.querySelector('.c21-icon-archived-chat')).toBeTruthy();
  });
});
