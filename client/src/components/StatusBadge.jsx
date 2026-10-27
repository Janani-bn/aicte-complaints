import { STATUS_COLORS, STATUS_LABELS } from '../constants';

export default function StatusBadge({ status }) {
  const c = STATUS_COLORS[status] || { bg: 'bg-slate-100', text: 'text-slate-700', dot: 'bg-slate-400' };
  const label = STATUS_LABELS[status] || status;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${c.bg} ${c.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {label}
    </span>
  );
}
