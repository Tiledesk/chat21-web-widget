import { NO_ERRORS_SCHEMA } from '@angular/core';
import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { LinkButtonComponent } from './link-button.component';

describe('LinkButtonComponent', () => {
  let component: LinkButtonComponent;
  let fixture: ComponentFixture<LinkButtonComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [LinkButtonComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(LinkButtonComponent);
    component = fixture.componentInstance;
    component.button = { value: 'Open', link: 'https://x.test', target: 'blank' };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnChanges should set CSS variables on .url', () => {
    component.fontSize = '12px';
    component.backgroundColor = '#aaa';
    component.textColor = '#bbb';
    component.hoverBackgroundColor = '#ccc';
    component.hoverTextColor = '#ddd';
    component.ngOnChanges({
      fontSize: new SimpleChange(null, '12px', true),
    });
    const el = fixture.nativeElement.querySelector('.url') as HTMLElement;
    expect(el.style.getPropertyValue('--buttonFontSize').trim()).toBe('12px');
    expect(el.style.getPropertyValue('--buttonBackgroundColor').trim()).toBe('#aaa');
    expect(el.style.getPropertyValue('--buttonTextColor').trim()).toBe('#bbb');
    expect(el.style.getPropertyValue('--hoverBackgroundColor').trim()).toBe('#ccc');
    expect(el.style.getPropertyValue('--hoverTextColor').trim()).toBe('#ddd');
  });

  it('actionButtonUrl should emit when link set', () => {
    spyOn(component.onButtonClicked, 'emit');
    component.actionButtonUrl();
    expect(component.onButtonClicked.emit).toHaveBeenCalled();
  });

  it('actionButtonUrl should not emit when link empty', () => {
    component.button = { value: 'x', link: '' };
    spyOn(component.onButtonClicked, 'emit');
    component.actionButtonUrl();
    expect(component.onButtonClicked.emit).not.toHaveBeenCalled();
  });

  it('should render external icon when target is not self', () => {
    component.button = { value: 'L', link: 'u', target: 'blank' };
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('.icon-button-action'))).toBeTruthy();
  });

  it('should render self icon when target is self', () => {
    component.button = { value: 'L', link: 'u', target: 'self' };
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('.icon-button-action-self'))).toBeTruthy();
  });

  it('mouseover and mouseout should not throw', () => {
    expect(() => component.onMouseOver({} as any)).not.toThrow();
    expect(() => component.onMouseOut({} as any)).not.toThrow();
  });

  it('click on template should invoke actionButtonUrl', () => {
    spyOn(component, 'actionButtonUrl');
    fixture.debugElement.query(By.css('.url')).triggerEventHandler('click', {});
    expect(component.actionButtonUrl).toHaveBeenCalled();
  });

  it('actionButtonUrl should not emit when button is null', () => {
    component.button = null;
    spyOn(component.onButtonClicked, 'emit');
    component.actionButtonUrl();
    expect(component.onButtonClicked.emit).not.toHaveBeenCalled();
  });

  it('is a real button, reachable and pressable from the keyboard', () => {
    component.button = { value: 'L', link: 'u', target: 'blank' };
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('.url') as HTMLButtonElement;
    expect(el.tagName).toBe('BUTTON');
    expect(el.type).toBe('button');
    expect(fixture.nativeElement.querySelector('.icon-button-action').getAttribute('aria-hidden')).toBe('true');
  });
});
