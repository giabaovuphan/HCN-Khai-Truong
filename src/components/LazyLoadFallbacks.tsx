import React from 'react';

export const MapTabSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải bản đồ điểm khai trương"
    className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-195px)] lg:min-h-[540px] animate-pulse"
  >
    <div className="order-2 lg:order-1 lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col max-h-[420px] lg:max-h-none lg:h-full">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <div className="space-y-1.5">
          <div className="h-4 w-36 rounded bg-zinc-200/80 dark:bg-zinc-800" />
          <div className="h-3 w-44 rounded bg-zinc-100 dark:bg-zinc-800/70" />
        </div>
        <div className="h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-800/70" />
      </div>
      <div className="p-3.5 space-y-3 divide-y divide-zinc-100 dark:divide-zinc-800">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className={idx > 0 ? 'pt-3 space-y-2' : 'space-y-2'}>
            <div className="h-3 w-28 rounded bg-orange-200/60 dark:bg-orange-950/60" />
            <div className="h-4 w-3/4 rounded bg-zinc-200/80 dark:bg-zinc-800" />
            <div className="h-3 w-full rounded bg-zinc-100 dark:bg-zinc-800/70" />
            <div className="flex gap-2 pt-1">
              <div className="h-9 w-36 rounded-lg bg-zinc-200/80 dark:bg-zinc-800" />
              <div className="h-9 w-20 rounded-lg bg-zinc-100 dark:bg-zinc-800/70" />
            </div>
          </div>
        ))}
      </div>
    </div>

    <div className="order-1 lg:order-2 lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col lg:h-full">
      <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="h-8 w-28 rounded-lg bg-zinc-200/80 dark:bg-zinc-800" />
          <div className="h-8 w-24 rounded-lg bg-zinc-200/80 dark:bg-zinc-800" />
        </div>
        <div className="h-8 w-36 rounded-lg bg-zinc-200/80 dark:bg-zinc-800" />
      </div>
      <div className="min-h-[300px] sm:min-h-[380px] flex-1 bg-zinc-100 dark:bg-zinc-950/60" />
    </div>
  </div>
);

export const NotificationsTabSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải trung tâm thông báo"
    className="max-w-3xl mx-auto space-y-4 animate-pulse"
  >
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3">
      <div className="space-y-1.5">
        <div className="h-4 w-52 rounded bg-zinc-200/80 dark:bg-zinc-800" />
        <div className="h-3 w-72 rounded bg-zinc-100 dark:bg-zinc-800/70" />
      </div>
      <div className="h-10 w-32 rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
    </div>

    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3">
      <div className="h-4 w-36 rounded bg-zinc-200/80 dark:bg-zinc-800" />
      <div className="grid grid-cols-3 gap-2">
        <div className="h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
      </div>
    </div>

    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-48 rounded bg-zinc-200/80 dark:bg-zinc-800" />
            <div className="h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-800/70" />
          </div>
          <div className="h-3 w-5/6 rounded bg-zinc-100 dark:bg-zinc-800/70" />
        </div>
      ))}
    </div>
  </div>
);

export const AdminTabSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải quản trị nhân sự"
    className="space-y-4 animate-pulse"
  >
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-2"
        >
          <div className="h-3 w-24 rounded bg-zinc-100 dark:bg-zinc-800/70" />
          <div className="h-6 w-12 rounded bg-zinc-200/80 dark:bg-zinc-800" />
        </div>
      ))}
    </div>

    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="h-9 w-60 rounded-lg bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-9 w-36 rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-44 rounded bg-zinc-200/80 dark:bg-zinc-800" />
              <div className="h-3 w-64 rounded bg-zinc-100 dark:bg-zinc-800/70" />
            </div>
            <div className="h-8 w-24 rounded-lg bg-zinc-100 dark:bg-zinc-800/70" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const DrawerSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải bảng thông tin"
    className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex justify-end"
  >
    <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 h-full shadow-2xl border-l border-zinc-200 dark:border-zinc-800 flex flex-col animate-pulse">
      <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
        <div className="space-y-1.5">
          <div className="h-5 w-48 rounded bg-zinc-800" />
          <div className="h-3 w-64 rounded bg-zinc-800/70" />
        </div>
        <div className="w-9 h-9 rounded-lg bg-zinc-800" />
      </div>
      <div className="p-5 space-y-4 flex-1">
        <div className="h-10 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-10 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-44 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="h-32 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
      </div>
    </div>
  </div>
);

export const TakeawayTabSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Đang tải phân hệ Quầy Takeaway"
    className="space-y-4 animate-pulse"
  >
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-2"
        >
          <div className="h-3 w-24 rounded bg-zinc-100 dark:bg-zinc-800/70" />
          <div className="h-6 w-14 rounded bg-zinc-200/80 dark:bg-zinc-800" />
        </div>
      ))}
    </div>
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <div className="h-4 w-52 rounded bg-zinc-200/80 dark:bg-zinc-800" />
        <div className="h-9 w-32 rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="p-4 flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-56 rounded bg-zinc-200/80 dark:bg-zinc-800" />
              <div className="h-3 w-72 rounded bg-zinc-100 dark:bg-zinc-800/70" />
            </div>
            <div className="h-10 w-32 rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const ConfigTabSkeleton: React.FC = () => <AdminTabSkeleton />;


