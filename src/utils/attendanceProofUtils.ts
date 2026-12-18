import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { SELFIE_PHOTO_DATA_URL_MAX_LEN } from '../lib/firestoreValidation';
import { formatDateTime24h } from './scheduleUtils';

export async function generateLocationQrDataUrl(
  payload: string,
  width = 360
): Promise<string> {
  if (!payload) return '';
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1e1f20',
      light: '#ffffff',
    },
  });
}

export async function decodeQrFromCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return null;

  // Prefer native BarcodeDetector when available for low-CPU scanning
  const win = window as unknown as {
    BarcodeDetector?: new (opts: { formats: string[] }) => {
      detect: (source: HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
    };
  };
  if (typeof win.BarcodeDetector === 'function') {
    try {
      const detector = new win.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await detector.detect(canvas);
      const raw = codes.find((c) => typeof c.rawValue === 'string' && c.rawValue.trim())?.rawValue;
      if (raw) return raw.trim();
    } catch {
      // Fallback to jsQR below
    }
  }

  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: 'dontInvert',
    });
    if (decoded?.data) {
      return decoded.data.trim();
    }
  } catch {
    return null;
  }
  return null;
}

export function captureWatermarkedSelfieFromVideo(
  video: HTMLVideoElement,
  meta: {
    locationName: string;
    distanceText: string;
    staffName?: string;
    capturedAt?: Date;
  }
): { dataUrl: string; byteLength: number } {
  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 480;
  const maxWidth = 560;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const targetW = Math.max(240, Math.round(srcW * scale));
  const targetH = Math.max(180, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh chụp.');
  }

  // Mirror front camera naturally so selfie looks familiar
  ctx.save();
  ctx.translate(targetW, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, targetW, targetH);
  ctx.restore();

  // Burn dark translucent watermark footer with dd/mm/yyyy HH:mm + location + GPS info
  const footerHeight = Math.max(48, Math.round(targetH * 0.16));
  ctx.fillStyle = 'rgba(20, 21, 23, 0.78)';
  ctx.fillRect(0, targetH - footerHeight, targetW, footerHeight);

  const stampDate = meta.capturedAt || new Date();
  const timeText = formatDateTime24h(stampDate.toISOString());
  const line1 = `${timeText}  ·  ${meta.distanceText}`;
  const line2 = [meta.locationName, meta.staffName].filter(Boolean).join(' · ');

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(line1.slice(0, 56), 12, targetH - footerHeight + 8);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '500 12px "DM Sans", sans-serif';
  ctx.fillText(line2.slice(0, 60), 12, targetH - footerHeight + 27);

  // Compress iteratively to guarantee payload <= SELFIE_PHOTO_DATA_URL_MAX_LEN
  const qualities = [0.68, 0.56, 0.45, 0.35];
  for (const q of qualities) {
    const candidate = canvas.toDataURL('image/jpeg', q);
    if (candidate.length <= SELFIE_PHOTO_DATA_URL_MAX_LEN) {
      return { dataUrl: candidate, byteLength: candidate.length };
    }
  }

  // Fallback smaller canvas if still too large
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = 400;
  smallCanvas.height = Math.round((targetH / targetW) * 400);
  const sCtx = smallCanvas.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    const tiny = smallCanvas.toDataURL('image/jpeg', 0.5);
    if (tiny.length <= SELFIE_PHOTO_DATA_URL_MAX_LEN) {
      return { dataUrl: tiny, byteLength: tiny.length };
    }
  }

  throw new Error('Ảnh xác thực vượt quá dung lượng cho phép. Vui lòng chụp lại.');
}
