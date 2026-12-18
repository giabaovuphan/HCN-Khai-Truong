import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { TakeawayKiosk } from '../shared/types';
import { parseLocationQrPayload, sanitizeQrToken } from '../lib/firestoreValidation';
import {
  captureWatermarkedSelfieFromVideo,
  decodeQrFromCanvas,
} from '../utils/attendanceProofUtils';
import { useDemoModeFlag } from '../demo/DemoModeContext';

interface AttendanceQrSelfieGateProps {
  location: TakeawayKiosk | null;
  staffName?: string;
  gpsWarning: boolean;
  distanceMeters: number | null;
  scannedQrRaw: string;
  onScannedQrChange: (raw: string) => void;
  manualQrFallback: boolean;
  onManualQrFallbackChange: (fallback: boolean) => void;
  photoDataUrl: string;
  onPhotoDataUrlChange: (dataUrl: string) => void;
}

export const AttendanceQrSelfieGate: React.FC<AttendanceQrSelfieGateProps> = ({
  location,
  staffName,
  gpsWarning,
  distanceMeters,
  scannedQrRaw,
  onScannedQrChange,
  manualQrFallback,
  onManualQrFallbackChange,
  photoDataUrl,
  onPhotoDataUrlChange,
}) => {
  const { isDemoMode } = useDemoModeFlag();
  const expectedToken = sanitizeQrToken(location?.qrToken);
  const hasQrConfigured = Boolean(expectedToken);
  const qrRequired = Boolean(location?.requireQrCheckIn && hasQrConfigured);

  const parsedQr = scannedQrRaw ? parseLocationQrPayload(scannedQrRaw) : null;
  const qrMatched = Boolean(
    hasQrConfigured &&
      parsedQr &&
      (!parsedQr.kioskId || parsedQr.kioskId === location?.id) &&
      parsedQr.qrToken === expectedToken
  );

  const [cameraMode, setCameraMode] = useState<'idle' | 'qr' | 'selfie'>('idle');
  const [cameraError, setCameraError] = useState('');
  const [qrMismatchMessage, setQrMismatchMessage] = useState('');
  const [showManualTokenInput, setShowManualTokenInput] = useState(false);
  const [manualTokenDraft, setManualTokenDraft] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraMode('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'qr' | 'selfie') => {
      stopCamera();
      setCameraError('');
      setQrMismatchMessage('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Trình duyệt không hỗ trợ mở camera trực tiếp. Hãy kiểm tra quyền truy cập HTTPS hoặc dùng mã dự phòng.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode === 'qr' ? { ideal: 'environment' } : { ideal: 'user' },
            width: { ideal: mode === 'qr' ? 960 : 640 },
            height: { ideal: mode === 'qr' ? 720 : 480 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraMode(mode);

        window.setTimeout(() => {
          const videoEl = videoRef.current;
          if (!videoEl) return;
          videoEl.srcObject = stream;
          void videoEl.play().catch(() => {});

          if (mode === 'qr') {
            if (!offscreenCanvasRef.current) {
              offscreenCanvasRef.current = document.createElement('canvas');
            }
            scanTimerRef.current = window.setInterval(async () => {
              const v = videoRef.current;
              const canvas = offscreenCanvasRef.current;
              if (!v || !canvas || v.readyState < 2 || v.videoWidth <= 0) return;
              const w = Math.min(640, v.videoWidth);
              const h = Math.round((v.videoHeight / v.videoWidth) * w);
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (!ctx) return;
              ctx.drawImage(v, 0, 0, w, h);
              const raw = await decodeQrFromCanvas(canvas);
              if (!raw) return;

              const parsed = parseLocationQrPayload(raw);
              const matched = Boolean(
                expectedToken &&
                  parsed &&
                  (!parsed.kioskId || parsed.kioskId === location?.id) &&
                  parsed.qrToken === expectedToken
              );
              if (matched) {
                onScannedQrChange(raw);
                onManualQrFallbackChange(false);
                setQrMismatchMessage('');
                stopCamera();
              } else {
                setQrMismatchMessage(
                  'Mã QR vừa quét không khớp điểm bán này hoặc đã được quản lý đổi sang mã mới.'
                );
              }
            }, 260);
          }
        }, 60);
      } catch {
        setCameraError(
          mode === 'qr'
            ? 'Không thể mở camera sau để quét QR. Hãy cấp quyền camera cho trình duyệt hoặc nhập mã quầy bên dưới.'
            : 'Không thể mở camera trước để chụp ảnh xác thực. Vui lòng cấp quyền camera trên trình duyệt và thử lại.'
        );
      }
    },
    [expectedToken, location?.id, onManualQrFallbackChange, onScannedQrChange, stopCamera]
  );

  const handleCaptureSelfie = () => {
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2) {
      setCameraError('Camera chưa sẵn sàng, vui lòng đợi 1 giây rồi bấm chụp lại.');
      return;
    }
    try {
      const distanceText =
        distanceMeters !== null
          ? `Cách điểm bán ${distanceMeters}m`
          : 'Không lấy được tọa độ GPS';
      const { dataUrl } = captureWatermarkedSelfieFromVideo(videoEl, {
        locationName: location?.name || 'Điểm bán HCN',
        distanceText,
        staffName,
      });
      onPhotoDataUrlChange(dataUrl);
      stopCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Không thể chụp ảnh xác thực.');
    }
  };

  const handleVerifyManualToken = () => {
    const clean = sanitizeQrToken(manualTokenDraft);
    if (!clean) {
      setQrMismatchMessage('Mã quầy chưa hợp lệ (nhập đúng chuỗi chữ và số in dưới mã QR).');
      return;
    }
    if (clean === expectedToken) {
      onScannedQrChange(clean);
      onManualQrFallbackChange(false);
      setQrMismatchMessage('');
      setShowManualTokenInput(false);
    } else {
      setQrMismatchMessage('Mã quầy không đúng với mã đang hiệu lực tại điểm bán này.');
    }
  };

  if (!hasQrConfigured && !gpsWarning) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* STEP A: QR COUNTER VERIFICATION */}
      {hasQrConfigured && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2.5 ${
            qrMatched
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
              : qrRequired
              ? 'border-orange-200 dark:border-orange-900/70 bg-orange-50/50 dark:bg-orange-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                {qrMatched ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <QrCode className="w-4 h-4 text-orange-600 shrink-0" />
                )}
                <span>
                  {qrMatched
                    ? 'Đã xác thực mã QR tại điểm bán'
                    : qrRequired
                    ? 'Quét mã QR tại điểm bán (Bắt buộc)'
                    : 'Quét mã QR tại điểm bán (Khuyến nghị)'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                {qrMatched
                  ? `Khớp mã ${expectedToken} · Chấm công chuẩn tại quầy.`
                  : 'Đưa camera vào thẻ QR đặt tại quầy để xác nhận đang có mặt trực tiếp.'}
              </p>
            </div>
            {qrMatched && (
              <button
                type="button"
                onClick={() => {
                  onScannedQrChange('');
                  setManualTokenDraft('');
                }}
                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shrink-0"
              >
                Quét lại
              </button>
            )}
          </div>

          {!qrMatched && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  cameraMode === 'qr' ? stopCamera() : void startCamera('qr')
                }
                className="flex-1 min-w-[160px] min-h-[44px] px-3.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90"
              >
                <QrCode className="w-4 h-4" />
                {cameraMode === 'qr' ? 'Tắt camera quét' : 'Mở camera quét QR'}
              </button>

              <button
                type="button"
                onClick={() => setShowManualTokenInput((v) => !v)}
                className="min-h-[44px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Nhập mã ngắn
              </button>

              {isDemoMode && expectedToken && (
                <button
                  type="button"
                  onClick={() => {
                    onScannedQrChange(expectedToken);
                    onManualQrFallbackChange(false);
                    setQrMismatchMessage('');
                    setShowManualTokenInput(false);
                    stopCamera();
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 text-xs font-semibold text-orange-700 dark:text-orange-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Điền nhanh mã QR mẫu (Demo)
                </button>
              )}
            </div>
          )}

          {showManualTokenInput && !qrMatched && (
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={manualTokenDraft}
                onChange={(e) => setManualTokenDraft(e.target.value.toUpperCase())}
                placeholder="VD: HCN-AB12C-DE34F"
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono uppercase text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleVerifyManualToken}
                className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0"
              >
                Xác nhận
              </button>
            </div>
          )}

          {qrMismatchMessage && (
            <div className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{qrMismatchMessage}</span>
            </div>
          )}

          {qrRequired && !qrMatched && (
            <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={manualQrFallback}
                onChange={(e) => onManualQrFallbackChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-orange-600"
              />
              <span>
                Không thể quét mã QR (camera lỗi hoặc chưa có thẻ QR tại quầy) — chấm công dự phòng và ghi rõ lý do để quản lý kiểm duyệt.
              </span>
            </label>
          )}
        </div>
      )}

      {/* LIVE CAMERA VIEWPORT (QR OR SELFIE) */}
      {cameraMode !== 'idle' && (
        <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full max-h-64 object-cover ${
              cameraMode === 'selfie' ? '-scale-x-100' : ''
            }`}
          />
          {cameraMode === 'qr' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-44 h-44 rounded-2xl border-2 border-orange-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 p-2.5 bg-zinc-950/90 text-white">
            <span className="text-xs text-zinc-300">
              {cameraMode === 'qr'
                ? 'Đưa mã QR vào khung vuông...'
                : 'Canh khuôn mặt và bấm chụp trực tiếp'}
            </span>
            <div className="flex items-center gap-2">
              {cameraMode === 'selfie' && (
                <button
                  type="button"
                  onClick={handleCaptureSelfie}
                  className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  Chụp ảnh
                </button>
              )}
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Đóng camera"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {cameraError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {cameraError}
        </div>
      )}

      {/* STEP B: CONDITIONAL LIVE SELFIE PROOF WHEN OUTSIDE GPS RADIUS */}
      {gpsWarning && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2.5 ${
            photoDataUrl
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                {photoDataUrl ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>
                  {photoDataUrl
                    ? 'Đã chụp ảnh selfie xác thực (có dấu thời gian)'
                    : 'Ngoài bán kính GPS — Bắt buộc chụp ảnh selfie trực tiếp'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                {distanceMeters !== null
                  ? `Đang cách điểm bán ${distanceMeters}m. Ảnh sẽ tự động gắn ngày giờ 24h và gửi quản lý đối chiếu.`
                  : 'Thiết bị chưa lấy được tọa độ GPS chuẩn. Vui lòng chụp ảnh trực tiếp tại điểm làm việc và ghi chú lý do.'}
              </p>
            </div>
          </div>

          {photoDataUrl ? (
            <div className="space-y-2">
              <img
                src={photoDataUrl}
                alt="Ảnh selfie xác thực chấm công"
                className="w-full max-h-52 object-cover rounded-xl border border-zinc-200 dark:border-zinc-700"
              />
              <button
                type="button"
                onClick={() => {
                  onPhotoDataUrlChange('');
                  void startCamera('selfie');
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Chụp lại ảnh khác
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() =>
                  cameraMode === 'selfie' ? stopCamera() : void startCamera('selfie')
                }
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {cameraMode === 'selfie'
                  ? 'Đang mở camera trước...'
                  : 'Mở camera trước chụp ảnh xác thực'}
              </button>
              {isDemoMode && (
                <button
                  type="button"
                  onClick={() => {
                    const canvas = document.createElement('canvas');
                    canvas.width = 480;
                    canvas.height = 360;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                      ctx.fillStyle = '#18181b';
                      ctx.fillRect(0, 0, canvas.width, canvas.height);
                      ctx.fillStyle = '#ea580c';
                      ctx.fillRect(0, 0, canvas.width, 44);
                      ctx.fillStyle = '#ffffff';
                      ctx.font = 'bold 16px sans-serif';
                      ctx.fillText('HCN STAFF · DEMO SELFIE', 16, 28);
                      ctx.fillStyle = '#e4e4e7';
                      ctx.font = '14px sans-serif';
                      ctx.fillText(location?.name || 'Điểm bán Demo', 16, 92);
                      ctx.fillText(staffName || 'Nhân sự Demo', 16, 120);
                      const now = new Date();
                      const stamp = `${String(now.getDate()).padStart(2, '0')}/${String(
                        now.getMonth() + 1
                      ).padStart(2, '0')}/${now.getFullYear()} ${String(
                        now.getHours()
                      ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                      ctx.fillStyle = '#fb923c';
                      ctx.fillText(`Mốc chụp: ${stamp}`, 16, 152);
                      ctx.fillText(
                        distanceMeters !== null
                          ? `Cách điểm bán: ${distanceMeters}m`
                          : 'Chế độ giả lập (không cần webcam)',
                        16,
                        182
                      );
                      onPhotoDataUrlChange(canvas.toDataURL('image/jpeg', 0.8));
                    }
                  }}
                  className="min-h-[46px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Ảnh selfie mẫu (Demo)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
