import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api';
import StatusBadge from '../components/StatusBadge';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

const COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboard().then(r => setData(r.data)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center items-center h-96 text-gray-400">Loading dashboard...</div>;
  if (!data) return null;

  const { stats, byBureau, byRegion, overlapCount, recentActivity, slaBreaching, pendingReminders } = data;

  const statusPieData = [
    { name: 'Pending', value: parseInt(stats.pending) },
    { name: 'Under Process', value: parseInt(stats.under_process) },
    { name: 'Transferred', value: parseInt(stats.transferred) },
    { name: 'Escalated', value: parseInt(stats.escalated) },
    { name: 'Disposed', value: parseInt(stats.disposed) },
  ].filter(d => d.value > 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-violet-50/30">
      <div className="max-w-7xl mx-auto p-6 min-h-screen">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-500 text-sm">Institution Complaint & Case Monitoring</p>
          </div>
          <Link to="/complaints/new"
            className="bg-gradient-to-r from-indigo-600 to-violet-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:from-indigo-700 hover:to-violet-700 transition shadow-sm">
            + Register Case
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          {[
            { label: 'Total', value: stats.total, color: 'text-indigo-700 font-bold', bg: 'bg-gradient-to-br from-indigo-50 to-white border-indigo-100' },
            { label: 'Pending', value: stats.pending, color: 'text-amber-600 font-bold', bg: 'bg-gradient-to-br from-amber-50 to-white border-amber-100' },
            { label: 'Under Process', value: stats.under_process, color: 'text-blue-600 font-bold', bg: 'bg-gradient-to-br from-blue-50 to-white border-blue-100' },
            { label: 'Transferred', value: stats.transferred, color: 'text-violet-600 font-bold', bg: 'bg-gradient-to-br from-violet-50 to-white border-violet-100' },
            { label: 'Escalated', value: stats.escalated, color: 'text-rose-600 font-bold', bg: 'bg-gradient-to-br from-rose-50 to-white border-rose-100' },
            { label: 'Disposed', value: stats.disposed, color: 'text-emerald-600 font-bold', bg: 'bg-gradient-to-br from-emerald-50 to-white border-emerald-100' },
            { label: 'SLA Breached', value: stats.sla_breached, color: 'text-red-700 font-bold', bg: parseInt(stats.sla_breached) > 0 ? 'bg-red-50 border-red-300' : 'bg-gradient-to-br from-gray-50 to-white border-gray-100' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-xl border shadow-sm p-4 text-center`}>
              <p className="text-xs text-gray-400 mb-1">{s.label}</p>
              <p className={`text-2xl font-bold ${s.color}`}>{s.value || 0}</p>
            </div>
          ))}
        </div>

        {overlapCount > 0 && (
          <Link to="/overlaps" className="block bg-red-50 border border-red-300 rounded-xl p-4 mb-6 hover:bg-red-100 transition">
            <div className="flex items-center gap-3">
              <span className="text-red-500 text-xl">⚠️</span>
              <div>
                <p className="font-semibold text-red-700">{overlapCount} Active Overlap Alert{overlapCount > 1 ? 's' : ''} — Coordination Required</p>
                <p className="text-sm text-red-500">AI-assisted detection: exact matches + fuzzy institution name similarity. Click to review.</p>
              </div>
            </div>
          </Link>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
          <div className="bg-white rounded-xl border shadow-sm p-5">
            <p className="text-sm font-semibold text-gray-700 mb-4">Bureau / Cell Workload</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={byBureau} margin={{ left: -20 }}>
                <XAxis dataKey="assigned_bureau" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="active" name="Active" fill="#4f46e5" radius={[4,4,0,0]} />
                <Bar dataKey="total" name="Total" fill="#c7d2fe" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl border shadow-sm p-5">
            <p className="text-sm font-semibold text-gray-700 mb-4">Status Distribution</p>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={statusPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label>
                  {statusPieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border shadow-sm p-5">
            <p className="text-sm font-semibold text-gray-700 mb-3">Recent Activity</p>
            <div className="space-y-2">
              {recentActivity.map((r, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b last:border-0 text-sm">
                  <div>
                    <span className="font-medium text-gray-800">{r.institution_name}</span>
                    <span className="text-gray-400 text-xs ml-2">{r.case_id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">{r.assigned_bureau}</span>
                    <StatusBadge status={r.status} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {slaBreaching.length > 0 && (
            <div className="bg-white rounded-xl border border-red-200 shadow-sm p-5">
              <p className="text-sm font-semibold text-red-700 mb-3">⏰ SLA Breached Cases</p>
              <div className="space-y-2">
                {slaBreaching.map((s, i) => (
                  <Link to={`/complaints/${s.id}`} key={i}
                    className="flex items-center justify-between py-2 border-b last:border-0 text-sm hover:bg-red-50 transition">
                    <div>
                      <span className="font-medium text-gray-800">{s.institution_name}</span>
                      <span className="text-gray-400 text-xs ml-2">{s.case_id}</span>
                    </div>
                    <span className="text-xs font-semibold text-red-600">{s.days_overdue} days overdue</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {pendingReminders?.length > 0 && (
          <div className="bg-white rounded-xl border border-yellow-200 shadow-sm p-5 mt-5">
            <p className="text-sm font-semibold text-yellow-700 mb-3">🔔 Pending Case Reminders (≥15 days without action)</p>
            <div className="space-y-2">
              {pendingReminders.map((r, i) => (
                <Link to={`/complaints/${r.id}`} key={i}
                  className="flex items-center justify-between py-2 border-b last:border-0 text-sm hover:bg-yellow-50 transition">
                  <div>
                    <span className="font-medium text-gray-800">{r.institution_name}</span>
                    <span className="text-gray-400 text-xs ml-2">{r.case_id}</span>
                    <span className="text-xs text-gray-400 ml-2">— {r.assigned_bureau}</span>
                    {r.priority === 'urgent' && (
                      <span className="ml-2 text-xs bg-red-100 text-red-600 font-semibold px-1.5 py-0.5 rounded">URGENT</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="text-xs font-semibold text-yellow-700">{r.days_pending} days pending</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
