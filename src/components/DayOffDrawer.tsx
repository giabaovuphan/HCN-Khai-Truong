import React, { useEffect, useMemo, useState } from 'react';
import { CalendarOff, Check, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import type {
  LeaveTypeItem,
  StaffDayOff,
  StaffDayOffPayloadInput,
  StaffDayOffUpdateInput,
  UserProfile,
  WorkSession,
} from '../shared/types';
import {
  formatFullDisplayDate,
  formatYMD,
  getWeekdayLabel,
  sessionLabel,
  toggleDayOffSession,
} from '../utils/scheduleUtils';
import { DateRangeInput } from './DateRangeInput';
import { DateInputDMY } from './DateTimeInputs';
import { ClearableInput } from './ClearableFields';
import { compareUsersByRoleAndVietnameseName } from '../lib/firestoreSyncMappers';

interface DayOffDrawerProps {
  isOpen: boolean;
  currentUser: UserProfile;
  canManageSchedule: boolean;
  users: UserProfile[];
  dayOffs: StaffDayOff[];
  leaveTypes?: LeaveTypeItem[];
  onClose: () => void;
  onSaveDayOffs: (payload: StaffDayOffPayloadInput) => Promise<void>;
  onUpdateDayOff: (payload: StaffDayOffUpdateInput) => Promise<void>;
  onDeleteDayOff: (dayOffId: string) => Promise<void>;
}

const SESSION_OPTIONS: Array<{ value: WorkSession; label: string }> = [
  { value: 'morning', label: 'Sáng' },
  { value: 'afternoon', label: 'Chiều' },
  { value: 'evening', label: 'Tối' },
  { value: 'full_day', label: 'Cả ngày' },
];

export const DayOffDrawer: React.FC<DayOffDrawerProps> = ({
  isOpen,
  currentUser,
  canManageSchedule,
  users,
  dayOffs,
  leaveTypes = [],
  onClose,
  onSaveDayOffs,
  onUpdateDayOff,
  onDeleteDayOff,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const [targetUserId, setTargetUserId] = useState<string>(currentUser.id);
  const [startDate, setStartDate] = useState<string>(todayYMD);
  const [endDate, setEndDate] = useState<string>(todayYMD);
  const [sessions, setSessions] = useState<WorkSession[]>(['full_day']);
  const [leaveTypeId, setLeaveTypeId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [listFilterUser, setListFilterUser] = useState<string>('all');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWorkDate, setEditWorkDate] = useState<string>(todayYMD);
  const [editSession, setEditSession] = useState<WorkSession>('full_day');
  const [editLeaveTypeId, setEditLeaveTypeId] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeLeaveTypes = useMemo(
    () => leaveTypes.filter((lt) => lt.isActive),
    [leaveTypes]
  );

  useEffect(() => {
    if (isOpen) {
      setTargetUserId(currentUser.id);
      setStartDate(todayYMD);
      setEndDate(todayYMD);
      setSessions(['full_day']);
      setLeaveTypeId('');
      setReason('');
      setListFilterUser(canManageSchedule ? 'all' : currentUser.id);
      setEditingId(null);
      setEditLeaveTypeId('');
      setError(null);
    }
  }, [isOpen, currentUser.id, canManageSchedule, todayYMD]);

  const activeUsers = useMemo(
    () =>
      users
        .filter((u) => u.isActive)
        .sort(compareUsersByRoleAndVietnameseName),
    [users]
  );

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const visibleDayOffs = useMemo(() => {
    return dayOffs
      .filter((d) => {
        if (!canManageSchedule) return d.userId === currentUser.id;
        if (listFilterUser === 'all') return true;
        return d.userId === listFilterUser;
      })
      .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.userId.localeCompare(b.userId));
  }, [dayOffs, canManageSchedule, currentUser.id, listFilterUser]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const matchedLeave = leaveTypes.find((lt) => lt.id === leaveTypeId);
      await onSaveDayOffs({
        userId: canManageSchedule ? targetUserId : currentUser.id,
        startDate,
        endDate,
        sessions,
        leaveTypeId: matchedLeave?.id || '',
        leaveTypeName: matchedLeave?.name || '',
        reason: reason.trim(),
      });
      setLeaveTypeId('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lịch off.');
    } finally {
      setSubmitting(false);
    }
  }

  function startInlineEdit(item: StaffDayOff) {
    setError(null);
    setEditingId(item.id);
    setEditWorkDate(item.workDate);
    setEditSession(item.session);
    setEditLeaveTypeId(item.leaveTypeId || '');
    setEditReason(item.reason || '');
  }

  async function handleSaveInlineEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setError(null);
    setSavingEdit(true);
    try {
      const matchedLeave = leaveTypes.find((lt) => lt.id === editLeaveTypeId);
      await onUpdateDayOff({
        id: editingId,
        workDate: editWorkDate,
        session: editSession,
        leaveTypeId: matchedLeave?.id || '',
        leaveTypeName: matchedLeave?.name || '',
        reason: editReason.trim(),
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật lịch off.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setDeletingId(id);
    try {
      await onDeleteDayOff(id);
      if (editingId === id) {
        setEditingId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lịch off.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/55 backdrop-blur-[2px]">
      <div className="w-full max-w-lg bg-white dark:bg-zinc-900 h-[100dvh] flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-xl">
        {/* Header */}
        <div className="bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 pt-safe shrink-0">
          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                <CalendarOff className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white dark:text-zinc-100 truncate">Báo lịch off / Nghỉ phép</h2>
                <p className="text-xs text-zinc-400 mt-0.5 truncate">
                  {canManageSchedule
                    ? 'Tự báo lịch off hoặc nhập hộ cho nhân sự để tránh xếp nhầm lịch'
                    : 'Báo trước ngày/buổi nghỉ để Quản lý lưu ý khi điều phối'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng báo lịch off"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl hover:bg-zinc-900 active:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0 touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* Registration Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3.5"
          >
            {canManageSchedule ? (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Nhân sự báo nghỉ <span className="text-orange-600 font-semibold">(Quản lý có thể nhập hộ)</span>
                </label>
                <select
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                >
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.internalName}
                      {u.id === currentUser.id ? ' (Bạn)' : ''}
                      {u.department ? ` — ${u.department}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300">
                <UserCheck className="w-4 h-4 text-orange-600 shrink-0" />
                <span>
                  Nhân sự: <strong className="text-zinc-900 dark:text-zinc-100">{currentUser.internalName}</strong>
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Khoảng ngày nghỉ (Từ ngày → Đến ngày)
              </label>
              <DateRangeInput
                startDate={startDate}
                endDate={endDate}
                onChange={(nextStart, nextEnd) => {
                  setStartDate(nextStart);
                  setEndDate(nextEnd);
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Buổi off trong ngày
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SESSION_OPTIONS.map((opt) => {
                  const active = sessions.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSessions((prev) => toggleDayOffSession(prev, opt.value))}
                      className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer touch-manipulation ${
                        active
                          ? 'bg-orange-600 border-orange-600 text-white'
                          : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                Lịch off được ghi nhận ngay và tự gộp nếu cùng ngày có buổi trùng hoặc chọn Cả ngày.
              </p>
            </div>

            {activeLeaveTypes.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Loại ngày nghỉ (từ Danh mục)
                </label>
                <select
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                >
                  <option value="">-- Không chọn / Nghỉ thường --</option>
                  {activeLeaveTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name}
                      {lt.isPaid ? ' (Có lương)' : ' (Không lương)'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Lý do / Ghi chú (tùy chọn)
                </label>
                {reason.length >= 220 && (
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {reason.length}/300
                  </span>
                )}
              </div>
              <ClearableInput
                type="text"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onClear={() => setReason('')}
                clearButtonLabel="Xóa lý do"
                placeholder="Ví dụ: Nghỉ phép năm, Việc gia đình, Khám bệnh..."
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            {error && (
              <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Đang lưu lịch off...' : 'Ghi nhận lịch off ngay'}</span>
            </button>
          </form>

          {/* Registered Day-offs List */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                Lịch off đã đăng ký ({visibleDayOffs.length})
              </h3>
              {canManageSchedule && (
                <select
                  value={listFilterUser}
                  onChange={(e) => setListFilterUser(e.target.value)}
                  aria-label="Lọc lịch off theo nhân sự"
                  className="h-8 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-200"
                >
                  <option value="all">Tất cả nhân sự</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.internalName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {visibleDayOffs.length === 0 ? (
              <div className="border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Chưa có lịch off nào được đăng ký.
              </div>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                {visibleDayOffs.map((item) => {
                  const person = userMap.get(item.userId);
                  const isPast = item.workDate < todayYMD;
                  const canEdit = canManageSchedule || item.userId === currentUser.id;
                  const isEditing = editingId === item.id;

                  if (isEditing && canEdit) {
                    return (
                      <form
                        key={item.id}
                        onSubmit={handleSaveInlineEdit}
                        className="px-3.5 py-3 bg-orange-50/50 dark:bg-orange-950/20 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-orange-700 dark:text-orange-400">
                            Chỉnh sửa lịch off{canManageSchedule && person ? ` · ${person.internalName}` : ''}
                          </span>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => setEditingId(null)}
                            className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Ngày nghỉ
                            </label>
                            <DateInputDMY
                              required
                              value={editWorkDate}
                              onChange={(next) => setEditWorkDate(next)}
                              ariaLabel="Ngày nghỉ"
                              className="w-full"
                              inputClassName="w-full h-9 pl-2.5 pr-8 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Buổi off
                            </label>
                            <select
                              value={editSession}
                              onChange={(e) => setEditSession(e.target.value as WorkSession)}
                              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                            >
                              {SESSION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {leaveTypes.length > 0 && (
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                              Loại ngày nghỉ
                            </label>
                            <select
                              value={editLeaveTypeId}
                              onChange={(e) => setEditLeaveTypeId(e.target.value)}
                              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                            >
                              <option value="">-- Không chọn --</option>
                              {leaveTypes
                                .filter((lt) => lt.isActive || lt.id === editLeaveTypeId)
                                .map((lt) => (
                                  <option key={lt.id} value={lt.id}>
                                    {lt.name}
                                    {lt.isPaid ? ' (Có lương)' : ' (Không lương)'}
                                  </option>
                                ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Lý do
                          </label>
                          <ClearableInput
                            type="text"
                            maxLength={300}
                            value={editReason}
                            onChange={(e) => setEditReason(e.target.value)}
                            onClear={() => setEditReason('')}
                            clearButtonLabel="Xóa lý do"
                            placeholder="Nhập lý do nghỉ..."
                            className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => setEditingId(null)}
                            className="min-h-[40px] px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-lg cursor-pointer touch-manipulation"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="min-h-[40px] px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                        isPast
                          ? 'bg-zinc-50/60 dark:bg-zinc-950/40 opacity-70'
                          : 'bg-white dark:bg-zinc-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {getWeekdayLabel(item.workDate)} {formatFullDisplayDate(item.workDate)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                            {sessionLabel(item.session)}
                          </span>
                          {item.leaveTypeName && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-medium">
                              {item.leaveTypeName}
                            </span>
                          )}
                          {canManageSchedule && (
                            <span className="font-medium text-orange-700 dark:text-orange-400 truncate">
                              · {person?.internalName || item.userId}
                            </span>
                          )}
                        </div>
                        {item.reason && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                            Lý do: {item.reason}
                          </div>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={deletingId === item.id || savingEdit}
                            onClick={() => startInlineEdit(item)}
                            aria-label={`Chỉnh sửa lịch off ngày ${item.workDate}`}
                            className="min-w-[44px] min-h-[44px] rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-orange-300 dark:hover:border-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-zinc-500 dark:text-zinc-400 hover:text-orange-600 dark:hover:text-orange-400 flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id || savingEdit}
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Xóa lịch off ngày ${item.workDate}`}
                            className="min-w-[44px] min-h-[44px] rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-red-300 dark:hover:border-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

