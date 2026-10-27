export function SkeletonLine({ className = '' }) {
  return <div className={`h-4 bg-slate-200 rounded animate-pulse ${className}`} />;
}

export function SkeletonCard() {
  return (
    <div className="bg-white rounded-card border border-slate-200/80 shadow-card p-5 space-y-3">
      <SkeletonLine className="w-1/3 h-5" />
      <SkeletonLine className="w-full" />
      <SkeletonLine className="w-2/3" />
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 4 }) {
  return (
    <div className="bg-white rounded-card border border-slate-200/80 shadow-card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-3 flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <SkeletonLine key={i} className="flex-1 h-3" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-5 py-3 flex gap-4 border-b border-slate-50 last:border-0">
          {Array.from({ length: cols }).map((_, c) => (
            <SkeletonLine key={c} className="flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonStatCards({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-card border border-slate-200/80 shadow-card p-5 space-y-2">
          <SkeletonLine className="w-16 h-3" />
          <SkeletonLine className="w-20 h-7" />
        </div>
      ))}
    </div>
  );
}
