import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { UserTypingComponent } from './user-typing.component';

describe('UserTypingComponent', () => {
  let component: UserTypingComponent;
  let fixture: ComponentFixture<UserTypingComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ UserTypingComponent ],
      imports: []
    }).compileComponents();

    fixture = TestBed.createComponent(UserTypingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // WCAG 4.1.3: the dots have a text for screen readers
  it('gives the dots a text for screen readers', () => {
    component.typingLocation = 'content';
    component.nameUserTypingNow = 'Giulia';
    component.translationMap = new Map([['LABEL_WRITING', 'sta scrivendo...']]);
    fixture.detectChanges();
    const hidden = fixture.nativeElement.querySelector('.visually-hidden') as HTMLElement;
    expect(hidden.textContent.trim()).toBe('Giulia sta scrivendo...');
    expect(fixture.nativeElement.querySelector('.spinner').getAttribute('aria-hidden')).toBe('true');
    component.statusText = 'sta pensando';
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.visually-hidden') as HTMLElement).textContent.trim()).toBe('sta pensando');
  });
});
