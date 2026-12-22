import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { HomeSuggestedQuestionsComponent } from './home-suggested-questions.component';

describe('HomeSuggestedQuestionsComponent', () => {
  let fixture: ComponentFixture<HomeSuggestedQuestionsComponent>;
  let component: HomeSuggestedQuestionsComponent;

  const QUESTIONS = ['Quanto costa?', 'Come collego WhatsApp?', 'Avete una prova gratuita?', 'Dove siete?', 'Come vi contatto?'];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [HomeSuggestedQuestionsComponent],
      providers: [
        { provide: CustomTranslateService, useValue: { translateLanguage: () => new Map([['SUGGESTED_QUESTIONS', 'Domande suggerite'], ['SUGGESTED_QUESTIONS_MORE', 'Altre domande']]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(HomeSuggestedQuestionsComponent);
    component = fixture.componentInstance;
  });

  function render(questions: string[], count = 2) {
    fixture.componentRef.setInput('questions', questions);
    fixture.componentRef.setInput('count', count);
    fixture.detectChanges();
  }
  function texts(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.td-suggested__text')).map((el: HTMLElement) => el.textContent.trim());
  }
  function more(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('.td-suggested__more');
  }

  it('shows nothing without questions', () => {
    render([]);
    expect(fixture.nativeElement.querySelector('.td-suggested')).toBeNull();
  });

  it('shows as many questions as asked: 2 with conversations, 3 without', () => {
    render(QUESTIONS, 2);
    expect(texts()).toEqual(['Quanto costa?', 'Come collego WhatsApp?']);
    render(QUESTIONS, 3);
    expect(texts()).toEqual(['Quanto costa?', 'Come collego WhatsApp?', 'Avete una prova gratuita?']);
  });

  it('names the group and the "more" link from the translations', () => {
    render(QUESTIONS);
    expect(fixture.nativeElement.querySelector('.td-suggested').getAttribute('aria-label')).toBe('Domande suggerite');
    expect(more().textContent.trim()).toBe('Altre domande');
  });

  it('"Altre domande" brings the next ones, round the list', () => {
    render(QUESTIONS, 2);
    more().click();
    fixture.detectChanges();
    expect(texts()).toEqual(['Avete una prova gratuita?', 'Dove siete?']);
    more().click();
    fixture.detectChanges();
    expect(texts()).toEqual(['Come vi contatto?', 'Quanto costa?']);
  });

  it('has no "Altre domande" when all the questions are already shown', () => {
    render(QUESTIONS.slice(0, 2), 2);
    expect(more()).toBeNull();
    render(QUESTIONS.slice(0, 1), 3);
    expect(texts()).toEqual(['Quanto costa?']);
    expect(more()).toBeNull();
  });

  it('emits the text of the question picked', () => {
    render(QUESTIONS, 2);
    const picked: string[] = [];
    component.onQuestionSelected.subscribe(t => picked.push(t));
    (fixture.nativeElement.querySelectorAll('.td-suggested__question')[1] as HTMLButtonElement).click();
    expect(picked).toEqual(['Come collego WhatsApp?']);
  });

  it('starts again from the first questions when the list changes', () => {
    render(QUESTIONS, 2);
    more().click();
    fixture.detectChanges();
    render(['Una', 'Due', 'Tre'], 2);
    expect(texts()).toEqual(['Una', 'Due']);
  });
});
