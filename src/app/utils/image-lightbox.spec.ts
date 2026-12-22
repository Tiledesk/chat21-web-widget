import { IMAGE_LIGHTBOX_ID, openImageLightbox } from './image-lightbox';

describe('openImageLightbox', () => {
  afterEach(() => document.getElementById(IMAGE_LIGHTBOX_ID)?.remove());

  it('opens one full screen preview inside the widget, with a white background', () => {
    const iframe = openImageLightbox('https://h/files?path=a.png', 'a.png', 'Chiudi');
    expect(document.querySelectorAll('#' + IMAGE_LIGHTBOX_ID).length).toBe(1);
    expect(iframe.getAttribute('style')).toContain('position: fixed');
    expect(iframe.srcdoc).toContain('background-color:#ffffff');
    expect(iframe.srcdoc).toContain('src="https://h/files?path=a.png"');
    expect(iframe.srcdoc).toContain('aria-label="Chiudi"');
  });

  it('replaces a preview already open', () => {
    openImageLightbox('https://h/1.png');
    openImageLightbox('https://h/2.png');
    const all = document.querySelectorAll('#' + IMAGE_LIGHTBOX_ID);
    expect(all.length).toBe(1);
    expect((all[0] as HTMLIFrameElement).srcdoc).toContain('https://h/2.png');
  });

  it('escapes the url and the name written in the preview document', () => {
    const iframe = openImageLightbox('https://h/x.png"><script>alert(1)</script>', '<b>"n"</b>');
    expect(iframe.srcdoc).not.toContain('<script>alert(1)</script>');
    expect(iframe.srcdoc).toContain('&quot;&gt;&lt;script&gt;');
    expect(iframe.srcdoc).not.toContain('<b>');
  });

  it('keeps the photo hidden until it is loaded and decoded, then shows it whole', (done) => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const iframe = openImageLightbox(png, 'p.png');
    expect(iframe.srcdoc).toContain('.tiledesk-popup-image{opacity:0;');
    expect(iframe.srcdoc).toContain('tiledesk-popup-spinner');
    const check = () => {
      const root = iframe.contentDocument?.getElementById('frame-root');
      if (root?.classList.contains('is-ready')) {
        done();
      } else {
        setTimeout(check, 20);
      }
    };
    check();
  });

  it('does nothing without an image', () => {
    expect(openImageLightbox(undefined as any)).toBeUndefined();
    expect(document.getElementById(IMAGE_LIGHTBOX_ID)).toBeNull();
  });
});
