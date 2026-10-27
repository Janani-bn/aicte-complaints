export default function StatCard({ icon: Icon, label, value, color = 'brand', onClick, active }) {
  const colorMap = {
    brand: { icon: 'bg-brand-100 text-brand-600', card: 'from-brand-50/80 to-white', border: 'border-brand-100' },
    amber: { icon: 'bg-amber-100 text-amber-600', card: 'from-amber-50/80 to-white', border: 'border-amber-100' },
    blue: { icon: 'bg-blue-100 text-blue-600', card: 'from-blue-50/80 to-white', border: 'border-blue-100' },
    red: { icon: 'bg-red-100 text-red-600', card: 'from-red-50/80 to-white', border: 'border-red-100' },
    green: { icon: 'bg-emerald-100 text-emerald-600', card: 'from-emerald-50/80 to-white', border: 'border-emerald-100' },
    purple: { icon: 'bg-purple-100 text-purple-600', card: 'from-purple-50/80 to-white', border: 'border-purple-100' },
    orange: { icon: 'bg-orange-100 text-orange-600', card: 'from-orange-50/80 to-white', border: 'border-orange-100' },
  };

  const c = colorMap[color] || colorMap.brand;

  return (
    <div
      onClick={onClick}
      className={`bg-gradient-to-br ${c.card} rounded-card border shadow-card p-5 transition-all duration-150 ${
        onClick ? 'cursor-pointer hover:shadow-card-hover hover:-translate-y-0.5' : ''
      } ${active ? 'ring-2 ring-brand-500 border-brand-200' : c.border}`}
    >
      <div className="flex items-center gap-3">
        {Icon && (
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${c.icon}`}>
            <Icon size={20} />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-0.5">{value}</p>
        </div>
      </div>
    </div>
  );
}
