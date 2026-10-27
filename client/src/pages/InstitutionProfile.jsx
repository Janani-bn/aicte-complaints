import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getInstitutionProfile } from '../api';
import StatusBadge from '../components/StatusBadge';
import { PageHeader, Card, CardBody, StatCard, Badge, EmptyState } from '../components/ui';
import { SkeletonStatCards, SkeletonCard } from '../components/ui/LoadingSkeleton';
import {
  FileText, Clock, Loader, ArrowRightLeft, AlertTriangle,
  CheckCircle, ShieldAlert, Building2, MapPin,
} from 'lucide-react';

export default function InstitutionProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    getInstitutionProfile(id).then((r) => setData(r.data)).finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
        <SkeletonCard />
        <SkeletonStatCards count={4} />
        <SkeletonCard />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto text-center py-16">
        <p className="text-slate-500 font-medium">Institution not found.</p>
      </div>
    );
  }

  const { institution: inst, stats, complaints, active_overlaps } = data;

  const filtered = filter === 'sla_breached'
    ? complaints.filter((c) => c.sla_breached)
    : filter
    ? complaints.filter((c) => c.status === filter)
    : complaints;

  const statCards = [
    { label: 'Total', value: stats.total, icon: FileText, color: 'brand', key: '' },
    { label: 'Pending', value: stats.pending, icon: Clock, color: 'amber', key: 'pending' },
    { label: 'Under Process', value: stats.under_process, icon: Loader, color: 'blue', key: 'under_process' },
    { label: 'Transferred', value: stats.transferred, icon: ArrowRightLeft, color: 'purple', key: 'transferred' },
    { label: 'Escalated', value: stats.escalated, icon: AlertTriangle, color: 'red', key: 'escalated' },
    { label: 'Disposed', value: stats.disposed, icon: CheckCircle, color: 'green', key: 'disposed' },
    { label: 'SLA Breached', value: stats.sla_breached, icon: ShieldAlert, color: 'red', key: 'sla_breached' },
  ];

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <PageHeader
        title={inst.name}
        breadcrumbs={[
          { label: 'Institutions', to: '/admin/institutions' },
          { label: inst.name },
        ]}
        actions={
          active_overlaps > 0 ? (
            <Link to="/overlaps">
              <Badge color="orange">
                {active_overlaps} Active Overlap{active_overlaps > 1 ? 's' : ''}
              </Badge>
            </Link>
          ) : null
        }
      />

      <Card className="mb-5">
        <CardBody>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5 text-sm">
            {[
              ['AICTE Permanent ID', inst.aicte_id, Building2],
              ['Region', inst.region || 'N/A', MapPin],
              ['State', inst.state || 'N/A', MapPin],
              ['Type', inst.type || 'N/A', Building2],
            ].map(([label, val, Icon]) => (
              <div key={label} className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                  <Icon size={14} className="text-slate-500" />
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium">{label}</p>
                  <p className="font-medium text-slate-800 mt-0.5">{val}</p>
                </div>
              </div>
            ))}
          </div>
          {inst.address && (
            <div className="mt-4 pt-4 border-t border-slate-100 text-sm">
              <p className="text-xs text-slate-400 font-medium mb-1">Address</p>
              <p className="text-slate-700">{inst.address}</p>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-5">
        {statCards.map((s) => (
          <StatCard
            key={s.label}
            icon={s.icon}
            label={s.label}
            value={s.value || 0}
            color={s.color}
            active={filter === s.key}
            onClick={() => setFilter(filter === s.key ? '' : s.key)}
          />
        ))}
      </div>

      <Card>
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-800">
            Complaint History
            {filter && (
              <span className="ml-2 text-brand-600 text-xs font-normal">
                — filtered by {filter.replace('_', ' ')}
              </span>
            )}
          </p>
          {filter && (
            <button
              onClick={() => setFilter('')}
              className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
            >
              Clear filter
            </button>
          )}
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No cases found" icon={FileText} />
        ) : (
          <div className="divide-y divide-slate-50">
            {filtered.map((c) => (
              <Link
                to={`/complaints/${c.id}`}
                key={c.id}
                className={`block px-5 py-3.5 hover:bg-slate-50 transition-colors ${
                  c.sla_breached ? 'border-l-4 border-l-red-400' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-800">{c.case_id}</span>
                      <span className="text-xs text-slate-400">{c.category}</span>
                      {c.sla_breached && <Badge color="red">SLA Breached</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.assigned_bureau}
                      {c.officer_name && <> · {c.officer_name}</>}
                      {' · '}
                      {new Date(c.date_of_receipt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <StatusBadge status={c.status} />
                    {c.expected_disposal_date && (
                      <p className={`text-xs ${c.sla_breached ? 'text-red-500 font-medium' : 'text-slate-400'}`}>
                        Due: {new Date(c.expected_disposal_date).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
