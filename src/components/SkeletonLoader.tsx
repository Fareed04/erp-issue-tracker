import React from 'react';

export const SkeletonLoader: React.FC<{ view: string }> = ({ view }) => {
  if (view === 'dashboard') {
    return (
      <div className="p-4 lg:p-8 space-y-6">
        <div className="space-y-2">
          <div className="h-7 w-52 bg-slate-200/80 dark:bg-slate-800 rounded-lg animate-pulse" />
          <div className="h-4 w-72 bg-slate-200/60 dark:bg-slate-800/70 rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 h-[116px] animate-pulse flex flex-col justify-between"
            >
              <div className="h-3.5 w-24 bg-slate-200/80 dark:bg-slate-800 rounded" />
              <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3 w-32 bg-slate-200/60 dark:bg-slate-800/70 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 h-80 animate-pulse" />
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (view === 'board') {
    return (
      <div className="p-4 lg:p-8 h-full flex flex-col gap-6">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-7 w-40 bg-slate-200/80 dark:bg-slate-800 rounded-lg animate-pulse" />
            <div className="h-4 w-64 bg-slate-200/60 dark:bg-slate-800/70 rounded animate-pulse" />
          </div>
          <div className="h-9 w-36 bg-slate-200/80 dark:bg-slate-800 rounded-lg animate-pulse" />
        </div>
        <div className="flex gap-4 lg:gap-5 overflow-x-auto flex-1 pb-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="w-[290px] lg:w-80 bg-slate-100/80 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col gap-3 shrink-0 animate-pulse"
            >
              <div className="h-5 w-28 bg-slate-200 dark:bg-slate-800 rounded mb-1" />
              {[1, 2, 3].map((j) => (
                <div
                  key={j}
                  className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 h-[136px] flex flex-col justify-between"
                >
                  <div className="h-3 w-28 bg-slate-200/70 dark:bg-slate-800 rounded" />
                  <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="h-5 w-24 bg-slate-200/70 dark:bg-slate-800 rounded" />
                    <div className="h-4 w-12 bg-slate-200/70 dark:bg-slate-800 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (view === 'list') {
    return (
      <div className="px-4 lg:px-8 pb-8">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
            <div className="col-span-4 h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            <div className="col-span-2 h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            <div className="col-span-2 h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            <div className="col-span-2 h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            <div className="col-span-2 h-3.5 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          </div>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 items-center animate-pulse"
            >
              <div className="col-span-4 h-4 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="col-span-2 h-4 w-20 bg-slate-200/80 dark:bg-slate-800 rounded" />
              <div className="col-span-2 h-4 w-20 bg-slate-200/80 dark:bg-slate-800 rounded" />
              <div className="col-span-2 h-4 w-24 bg-slate-200/80 dark:bg-slate-800 rounded" />
              <div className="col-span-2 h-4 w-16 bg-slate-200/80 dark:bg-slate-800 rounded ml-auto" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 space-y-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 h-24 animate-pulse"
        />
      ))}
    </div>
  );
};
