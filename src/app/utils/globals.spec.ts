import { Globals } from './globals';
import { checkAcceptedFile } from './utils';

describe('Globals defaults', () => {
  it('attachments: the same default as tiledesk-server, so the widget never offers a file the server refuses', () => {
    const g = new Globals();
    g.initDefafultParameters();
    expect(g.fileUploadAccept).toBe('.jpg,.jpeg,.png,.gif,.pdf,.txt');
    expect(checkAcceptedFile('foto.jpg', 'image/jpeg', g.fileUploadAccept)).toBeTrue();
    expect(checkAcceptedFile('doc.pdf', 'application/pdf', g.fileUploadAccept)).toBeTrue();
    expect(checkAcceptedFile('foglio.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', g.fileUploadAccept)).toBeFalse();
    expect(checkAcceptedFile('foto.webp', 'image/webp', g.fileUploadAccept)).toBeFalse();
  });
});
