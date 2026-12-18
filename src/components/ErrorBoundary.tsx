import React from 'react';
import { AlertTriangle, Home, LogOut, RotateCcw } from 'lucide-react';

const CHUNK_RELOAD_GUARD_KEY = 'hcn_chunk_error_reload_v1';
const CHUNK_RELOAD_COOLDOWN_MS = 60_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
      ? error
      : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    message
  );
}

function tryAutoReloadForChunkError(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY);
    const lastTs = raw ? Number(raw) : 0;
    const now = Date.now();
    if (Number.isFinite(lastTs) && lastTs > 0 && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'section';
  sectionLabel?: string;
  onNavigateHome?: () => void;
  onLogout?: () => Promise<void> | void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const chunkErr = isChunkLoadError(error);
    const msg = error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.';
    return {
      hasError: true,
      isChunkError: chunkErr,
      errorMessage: msg,
    };
  }

  componentDidCatch(error: unknown): void {
    if (isChunkLoadError(error)) {
      tryAutoReloadForChunkError();
    }
  }

  private handleRetry = (): void => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false, errorMessage: '' });
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false, isChunkError: false, errorMessage: '' });
    if (this.props.onNavigateHome) {
      this.props.onNavigateHome();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  private handleLogout = async (): Promise<void> => {
    try {
      await this.props.onLogout?.();
    } catch {
      // Ignore logout cleanup failures and still reset view
    } finally {
      this.setState({ hasError: false, isChunkError: false, errorMessage: '' });
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAppLevel = this.props.scope === 'app';
    const title = this.state.isChunkError
      ? 'HCN Staff vừa có bản cập nhật mới'
      : isAppLevel
      ? 'Không thể hiển thị HCN Staff lúc này'
      : `Không thể mở mục ${this.props.sectionLabel || 'này'}`;
    const description = this.state.isChunkError
      ? 'Kết nối mạng vừa bị gián đoạn hoặc phiên bản cũ không còn khớp. Hãy tải lại trang để lấy bản mới nhất.'
      : 'Đã phát sinh lỗi hiển thị tạm thời. Dữ liệu của bạn vẫn an toàn; hãy thử tải lại hoặc quay về Trang chủ.';

    return (
      <div
        role="alert"
        className={
          isAppLevel
            ? 'min-h-screen flex items-center justify-center bg-[#f6f4ef] dark:bg-zinc-950 p-4'
            : 'rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-6 sm:p-8 text-center my-4'
        }
      >
        <div className="max-w-md mx-auto text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950/60 text-[#c2410c] dark:text-orange-400 inline-flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {description}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[44px] px-4 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{this.state.isChunkError ? 'Tải lại phiên bản mới' : 'Thử lại'}</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="min-h-[44px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-zinc-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Về Trang chủ</span>
            </button>
            {isAppLevel && this.props.onLogout && (
              <button
                type="button"
                onClick={() => void this.handleLogout()}
                className="min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
