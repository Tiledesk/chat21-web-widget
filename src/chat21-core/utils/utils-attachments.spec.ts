import {
  buildAttachmentsMessage,
  formatFileSize,
  getAttachments,
  getAttachmentsCaption,
  readFileAsAttachment,
  toViewUrl,
} from './utils-attachments';

describe('utils-attachments', () => {
  const img = { name: 'a.png', type: 'image/png', uid: '1', size: 10, width: 4, height: 3, src: 'https://h/files?path=a', downloadURL: 'https://h/files/download?path=a', filename: 'up/a.png' };
  const pdf = { name: 'b.pdf', type: 'application/pdf', uid: '2', size: 20, src: 'https://h/files?path=b', downloadURL: 'https://h/files/download?path=b', filename: 'up/b.pdf' };
  const audio = { name: 'v.mp3', type: 'audio/mp3', uid: '3', size: 5, src: 'https://h/files?path=v', downloadURL: 'https://h/files/download?path=v' };

  describe('buildAttachmentsMessage', () => {
    it('1 image: type image, text = caption, array always written', () => {
      const m = buildAttachmentsMessage([img], 'ciao');
      expect(m.type).toBe('image');
      expect(m.text).toBe('ciao');
      expect(m.metadata).toBe(img);
      expect(m.attachments).toEqual([{ filename: 'up/a.png', url: 'https://h/files/download?path=a', name: 'a.png', type: 'image/png', size: 10, width: 4, height: 3 }]);
    });

    it('1 file: link plus caption, and no "undefined" without caption', () => {
      expect(buildAttachmentsMessage([pdf], 'nota').text).toBe('[b.pdf](https://h/files?path=b)\nnota');
      expect(buildAttachmentsMessage([pdf]).text).toBe('[b.pdf](https://h/files?path=b)');
      expect(buildAttachmentsMessage([pdf], '   ').text).toBe('[b.pdf](https://h/files?path=b)');
      expect(buildAttachmentsMessage([pdf]).type).toBe('file');
    });

    it('1 audio: empty text, type file', () => {
      const m = buildAttachmentsMessage([audio], 'x');
      expect(m.text).toBe('');
      expect(m.type).toBe('file');
    });

    it('2+ attachments: caption + email-style list with download links', () => {
      const m = buildAttachmentsMessage([pdf, img], 'Ecco');
      expect(m.type).toBe('file');
      expect(m.metadata).toBe(pdf);
      expect(m.text).toBe('Ecco\nAttachments:\n[b.pdf](https://h/files/download?path=b)\n[a.png](https://h/files/download?path=a)');
      expect(m.attachments.length).toBe(2);
      expect(m.attachments[0].width).toBeUndefined();
    });

    it('2+ attachments without caption start with the list', () => {
      expect(buildAttachmentsMessage([img, pdf]).text.startsWith('Attachments:\n')).toBe(true);
    });

    it('falls back to name/src when filename/downloadURL are missing', () => {
      const m = buildAttachmentsMessage([{ name: 'x.txt', type: 'text/plain', uid: '9', size: 1, src: 'https://h/s' }]);
      expect(m.attachments[0].filename).toBe('x.txt');
      expect(m.attachments[0].url).toBe('https://h/s');
    });
  });

  describe('getAttachments', () => {
    it('reads attributes.attachments and derives the view url', () => {
      const list = getAttachments({ attributes: { attachments: [
        { filename: 'up/a.png', url: 'https://h/files/download?path=a', name: 'a.png', type: 'image/png', size: 10, width: 4, height: 3 },
      ] } });
      expect(list).toEqual([{ name: 'a.png', type: 'image/png', url: 'https://h/files/download?path=a', src: 'https://h/files?path=a', isImage: true, size: 10, width: 4, height: 3 }]);
    });

    it('reads inbound email attachments ({filename, url}) and the smtp-server payload variant', () => {
      const email = getAttachments({ attributes: { attachments: [{ filename: 'report.pdf', url: 'https://h/files/download?path=x%2Freport.pdf' }] } });
      expect(email[0].name).toBe('report.pdf');
      expect(email[0].type).toBe('application/pdf');
      expect(email[0].isImage).toBe(false);
      const smtp = getAttachments({ attributes: { payload: { attachments: [{ filename: 'p.jpg', url: 'https://h/p.jpg' }] } } });
      expect(smtp[0].isImage).toBe(true);
    });

    it('ignores missing arrays, entries without url and non-http urls', () => {
      expect(getAttachments(undefined)).toEqual([]);
      expect(getAttachments({ attributes: {} })).toEqual([]);
      expect(getAttachments({ attributes: { attachments: [{ name: 'x' }, { url: 'javascript:alert(1)' }, null] } })).toEqual([]);
    });

    it('svg is not shown as an image', () => {
      const list = getAttachments({ attributes: { attachments: [{ url: 'https://h/a.svg', name: 'a.svg', type: 'image/svg+xml' }] } });
      expect(list[0].isImage).toBe(false);
    });
  });

  describe('getAttachmentsCaption', () => {
    it('keeps only the text before the list', () => {
      expect(getAttachmentsCaption('Ciao\nAttachments:\n[a](u)')).toBe('Ciao');
      expect(getAttachmentsCaption('Attachments:\n[a](u)')).toBe('');
      expect(getAttachmentsCaption('nessuna lista')).toBe('nessuna lista');
      expect(getAttachmentsCaption('')).toBe('');
    });
  });

  it('toViewUrl maps the download link to the view link', () => {
    expect(toViewUrl('https://h/files/download?path=a')).toBe('https://h/files?path=a');
    expect(toViewUrl('https://cdn/x.png')).toBe('https://cdn/x.png');
  });

  it('formatFileSize', () => {
    expect(formatFileSize(500)).toBe('500 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(1572864)).toBe('1,5 MB');
    expect(formatFileSize(undefined as any)).toBe('');
  });

  it('readFileAsAttachment builds metadata from a non-image file', async () => {
    const f = new File(['hello'], 'n.txt', { type: 'text/plain' });
    const a = await readFileAsAttachment(f);
    expect(a.file).toBe(f);
    expect(a.metadata.name).toBe('n.txt');
    expect(a.metadata.size).toBe(5);
    expect(a.metadata.src.startsWith('data:text/plain')).toBe(true);
    expect(a.metadata.uid).toBeTruthy();
  });
});
