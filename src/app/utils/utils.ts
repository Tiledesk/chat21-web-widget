import {
  IMG_PROFILE_BOT,
  IMG_PROFILE_DEFAULT,
  FIREBASESTORAGE_BASE_URL_IMAGE,
  ARRAY_DAYS,
  LABEL_TODAY,
  LABEL_TOMORROW
} from './constants';
import { environment } from '../../environments/environment';

/**
 * calcolo il tempo trascorso tra due date
 * e lo formatto come segue:
 * gg/mm/aaaa;
 * oggi;
 * ieri;
 * giorno della settimana (lunedì, martedì, ecc)
 * @deprecated
 */
// export function setHeaderDate(timestamp): string {
//   const date = new Date(timestamp);
//   const now: Date = new Date();
//   let labelDays = '';
//   if (now.getFullYear() !== date.getFullYear()) {
//     labelDays = date.getDay() + '/' + date.getMonth() + '/' + date.getFullYear();
//   } else if (now.getMonth() !== date.getMonth()) {
//     labelDays = date.getDay() + '/' + date.getMonth() + '/' + date.getFullYear();
//   } else if (now.getDay() === date.getDay()) {
//     labelDays = LABEL_TODAY;
//   } else if (now.getDay() - date.getDay() === 1) {
//     labelDays = LABEL_TOMORROW;
//   } else {
//     labelDays = convertDayToString(date.getDay());
//   }
//   // se le date sono diverse o la data di riferimento non è impostata
//   // ritorna la data calcolata
//   // altrimenti torna null
//   return labelDays;
// }

export function supports_html5_storage() {
  try {
      return 'localStorage' in window && window['localStorage'] !== null;
  } catch (e) {
    console.log('supports_html5_storage > Error :' + e);
    return false;
  }
}

export function supports_html5_session() {
  try {
      return 'sessionStorage' in window && window['sessionStorage'] !== null;
  } catch (e) {
    console.log('supports_html5_session > Error :' + e);
    return false;
  }
}

export function convertDayToString(day) {
  const arrayDays = ARRAY_DAYS;
  return arrayDays[day];
}

export function convertMessage(messageText) {
  if (messageText) {
    messageText = convert(messageText);
  }
  return messageText;
}


// function convert(str) {
//   str = str.replace(/>/g, '&gt;');
//   str = str.replace(/</g, '&lt;');
//   str = str.replace(/"/g, '&quot;');
//   str = str.replace(/'/g, '&#039;');
//   return str;
// }


/**
 * restituiso indice item nell'array con uid == key
 * @param items
 * @param key
 */
export function searchIndexInArrayForUid(items, key) {
  return items.findIndex(i => i.uid === key);
}

/**
 * trasforma url contenuti nel testo passato in tag <a>
 */
