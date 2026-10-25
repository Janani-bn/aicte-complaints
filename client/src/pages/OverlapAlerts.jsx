import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOverlapAlerts, resolveOverlap } from '../api';
import { useAuth } from '../context/AuthContext';

export default function OverlapAlerts() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('active');

  const load = () => {
    setLoading(true);
    getOverlapAlerts().then(r => setAlerts(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleResolve = async (id) => {
    const note = prompt('Enter resolution note:');
    if (note === null) return;
    await resolveOverlap(id, { resolution_note: note });
    load();
  };

  const isReadOnly = user?.role === 'senior_management';
  const filtered = filter === 'active' ? alerts.filter(a => !a.is_resolved) : filter === 'resolved' ? alerts.filter(a => a.is_resolved) : alerts;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-violet-50/30">
      <div className="max-w-5xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Overlap Alerts</h1>
        <p className="text-gray-500 text-sm mb-6">Cases where multiple Bureaus/Cells are handling complaints for the same institution</p>

        <div className="flex gap-2 mb-5">
          {['active', 'resolved', 'all'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition capitalize
                ${filter === f ? 'bg-indigo-900 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
              {f} ({f === 'active' ? alerts.filter(a => !a.is_resolved).length : f === 'resolved' ? alerts.filter(a => a.is_resolved).length : alerts.length})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-gray-400 py-16">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-4xl mb-3">✅</p>
            <p className="text-gray-500 font-medium">No {filter} overlap alerts</p>
            {filter === 'active' && <p className="text-gray-400 text-sm mt-1">All cases are properly coordinated</p>}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(a => (
              <div key={a.id}
                className={`bg-white rounded-xl border shadow-sm p-5 ${!a.is_resolved ? 'border-l-4 border-l-orange-400' : 'border-l-4 border-l-green-400'}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      {!a.is_resolved
                        ? <span className="text-xs bg-orange-100 text-orange-700 font-semibold px-2 py-0.5 rounded-full">⚠ Active Overlap</span>
                        : <span className="text-xs bg-green-100 text-green-700 font-semibold px-2 py-0.5 rounded-full">✓ Resolved</span>}
                      {a.match_type === 'fuzzy'
                        ? <span className="text-xs bg-purple-100 text-purple-700 font-semibold px-2 py-0.5 rounded-full">🤖 AI-Detected</span>
                        : a.match_type === 'same_bureau'
                        ? <span className="text-xs bg-yellow-100 text-yellow-700 font-semibold px-2 py-0.5 rounded-full">⚑ Possible Duplicate</span>
                        : <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-full">Cross-Bureau</span>}
                      <span className="text-sm font-bold text-gray-800">{a.institution_name}</span>
                      <span className="text-xs text-gray-400">{a.aicte_id}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div className="bg-gray-50 rounded-lg p-3 text-sm">
                        <p className="text-xs text-gray-400 mb-1">Case 1</p>
                        <Link to={`/complaints/${a.complaint_id_1}`} className="font-semibold text-indigo-700 hover:underline">{a.case1_id}</Link>
                        <p className="text-gray-600">{a.bureau1} — {a.cat1}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full mt-1 inline-block
                          ${a.status1 === 'disposed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          {a.status1.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-3 text-sm">
                        <p className="text-xs text-gray-400 mb-1">Case 2</p>
                        <Link to={`/complaints/${a.complaint_id_2}`} className="font-semibold text-indigo-700 hover:underline">{a.case2_id}</Link>
                        <p className="text-gray-600">{a.bureau2} — {a.cat2}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full mt-1 inline-block
                          ${a.status2 === 'disposed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          {a.status2.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-gray-400">Detected: {new Date(a.detected_at).toLocaleString()}</p>
                    {a.is_resolved && (
                      <div className="mt-2 text-xs text-green-700">
                        <span>Resolved by {a.resolved_by_name} on {new Date(a.resolved_at).toLocaleDateString()}</span>
                        {a.resolution_note && <span className="ml-2 italic">— "{a.resolution_note}"</span>}
                      </div>
                    )}
                  </div>

                  {!a.is_resolved && !isReadOnly && (
                    <button onClick={() => handleResolve(a.id)}
                      className="shrink-0 text-sm bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 transition">
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
