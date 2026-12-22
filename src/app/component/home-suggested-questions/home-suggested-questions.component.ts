import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, OnInit, Output } from '@angular/core';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';

/** One suggested question on screen; the key changes at every "Altre domande", so the entry animation runs again. */
export interface VisibleQuestion {
  text: string;
  key: string;
}

/**
 * Home v2 (specs 3.1): suggested questions under "Nuova conversazione", grey full-width blocks
 * with an arrow ("grey = proposed by the AI"); "Altre domande" brings the next ones in.
 * Shown only with showSuggestedQuestions on and at least one question (the home decides);
 * picking one emits its text, the home starts a conversation with it.
 */
@Component({
  selector: 'chat-home-suggested-questions',
  templateUrl: './home-suggested-questions.component.html',
  styleUrls: ['./home-suggested-questions.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class HomeSuggestedQuestionsComponent implements OnInit, OnChanges {

  /** the questions to choose from (already cleaned: strings, trimmed, no duplicates) */
  @Input() questions: string[] = [];
  /** how many at a time: 2 with the conversations on the home, 3 without (specs 3.1) */
  @Input() count = 2;
  @Output() onQuestionSelected = new EventEmitter<string>();

  visible: VisibleQuestion[] = [];
  labelTitle = 'Suggested questions';
  labelMore = 'More questions';
  private page = 0;

  constructor(private customTranslateService: CustomTranslateService) {}

  ngOnInit() {
    const labels = this.customTranslateService?.translateLanguage(['SUGGESTED_QUESTIONS', 'SUGGESTED_QUESTIONS_MORE']) || new Map<string, string>();
    this.labelTitle = labels.get('SUGGESTED_QUESTIONS') || this.labelTitle;
    this.labelMore = labels.get('SUGGESTED_QUESTIONS_MORE') || this.labelMore;
  }

  ngOnChanges() {
    this.page = 0;
    this.update();
  }

  /** more questions than fit at once: "Altre domande" is shown */
  get hasMore(): boolean {
    return (this.questions?.length || 0) > this.size;
  }

  /** the next ones, round the list: with 5 questions and 2 at a time 1-2, 3-4, 5-1, 2-3… */
  showMore() {
    this.page++;
    this.update();
  }

  select(text: string) {
    this.onQuestionSelected.emit(text);
  }

  private get size(): number {
    const n = Math.floor(Number(this.count));
    return n > 0 ? n : 2;
  }

  private update() {
    const list = this.questions || [];
    const n = list.length;
    if (n === 0) {
      this.visible = [];
      return;
    }
    const size = Math.min(this.size, n);
    const start = (this.page * size) % n;
    this.visible = Array.from({ length: size }, (_, i) => ({
      text: list[(start + i) % n],
      key: this.page + '-' + i,
    }));
  }
}
