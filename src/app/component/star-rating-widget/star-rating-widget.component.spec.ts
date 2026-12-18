import { AppConfigService } from './../../providers/app-config.service';
import { StarRatingWidgetService } from './../../providers/star-rating-widget.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StarRatingWidgetComponent } from './star-rating-widget.component';
import { Globals } from '../../utils/globals';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';

describe('StarRatingWidgetComponent', () => {
  let component: StarRatingWidgetComponent;
  let fixture: ComponentFixture<StarRatingWidgetComponent>;

  beforeEach((() => {
    TestBed.configureTestingModule({
    declarations: [StarRatingWidgetComponent],
    imports: [],
    schemas: [NO_ERRORS_SCHEMA],
    providers: [
        { provide: CustomTranslateService, useValue: { translateLanguage: (keys: string[]) => new Map(keys.map((k: string) => [k, k === 'STAR_RATING_1' ? '1 su 5, scarso' : k])) } },
        Globals,
        AppConfigService,
        StarRatingWidgetService,
        provideHttpClient(withXhr(), withInterceptorsFromDi())
    ]
})
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(StarRatingWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('stars are real buttons with a name in the widget language', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.chat21-rating button.c21-star-button') as NodeListOf<HTMLButtonElement>;
    expect(buttons.length).toBe(5);
    expect(buttons[0].type).toBe('button');
    expect(buttons[0].getAttribute('aria-label')).toBe('1 su 5, scarso');
    // missing translation: a neutral "n/5", never the key
    expect(buttons[3].getAttribute('aria-label')).toBe('4/5');
  });

  it('a star pressed from the keyboard rates and goes to the next step', fakeAsync(() => {
    // the panel is shown only while the rating is open (app.component.html)
    component.g.isOpenStartRating = true;
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.chat21-rating button.c21-star-button') as NodeListOf<HTMLButtonElement>;
    buttons[2].dispatchEvent(new Event('focus'));
    expect(component.mouseRate).toBe(3);
    buttons[2].click();
    tick(300);
    expect(component.step).toBe(1);
  }));
});
