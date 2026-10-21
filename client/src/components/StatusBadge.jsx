const config = {
  pending:      { color: 'bg-yellow-100 text-yellow-800', label: 'Pending' },
  under_process:{ color: 'bg-blue-100 text-blue-800',   label: 'Under Process' },
  transferred:  { color: 'bg-purple-100 text-purple-800', label: 'Transferred' },
  escalated:    { color: 'bg-red-100 text-red-800',     label: 'Escalated' },
  disposed:     { color: 'bg-green-100 text-green-800', label: 'Disposed' },
};

export default function StatusBadge({ status }) {
  const c = config[status] || { color: 'bg-gray-100 text-gray-700', label: status };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${c.color}`}>{c.label}</span>;
}
