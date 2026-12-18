import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { AttachmentsComponent } from './attachments.component';
import { DisplayAttachment } from 'src/chat21-core/utils/utils-attachments';
import { IMAGE_LIGHTBOX_ID } from 'src/app/utils/image-lightbox';

describe('AttachmentsComponent', () => {
  let fixture: ComponentFixture<AttachmentsComponent>;
  let component: AttachmentsComponent;

  const image = (i: number): DisplayAttachment => ({ name: `i${i}.png`, type: 'image/png', url: `https://h/files/download?path=i${i}`, src: `https://h/files?path=i${i}`, isImage: true });
  const file = (name: string, size?: number): DisplayAttachment => ({ name, type: 'application/pdf', url: `https://h/files/download?path=${name}`, src: `https://h/files?path=${name}`, isImage: false, size });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AttachmentsComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(AttachmentsComponent);
    component = fixture.componentInstance;
  });

  function render(list: DisplayAttachment[]) {
    component.attachments = list;
    component.ngOnChanges();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('splits images and files', () => {
    const el = render([image(1), file('a.pdf', 2048), image(2)]);
    expect(el.querySelectorAll('.c21-attachments-image').length).toBe(2);
    expect(el.querySelectorAll('.c21-attachments-file').length).toBe(1);
    expect(el.querySelector('.c21-attachments-file-meta')?.textContent).toContain('2 KB');
    expect(el.querySelector('.c21-attachments-grid')?.classList).toContain('grid-2');
  });

  it('file card links to the download url', () => {
    const el = render([file('a.pdf')]);
    const a = el.querySelector('a.c21-attachments-file') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://h/files/download?path=a.pdf');
    expect(a.getAttribute('rel')).toContain('noopener');
  });

  it('shows 4 images and "+N" for the rest, expanding on click', () => {
    const el = render([1, 2, 3, 4, 5, 6].map(image));
    expect(el.querySelectorAll('.c21-attachments-image').length).toBe(4);
    expect(el.querySelector('.c21-attachments-more')?.textContent?.trim()).toBe('+2');
    component.onImageClick(component.visibleImages[3], 3);
    fixture.detectChanges();
    expect(document.getElementById(IMAGE_LIGHTBOX_ID)).toBeNull();
    expect(el.querySelectorAll('.c21-attachments-image').length).toBe(6);
  });

  it('opens an image full screen inside the widget, not in a new tab', () => {
    render([image(1), image(2)]);
    component.translationMap = new Map([['CLOSE', 'Chiudi']]);
    spyOn(window, 'open');
    component.onImageClick(component.visibleImages[0], 0);
    const iframe = document.getElementById(IMAGE_LIGHTBOX_ID) as HTMLIFrameElement;
    expect(window.open).not.toHaveBeenCalled();
    expect(iframe).toBeTruthy();
    expect(iframe.srcdoc).toContain('https://h/files?path=i1');
    expect(iframe.srcdoc).toContain('aria-label="Chiudi"');
    iframe.remove();
  });

  it('notifies render once (immediately when there are no images)', () => {
    const spy = spyOn(component.onElementRendered, 'emit');
    render([file('a.pdf')]);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
