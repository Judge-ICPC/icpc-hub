/**
 * ضغط وقص الصورة الشخصية في المتصفح لـ Data URL صغير وسريع قبل الرفع.
 * مسموح PNG / JPEG / WebP بس بحد أقصى 8 ميجا قبل الضغط وأقل من ~62KB بعده.
 */

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_RAW_BYTES = 8 * 1024 * 1024;
const MAX_DATA_URL_LEN = 62_000;

function renderSquare(img, size, mime, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر معالجة الصورة، جرّب صورة تانية');

  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) throw new Error('تعذر معالجة الصورة، جرّب صورة تانية');

  const side = Math.min(sw, sh);
  const sx = Math.floor((sw - side) / 2);
  const sy = Math.floor((sh - side) / 2);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas.toDataURL(mime, quality);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر معالجة الصورة، جرّب صورة تانية'));
    img.src = url;
  });
}

export async function compressAvatarFile(file) {
  if (!file || !ALLOWED_TYPES.has(file.type)) {
    throw new Error('اختار صورة PNG أو JPEG أو WebP');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('حجم الصورة كبير جدًا (الحد الأقصى 8 ميجا)');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);

    let dataUrl = renderSquare(img, 192, 'image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = renderSquare(img, 192, 'image/jpeg', 0.82);
    }

    if (dataUrl.length > MAX_DATA_URL_LEN) {
      const mime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      dataUrl = renderSquare(img, 192, mime, 0.65);
    }

    if (dataUrl.length > MAX_DATA_URL_LEN) {
      dataUrl = renderSquare(img, 144, 'image/jpeg', 0.7);
    }

    if (dataUrl.length > MAX_DATA_URL_LEN) {
      throw new Error('تعذر معالجة الصورة، جرّب صورة تانية');
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
