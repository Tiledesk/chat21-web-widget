import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { ActionButtonComponent } from './action-button.component';

describe('ActionButtonComponent', () => {
  let component: ActionButtonComponent;
  let fixture: ComponentFixture<ActionButtonComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ActionButtonComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ActionButtonComponent);
    component = fixture.componentInstance;
    component.button = { value: 'OK', action: 'go' };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnChanges should map theme CSS variables onto .action', () => {
    component.fontSize = '16px';
    component.backgroundColor = '#111';
    component.textColor = '#222';
    component.hoverBackgroundColor = '#333';
    component.hoverTextColor = '#444';
    component.ngOnChanges({
      fontSize: new SimpleChange(null, '16px', true),
    });
    const el = fixture.nativeElement.querySelector('.action') as HTMLElement;
    expect(el.style.getPropertyValue('--buttonFontSize').trim()).toBe('16px');
    expect(el.style.getPropertyValue('--buttonBackgroundColor').trim()).toBe('#111');
    expect(el.style.getPropertyValue('--buttonTextColor').trim()).toBe('#222');
    expect(el.style.getPropertyValue('--hoverBackgroundColor').trim()).toBe('#333');
    expect(el.style.getPropertyValue('--hoverTextColor').trim()).toBe('#444');
  });

  it('actionButtonAction should emit when action present', fakeAsync(() => {
    spyOn(component.onButtonClicked, 'emit');
    const de = fixture.debugElement.query(By.css('.action'));
    de.triggerEventHandler('click', {});
    tick(500);
    expect(component.onButtonClicked.emit).toHaveBeenCalled();
  }));

  it('actionButtonAction should no-op when button has no action', () => {
    component.button = { value: 'X', action: '' };
    fixture.detectChanges();
    spyOn(component.onButtonClicked, 'emit');
    component.actionButtonAction();
    expect(component.onButtonClicked.emit).not.toHaveBeenCalled();
  });

  it('mouseover and mouseout should not throw', () => {
    expect(() => component.onMouseOver({} as any)).not.toThrow();
    expect(() => component.onMouseOut({} as any)).not.toThrow();
  });

  it('template should mark archived conversations as disabled', () => {
    component.isConversationArchived = true;
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('.action');
    expect(el.classList.contains('disabled')).toBe(true);
  });

  it('actionButtonAction should add then remove active class', fakeAsync(() => {
    const span = fixture.nativeElement.querySelector('.action') as HTMLElement;
    component.actionButtonAction();
    expect(span.classList.contains('active')).toBe(true);
    tick(400);
    expect(span.classList.contains('active')).toBe(false);
  }));

  it('actionButtonAction should not re-add active when already present', fakeAsync(() => {
    const span = fixture.nativeElement.querySelector('.action') as HTMLElement;
    span.classList.add('active');
    spyOn(span.classList, 'add').and.callThrough();
    component.actionButtonAction();
    expect(span.classList.add).not.toHaveBeenCalled();
    tick(400);
    expect(span.classList.contains('active')).toBe(false);
  }));

  it('is a real button, reachable and pressable from the keyboard', () => {
    component.isConversationArchived = false;
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('.action') as HTMLButtonElement;
    expect(el.tagName).toBe('BUTTON');
    expect(el.type).toBe('button');
    expect(el.getAttribute('aria-disabled')).toBeNull();
  });

  it('archived conversation: aria-disabled and no event, also from the keyboard', () => {
    component.button = { value: 'B', action: 'go' };
    component.isConversationArchived = true;
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('.action') as HTMLButtonElement;
    expect(el.getAttribute('aria-disabled')).toBe('true');
    spyOn(component.onButtonClicked, 'emit');
    el.click();
    expect(component.onButtonClicked.emit).not.toHaveBeenCalled();
  });
});
