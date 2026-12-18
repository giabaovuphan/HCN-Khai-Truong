import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { TakeawayKiosk } from '../shared/types';
import { buildLocationQrPayload } from '../lib/firestoreValidation';
import { generateLocationQrDataUrl } from '../utils/attendanceProofUtils';
import { formatDateTime24h } from '../utils/scheduleUtils';

interface LocationQrPosterModalProps {
  location: TakeawayKiosk | null;
  canManage: boolean;
  onClose: () => void;
  onUpdateQrConfig: (params: {
    locationId: string;
    rotateToken?: boolean;
    requireQrCheckIn?: boolean;
  }) => Promise<{ qrToken: string; qrRotatedAt: string; requireQrCheckIn: boolean } | void>;
}

export const LocationQrPosterModal: React.FC<LocationQrPosterModalProps> = ({
  location,
  canManage,
  onClose,
  onUpdateQrConfig,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const payload = location?.qrToken
    ? buildLocationQrPayload(location.id, location.qrToken)
    : '';

  useEffect(() => {
    let active = true;
    setError('');
    setConfirmRotate(false);
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    void generateLocationQrDataUrl(payload, 420)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setError('Không thể dựng hình ảnh mã QR. Vui lòng thử lại.');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  if (!location) return null;

  const requireQr = location.requireQrCheckIn !== false;
  const kindLabel =
    location.locationKind === 'shop'
      ? 'Quán'
      : location.locationKind === 'store'
      ? 'Cửa hàng'
      : 'Quầy Takeaway';

  const handleInitOrRotate = async () => {
    if (!canManage || busy) return;
    setBusy(true);
    setError('');
    try {
      await onUpdateQrConfig({
        locationId: location.id,
        rotateToken: true,
        requireQrCheckIn: requireQr,
      });
      setConfirmRotate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo mã QR mới.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRequireQr = async () => {
    if (!canManage || busy) return;
    setBusy(true);
    setError('');
    try {
      await onUpdateQrConfig({
        locationId: location.id,
        rotateToken: !location.qrToken,
        requireQrCheckIn: !requireQr,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình yêu cầu QR.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!location.qrToken) return;
    try {
      await navigator.clipboard.writeText(location.qrToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Không thể sao chép mã trên trình duyệt này.');
    }
  };

  const handleDownloadPoster = async () => {
    if (!qrDataUrl || !location.qrToken) return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 1020;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clean warm-ivory printable poster (A5 proportion)
    ctx.fillStyle = '#fdfcfa';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#e4e0d8';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    // Header band
    ctx.fillStyle = '#1e1f20';
    ctx.fillRect(24, 24, canvas.width - 48, 124);

    ctx.fillStyle = '#ea580c';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HCN STAFF · MÃ CHẤM CÔNG ĐIỂM BÁN', canvas.width / 2, 74);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(location.name.slice(0, 42), canvas.width / 2, 118);

    // Subheader metadata
    ctx.fillStyle = '#5c5b56';
    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText(
      `${kindLabel} · Mã ${location.code}${location.address ? ` · ${location.address.slice(0, 38)}` : ''}`,
      canvas.width / 2,
      194
    );

    // Draw QR image
    const qrImg = new Image();
    await new Promise<void>((resolve, reject) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => reject(new Error('QR load failed'));
      qrImg.src = qrDataUrl;
    });
    const qrSize = 460;
    const qrX = (canvas.width - qrSize) / 2;
    const qrY = 230;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
    ctx.strokeStyle = '#d3cec3';
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

    // Short code display
    ctx.fillStyle = '#1e1f20';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(location.qrToken, canvas.width / 2, 762);

    // Instructions
    ctx.fillStyle = '#5c5b56';
    ctx.font = '500 19px "DM Sans", sans-serif';
    ctx.fillText('1. Mở ứng dụng HCN Staff → Vào mục Chấm công hôm nay', canvas.width / 2, 830);
    ctx.fillText('2. Bấm Quét QR điểm bán và đưa camera vào mã trên', canvas.width / 2, 868);
    ctx.fillText(
      `3. Giữ GPS bật trong bán kính ${location.radiusMeters}m (ngoài bán kính cần ảnh selfie)`,
      canvas.width / 2,
      906
    );

    if (location.qrRotatedAt) {
      ctx.fillStyle = '#75736c';
      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillText(
        `Phát hành: ${formatDateTime24h(location.qrRotatedAt)}`,
        canvas.width / 2,
        960
      );
    }

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `QR_${location.code || location.id}.png`;
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-orange-600 dark:text-orange-400">
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Mã QR chấm công · {kindLabel}</span>
            </div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate mt-0.5">
              {location.code} · {location.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {location.qrToken && qrDataUrl ? (
            <div className="flex flex-col items-center rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-5">
              <div className="p-3 rounded-xl bg-white border border-zinc-200 shadow-xs">
                <img
                  src={qrDataUrl}
                  alt={`Mã QR ${location.name}`}
                  className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
                />
              </div>

              <div className="mt-4 flex items-center gap-2">
                <span className="font-mono text-base font-bold tracking-wider text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {location.qrToken}
                </span>
                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="min-h-[36px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Đã chép
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Chép mã
                    </>
                  )}
                </button>
              </div>

              <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 text-center tabular-nums">
                Bán kính GPS: <strong className="text-zinc-800 dark:text-zinc-200">{location.radiusMeters}m</strong>
                {location.qrRotatedAt && (
                  <>
                    {' · '}Cấp lúc{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {formatDateTime24h(location.qrRotatedAt)}
                    </strong>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-center space-y-3">
              <QrCode className="w-10 h-10 text-zinc-400 mx-auto" />
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                Điểm bán chưa khởi tạo mã QR chấm công
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tạo mã QR bảo mật để in dán tại quầy, chống chấm công hộ từ xa.
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={handleInitOrRotate}
                  disabled={busy}
                  className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                  Khởi tạo mã QR ngay
                </button>
              )}
            </div>
          )}

          {canManage && location.qrToken && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    Bắt buộc quét QR khi chấm công
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Khi bật, nhân viên phải quét đúng mã QR tại điểm bán (ngoài bán kính GPS sẽ yêu cầu thêm ảnh selfie trực tiếp).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={requireQr}
                  disabled={busy}
                  onClick={handleToggleRequireQr}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    requireQr ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      requireQr ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                {!confirmRotate ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(true)}
                    disabled={busy}
                    className="w-full min-h-[44px] px-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100/80 dark:hover:bg-amber-950/50 inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Tạo lại mã QR mới (vô hiệu hóa mã cũ ngay)
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5">
                    <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                      Mã QR cũ đang dán tại quầy sẽ <strong>ngừng hoạt động ngay lập tức</strong>. Bạn cần tải và dán lại mã mới cho nhân viên quét.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleInitOrRotate}
                        disabled={busy}
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Xác nhận xoay vòng mã
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRotate(false)}
                        disabled={busy}
                        className="min-h-[44px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {location.qrToken && qrDataUrl && (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPoster}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold hover:opacity-90 inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Tải thẻ in QR (PNG)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Đóng
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
