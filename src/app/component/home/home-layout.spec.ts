// Layout of the home conversations card with the real components and the global .c21-body rule
// of app.component.scss (margin: 0 auto): the rows must fit the card (v2 bug: time cut on the right).
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { TranslatorService } from 'src/app/providers/translator.service';
import { ChatManager } from 'src/chat21-core/providers/chat-manager';
import { ImageRepoService } from 'src/chat21-core/providers/abstract/image-repo.service';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { WaitingService } from 'src/app/providers/waiting.service';
import { Globals } from '../../utils/globals';
import { HomeComponent } from './home.component';
import { HomeConversationsComponent } from '../home-conversations/home-conversations.component';
import { ListConversationsComponent } from '../list-conversations/list-conversations.component';
import { DateAgoPipe } from '../../pipe/date-ago.pipe';
import { IconComponent } from '../icon/icon.component';

describe('Home layout: conversations card', () => {
  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  let style: HTMLStyleElement;

  beforeEach(async () => {
    LoggerInstance.setInstance(new CustomLogger(ngxlogger));
    // the global rule of app.component.scss (chat-root .c21-body) that caused the cut
    style = document.createElement('style');
    style.textContent = `.c21-body { position: absolute; top: 56px; bottom: 0; left: 0; right: 0; padding: 0; margin: 0 auto; overflow: auto; }
      .truncate { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }`;
    document.head.appendChild(style);
    await TestBed.configureTestingModule({
      declarations: [HomeComponent, HomeConversationsComponent, ListConversationsComponent, DateAgoPipe],
      imports: [IconComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        Globals,
        { provide: ImageRepoService, useValue: { getImagePhotoUrl: () => '' } },
        { provide: ChatManager, useValue: {} },
        { provide: TranslatorService, useValue: { getLanguage: () => 'it' } },
        { provide: CustomTranslateService, useValue: { translateLanguage: (k: string[]) => new Map(k.map(x => [x, x])) } },
        { provide: WaitingService, useValue: { getCurrent: () => of([]) } },
        { provide: TiledeskAuthService, useValue: { getCurrentUser: () => ({}) } },
      ],
    }).compileComponents();
  });
  afterEach(() => style.remove());

  function measure(extraCss = '') {
    const extra = document.createElement('style');
    extra.textContent = extraCss;
    document.head.appendChild(extra);
    const g = TestBed.inject(Globals);
    g.initDefafultParameters();
    g.project = { logoChat: 'nologo', widgetTitle: 'Test' } as any;
    g.welcomeTitle = 'Ciao'; g.welcomeMsg = 'Come possiamo aiutarti?';
    g.SHOW_ALL_CONV = 'vedi tutte'; g.showAllConversations = true; g.showWaitTime = false;
    const fixture = TestBed.createComponent(HomeComponent);
    const host = fixture.nativeElement as HTMLElement;
    host.style.cssText = 'display:block; position:relative; width:380px; height:700px;';
    const longText = 'I didn\'t understand. Can you rephrase your question? This is a long last message';
    fixture.componentInstance.listConversations = [
      { uid: 'c1', sender_fullname: 'blank', timestamp: Date.now(), last_message_text: longText, type: 'text', avatar: 'G', color: '#e57' } as any,
      { uid: 'c2', sender_fullname: 'blank', timestamp: Date.now() - 600000, last_message_text: 'Hi, how can I help you?', type: 'text', avatar: 'G', color: '#e57' } as any,
    ];
    fixture.componentInstance.archivedConversations = [];
    fixture.componentInstance.translationMap = new Map();
    fixture.detectChanges();
    fixture.detectChanges();
    const card = host.querySelector('.td-home-recent').getBoundingClientRect();
    const times = Array.from(host.querySelectorAll('.c21-last-time')).map(e => e.getBoundingClientRect());
    const balls = Array.from(host.querySelectorAll('.c21-item-conversation .c21-ball')).map(e => e.getBoundingClientRect());
    const list = host.querySelector('chat-list-conversations #c21-app-list-conversations') as HTMLElement;
    const out = { card: [card.left, card.right], times: times.map(t => [t.left, t.right]), balls: balls.map(b => b.left), listDisplay: getComputedStyle(list).display };
    extra.remove();
    fixture.destroy();
    return out;
  }

  it('rows fit the card: time inside on the right, avatar inside on the left; the inner list keeps its box', () => {
    const m = measure();
    expect(m.times.length).toBe(2);
    m.times.forEach(t => expect(t[1]).toBeLessThanOrEqual(m.card[1]));
    m.balls.forEach(b => expect(b).toBeGreaterThanOrEqual(m.card[0]));
    expect(m.listDisplay).not.toBe('contents');
  });
});
