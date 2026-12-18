import { Injectable, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AppStorageService } from '../../../chat21-core/providers/abstract/app-storage.service';
import { Globals } from '../../utils/globals';
import { LauncherButtonComponent } from './launcher-button.component';

@Injectable()
class AppStorageStub extends AppStorageService {
  initialize(): void {}
  getItem(): any {
    return null;
  }
  setItem(): void {}
  getItemWithoutProjectID(): any {
    return null;
  }
  setItemWithoutProjectID(): void {}
  removeItem(): void {}
  clear(): void {}
}

describe('LauncherButtonComponent', () => {
  let fixture: ComponentFixture<LauncherButtonComponent>;
  let component: LauncherButtonComponent;
  let globals: Globals;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [LauncherButtonComponent],
      providers: [Globals, { provide: AppStorageService, useClass: AppStorageStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(LauncherButtonComponent);
    component = fixture.componentInstance;
    globals = TestBed.inject(Globals);
    globals.initDefafultParameters();
    globals.isOpen = false;
    globals.align = 'right';
    globals.marginX = '20px';
    globals.marginY = '24px';
    globals.themeColor = '#2a6ac1';
    globals.themeForegroundColor = '#ffffff';
    globals.launcherWidth = '60px';
    globals.launcherHeight = '60px';
    globals.baloonShape = '50%';
    globals.baloonImage = '';
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('mostra il pulsante quando il widget è chiuso (isOpen=false)', () => {
    fixture.detectChanges();
    const btn = fixture.debugElement.query(By.css('#c21-launcher-button'));
    expect(btn).toBeTruthy();
  });

  it('non mostra il launcher quando il widget è aperto', () => {
    globals.isOpen = true;
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('#c21-launcher-button'))).toBeNull();
  });

  it('applica border-radius da baloonShape e dimensioni da launcherWidth/Height', () => {
    globals.baloonShape = '12px 4px 18px 8px';
    globals.launcherWidth = '72px';
    globals.launcherHeight = '80px';
    fixture.detectChanges();
    const btn = fixture.debugElement.query(By.css('#c21-launcher-button')).nativeElement as HTMLElement;
    expect(btn.style.borderRadius).toBe('12px 4px 18px 8px');
    expect(btn.style.width).toBe('72px');
    expect(btn.style.height).toBe('80px');
  });

  it('con baloonImage: classe has-image (niente disco colorato) e immagine con stesso border-radius', () => {
    globals.baloonImage = 'https://cdn.example/launcher.svg';
    globals.baloonShape = '8px';
    fixture.detectChanges();
    const btn = fixture.debugElement.query(By.css('#c21-launcher-button')).nativeElement as HTMLElement;
    expect(btn.classList.contains('has-image')).toBe(true);
    expect(btn.style.backgroundColor).toBe('');
    const img = fixture.debugElement.query(By.css('img')).nativeElement as HTMLImageElement;
    expect(img.src).toContain('launcher.svg');
    expect(img.style.borderRadius).toBe('8px');
  });

  it('senza baloonImage: colore dai token (nessuno stile inline) e classe allineamento sinistro', () => {
    globals.baloonImage = '';
    globals.align = 'left';
    fixture.detectChanges();
    const btn = fixture.debugElement.query(By.css('#c21-launcher-button')).nativeElement as HTMLElement;
    expect(btn.classList.contains('has-image')).toBe(false);
    expect(btn.style.backgroundColor).toBe('');
    expect(btn.style.boxShadow).toBe('');
    expect(btn.classList.contains('c21-align-left')).toBe(true);
  });

  it('mostra il badge dei non letti e lo annuncia nella aria-label', () => {
    globals.BUTTON_OPEN_CHAT = 'Apri chat';
    globals.conversationsBadge = 2;
    fixture.detectChanges();
    const btn = fixture.debugElement.query(By.css('#c21-launcher-button')).nativeElement as HTMLElement;
    const badge = fixture.debugElement.query(By.css('.c21-launcher-badge')).nativeElement as HTMLElement;
    expect(badge.textContent.trim()).toBe('2');
    expect(btn.getAttribute('aria-label')).toBe('Apri chat (2)');
  });

  it('senza non letti non mostra il badge; oltre 9 mostra 9+', () => {
    globals.conversationsBadge = 0;
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('.c21-launcher-badge'))).toBeNull();
    globals.conversationsBadge = 12;
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('.c21-launcher-badge')).nativeElement.textContent.trim()).toBe('9+');
  });

  it('openCloseWidget emette lo stato corrente di isOpen', () => {
    globals.isOpen = false;
    spyOn(component.onButtonClicked, 'emit');
    component.openCloseWidget();
    expect(component.onButtonClicked.emit).toHaveBeenCalledWith(false);
    globals.isOpen = true;
    component.openCloseWidget();
    expect(component.onButtonClicked.emit).toHaveBeenCalledWith(true);
  });
});