export function urlify(text) {
  // tslint:disable-next-line:max-line-length
  const urlRegex = /((?:(http|https|Http|Https|rtsp|Rtsp):\/\/(?:(?:[a-zA-Z0-9\$\-\_\.\+\!\*\'\(\)\,\;\?\&\=]|(?:\%[a-fA-F0-9]{2})){1,64}(?:\:(?:[a-zA-Z0-9\$\-\_\.\+\!\*\'\(\)\,\;\?\&\=]|(?:\%[a-fA-F0-9]{2})){1,25})?\@)?)?((?:(?:[a-zA-Z0-9][a-zA-Z0-9\-]{0,64}\.)+(?:(?:aero|arpa|asia|a[cdefgilmnoqrstuwxz])|(?:biz|b[abdefghijmnorstvwyz])|(?:cat|com|coop|c[acdfghiklmnoruvxyz])|d[ejkmoz]|(?:edu|e[cegrstu])|f[ijkmor]|(?:gov|g[abdefghilmnpqrstuwy])|h[kmnrtu]|(?:info|int|i[delmnoqrst])|(?:jobs|j[emop])|k[eghimnrwyz]|l[abcikrstuvy]|(?:mil|mobi|museum|m[acdghklmnopqrstuvwxyz])|(?:name|net|n[acefgilopruz])|(?:org|om)|(?:pro|p[aefghklmnrstwy])|qa|r[eouw]|s[abcdeghijklmnortuvyz]|(?:tel|travel|t[cdfghjklmnoprtvwz])|u[agkmsyz]|v[aceginu]|w[fs]|y[etu]|z[amw]))|(?:(?:25[0-5]|2[0-4][0-9]|[0-1][0-9]{2}|[1-9][0-9]|[1-9])\.(?:25[0-5]|2[0-4][0-9]|[0-1][0-9]{2}|[1-9][0-9]|[1-9]|0)\.(?:25[0-5]|2[0-4][0-9]|[0-1][0-9]{2}|[1-9][0-9]|[1-9]|0)\.(?:25[0-5]|2[0-4][0-9]|[0-1][0-9]{2}|[1-9][0-9]|[0-9])))(?:\:\d{1,5})?)(\/(?:(?:[a-zA-Z0-9\;\/\?\:\@\&\=\#\~\-\.\+\!\*\'\(\)\,\_])|(?:\%[a-fA-F0-9]{2}))*)?(?:\b|$)/gi;
  return text.replace(urlRegex, function (url) {
    if (!url.match(/^[a-zA-Z]+:\/\//)) {
      url = 'http://' + url;
    }
    // url = convertUrlToTag(url);
    return '<a class="c21-link" href="' + url + '" target="_blank">' + url + '</a>';
  });
}

function convertUrlToTag(url) {
  let popup = false;
  const TEMP = url.split('popup=')[1];
  if (TEMP) { popup = TEMP.split('&')[0]; }
  // tslint:disable-next-line:no-unused-expression
  (TEMP === 'true') ? popup = true : popup = false;
  // tslint:disable-next-line:curly
  if (popup !== true) return '<a class="c21-link" href="' + url + '" target="_blank">' + url + '</a>';
  // tslint:disable-next-line:curly
  else return '<p (click)="openPopup2()">.</p>';

  //// '<a href="#" onclick="windowContext.open("www.google.it", "_system");" >' + url + '</a>';
  //// <a href="#" onclick="openPopup(' + url + ')">' + url + '</a>';
}


export function isPopupUrl(url) {
  try {
    const TEMP = url.split('popup=')[1];
    // può essere seguito da & oppure "
    if (TEMP) {
      if (TEMP.startsWith('true')) {
        return true;
      } else {
        return false;
      }
    } else {
      return false;
    }
  } catch (e) {
    return false;
  }
}

export function popupUrl(windowContext, html, title) {
  const url = this.strip_tags(html);
  const w = 600;
  const h = 600; // screen.height - 40;
  const left = (screen.width / 2) - (w / 2);
  const top = (screen.height / 2) - (h / 2);

  // tslint:disable-next-line:whitespace
  // tslint:disable-next-line:max-line-length
  const newWindow = windowContext.open(url, '_blank', 'fullscreen=1, titlebar=0, toolbar=no, location=0, status=0, menubar=0, scrollbars=0, resizable=0, width=' + w + ', height=' + h + ', top=' + top + ', left=' + left);
  if (windowContext.focus) {
    newWindow.focus();
  }
}


export function encodeHTML(str) {
  return convert(str);
  // return str.replace(/[\u00A0-\u9999<>&](?!#)/gim, function(i) {
  //   return '&#' + i.charCodeAt(0) + ';';
  // });
}

export function decodeHTML(str) {

  // return str.replace(/&#([0-9]{1,3});/gi, function(match, num) {
  //     // tslint:disable-next-line:radix
  //     return String.fromCharCode( parseInt(num) );
  // });
}

function convert(str) {
  str = str.replace(/&/g, '&amp;');
  str = str.replace(/>/g, '&gt;');
  str = str.replace(/</g, '&lt;');
  str = str.replace(/"/g, '&quot;');
  str = str.replace(/'/g, '&#039;');
  return str;
}

export function strip_tags(html) {
  return (html.replace(/<.*?>/g, '')).trim();
}

export function replaceBr(text) {
  if (text) { 
    return text.replace(/[\n\r]/g, '<br>');
  }
  return text;
}

export function avatarPlaceholder(name: string) {
  // at most 2 initials (first and last word): 3 letters, e.g. "DVD", did not fit in the circle.
  // Only letters and digits count, so "Mario - Support" gives "MS" and not "M-".
  const words = (name || '').trim().split(/\s+/)
    .map(word => Array.from(word).find(ch => /[\p{L}\p{N}]/u.test(ch)))
    .filter(Boolean) as string[];
  if (words.length === 0) {
    return '';
  }
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : '';
  return (first + last).toUpperCase();
}


export function setColorFromString(str: string) {
  // same hues, darker: the white initials are at least 4.6:1 (WCAG 1.4.3); were 1.5-2.3:1
  // (was '#fba76f', '#80d066', '#73cdd0', '#ecd074', '#6fb1e4', '#f98bae')
  const arrayBckColor = ['#AF5F29', '#3F8428', '#2C8083', '#8A7220', '#2B79B6', '#D13B6B'];
  let num = 0;
  if (str) {
    const code = str.charCodeAt((str.length - 1));
    num = Math.round(code % arrayBckColor.length);
  }
  return arrayBckColor[num];
}

export function detectIfIsMobile(windowContext) {
  let isMobile = false;
  if(/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(windowContext.navigator.userAgent))
    isMobile = true
  else
    isMobile = false
  return isMobile;
}

 /**
* definitely not the best way to findout if there is a mobile browser
* @returns {any}
*/
export function deviceOS() {
   var useragent = navigator.userAgent;
   if(useragent.match(/Android/i)) {
       return 'android';
   } else if(useragent.match(/webOS/i)) {
       return 'webos';
   } else if(useragent.match(/iPhone/i)) {
       return 'iphone';
   } else if(useragent.match(/iPod/i)) {
       return 'ipod';
   } else if(useragent.match(/iPad/i)) {
       return 'ipad';
   } else if(useragent.match(/Windows Phone/i)) {
       return 'windows phone';
   } else if(useragent.match(/SymbianOS/i)) {
       return 'symbian';
   } else if(useragent.match(/RIM/i) || useragent.match(/BB/i)) {
       return 'blackberry';
   } else {
       return false;
   }
}

export function convertColorToRGBA(color, opacity) {
  let result = color;
  // console.log('convertColorToRGBA' , color, opacity);
  if ( color && color.indexOf('#') > -1 ) {
    color = color.replace('#', '');
    const r = parseInt(color.substring(0, 2), 16);
    const g = parseInt(color.substring(2, 4), 16);
    const b = parseInt(color.substring(4, 6), 16);
    result = 'rgba(' + r + ',' + g + ',' + b + ',' + opacity / 100 + ')';
  } else if ( color && color.indexOf('rgba') > -1 ) {
    const rgb = color.split(',');
    const r = rgb[0].substring(5);
    const g = rgb[1];
    const b = rgb[2];
    // const b = rgb[2].substring(1, rgb[2].length - 1);
    result = 'rgba(' + r + ',' + g + ',' + b + ',' + opacity / 100 + ')';
  } else if ( color && color.indexOf('rgb(') > -1 ) {
    const rgb = color.split(',');
    // console.log(rgb);
    const r = rgb[0].substring(4);
    const g = rgb[1];
    const b = rgb[2].substring(0, rgb[2].length - 1);
    // console.log(b);
    // console.log(rgb[2].length);
    result = 'rgba(' + r + ',' + g + ',' + b + ',' + opacity / 100 + ')';
  }
  // console.log('convertColorToRGBA' + color + result);
  return result;
}


// export function setLanguage(windowContext, translatorService) {
//   if (translatorService.getBrowserLanguage(windowContext)) {
//     return translatorService.getBrowserLanguage(windowContext);
//   }
//   return translatorService.getDefaultLanguage(windowContext);
// }

export function getParameterByName(windowContext: any, name: string) {
  const url = windowContext.location.href;
  name = name.replace(/[\[\]]/g, '\\$&');
  // const regex = new RegExp('[?&]' + name + '(=([^&#]*)|&|#|$)'), results = regex.exec(url); //BUG-FIXED: when HEX color was passed throw url
  const regex = new RegExp('[?&]' + name + '(=([^&]*)|&|$)'), results = regex.exec(url);
  if (!results) { return null; }
  if (!results[2]) {
    return 'true';
  } else if (results[2] === 'false' || results[2] === '0') {
    return 'false';
  }
  return decodeURIComponent(results[2].replace(/\+/g, ' '));
}


/**
 * function for dynamic sorting
 */
export function compareValues(key, order = 'asc') {
  return function (a, b) {
    if (!a.hasOwnProperty(key) || !b.hasOwnProperty(key)) {
      return 0;
    }
    const varA = (typeof a[key] === 'string') ? a[key].toUpperCase() : a[key];
    const varB = (typeof b[key] === 'string') ? b[key].toUpperCase() : b[key];
    let comparison = 0;
    if (varA > varB) {
      comparison = 1;
    } else if (varA < varB) {
      comparison = -1;
    }
    return (
      (order === 'desc') ? (comparison * -1) : comparison
    );
  };
}


export function getUrlImgProfile(uid: string) {
  const baseLocation = this.g.baseLocation;
  if (!uid || uid === 'system' ) {
    return baseLocation + IMG_PROFILE_BOT;
  } else if ( uid === 'error') {
    return baseLocation + IMG_PROFILE_DEFAULT;
  } else {
      return getImageUrlThumb(uid);
  }
}

/**
 *
 * @param uid
 */
export function getImageUrlThumb(uid: string) {
  // tslint:disable-next-line:max-line-length
  return FIREBASESTORAGE_BASE_URL_IMAGE + environment.firebaseConfig.storageBucket + '/o/' + 'profiles%2F' + uid + '%2Fthumb_photo.jpg?alt=media';
}


/**
 *
 * @param string
 */
export function stringToBoolean(string: any): any {
  let val = string;
  if (typeof string !== 'string') {
    // val = JSON.stringify(string);
    return val;
  }
  if (!string) {
    return;
  }
  switch (val.toLowerCase().trim()) {
      case 'true': case 'yes': case '1': return true;
      case 'false': case 'no': case '0': case null: return false;
      default: return val;
  }
}

export function stringToNumber(string: any): number {
  if(string === 'false'){
    return 0;
  }
  return +string;
}

export function getUnique(arr, comp) {
  return arr.map(e => e[comp])
     // store the keys of the unique objects
    .map((e, i, final) => final.indexOf(e) === i && i)
    // eliminate the dead keys & store unique objects
    .filter(e => arr[e]).map(e => arr[e]);
}

export function checkAcceptedFile(nameFile, fileType, fileUploadAccept): boolean {
  // console.log('checkAcceptedFile ------------>', fileType, fileUploadAccept);
  
  const fileExtension = getFileExtension(nameFile);
  // console.log('[CONV-FOOTER] fileExtension: ', fileExtension);

  if (fileUploadAccept === '*/*') {
    return true;
  }
 
  // Dividi la stringa fileUploadAccept in un array di tipi accettati
  const acceptedTypes = fileUploadAccept.split(',');

  // Verifica se il tipo di file è accettato
  return acceptedTypes.some((accept) => {
    accept = accept.trim();
    
    // Controlla wildcard MIME type (es. "image/*")
    if (accept.endsWith('/*')) {
      const baseMimeType = fileType.split('/')[0]; // Ottieni la parte principale del MIME type
      return accept.replace('/*', '') === baseMimeType;
    }
    
    // Controlla se l'accettazione è un MIME type esatto (come image/jpeg)
    if (accept === fileType) {
      return true;
    }

    // Controlla per le estensioni di file specifiche come .pdf o .txt
    const expectedMimeType = getMimeTypeFromExtension(accept);
    if (expectedMimeType && fileType === expectedMimeType) {
      return true;
    }

    // Controlla estensione con punto (es. ".pdf")
    if (accept.startsWith('.')) {
      return fileExtension === accept.slice(1);
    }

    // Controlla se accept è un'estensione senza punto (es. "pdf")
    if (!accept.includes('/') && fileExtension === accept) {
      return true;
    }


    return false;
  });
}


/**
 * Estrae l'estensione del file dal nome
 * @param filename Nome del file
 * @returns Estensione in lowercase (es. 'xlsx', 'pdf', 'jpg')
 */
export function getFileExtension(filename: string): string {
  if (!filename || filename.indexOf('.') === -1) {
    return '';
  }
  return filename.split('.').pop()?.toLowerCase() || '';
}

function getMimeTypeFromExtension(extension: string): string {
  // Rimuovi il punto dall'estensione e ottieni il MIME type
  const mimeTypes: { [key: string]: string } = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.pdf': 'application/pdf',
      '.txt': 'text/plain',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.xls': 'application/vnd.ms-excel',
      '.wav': 'audio/wav'
      // Aggiungi altri tipi MIME se necessario
  };
  return mimeTypes[extension] || '';
}

export const BLOCKED_DOMAINS = [
  // DOMINI MALEVOLI NOTI
 'attacker.me', 'evil.com', 'malicious.site', 'hacker.com', 'phishing.com',
 'malware.com', 'ransomware.com', 'trojan.com', 'virus.com', 'spyware.com',
 
 // DOMINI DI PHISHING
 'phish.com', 'stealer.com', 'credential-thief.com', 'login-stealer.com',
 'password-stealer.com', 'banking-phish.com', 'paypal-phish.com',
 
 // DOMINI DI SPAM
 'spam.com', 'spammer.com', 'bulk-email.com', 'unsolicited.com',
 
 // DOMINI TRUFFA
 'scam.com', 'fraud.com', 'fake.com', 'counterfeit.com', 'hoax.com',
 
 // DOMINI EXPLOIT
 'exploit.com', 'vulnerability.com', 'zero-day.com', 'payload.com',
 'shellcode.com', 'backdoor.com', 'rootkit.com',
 
 // DOMINI BOTNET
 'botnet.com', 'zombie-pc.com', 'command-control.com', 'c2-server.com',
 
 // DOMINI ADWARE/MALVERTISING
 'adware.com', 'malvertising.com', 'popup-ads.com', 'unwanted-ads.com',
 
 // DOMINI GENERICI PERICOLOSI
 'danger.com', 'unsafe.com', 'insecure.com', 'threat.com', 'risk.com',
]

/**
 * Click on the "Powered by" of a page (its HTML comes from g.poweredBy through [innerHTML], where
 * the sanitizer can drop target="_blank"): open the link in a new tab, as the home does.
 */
export function openPoweredByLink(event: Event): void {
  const link = (event.target as Element | null)?.closest?.('a[href]');
  if (link) {
    event.preventDefault();
    event.stopPropagation();
    window.open(link.getAttribute('href'), '_blank', 'noopener');
  }
}

/**
 * A text from a translation map with a fallback: the translate service gives back the key itself
 * when a translation is missing (e.g. a key added to the widget but not yet to the server).
 */
export function translatedLabel(map: Map<string, string> | undefined, key: string, fallback = ''): string {
  const value = map?.get(key);
  return value && value !== key ? value : fallback;
}
