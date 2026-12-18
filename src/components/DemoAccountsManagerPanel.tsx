import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { DemoAccountSummary } from '../shared/types';
import { formatDateDMY, formatDateTime24h, formatYMD } from '../utils/scheduleUtils';
import { DateInputDMY } from './DateTimeInputs';
import { ClearableInput } from './ClearableFields';

interface DemoAccountsManagerPanelProps {
  apiFetch?: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  isDemoMode?: boolean;
}

function generateRandomDemoPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 10; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Demo@${result.slice(0, 6)}`;
}

function isAccountExpired(expiresAt: string): boolean {
  if (!expiresAt) return false;
  return expiresAt < formatYMD(new Date());
}

export const DemoAccountsManagerPanel: React.FC<DemoAccountsManagerPanelProps> = ({
  apiFetch,
  isDemoMode = false,
}) => {
  const [accounts, setAccounts] = useState<DemoAccountSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createPassword, setCreatePassword] = useState(() => generateRandomDemoPassword());
  const [showCreatePassword, setShowCreatePassword] = useState(true);
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createExpiresAt, setCreateExpiresAt] = useState('');
  const [createNote, setCreateNote] = useState('');
  const [creating, setCreating] = useState(false);

  const [lastIssuedCreds, setLastIssuedCreds] = useState<{
    username: string;
    password: string;
    displayName: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    if (!apiFetch || isDemoMode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ accounts: DemoAccountSummary[] }>('/api/demo/accounts');
      setAccounts(Array.isArray(res.accounts) ? res.accounts : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không tải được danh sách tài khoản Demo.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isDemoMode]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === key ? null : curr));
      }, 2200);
    } catch {
      // Fallback ignored
    }
  };

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!apiFetch || isDemoMode) return;
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ account: DemoAccountSummary }>('/api/demo/accounts', {
        method: 'POST',
        body: JSON.stringify({
          username: createUsername.trim(),
          password: createPassword,
          displayName: createDisplayName.trim(),
          expiresAt: createExpiresAt.trim(),
          note: createNote.trim(),
        }),
      });
      setLastIssuedCreds({
        username: res.account.username,
        password: createPassword,
        displayName: res.account.displayName,
      });
      setCreateOpen(false);
      setCreateUsername('');
      setCreatePassword(generateRandomDemoPassword());
      setCreateDisplayName('');
      setCreateExpiresAt('');
      setCreateNote('');
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được tài khoản Demo.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(acc: DemoAccountSummary) {
    if (!apiFetch || isDemoMode) return;
    setError(null);
    setBusyRowId(acc.id);
    try {
      await apiFetch(`/api/demo/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !acc.isActive }),
      });
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái.');
    } finally {
      setBusyRowId(null);
    }
  }

  function startEdit(acc: DemoAccountSummary) {
    setEditingId(acc.id);
    setEditDisplayName(acc.displayName);
    setEditExpiresAt(acc.expiresAt || '');
    setEditNote(acc.note || '');
    setEditPassword('');
    setConfirmDeleteId(null);
  }

  async function handleSaveEdit(acc: DemoAccountSummary) {
    if (!apiFetch || isDemoMode) return;
    setError(null);
    setSavingEdit(true);
    try {
      const body: Record<string, unknown> = {
        displayName: editDisplayName.trim(),
        expiresAt: editExpiresAt.trim(),
        note: editNote.trim(),
      };
      if (editPassword.trim()) {
        body.password = editPassword.trim();
      }
      await apiFetch(`/api/demo/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      if (editPassword.trim()) {
        setLastIssuedCreds({
          username: acc.username,
          password: editPassword.trim(),
          displayName: editDisplayName.trim() || acc.displayName,
        });
      }
      setEditingId(null);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thay đổi tài khoản Demo.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(acc: DemoAccountSummary) {
    if (!apiFetch || isDemoMode) return;
    setError(null);
    setBusyRowId(acc.id);
    try {
      await apiFetch(`/api/demo/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được tài khoản Demo.');
    } finally {
      setBusyRowId(null);
    }
  }

  return (
    <section className="bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
      <div className="px-4 sm:px-5 py-4 border-b border-[#e6dfd3] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800/70 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
              Tài khoản trải nghiệm Demo (Username &amp; Mật khẩu cố định)
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Cấp cho khách hàng hoặc người dùng chưa đăng ký tài khoản Google. Khi đăng nhập tại tab{' '}
              <span className="font-semibold text-zinc-700 dark:text-zinc-200">Trải nghiệm Demo</span>, khách vào thẳng dữ liệu mẫu độc lập và đổi mượt 6 vai trò mà không chạm vào dữ liệu thật.
            </p>
          </div>
        </div>

        {!isDemoMode && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAccounts()}
              className="min-h-[40px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateOpen((v) => !v);
                setError(null);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {createOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{createOpen ? 'Đóng biểu mẫu' : 'Tạo tài khoản Demo'}</span>
            </button>
          </div>
        )}
      </div>

      {isDemoMode ? (
        <div className="p-4 sm:p-5">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            Bạn đang truy cập trong <strong>Chế độ Demo Sandbox</strong>. Việc tạo mới, đặt lại mật khẩu hoặc khóa/mở tài khoản Demo chỉ được phép thực hiện khi đăng nhập bằng tài khoản{' '}
            <strong>Quản trị viên Google thật</strong> để đảm bảo an toàn hệ thống.
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4">
          {error && (
            <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {lastIssuedCreds && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/60 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>
                    Thông tin đăng nhập Demo sẵn sàng gửi khách ({lastIssuedCreds.displayName})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLastIssuedCreds(null)}
                  aria-label="Đóng thẻ thông tin"
                  className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-xs font-mono bg-white/80 dark:bg-zinc-950/70 p-3 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60">
                <div>
                  <span className="text-zinc-500">Tên đăng nhập: </span>
                  <strong className="text-zinc-950 dark:text-white">{lastIssuedCreds.username}</strong>
                </div>
                <div>
                  <span className="text-zinc-500">Mật khẩu cố định: </span>
                  <strong className="text-zinc-950 dark:text-white">{lastIssuedCreds.password}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'issued',
                      `Link trải nghiệm Demo HCN Staff: ${window.location.origin}\nTab: Trải nghiệm Demo\nTên đăng nhập: ${lastIssuedCreds.username}\nMật khẩu: ${lastIssuedCreds.password}`
                    )
                  }
                  className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === 'issued' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'issued' ? 'Đã sao chép lời mời & mật khẩu' : 'Sao chép thông tin gửi khách'}</span>
                </button>
                <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                  Lưu ý: Mật khẩu được mã hóa một chiều trên máy chủ, hãy sao chép ngay hoặc đặt lại mật khẩu mới khi cần.
                </span>
              </div>
            </div>
          )}

          {createOpen && (
            <form
              onSubmit={handleCreateSubmit}
              className="p-4 rounded-xl bg-[#f6f4ef] dark:bg-zinc-950/60 border border-[#e6dfd3] dark:border-zinc-800 space-y-3"
            >
              <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Tạo tài khoản trải nghiệm Demo mới
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Tên đăng nhập Demo (3–40 ký tự, a-z, 0-9, ., _, -)
                  </label>
                  <ClearableInput
                    type="text"
                    required
                    value={createUsername}
                    onChange={(e) => setCreateUsername(e.target.value)}
                    onClear={() => setCreateUsername('')}
                    clearButtonLabel="Xóa tên đăng nhập"
                    placeholder="Ví dụ: khach_chuoi_01"
                    className="w-full h-10 px-3 text-xs font-mono bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Mật khẩu cố định (tối thiểu 6 ký tự)
                  </label>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showCreatePassword ? 'text' : 'password'}
                        required
                        value={createPassword}
                        onChange={(e) => setCreatePassword(e.target.value)}
                        className="w-full h-10 pl-3 pr-9 text-xs font-mono bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCreatePassword((v) => !v)}
                        aria-label={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-zinc-500 cursor-pointer"
                      >
                        {showCreatePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreatePassword(generateRandomDemoPassword())}
                      className="h-10 px-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 whitespace-nowrap cursor-pointer"
                    >
                      Tạo ngẫu nhiên
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Tên hiển thị khách hàng (tuỳ chọn)
                  </label>
                  <ClearableInput
                    type="text"
                    value={createDisplayName}
                    onChange={(e) => setCreateDisplayName(e.target.value)}
                    onClear={() => setCreateDisplayName('')}
                    clearButtonLabel="Xóa tên hiển thị"
                    placeholder="Ví dụ: Khách hàng Cafe ABC"
                    className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Ngày hết hạn (tuỳ chọn, bỏ trống = không giới hạn)
                  </label>
                  <DateInputDMY
                    value={createExpiresAt}
                    onChange={setCreateExpiresAt}
                    placeholder="dd/mm/yyyy"
                    clearable
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Ghi chú nội bộ (tuỳ chọn)
                </label>
                <ClearableInput
                  type="text"
                  value={createNote}
                  onChange={(e) => setCreateNote(e.target.value)}
                  onClear={() => setCreateNote('')}
                  clearButtonLabel="Xóa ghi chú"
                  placeholder="Ví dụ: Gửi anh Minh xem thử quy trình chấm công & tính lương"
                  className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-10 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold cursor-pointer"
                >
                  {creating ? 'Đang tạo...' : 'Lưu & Cấp tài khoản Demo'}
                </button>
              </div>
            </form>
          )}

          {loading && accounts.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              Đang tải danh sách tài khoản Demo...
            </div>
          ) : accounts.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl space-y-2">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Chưa có tài khoản trải nghiệm Demo nào được tạo
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Bấm “Tạo tài khoản Demo” để tạo Tên đăng nhập và Mật khẩu cố định gửi cho khách hàng.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eee6d9] dark:divide-zinc-800 border border-[#e6dfd3] dark:border-zinc-800 rounded-xl overflow-hidden">
              {accounts.map((acc) => {
                const expired = isAccountExpired(acc.expiresAt);
                const isEditing = editingId === acc.id;
                return (
                  <div key={acc.id} className="p-3.5 sm:p-4 bg-white dark:bg-zinc-900 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs sm:text-sm font-bold text-zinc-950 dark:text-white">
                            {acc.username}
                          </span>
                          <span className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                            {acc.displayName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold whitespace-nowrap ${
                              !acc.isActive
                                ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                : expired
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {!acc.isActive ? 'Đang tắt' : expired ? 'Hết hạn' : 'Đang bật'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span>
                            Hạn dùng: {acc.expiresAt ? formatDateDMY(acc.expiresAt) : 'Không giới hạn'}
                          </span>
                          <span>Lượt vào Demo: {acc.loginCount}</span>
                          {acc.lastUsedAt && (
                            <span>Lần cuối: {formatDateTime24h(acc.lastUsedAt)}</span>
                          )}
                        </div>
                        {acc.note && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">{acc.note}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              acc.id,
                              `Link Demo HCN Staff: ${window.location.origin}\nTab: Trải nghiệm Demo\nTên đăng nhập: ${acc.username}`
                            )
                          }
                          title="Sao chép link và tên đăng nhập"
                          className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === acc.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === acc.id ? 'Đã chép' : 'Chép User'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyRowId === acc.id}
                          onClick={() => void handleToggleActive(acc)}
                          className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            acc.isActive
                              ? 'border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              : 'border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{acc.isActive ? 'Tắt' : 'Bật'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(acc))}
                          className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa / Đổi MK</span>
                        </button>

                        {confirmDeleteId === acc.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyRowId === acc.id}
                              onClick={() => void handleDelete(acc)}
                              className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 px-2 rounded-lg text-[11px] text-zinc-500 cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(acc.id)}
                            aria-label={`Xóa tài khoản Demo ${acc.username}`}
                            className="h-8 px-2 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Tên hiển thị
                            </label>
                            <input
                              type="text"
                              value={editDisplayName}
                              onChange={(e) => setEditDisplayName(e.target.value)}
                              className="w-full h-9 px-2.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Mật khẩu mới (bỏ trống nếu giữ nguyên)
                            </label>
                            <input
                              type="text"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="Tối thiểu 6 ký tự"
                              className="w-full h-9 px-2.5 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Ngày hết hạn
                            </label>
                            <DateInputDMY
                              value={editExpiresAt}
                              onChange={setEditExpiresAt}
                              clearable
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Ghi chú
                          </label>
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium cursor-pointer"
                          >
                            Đóng
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(acc)}
                            className="h-8 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold cursor-pointer"
                          >
                            {savingEdit ? 'Đang lưu...' : 'Lưu cập nhật'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
