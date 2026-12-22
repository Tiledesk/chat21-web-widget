// Layout of "Le tue conversazioni" (v2, specs 3.2) with the real components and the global .c21-body
// rule of app.component.scss: the "Conversazioni chiuse" row stays stuck at the bottom of the list
// while the open ones scroll, and a click brings it to the top with the closed ones under it.
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { TranslatorService } from 'src/app/providers/translator.service';
import { ImageRepoService } from 'src/chat21-core/providers/abstract/image-repo.service';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { Globals } from '../../utils/globals';
import { ListAllConversationsComponent } from './list-all-conversations.component';
import { ListConversationsComponent } from '../list-conversations/list-conversations.component';
import { DateAgoPipe } from '../../pipe/date-ago.pipe';
import { IconComponent } from '../icon/icon.component';

describe('All conversations layout: closed conversations row', () => {
  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  let style: HTMLStyleElement;

  beforeEach(async () => {
    LoggerInstance.setInstance(new CustomLogger(ngxlogger));
    style = document.createElement('style');
    style.textContent = `.c21-body { position: absolute; top: 56px; bottom: 0; left: 0; right: 0; padding: 0; margin: 0 auto; overflow: auto; }
      .truncate { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }`;
    document.head.appendChild(style);
    await TestBed.configureTestingModule({
      declarations: [ListAllConversationsComponent, ListConversationsComponent, DateAgoPipe],
      imports: [IconComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        Globals,
        { provide: ImageRepoService, useValue: { getImagePhotoUrl: () => '' } },
        { provide: TranslatorService, useValue: { getLanguage: () => 'it' } },
        { provide: CustomTranslateService, useValue: { translateLanguage: (k: string[]) => new Map(k.map(x => [x, x])) } },
      ],
    }).compileComponents();
  });
  afterEach(() => style.remove());

  function render(openCount: number, closedCount: number) {
    const g = TestBed.inject(Globals);
    g.initDefafultParameters();
    g.project = { widgetTitle: 'Test' } as any;
    g.LABEL_START_NW_CONV = 'Nuova conversazione';
    const conv = (i: number, archived: boolean) => ({
      uid: (archived ? 'c' : 'o') + i, sender_fullname: 'User ' + i, last_message_text: 'Message ' + i,
      timestamp: 1000 - i - (archived ? 500 : 0), type: 'text', archived, avatar: 'U', color: '#e57'
    } as any);
    const fixture = TestBed.createComponent(ListAllConversationsComponent);
    const host = fixture.nativeElement as HTMLElement;
    host.style.cssText = 'display:block; position:relative; width:380px; height:600px;';
    document.body.appendChild(host);
    fixture.componentInstance.listConversations = Array.from({ length: openCount }, (_, i) => conv(i, false));
    fixture.componentInstance.archivedConversations = Array.from({ length: closedCount }, (_, i) => conv(i, true));
    fixture.detectChanges();
    fixture.detectChanges();
    const body = host.querySelector('.c21-body') as HTMLElement;
    const row = host.querySelector('.td-allconv-closed') as HTMLElement;
    return { fixture, host, body, row };
  }

  it('stays stuck at the bottom of the list with many open conversations', () => {
    const { fixture, host, body, row } = render(20, 3);
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
    const bodyBottom = body.getBoundingClientRect().bottom;
    expect(Math.abs(row.getBoundingClientRect().bottom - bodyBottom)).toBeLessThan(2);
    // still stuck after some scrolling among the open ones
    body.scrollTop = 200;
    expect(Math.abs(row.getBoundingClientRect().bottom - bodyBottom)).toBeLessThan(2);
    // its row: 56px, content in line with the search field (16px from the panel)
    const button = row.querySelector('.td-allconv-closed__row') as HTMLElement;
    expect(Math.round(button.getBoundingClientRect().height)).toBe(56);
    const icon = row.querySelector('.td-allconv-closed__icon') as HTMLElement;
    const search = host.querySelector('.td-allconv-search') as HTMLElement;
    expect(Math.round(icon.getBoundingClientRect().left)).toBe(Math.round(search.getBoundingClientRect().left));
    fixture.destroy();
    host.remove();
  });

  it('a click brings the row and the closed ones to the top of the list', () => {
    const { fixture, host, body, row } = render(20, 3);
    const reduce = spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    (row.querySelector('.td-allconv-closed__row') as HTMLElement).click();
    expect(reduce).toHaveBeenCalled();
    const top = row.getBoundingClientRect().top - body.getBoundingClientRect().top;
    // at the top, or as high as the list can scroll
    const atEnd = Math.abs(body.scrollTop + body.clientHeight - body.scrollHeight) < 2;
    expect(top < 2 || atEnd).toBeTrue();
    const firstClosed = host.querySelector('.td-allconv-closed-list .c21-item-conversation') as HTMLElement;
    expect(firstClosed.getBoundingClientRect().top).toBeGreaterThanOrEqual(row.getBoundingClientRect().bottom - 1);
    fixture.destroy();
    host.remove();
  });
});
