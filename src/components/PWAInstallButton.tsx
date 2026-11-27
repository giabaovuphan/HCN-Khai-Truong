import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'mobile-header' | 'sidebar' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'mobile-header' }) => {
  const { isInstallable, isInstalled, isIOS, isMobileDevice, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  // On desktop sidebar / login screen, only show if Chromium install prompt is ready or on iOS/mobile
  if (variant === 'sidebar' && !isInstallable && !isIOS) {
    return null;
  }
  if (variant === 'mobile-header' && !isInstallable && !isIOS && !isMobileDevice) {
    return null;
  }
  if (variant === 'login' && !isInstallable && !isIOS && !isMobileDevice) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
    } else {
      setShowGuide(true);
    }
  }

  const buttonClasses =
    variant === 'sidebar'
      ? 'w-full h-9 px-3 rounded-xl border border-orange-500/40 bg-orange-600/15 hover:bg-orange-600 text-orange-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap'
      : variant === 'login'
      ? 'w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:border-orange-400 hover:bg-orange-50/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap'
      : 'lg:hidden min-h-[44px] h-11 px-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Cài đặt ứng dụng lên điện thoại"
        title="Cài đặt ứng dụng"
        className={buttonClasses}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Cài app</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs p-4 pt-safe pb-safe"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 id="pwa-install-guide-title" className="text-sm font-bold text-white dark:text-zinc-100">Cài đặt HCN Khai Trương</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Đóng hướng dẫn"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              {isIOS ? (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Trên iPhone / iPad, ứng dụng <strong>chỉ bật được thông báo đẩy</strong> khi mở bằng <strong>Safari</strong> và cài ra Màn hình chính (không hỗ trợ trong Zalo, Messenger hay Chrome):
                  </p>
                  <ol className="space-y-2.5 text-xs leading-relaxed">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <span className="w-5 h-5 rounded-md bg-orange-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                        1
                      </span>
                      <span>
                        Chạm vào biểu tượng <strong className="inline-flex items-center gap-1">Chia sẻ <Share className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 inline" /></strong> ở thanh dưới cùng của Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <span className="w-5 h-5 rounded-md bg-orange-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                        2
                      </span>
                      <span>
                        Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>, sau đó bấm <strong>Thêm</strong> rồi mở lại app từ icon vừa tạo.
                      </span>
                    </li>
                  </ol>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(window.location.origin).then(() => {
                        setCopiedUrl(true);
                        window.setTimeout(() => setCopiedUrl(false), 2000);
                      });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    {copiedUrl ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedUrl ? 'Đã sao chép liên kết mở bằng Safari' : 'Sao chép liên kết để mở bằng Safari'}</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Nếu trình duyệt chưa tự bật hộp thoại cài đặt, hãy mở liên kết này trực tiếp bằng <strong>Chrome</strong> (tránh trình duyệt trong Zalo/Facebook):
                  </p>
                  <ol className="space-y-2.5 text-xs leading-relaxed">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <span className="w-5 h-5 rounded-md bg-orange-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                        1
                      </span>
                      <span>
                        Chạm vào biểu tượng <strong>⋮ (3 chấm)</strong> ở góc trên bên phải trình duyệt Chrome.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <span className="w-5 h-5 rounded-md bg-orange-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                        2
                      </span>
                      <span>
                        Chọn <strong>Thêm vào Màn hình chính</strong> → <strong>Cài đặt</strong> để cài như ứng dụng độc lập.
                      </span>
                    </li>
                  </ol>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer transition-colors touch-manipulation"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
