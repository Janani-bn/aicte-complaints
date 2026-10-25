import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getInstitutionProfile } from '../api';
import StatusBadge from '../components/StatusBadge';

export default function InstitutionProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    getInstitutionProfile(id).then(r => setData(r.data)).finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="flex justify-center items-center h-96 text-gray-400">Loading...</div>;
  if (!data) return <div className="text-center py-12 text-gray-500">Institution not found.</div>;

  const { institution: inst, stats, complaints, active_overlaps } = data;

  const filtered = filter === 'sla_breached'
    ? complaints.filter(c => c.sla_breached)
    : filter
    ? complaints.filter(c => c.status === filter)
    : complaints;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto p-6">
        <div className="flex items-center gap-3 mb-5">
          <Link to="/complaints" className="text-indigo-600 hover:underline text-sm">← Cases</Link>
          <h1 className="text-xl font-bold text-gray-900">{inst.name}</h1>
        </div>

        {/* Institution Details Card */}
        <div className="bg-white rounded-xl border shadow-sm p-6 mb-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-gray-400 mb-1">Institution Profile</p>
              <h2 className="text-lg font-bold text-gray-800">{inst.name}</h2>
            </div>
            {active_overlaps > 0 && (
              <Link to="/overlaps"
                className="text-xs bg-orange-100 text-orange-700 font-semibold px-3 py-1.5 rounded-full hover:bg-orange-200 transition">
                ⚠ {active_overlaps} Active Overlap{active_overlaps > 1 ? 's' : ''}
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 text-sm">
            {[
              ['AICTE Permanent ID', inst.aicte_id],
              ['Region', inst.region || 'N/A'],
              ['State', inst.state || 'N/A'],
              ['Type', inst.type || 'N/A'],
              ['Address', inst.address || 'N/A'],
            ].map(([label, val]) => (
              <div key={label}>
                <p className="text-xs text-gray-400">{label}</p>
                <p className="font-medium text-gray-800">{val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-3 md:grid-cols-7 gap-3 mb-5">
          {[
            { label: 'Total', value: stats.total, color: 'text-gray-800' },
            { label: 'Pending', value: stats.pending, color: 'text-yellow-600' },
            { label: 'Under Process', value: stats.under_process, color: 'text-blue-600' },
            { label: 'Transferred', value: stats.transferred, color: 'text-purple-600' },
            { label: 'Escalated', value: stats.escalated, color: 'text-red-600' },
            { label: 'Disposed', value: stats.disposed, color: 'text-green-600' },
            { label: 'SLA Breached', value: stats.sla_breached, color: 'text-red-700 font-bold' },
          ].map(s => (
            <div key={s.label} className={`bg-white rounded-xl border shadow-sm p-3 text-center cursor-pointer hover:bg-indigo-50 transition
              ${filter === s.label.toLowerCase().replace(' ', '_') ? 'ring-2 ring-indigo-400' : ''}`}
              onClick={() => {
                const key = s.label === 'Total' ? '' : s.label.toLowerCase().replace(/ /g, '_');
                setFilter(key === filter ? '' : key);
              }}>
              <p className="text-xs text-gray-400 mb-1">{s.label}</p>
              <p className={`text-xl font-bold ${s.color}`}>{s.value || 0}</p>
            </div>
          ))}
        </div>

        {/* Complaint History */}
        <div className="bg-white rounded-xl border shadow-sm">
          <div className="p-4 border-b flex items-center justify-between">
            <p className="font-semibold text-gray-700 text-sm">
              Consolidated Complaint History
              {filter && <span className="ml-2 text-indigo-600 text-xs">— filtered by {filter}</span>}
            </p>
            {filter && (
              <button onClick={() => setFilter('')}
                className="text-xs text-gray-400 hover:text-gray-600 transition">Clear filter</button>
            )}
          </div>
          {filtered.length === 0 ? (
            <div className="text-center text-gray-400 py-12">No cases found.</div>
          ) : (
            <div className="divide-y">
              {filtered.map(c => (
                <Link to={`/complaints/${c.id}`} key={c.id}
                  className={`block p-4 hover:bg-gray-50 transition
                    ${c.sla_breached ? 'border-l-4 border-l-red-400' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-800 text-sm">{c.case_id}</span>
                        <span className="text-xs text-gray-400">{c.category}</span>
                        {c.sla_breached && (
                          <span className="text-xs bg-red-100 text-red-600 font-semibold px-2 py-0.5 rounded-full">SLA Breached</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Bureau: <strong>{c.assigned_bureau}</strong>
                        {c.officer_name && <> &nbsp;|&nbsp; Officer: {c.officer_name}</>}
                        &nbsp;|&nbsp; Received: {new Date(c.date_of_receipt).toLocaleDateString()}
                      </p>
                      {c.last_action && <p className="text-xs text-gray-400 mt-0.5">Last: {c.last_action}</p>}
                      {c.next_action && <p className="text-xs text-indigo-500 mt-0.5">Next: {c.next_action}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={c.status} />
                      {c.expected_disposal_date && (
                        <p className={`text-xs mt-1 ${c.sla_breached ? 'text-red-500' : 'text-gray-400'}`}>
                          Due: {new Date(c.expected_disposal_date).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
