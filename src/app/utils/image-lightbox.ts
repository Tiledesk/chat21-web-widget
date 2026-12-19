/** id dell'iframe dell'anteprima: una sola anteprima aperta alla volta */
export const IMAGE_LIGHTBOX_ID = 'tiledesk-image-preview';

/** testo sicuro dentro un attributo HTML (il documento dell'anteprima è scritto come stringa) */
function escapeAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Apre un'immagine a tutto schermo dentro il widget: sfondo bianco, immagine intera
 * (mai tagliata) e pulsante di chiusura in alto a destra.
 *
 * Accessibilità (WCAG 2.1.1, 2.1.2, 2.4.3, 4.1.2):
 * - contenitore role="dialog" aria-modal="true" con aria-label;
 * - un vero <button> con aria-label chiude l'anteprima, e riceve il focus all'apertura;
 * - si chiude con Esc, con il pulsante o toccando lo sfondo; Tab resta sul pulsante;
 * - alla chiusura il focus torna all'elemento che l'aveva aperta.
 */
export function openImageLightbox(src: string, name?: string, closeLabel?: string): HTMLIFrameElement | undefined {
  if (!src) {
    return undefined;
  }
  const previouslyFocused = document.activeElement as HTMLElement | null;
  const altText = name || 'Image preview';
  const close = closeLabel || 'Close';

  const existing = document.getElementById(IMAGE_LIGHTBOX_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const ifrm = document.createElement('iframe');
  ifrm.setAttribute('frameborder', '0');
  ifrm.setAttribute('id', IMAGE_LIGHTBOX_ID);
  ifrm.setAttribute('tiledesk_context', 'parent');
  ifrm.setAttribute('title', altText);
  ifrm.setAttribute('aria-label', altText);
  ifrm.setAttribute('style', 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 2147483003; border: 0; background: #ffffff;');

  let html = '<!doctype html><html lang="' + escapeAttr(document.documentElement.lang || 'en') + '"><head>';
  html += '<meta charset="utf-8"/>';
  html += '<title>' + escapeAttr(altText) + '</title>';
  html += '<style>';
  html += 'html,body{margin:0;padding:0;height:100%;background:#ffffff;}';
  html += '.tiledesk-popup-backdrop{position:fixed;inset:0;background-color:#ffffff;}';
  html += '.tiledesk-popup-content{position:fixed;inset:0;box-sizing:border-box;display:flex;justify-content:center;align-items:center;padding:60px 16px 16px;pointer-events:none;}';
  html += '.tiledesk-popup-image{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;border-radius:8px;pointer-events:auto;}';
  // la foto si mostra solo quando è scaricata e decodificata: niente immagine disegnata a metà
  html += '.tiledesk-popup-image{opacity:0;transition:opacity .15s ease-in;}';
  html += '.is-ready .tiledesk-popup-image{opacity:1;}';
  html += '.tiledesk-popup-spinner{position:fixed;top:50%;left:50%;width:28px;height:28px;margin:-14px 0 0 -14px;border:3px solid #e6e6e6;border-top-color:#8a8a8a;border-radius:50%;animation:tdspin .8s linear infinite;pointer-events:none;}';
  html += '.is-ready .tiledesk-popup-spinner{display:none;}';
  html += '@keyframes tdspin{to{transform:rotate(360deg);}}';
  html += '@media (prefers-reduced-motion: reduce){.tiledesk-popup-spinner{animation-duration:2s;}.tiledesk-popup-image{transition:none;}}';
  html += '.tiledesk-popup-button{position:fixed;top:12px;right:12px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;background-color:#f2f2f2;border:0;border-radius:50%;cursor:pointer;padding:0;color:#0d0d0d;}';
  html += '.tiledesk-popup-button:hover{background-color:#e6e6e6;}';
  html += '.tiledesk-popup-button:focus-visible{outline:3px solid #1a73e8;outline-offset:2px;}';
  html += '.tiledesk-popup-button svg{width:20px;height:20px;fill:currentColor;}';
  html += '</style></head><body>';
  html += '<div role="dialog" aria-modal="true" aria-label="' + escapeAttr(altText) + '" id="frame-root">';
  html += '<div class="tiledesk-popup-backdrop" id="popup-backdrop"></div>';
  html += '<div class="tiledesk-popup-spinner" aria-hidden="true"></div>';
  html += '<div class="tiledesk-popup-content">';
  html += '<img src="' + escapeAttr(src) + '" class="tiledesk-popup-image" id="image-popup" alt="' + escapeAttr(altText) + '">';
  html += '</div>';
  html += '<button type="button" id="closeButton" class="tiledesk-popup-button" aria-label="' + escapeAttr(close) + '" title="' + escapeAttr(close) + '">';
  html += '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
  html += '</button>';
  html += '</div>';
  html += '</body></html>';

  ifrm.srcdoc = html;
  window.document.body.appendChild(ifrm);

  const closeLightbox = () => {
    const node = window.document.getElementById(IMAGE_LIGHTBOX_ID);
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      try { previouslyFocused.focus(); } catch (e) { /* noop */ }
    }
  };

  // pulsante, sfondo ed Esc devono funzionare subito, anche mentre la foto si sta ancora scaricando:
  // l'evento load dell'iframe arriva solo a foto scaricata, quindi si collegano appena il documento c'è
  let wiredDoc: Document | null = null;
  const wire = (doc: Document) => {
    if (!doc || wiredDoc === doc) { return; }
    const closeBtn = doc.getElementById('closeButton') as HTMLButtonElement | null;
    if (!closeBtn && doc.readyState !== 'complete' && (doc as any).readyState !== undefined) { return; }
    wiredDoc = doc;
    const backdrop = doc.getElementById('popup-backdrop');
    const image = doc.getElementById('image-popup');

    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeLightbox();
      });
      closeBtn.focus();
    }
    if (backdrop) {
      backdrop.addEventListener('click', () => closeLightbox());
    }
    if (image) {
      image.addEventListener('click', (e) => e.stopPropagation());
    }
    doc.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.keyCode === 27) {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'Tab' && closeBtn) {
        // Tab stays on the close button, the only control of the dialog,
        // so the focus does not go to the widget behind it (WCAG 2.4.3)
        event.preventDefault();
        closeBtn.focus();
      }
    });
  };

  const started = Date.now();
  const poll = () => {
    if (wiredDoc || !ifrm.parentNode || Date.now() - started > 10000) { return; }
    const doc = ifrm.contentWindow?.document;
    if (doc && doc.getElementById && doc.getElementById('closeButton')) {
      wire(doc);
      return;
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);

  ifrm.onload = function () {
    const doc = ifrm.contentWindow?.document;
    if (!doc) { return; }
    wire(doc);

    // la foto è scaricata (load dell'iframe): si mostra dopo la decodifica, tutta in una volta
    const root = doc.getElementById('frame-root');
    const image = doc.getElementById('image-popup') as HTMLImageElement | null;
    const show = () => root?.classList.add('is-ready');
    if (image && typeof image.decode === 'function') {
      image.decode().then(show, show);
    } else {
      show();
    }
  };
  return ifrm;
}
