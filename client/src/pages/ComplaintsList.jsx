import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getComplaints } from '../api';
import StatusBadge from '../components/StatusBadge';

const BUREAUS = ['RB', 'PGRC', 'Approval Bureau', 'Finance Bureau', 'Academic Bureau', 'Regional Office'];
const CATEGORIES = ['Fee Refund', 'Faculty Issues', 'Infrastructure', 'Accreditation', 'Admission', 'Examination', 'Placement', 'Other'];
const REGIONS = ['North', 'South', 'East', 'West', 'Central', 'North-East'];
const STATUSES = ['pending', 'under_process', 'transferred', 'escalated', 'disposed'];

export default function ComplaintsList() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '', bureau: '', region: '', category: '', date_from: '', date_to: '' });

  const load = () => {
    setLoading(true);
    getComplaints(filters).then(r => setComplaints(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const f = (key, val) => setFilters(prev => ({ ...prev, [key]: val }));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-violet-50/30">
      <div className="max-w-7xl mx-auto p-6">
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-xl font-bold text-gray-900">All Cases</h1>
          <Link to="/complaints/new"
            className="bg-gradient-to-r from-indigo-600 to-violet-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:from-indigo-700 hover:to-violet-700 transition shadow-sm">
            + Register Case
          </Link>
        </div>

        <div className="bg-white rounded-xl border shadow-sm p-4 mb-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
            <input
              placeholder="Search institution, AICTE ID, case ID..."
              value={filters.search} onChange={e => f('search', e.target.value)}
              className="col-span-2 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <select value={filters.status} onChange={e => f('status', e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
              <option value="">All Statuses</option>
              {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
            <select value={filters.bureau} onChange={e => f('bureau', e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
              <option value="">All Bureaus</option>
              {BUREAUS.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
            <select value={filters.region} onChange={e => f('region', e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
              <option value="">All Regions</option>
              {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <select value={filters.category} onChange={e => f('category', e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
              <option value="">All Categories</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="flex gap-2">
              <input type="date" value={filters.date_from} onChange={e => f('date_from', e.target.value)}
                className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              <input type="date" value={filters.date_to} onChange={e => f('date_to', e.target.value)}
                className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </div>
            <div className="flex gap-2">
              <button onClick={load}
                className="flex-1 bg-indigo-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition">
                Search
              </button>
              <button onClick={() => {
                const cleared = { search: '', status: '', bureau: '', region: '', category: '', date_from: '', date_to: '' };
                setFilters(cleared);
                setLoading(true);
                getComplaints(cleared).then(r => setComplaints(r.data)).finally(() => setLoading(false));
              }}
                className="flex-1 border border-gray-300 text-gray-600 py-2 rounded-lg text-sm hover:bg-gray-50 transition">
                Clear
              </button>
            </div>
          </div>
        </div>

        <p className="text-sm text-gray-500 mb-3">{complaints.length} case{complaints.length !== 1 ? 's' : ''} found</p>

        {loading ? (
          <div className="text-center text-gray-400 py-16">Loading cases...</div>
        ) : complaints.length === 0 ? (
          <div className="text-center text-gray-400 py-16">No cases match your filters.</div>
        ) : (
          <div className="space-y-2">
            {complaints.map(c => (
              <Link to={`/complaints/${c.id}`} key={c.id}
                className={`block bg-white rounded-xl border shadow-sm p-4 hover:shadow-md transition
                  ${c.sla_breached ? 'border-l-4 border-l-red-400' : ''}
                  ${c.has_overlap ? 'border-l-4 border-l-orange-400' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-800">{c.institution_name}</span>
                      <span className="text-xs text-gray-400">{c.aicte_id}</span>
                      {c.sla_breached && <span className="text-xs text-red-600 font-semibold bg-red-50 px-2 py-0.5 rounded-full">SLA Breached</span>}
                      {c.has_overlap && <span className="text-xs text-orange-600 font-semibold bg-orange-50 px-2 py-0.5 rounded-full">⚠ Overlap</span>}
                    </div>
                    <p className="text-sm text-gray-500 mt-0.5">
                      {c.case_id} &nbsp;|&nbsp; {c.category} &nbsp;|&nbsp; Bureau: <strong>{c.assigned_bureau}</strong>
                      {c.officer_name && <> &nbsp;|&nbsp; Officer: {c.officer_name}</>}
                    </p>
                    {c.last_action && <p className="text-xs text-gray-400 mt-1">Last: {c.last_action}</p>}
                    {c.next_action && <p className="text-xs text-indigo-600 mt-0.5">Next: {c.next_action}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={c.status} />
                    <p className="text-xs text-gray-400 mt-1">{new Date(c.date_of_receipt).toLocaleDateString()}</p>
                    {c.expected_disposal_date && (
                      <p className={`text-xs mt-0.5 ${c.sla_breached ? 'text-red-500' : 'text-gray-400'}`}>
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
  );
}
