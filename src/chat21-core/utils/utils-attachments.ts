import { TYPE_MSG_FILE, TYPE_MSG_IMAGE } from './constants';

/**
 * Allegati multipli: stesso standard dell'email in entrata.
 *
 * Il messaggio porta sempre l'array `attributes.attachments` (anche con un solo allegato);
 * `type` e `metadata` restano quelli del primo allegato, così chi non conosce l'array
 * vede comunque il primo file. Con 2 o più allegati il testo è
 * `<didascalia>\nAttachments:\n[nome](url)…` come nelle email.
 *
 * `attributes.attachment` (singolare) è riservato a pulsanti e gallery: qui non si usa.
 */

export const ATTACHMENTS_LIST_LABEL = 'Attachments:';

/** Voce di `attributes.attachments`. */
export interface MessageAttachment {
  /** percorso di storage (come nell'email) */
  filename: string;
  /** link di download (come nell'email) */
  url: string;
  name: string;
  /** mime type */
  type: string;
  size: number;
  width?: number;
  height?: number;
}

/** Allegato pronto per l'anteprima e per il caricamento. */
export interface PendingAttachment {
  metadata: {
    name: string;
    src: string;
    type: string;
    uid: string;
    size: number;
    width?: number;
    height?: number;
    downloadURL?: string;
    filename?: string;
  };
  file: File;
}

/** Allegato da mostrare in una bolla (letto da `attributes.attachments`). */
export interface DisplayAttachment {
  name: string;
  type: string;
  size?: number;
  width?: number;
  height?: number;
  /** url da mostrare (anteprima immagine o apertura file) */
  src: string;
  /** url di download */
  url: string;
  isImage: boolean;
}

export function isImageMime(type: string): boolean {
  return !!type && type.startsWith('image') && !type.includes('svg');
}

let uidCounter = 0;
function newUid(): string {
  uidCounter = (uidCounter + 1) % 1296;
  return new Date().getTime().toString(36) + uidCounter.toString(36);
}

/** Legge un file in locale (data URL, misure se immagine) e prepara i metadata dell'anteprima. */
export function readFileAsAttachment(file: File): Promise<PendingAttachment> {
  return new Promise((resolve, reject) => {
    const type = file.type || '';
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const src = (reader.result || '').toString();
      const metadata: PendingAttachment['metadata'] = { name: file.name, src, type, uid: newUid(), size: file.size };
      if (!isImageMime(type)) {
        resolve({ metadata, file });
        return;
      }
      const img = new Image();
      img.onload = () => resolve({ metadata: { ...metadata, width: img.width, height: img.height }, file });
      img.onerror = () => resolve({ metadata, file });
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** Da metadata già caricati (src/downloadURL valorizzati) alla voce di `attributes.attachments`. */
export function toMessageAttachment(metadata: PendingAttachment['metadata']): MessageAttachment {
  const att: MessageAttachment = {
    filename: metadata.filename || metadata.name,
    url: metadata.downloadURL || metadata.src,
    name: metadata.name,
    type: metadata.type,
    size: metadata.size,
  };
  if (isImageMime(metadata.type)) {
    if (metadata.width) att.width = metadata.width;
    if (metadata.height) att.height = metadata.height;
  }
  return att;
}

/**
 * Compone testo, tipo, metadata e array degli allegati già caricati.
 * Con 1 allegato il testo resta quello di sempre; con 2+ didascalia + lista come nell'email.
 */
export function buildAttachmentsMessage(uploaded: Array<PendingAttachment['metadata']>, caption?: string): {
  text: string;
  type: string;
  metadata: PendingAttachment['metadata'];
  attachments: MessageAttachment[];
} {
  const first = uploaded[0];
  const captionText = (caption ?? '').trim() ? caption : '';
  const firstIsImage = isImageMime(first.type);
  const type = firstIsImage ? TYPE_MSG_IMAGE : TYPE_MSG_FILE;
  const attachments = uploaded.map(toMessageAttachment);

  let text: string;
  if (uploaded.length === 1) {
    if (firstIsImage) {
      text = captionText;
    } else if (first.type && first.type.startsWith('audio')) {
      text = '';
    } else {
      text = `[${first.name}](${first.src})` + (captionText ? '\n' + captionText : '');
    }
  } else {
    const list = attachments.map(a => `[${a.name}](${a.url})`).join('\n');
    text = (captionText ? captionText + '\n' : '') + ATTACHMENTS_LIST_LABEL + '\n' + list;
  }
  return { text, type, metadata: first, attachments };
}

/** Da link di download a link di visualizzazione (`/files/download?path=` → `/files?path=`). */
export function toViewUrl(url: string): string {
  return typeof url === 'string' ? url.replace('/files/download?path=', '/files?path=') : url;
}

function guessTypeFromName(name: string): string {
  const ext = (name || '').split('.').pop()?.toLowerCase() || '';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif'].includes(ext)) return 'image/' + (ext === 'jpg' ? 'jpeg' : ext);
  if (ext === 'pdf') return 'application/pdf';
  return '';
}

function baseName(path: string): string {
  if (!path) return '';
  const clean = path.split('?')[0];
  return decodeURIComponent(clean.substring(clean.lastIndexOf('/') + 1));
}

/**
 * Allegati del messaggio, da `attributes.attachments` o, per le email della variante
 * smtp-server, da `attributes.payload.attachments`. Voci senza url sono scartate.
 */
export function getAttachments(message: any): DisplayAttachment[] {
  const attrs = message?.attributes;
  const raw = Array.isArray(attrs?.attachments) ? attrs.attachments
    : Array.isArray(attrs?.payload?.attachments) ? attrs.payload.attachments
    : [];
  return raw
    .filter((a: any) => a && typeof a.url === 'string' && /^https?:\/\//i.test(a.url))
    .map((a: any) => {
      const name = a.name || baseName(a.filename) || baseName(a.url);
      const type = a.type || a.contentType || guessTypeFromName(name);
      const att: DisplayAttachment = {
        name,
        type,
        url: a.url,
        src: toViewUrl(a.url),
        isImage: isImageMime(type),
      };
      if (typeof a.size === 'number') att.size = a.size;
      if (typeof a.width === 'number') att.width = a.width;
      if (typeof a.height === 'number') att.height = a.height;
      return att;
    });
}

/** Testo da mostrare in una bolla con allegati multipli: solo la didascalia, senza la lista. */
export function getAttachmentsCaption(text: string): string {
  if (!text) return '';
  const idx = text.search(new RegExp('(^|\\n)' + ATTACHMENTS_LIST_LABEL + '\\n'));
  return idx < 0 ? text : text.substring(0, idx).trim();
}

/** Dimensione leggibile (es. 1,2 MB). */
export function formatFileSize(size: number): string {
  if (typeof size !== 'number' || size < 0) return '';
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return Math.round(size / 1024) + ' KB';
  return (size / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
}
