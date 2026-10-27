import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOverlapAlerts, resolveOverlap } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, CardBody, Button, Badge, ConfirmDialog, EmptyState } from '../components/ui';
import { SkeletonCard } from '../components/ui/LoadingSkeleton';
import StatusBadge from '../components/StatusBadge';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';

export default function OverlapAlerts() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [resolveDialog, setResolveDialog] = useState({ open: false, id: null });

  const load = () => {
    setLoading(true);
    getOverlapAlerts().then((r) => setAlerts(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleResolve = async (note) => {
    try {
      await resolveOverlap(resolveDialog.id, { resolution_note: note || '' });
      setResolveDialog({ open: false, id: null });
      toast.success('Overlap resolved');
      load();
    } catch {
      toast.error('Failed to resolve overlap');
    }
  };

  const isReadOnly = user?.role === 'senior_management';
  const activeCount = alerts.filter((a) => !a.is_resolved).length;
  const resolvedCount = alerts.filter((a) => a.is_resolved).length;

  let filtered = filter === 'active' ? alerts.filter((a) => !a.is_resolved) : filter === 'resolved' ? alerts.filter((a) => a.is_resolved) : alerts;
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter((a) =>
      a.institution_name?.toLowerCase().includes(q) ||
      a.case1_id?.toLowerCase().includes(q) ||
      a.case2_id?.toLowerCase().includes(q)
    );
  }

  const filters = [
    { key: 'active', label: 'Active', count: activeCount },
    { key: 'resolved', label: 'Resolved', count: resolvedCount },
    { key: 'all', label: 'All', count: alerts.length },
  ];

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <PageHeader
        title="Overlap Alerts"
        subtitle="Cases where multiple Bureaus/Cells are handling complaints for the same institution"
      />

      <div className="flex items-center gap-3 mb-5 flex-wrap">
        <div className="flex gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                filter === f.key
                  ? 'bg-brand-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f.label}
              <span className={`text-xs ${filter === f.key ? 'text-brand-200' : 'text-slate-400'}`}>
                {f.count}
              </span>
            </button>
          ))}
        </div>
        <div className="relative flex-1 max-w-xs ml-auto">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by institution or case..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-btn bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={`No ${filter} overlap alerts`}
          message={filter === 'active' ? 'All cases are properly coordinated' : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <Card
              key={a.id}
              className={`transition-all duration-150 hover:shadow-card-hover ${
                !a.is_resolved ? 'border-l-4 border-l-orange-400' : 'border-l-4 border-l-emerald-400'
              }`}
            >
              <CardBody>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      {!a.is_resolved ? (
                        <Badge color="orange">Active Overlap</Badge>
                      ) : (
                        <Badge color="green">Resolved</Badge>
                      )}
                      {a.match_type === 'fuzzy' ? (
                        <Badge color="purple">AI-Detected</Badge>
                      ) : a.match_type === 'same_bureau' ? (
                        <Badge color="amber">Possible Duplicate</Badge>
                      ) : (
                        <Badge color="blue">Cross-Bureau</Badge>
                      )}
                      <span className="text-sm font-bold text-slate-800">{a.institution_name}</span>
                      <span className="text-xs text-slate-400">{a.aicte_id}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                      <div className="bg-slate-50 rounded-lg p-3.5">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Case 1</p>
                        <Link
                          to={`/complaints/${a.complaint_id_1}`}
                          className="font-semibold text-brand-600 hover:text-brand-700 hover:underline text-sm"
                        >
                          {a.case1_id}
                        </Link>
                        <p className="text-sm text-slate-600 mt-0.5">{a.bureau1} — {a.cat1}</p>
                        <div className="mt-1.5">
                          <StatusBadge status={a.status1} />
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-3.5">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Case 2</p>
                        <Link
                          to={`/complaints/${a.complaint_id_2}`}
                          className="font-semibold text-brand-600 hover:text-brand-700 hover:underline text-sm"
                        >
                          {a.case2_id}
                        </Link>
                        <p className="text-sm text-slate-600 mt-0.5">{a.bureau2} — {a.cat2}</p>
                        <div className="mt-1.5">
                          <StatusBadge status={a.status2} />
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400">
                      Detected: {new Date(a.detected_at).toLocaleString()}
                    </p>
                    {a.is_resolved && (
                      <div className="mt-2 text-xs text-emerald-700 bg-emerald-50 rounded-md p-2">
                        Resolved by {a.resolved_by_name} on {new Date(a.resolved_at).toLocaleDateString()}
                        {a.resolution_note && <span className="ml-1 italic">— "{a.resolution_note}"</span>}
                      </div>
                    )}
                  </div>

                  {!a.is_resolved && !isReadOnly && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setResolveDialog({ open: true, id: a.id })}
                    >
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={resolveDialog.open}
        onClose={() => setResolveDialog({ open: false, id: null })}
        onConfirm={handleResolve}
        title="Resolve Overlap"
        message="Are you sure you want to mark this overlap as resolved?"
        confirmLabel="Resolve"
        withNote
        notePlaceholder="Resolution note..."
      />
    </div>
  );
}
