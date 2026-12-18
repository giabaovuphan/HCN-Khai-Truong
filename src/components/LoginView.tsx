import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  LogOut,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { AuthGateState } from '../hooks/useRealtimeSync';
import { PWAInstallButton } from './PWAInstallButton';
import { APP_VERSION_DISPLAY_TAG } from '../shared/appVersion';
import { ClearableInput } from './ClearableFields';
import { mapFirebaseAuthErrorToVietnamese } from '../lib/authHelpers';

interface LoginViewProps {
  authGateState: AuthGateState;
  firebaseUser: FirebaseUser | null;
  joinRequestStatus: 'none' | 'pending';
  onGoogleLogin: () => Promise<void>;
  onDemoLogin?: (username: string, password: string) => Promise<void>;
  onSubmitJoinRequest: (details?: { displayName?: string; phone?: string; note?: string }) => Promise<void>;
  onLogout: () => Promise<void>;
}

type LoginTab = 'google' | 'demo';

export const LoginView: React.FC<LoginViewProps> = ({
  authGateState,
  firebaseUser,
  joinRequestStatus,
  onGoogleLogin,
  onDemoLogin,
  onSubmitJoinRequest,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<LoginTab>('google');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reqName, setReqName] = useState(() => firebaseUser?.displayName || '');
  const [reqPhone, setReqPhone] = useState('');
  const [reqNote, setReqNote] = useState('');

  // Demo credentials state
  const [demoUsername, setDemoUsername] = useState('');
  const [demoPassword, setDemoPassword] = useState('');
  const [showDemoPassword, setShowDemoPassword] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoSubmitting, setDemoSubmitting] = useState(false);

  const [logoFailed, setLogoFailed] = useState(false);
  const initializedUidRef = useRef<string | null>(firebaseUser?.uid || null);

  useEffect(() => {
    const uid = firebaseUser?.uid || null;
    if (uid && initializedUidRef.current !== uid) {
      initializedUidRef.current = uid;
      setReqName(firebaseUser?.displayName || '');
    }
  }, [firebaseUser]);

  async function handleGoogleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setError(mapFirebaseAuthErrorToVietnamese(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!onDemoLogin) return;
    const cleanUser = demoUsername.trim();
    if (!cleanUser || !demoPassword) {
      setDemoError('Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu Demo.');
      return;
    }
    setDemoError(null);
    setDemoSubmitting(true);
    try {
      await onDemoLogin(cleanUser, demoPassword);
    } catch (err) {
      setDemoError(
        err instanceof Error ? err.message : 'Không thể đăng nhập tài khoản Demo.'
      );
    } finally {
      setDemoSubmitting(false);
    }
  }

  async function handleJoinRequest(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitJoinRequest({
        displayName: reqName.trim() || undefined,
        phone: reqPhone.trim(),
        note: reqNote.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gửi được yêu cầu kích hoạt.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe bg-zinc-50 dark:bg-zinc-950 flex flex-col justify-center items-center px-4 py-10 transition-colors">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-zinc-950 dark:bg-[#232427] px-6 py-5 flex items-center gap-3.5 border-b border-zinc-800">
          <div className="w-12 h-12 rounded-full bg-transparent ring-2 ring-orange-500/40 shadow-sm overflow-hidden flex items-center justify-center shrink-0">
            {!logoFailed ? (
              <img
                src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                alt="Logo Hương Cao Nguyên Coffee"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full bg-orange-600 text-white flex items-center justify-center">
                <CalendarRange className="w-5 h-5" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white dark:text-zinc-100 leading-tight whitespace-nowrap">
              HCN Staff
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Quản lý nhân sự, chấm công &amp; điều phối lịch trình thời gian thực
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {authGateState === 'signed-out' && (
            <>
              {onDemoLogin && (
                <div
                  role="tablist"
                  aria-label="Phương thức truy cập"
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'google'}
                    onClick={() => {
                      setActiveTab('google');
                      setDemoError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'google'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Đăng nhập Google
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'demo'}
                    onClick={() => {
                      setActiveTab('demo');
                      setError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'demo'
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>Trải nghiệm Demo</span>
                  </button>
                </div>
              )}

              {activeTab === 'google' ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                      Đăng nhập hệ thống
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Sử dụng tài khoản Google đã được Quản trị viên liên kết để truy cập lịch trình và đồng bộ dữ liệu đám mây an toàn.
                    </p>
                  </div>

                  {error && (
                    <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                      {error}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleLogin}
                    className="w-full h-11 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.5l3.7 2.9c2.2-2 3.7-5 3.7-8.6z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.4 0 10.6 0 12s.6 3.6 1.6 5.6l3.7-2.8z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
                      />
                    </svg>
                    <span>{submitting ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google'}</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleDemoSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                      Trải nghiệm chế độ Demo
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Dành cho khách hàng hoặc người dùng chưa có tài khoản chính thức. Nhập Tên đăng nhập &amp; Mật khẩu Demo do Quản trị viên cấp để thử đủ 6 vai trò trên dữ liệu mẫu độc lập.
                    </p>
                  </div>

                  {demoError && (
                    <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                      {demoError}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="demo-login-username"
                        className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        Tên đăng nhập Demo
                      </label>
                      <ClearableInput
                        id="demo-login-username"
                        type="text"
                        autoComplete="username"
                        value={demoUsername}
                        onChange={(e) => setDemoUsername(e.target.value)}
                        onClear={() => setDemoUsername('')}
                        clearButtonLabel="Xóa tên đăng nhập Demo"
                        placeholder="Ví dụ: khach_demo01"
                        className="w-full h-11 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="demo-login-password"
                        className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        Mật khẩu Demo
                      </label>
                      <div className="relative">
                        <input
                          id="demo-login-password"
                          type={showDemoPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={demoPassword}
                          onChange={(e) => setDemoPassword(e.target.value)}
                          placeholder="Nhập mật khẩu được cấp"
                          className="w-full h-11 pl-3 pr-11 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowDemoPassword((v) => !v)}
                          aria-label={showDemoPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          {showDemoPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={demoSubmitting}
                    className="w-full h-11 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{demoSubmitting ? 'Đang mở trang Demo...' : 'Vào trang Demo'}</span>
                  </button>
                </form>
              )}
            </>
          )}

          {authGateState === 'needs-link' && firebaseUser && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span>Tài khoản đang chờ Quản trị viên duyệt &amp; cấp vai trò</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Tài khoản Google <span className="font-mono font-semibold">{firebaseUser.email}</span> hiện chưa được gắn hồ sơ nhân sự. Gửi yêu cầu để Quản trị viên kích hoạt — màn hình sẽ tự động mở khóa ngay khi được duyệt.
                </p>
              </div>

              {error && (
                <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                  {error}
                </div>
              )}

              {joinRequestStatus === 'pending' ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    Đã gửi yêu cầu kích hoạt. Màn hình sẽ tự động mở khóa ngay khi Quản trị viên duyệt và cấp vai trò.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleJoinRequest} className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Họ tên của bạn
                    </label>
                    <ClearableInput
                      type="text"
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      onClear={() => setReqName('')}
                      clearButtonLabel="Xóa họ tên"
                      placeholder="Ví dụ: Nguyễn Văn A"
                      className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Số điện thoại
                      </label>
                      <ClearableInput
                        type="text"
                        value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        onClear={() => setReqPhone('')}
                        clearButtonLabel="Xóa số điện thoại"
                        placeholder="090..."
                        className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Bộ phận / Ghi chú
                      </label>
                      <ClearableInput
                        type="text"
                        value={reqNote}
                        onChange={(e) => setReqNote(e.target.value)}
                        onClear={() => setReqNote('')}
                        clearButtonLabel="Xóa bộ phận hoặc ghi chú"
                        placeholder="Quản lý / Nhân viên"
                        className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu kích hoạt tài khoản'}</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={onLogout}
                className="w-full h-10 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng nhập bằng tài khoản Google khác</span>
              </button>
            </div>
          )}

          {(authGateState === 'inactive' || authGateState === 'unverified-email') && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-red-900 dark:text-red-200">
                  <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>
                    {authGateState === 'inactive'
                      ? 'Tài khoản tạm thời bị vô hiệu hóa'
                      : 'Email Google chưa được xác minh'}
                  </span>
                </div>
                <p className="text-xs text-red-800 dark:text-red-300 leading-relaxed">
                  {authGateState === 'inactive'
                    ? 'Hồ sơ nhân sự của bạn hiện đang tạm ngưng hoạt động. Vui lòng liên hệ Quản trị viên.'
                    : 'Tài khoản Google cần được xác minh email để đảm bảo bảo mật dữ liệu.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full h-10 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}

          <div>
            <PWAInstallButton variant="login" />
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
        Ứng dụng đang trong quá trình thử nghiệm.{' '}
        <span aria-hidden="true">·</span>{' '}
        <span className="font-mono tabular-nums text-[10.5px] whitespace-nowrap">
          {APP_VERSION_DISPLAY_TAG}
        </span>
      </p>
    </div>
  );
};
