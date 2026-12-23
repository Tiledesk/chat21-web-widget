import { CustomTranslateService } from './../../../chat21-core/providers/custom-translate.service';
import { NO_ERRORS_SCHEMA, IterableDiffers, IterableDifferFactory } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { Globals } from '../../utils/globals';

import { ListAllConversationsComponent } from './list-all-conversations.component';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { NGXLogger } from 'ngx-logger';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';

describe('ListAllConversationsComponent', () => {
  let component: ListAllConversationsComponent;
  let fixture: ComponentFixture<ListAllConversationsComponent>;
  let ngxlogger: NGXLogger;
  let customLogger = new CustomLogger(ngxlogger)
  
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ ListAllConversationsComponent ],
      imports: [
        TranslateModule.forRoot(),
      ],
      providers: [
        Globals,
        IterableDiffers,
        CustomTranslateService,
        TranslateService
      ],
      schemas: [NO_ERRORS_SCHEMA]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ListAllConversationsComponent);
    component = fixture.componentInstance;
    LoggerInstance.setInstance(customLogger)
    let logger = LoggerInstance.getInstance()
    component['logger']= logger
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the rule under the search only while the list is scrolled', () => {
    const body = fixture.nativeElement.querySelector('.c21-body') as HTMLElement;
    expect(body.classList.contains('td-allconv-body--scrolled')).toBeFalse();
    component.onListScroll({ scrollTop: 40 } as HTMLElement);
    fixture.detectChanges();
    expect(body.classList.contains('td-allconv-body--scrolled')).toBeTrue();
    component.onListScroll({ scrollTop: 0 } as HTMLElement);
    fixture.detectChanges();
    expect(body.classList.contains('td-allconv-body--scrolled')).toBeFalse();
  });

  // v2 (specs 3.2): "Conversazioni chiuse" as a row of the list, stuck at the bottom; closed rows greyed
  describe('closed conversations row (v2)', () => {
    const conv = (uid: string, archived: boolean, t: number) => ({
      uid, sender_fullname: 'User ' + uid, last_message_text: 'Ciao', timestamp: t, archived
    } as any);

    function show(open: any[], closed: any[]) {
      component.listConversations = open;
      component.archivedConversations = closed;
      fixture.detectChanges();
    }

    it('shows the row with the count, after the open conversations, and keeps "Aperte" for screen readers', () => {
      component.translationMap = new Map([['CLOSED_CONVERSATIONS', 'Conversazioni chiuse'], ['CONVERSATIONS_OPEN', 'Aperte']]);
      show([conv('a', false, 3), conv('b', false, 2)], [conv('c', true, 1), conv('d', true, 0)]);
      const el: HTMLElement = fixture.nativeElement;
      const row = el.querySelector('.td-allconv-closed') as HTMLElement;
      expect(row).toBeTruthy();
      expect(row.tagName).toBe('H3');
      expect(row.querySelector('button.td-allconv-closed__row')).toBeTruthy();
      expect(row.querySelector('.td-allconv-closed__title').textContent.trim()).toBe('Conversazioni chiuse');
      expect(row.querySelector('.td-allconv-closed__count').textContent.trim()).toBe('2');
      expect(row.nextElementSibling.classList).toContain('td-allconv-closed-list');
      const openTitle = el.querySelector('.td-allconv-section') as HTMLElement;
      expect(openTitle.classList).toContain('td-allconv-section--sr');
      expect(openTitle.textContent.trim()).toBe('Aperte');
    });

    it('has no row without closed conversations', () => {
      show([conv('a', false, 3)], []);
      expect(fixture.nativeElement.querySelector('.td-allconv-closed')).toBeNull();
    });

    it('falls back to the short label of before when the new key is missing', () => {
      component.translationMap = new Map([['CONVERSATIONS_CLOSED', 'Chiuse']]);
      expect(component.closedRowLabel()).toBe('Chiuse');
      component.translationMap = new Map();
      expect(component.closedRowLabel()).toBe('Closed conversations');
    });

    it('the count follows the search', () => {
      show([conv('a', false, 3)], [conv('c', true, 1), conv('d', true, 0)]);
      component.onSearch('User c');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.td-allconv-closed__count').textContent.trim()).toBe('1');
    });

    it('a click scrolls only the list, to bring the closed ones into view', () => {
      show([conv('a', false, 3), conv('b', false, 2)], [conv('c', true, 1)]);
      const body = fixture.nativeElement.querySelector('.c21-body') as HTMLElement;
      const scrollSpy = spyOn(body, 'scrollTo');
      const winSpy = spyOn(window, 'scrollTo');
      (fixture.nativeElement.querySelector('.td-allconv-closed__row') as HTMLElement).click();
      expect(scrollSpy).toHaveBeenCalledTimes(1);
      const arg = scrollSpy.calls.mostRecent().args[0] as ScrollToOptions;
      expect(arg.top).toBeGreaterThanOrEqual(0);
      expect(winSpy).not.toHaveBeenCalled();
    });
  });
});
