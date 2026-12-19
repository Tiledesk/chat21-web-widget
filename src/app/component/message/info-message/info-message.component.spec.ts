import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing';

import { MessageModel } from 'src/chat21-core/models/message';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { CustomLogger } from 'src/chat21-core/providers/logger/customLogger';
import { NGXLogger } from 'ngx-logger';
import { TooltipDirective } from '../../../directives/tooltip.directive';
import { DateAgoPipe } from '../../../pipe/date-ago.pipe';
import { MarkedPipe } from '../../../pipe/marked.pipe';
import { InfoMessageComponent } from './info-message.component';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { NO_ERRORS_SCHEMA } from '@angular/core';

describe('InfoMessageComponent', () => {
  let component: InfoMessageComponent;
  let fixture: ComponentFixture<InfoMessageComponent>;
  const ngxlogger = jasmine.createSpyObj('NGXLogger', ['log', 'trace', 'debug', 'warn', 'error', 'info']);
  const customLogger = new CustomLogger(ngxlogger);

  beforeEach(waitForAsync(() => {
    LoggerInstance.setInstance(customLogger);
    TestBed.configureTestingModule({
      declarations: [InfoMessageComponent, MarkedPipe, DateAgoPipe, TooltipDirective],
      providers: [
        { provide: CustomTranslateService, useValue: { translateLanguage: () => new Map([['MEMBER_JOINED_TEXT', 'si è unito alla conversazione'], ['MEMBER_JOINED_FALLBACK_NAME', 'Un operatore']]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(InfoMessageComponent);
    component = fixture.componentInstance;
    component.message = { text: 'hello', timestamp: Date.now() } as MessageModel;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnInit should replace br tags with newlines in message text', () => {
    const msg = { text: 'a<br/>b<br>c', timestamp: Date.now() } as MessageModel;
    component.message = { ...msg };
    component.ngOnInit();
    expect(component.message.text).toContain('\n');
    expect(component.message.text).not.toContain('<br');
  });

  it('ngOnInit should tolerate missing message', () => {
    component.message = undefined as any;
    expect(() => component.ngOnInit()).not.toThrow();
  });

  it('ngOnInit should tolerate message without text', () => {
    component.message = { timestamp: Date.now() } as MessageModel;
    expect(() => component.ngOnInit()).not.toThrow();
  });

  const joined = (parameters: any) => ({
    text: 'Giulia alla chat si è unito',
    timestamp: Date.now(),
    attributes: { messagelabel: { key: 'MEMBER_JOINED_GROUP', parameters } },
  } as any as MessageModel);

  it('shows avatar, name and text when a person joins', () => {
    component.message = joined({ member_id: 'u123', firstname: 'Giulia', lastname: 'Neri', fullname: 'Giulia Neri' });
    component.ngOnInit();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(component.isMemberJoined).toBeTrue();
    expect(el.querySelector('.member-joined-name')?.textContent?.trim()).toBe('Giulia Neri');
    expect(el.querySelector('.member-joined-text')?.textContent?.trim()).toBe('si è unito alla conversazione');
    expect(el.querySelector('chat-avatar-image')).not.toBeNull();
    expect(el.querySelector('.base_info')).toBeNull();
  });

  it('uses the fullname, then a fallback, when first and last name are missing', () => {
    component.message = joined({ member_id: 'u123', fullname: 'Mario Rossi' });
    component.ngOnInit();
    expect(component.memberName).toBe('Mario Rossi');
    component.message = joined({ member_id: 'u123', fullname: 'u123' });
    component.ngOnInit();
    expect(component.memberName).toBe('Un operatore');
  });

  it('keeps the plain info pill for bots, system and other info messages', () => {
    component.message = joined({ member_id: 'bot_abc', firstname: 'Bot' });
    component.ngOnInit();
    expect(component.isMemberJoined).toBeFalse();
    component.message = joined({ member_id: 'system' });
    component.ngOnInit();
    expect(component.isMemberJoined).toBeFalse();
    component.message = { text: 'Chat chiusa', timestamp: Date.now(), attributes: { messagelabel: { key: 'CHAT_CLOSED' } } } as any;
    component.ngOnInit();
    fixture.detectChanges();
    expect(component.isMemberJoined).toBeFalse();
    expect(fixture.nativeElement.querySelector('.base_info')).not.toBeNull();
  });
});
