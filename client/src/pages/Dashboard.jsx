import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDashboard } from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { PageHeader, StatCard, Card, CardBody } from '../components/ui';
import { SkeletonStatCards, SkeletonCard } from '../components/ui/LoadingSkeleton';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import {
  FileText, Clock, Loader, ArrowRightLeft, AlertTriangle,
  CheckCircle, ShieldAlert, AlertOctagon, FilePlus,
} from 'lucide-react';
import { Button } from '../components/ui';

const COLORS = ['#4f46e5', '#f59e0b', '#3b82f6', '#ef4444', '#10b981', '#8b5cf6'];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboard().then((r) => setData(r.data)).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
        <SkeletonStatCards count={4} />
        <SkeletonStatCards count={3} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { stats, byBureau, byRegion, overlapCount, recentActivity, slaBreaching, pendingReminders } = data;

  const statCards = [
    { label: 'Total Cases', value: stats.total || 0, icon: FileText, color: 'brand' },
    { label: 'Pending', value: stats.pending || 0, icon: Clock, color: 'amber' },
    { label: 'Under Process', value: stats.under_process || 0, icon: Loader, color: 'blue' },
    { label: 'Transferred', value: stats.transferred || 0, icon: ArrowRightLeft, color: 'purple' },
  ];

  const statCards2 = [
    { label: 'Escalated', value: stats.escalated || 0, icon: AlertTriangle, color: 'red' },
    { label: 'Disposed', value: stats.disposed || 0, icon: CheckCircle, color: 'green' },
    { label: 'SLA Breached', value: stats.sla_breached || 0, icon: ShieldAlert, color: 'red' },
  ];

  const statusPieData = [
    { name: 'Pending', value: parseInt(stats.pending) || 0 },
    { name: 'Under Process', value: parseInt(stats.under_process) || 0 },
    { name: 'Transferred', value: parseInt(stats.transferred) || 0 },
    { name: 'Escalated', value: parseInt(stats.escalated) || 0 },
    { name: 'Disposed', value: parseInt(stats.disposed) || 0 },
  ].filter((d) => d.value > 0);

  return (
    <div className="max-w-6xl mx-auto animate-fade-in">
      <PageHeader
        title={`Welcome back, ${user?.name?.split(' ')[0] || 'Officer'}`}
        subtitle="Institution Complaint & Case Monitoring"
        actions={
          <Button onClick={() => navigate('/complaints/new')}>
            <FilePlus size={16} />
            Register Case
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {statCards.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {statCards2.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      {overlapCount > 0 && (
        <Link
          to="/overlaps"
          className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-card p-4 mb-6 hover:bg-red-100/80 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center">
            <AlertOctagon size={20} className="text-red-600" />
          </div>
          <div>
            <p className="font-semibold text-red-700">
              {overlapCount} Active Overlap Alert{overlapCount > 1 ? 's' : ''} — Coordination Required
            </p>
            <p className="text-sm text-red-500">
              AI-assisted detection: exact matches + fuzzy institution name similarity. Click to review.
            </p>
          </div>
        </Link>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <Card className="overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-brand-500 to-brand-400" />
          <CardBody>
            <p className="text-sm font-semibold text-slate-800 mb-4">Bureau / Cell Workload</p>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={byBureau} margin={{ left: -20, right: 8 }}>
                <XAxis dataKey="assigned_bureau" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }}
                />
                <Bar dataKey="active" name="Active" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="total" name="Total" fill="#c7d2fe" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-violet-500 to-purple-400" />
          <CardBody>
            <p className="text-sm font-semibold text-slate-800 mb-4">Status Distribution</p>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={statusPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  innerRadius={50}
                  label={({ name, percent }) =>
                    `${name} ${(percent * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {statusPieData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <Card className="overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
          <CardBody>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-semibold text-slate-800">Recent Activity</p>
              <Link
                to="/complaints"
                className="text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                View all
              </Link>
            </div>
            <div className="space-y-1">
              {recentActivity.map((r, i) => (
                <Link
                  to={`/complaints/${r.id}`}
                  key={i}
                  className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{r.institution_name}</p>
                    <p className="text-xs text-slate-400">
                      {r.case_id} · {r.assigned_bureau}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>

        {slaBreaching?.length > 0 && (
          <Card className="border-red-200">
            <CardBody>
              <div className="flex items-center gap-2 mb-4">
                <ShieldAlert size={16} className="text-red-600" />
                <p className="text-sm font-semibold text-red-700">SLA Breached Cases</p>
              </div>
              <div className="space-y-1">
                {slaBreaching.map((s, i) => (
                  <Link
                    to={`/complaints/${s.id}`}
                    key={i}
                    className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg hover:bg-red-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {s.institution_name}
                      </p>
                      <p className="text-xs text-slate-400">{s.case_id}</p>
                    </div>
                    <span className="text-xs font-semibold text-red-600 whitespace-nowrap">
                      {s.days_overdue}d overdue
                    </span>
                  </Link>
                ))}
              </div>
            </CardBody>
          </Card>
        )}
      </div>

      {pendingReminders?.length > 0 && (
        <Card className="border-amber-200 mb-6">
          <CardBody>
            <div className="flex items-center gap-2 mb-4">
              <Clock size={16} className="text-amber-600" />
              <p className="text-sm font-semibold text-amber-700">
                Pending Case Reminders ({'>'}15 days without action)
              </p>
            </div>
            <div className="space-y-1">
              {pendingReminders.map((r, i) => (
                <Link
                  to={`/complaints/${r.id}`}
                  key={i}
                  className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg hover:bg-amber-50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {r.institution_name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {r.case_id} · {r.assigned_bureau}
                      </p>
                    </div>
                    {r.priority === 'urgent' && (
                      <span className="text-[10px] bg-red-100 text-red-600 font-bold px-1.5 py-0.5 rounded-full uppercase">
                        Urgent
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
                      {r.days_pending}d
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
