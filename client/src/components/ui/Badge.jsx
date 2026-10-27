const colorMap = {
  gray: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/60',
  blue: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/60',
  indigo: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200/60',
  purple: 'bg-purple-50 text-purple-700 ring-1 ring-purple-200/60',
  amber: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/60',
  red: 'bg-red-50 text-red-700 ring-1 ring-red-200/60',
  green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/60',
  orange: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200/60',
};

export default function Badge({ color = 'gray', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${colorMap[color] || colorMap.gray} ${className}`}
    >
      {children}
    </span>
  );
}
