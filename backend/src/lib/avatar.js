/**
 * فحص الصورة الشخصية على السيرفر.
 *
 * القواعد الأمنية:
 *   • مسموح فقط بصور PNG / JPEG / WebP مضغوطة كـ Data URL بحد أقصى 50KB بعد فك الترميز
 *     (≈ 68KB كـ base64، أقل من حد express.json البالغ 96KB)، أو رابط HTTPS من Google/GitHub.
 *   • ممنوع SVG / HTML / GIF تمامًا عشان خطر Stored XSS في data URLs.
 *   • فحص الـ magic bytes الحقيقية للصورة عشان أي ملف متنكر يترفض.
 */

export const MAX_AVATAR_DATA_URL_LEN = 68_000;
export const MAX_AVATAR_BYTES = 50 * 1024;
export const ALLOWED_AVATAR_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'avatars.githubusercontent.com',
]);

const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

function hasValidMagicBytes(kind, buf) {
  if (kind === 'png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (kind === 'jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (kind === 'webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function validateAvatarInput(raw) {
  if (raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, message: 'الصورة غير صالحة' };

  const s = raw.trim();
  if (!s) return { ok: true, value: null };

  if (s.startsWith('https://')) {
    if (s.length > 500) return { ok: false, message: 'رابط الصورة غير مدعوم' };
    try {
      const url = new URL(s);
      if (url.protocol !== 'https:' || !ALLOWED_AVATAR_HOSTS.has(url.hostname)) {
        return { ok: false, message: 'رابط الصورة غير مدعوم' };
      }
      return { ok: true, value: s };
    } catch {
      return { ok: false, message: 'رابط الصورة غير مدعوم' };
    }
  }

  if (s.startsWith('data:')) {
    if (s.length > MAX_AVATAR_DATA_URL_LEN) {
      return { ok: false, message: 'الصورة غير صالحة أو حجمها كبير جدًا' };
    }
    const match = DATA_URL_RE.exec(s);
    if (!match) {
      return { ok: false, message: 'الصورة غير صالحة أو حجمها كبير جدًا' };
    }
    const [, kind, b64] = match;
    const buf = Buffer.from(b64, 'base64');
    if (buf.length < 16 || buf.length > MAX_AVATAR_BYTES || !hasValidMagicBytes(kind, buf)) {
      return { ok: false, message: 'الصورة غير صالحة أو حجمها كبير جدًا' };
    }
    return { ok: true, value: s };
  }

  return { ok: false, message: 'الصورة غير صالحة' };
}
