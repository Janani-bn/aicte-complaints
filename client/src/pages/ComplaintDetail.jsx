import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getComplaintById, updateStatus, addRemark, resolveOverlap, getOfficers } from '../api';
import StatusBadge from '../components/StatusBadge';

const BUREAUS = ['RB', 'PGRC', 'Approval Bureau', 'Finance Bureau', 'Academic Bureau', 'Regional Office'];
const READ_ONLY = ['senior_management'];

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusForm, setStatusForm] = useState({ status: '', remarks: '', next_action: '', last_action: '', transferred_to_bureau: '', transferred_to_officer: '' });
  const [remarkForm, setRemarkForm] = useState({ remarks: '', next_action: '' });
  const [remarkFile, setRemarkFile] = useState(null);
  const [activeTab, setActiveTab] = useState('details');
  const [submitting, setSubmitting] = useState(false);

  const isReadOnly = READ_ONLY.includes(user?.role);

  const load = () => {
    getComplaintById(id).then(r => setData(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); getOfficers().then(r => setOfficers(r.data)); }, [id]);

  const handleStatusUpdate = async () => {
    if (!statusForm.status) return;
    setSubmitting(true);
    try {
      await updateStatus(id, statusForm);
      setStatusForm({ status: '', remarks: '', next_action: '', last_action: '', transferred_to_bureau: '', transferred_to_officer: '' });
      load();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemark = async () => {
    if (!remarkForm.remarks) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('remarks', remarkForm.remarks);
      fd.append('next_action', remarkForm.next_action);
      if (remarkFile) fd.append('document', remarkFile);
      await addRemark(id, fd);
      setRemarkForm({ remarks: '', next_action: '' });
      setRemarkFile(null);
      load();
    } catch (err) {
      alert('Failed to add remark.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveOverlap = async (overlapId) => {
    const note = prompt('Resolution note (optional):');
    if (note === null) return;
    await resolveOverlap(overlapId, { resolution_note: note });
    load();
  };

  if (loading) return <div className="flex justify-center items-center h-96 text-gray-400">Loading...</div>;
  if (!data) return <div className="text-center py-12 text-gray-500">Case not found.</div>;

  const { complaint: c, history, overlaps } = data;
  const nextStatuses = {
    pending: ['under_process', 'transferred', 'escalated', 'disposed'],
    under_process: ['transferred', 'escalated', 'disposed'],
    transferred: ['under_process', 'escalated', 'disposed'],
    escalated: ['under_process', 'disposed'],
    disposed: user?.role === 'admin' ? ['pending'] : [],
  };

  return (
    <div className="min-h-screen bg-gray-50 py-6">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex items-center gap-3 mb-5 flex-wrap">
          <Link to="/complaints" className="text-indigo-600 hover:underline text-sm">← Cases</Link>
          <h1 className="text-xl font-bold text-gray-900">{c.case_id}</h1>
          <StatusBadge status={c.status} />
          {c.sla_breached && <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full">SLA Breached</span>}
          {c.has_overlap && <span className="text-xs bg-orange-100 text-orange-700 font-semibold px-2 py-0.5 rounded-full">⚠ Overlap Detected</span>}
        </div>

        {overlaps.length > 0 && (
          <div className="bg-orange-50 border border-orange-300 rounded-xl p-4 mb-5">
            <p className="font-semibold text-orange-700 mb-2">⚠ Potential Overlapping Cases – Coordination Required
            {overlaps.some(o => o.match_type === 'same_bureau') && (
              <span className="ml-2 text-xs bg-yellow-100 text-yellow-700 font-medium px-2 py-0.5 rounded-full">Includes possible duplicates</span>
            )}
          </p>
            {overlaps.map(o => (
              <div key={o.id} className="bg-white rounded-lg p-3 mb-2 text-sm flex items-center justify-between">
                <div>
                  <span className="text-gray-700">
                    <strong>{o.case1_id}</strong> ({o.bureau1}, {o.status1}) &amp;{' '}
                    <strong>{o.case2_id}</strong> ({o.bureau2}, {o.status2})
                  </span>
                  <span className="text-gray-400 ml-2">— {o.institution_name}</span>
                </div>
                {!isReadOnly && (
                  <button onClick={() => handleResolveOverlap(o.id)}
                    className="text-xs bg-orange-600 text-white px-3 py-1 rounded hover:bg-orange-700 transition">
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2 mb-5 border-b">
          {['details', 'history', ...(!isReadOnly ? ['actions'] : [])].map(t => (
            <button key={t} onClick={() => setActiveTab(t)}
              className={`pb-2 px-1 text-sm font-medium border-b-2 -mb-px transition capitalize
                ${activeTab === t ? 'border-indigo-700 text-indigo-700' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
              {t === 'history' ? 'Activity Timeline' : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        {activeTab === 'details' && (
          <div className="bg-white rounded-xl border shadow-sm p-6">
            <div className="grid grid-cols-2 gap-5 text-sm">
              {[
                ['Institution', <Link to={`/institutions/${c.institution_id}`} className="text-indigo-600 hover:underline font-medium">{c.institution_name}</Link>],
                ['AICTE ID', c.aicte_id],
                ['Region', c.inst_region],
                ['State', c.state || 'N/A'],
                ['Category', c.category],
                ['Priority', c.priority],
                ['Date of Receipt', new Date(c.date_of_receipt).toLocaleDateString()],
                ['Expected Disposal', c.expected_disposal_date ? new Date(c.expected_disposal_date).toLocaleDateString() : 'N/A'],
                ['Assigned Bureau', c.assigned_bureau],
                ['Assigned Officer', c.officer_name || 'Unassigned'],
                ['Complainant', c.complainant_name || 'N/A'],
                ['Contact', c.complainant_contact || 'N/A'],
              ].map(([label, val]) => (
                <div key={label}>
                  <p className="text-gray-400 text-xs">{label}</p>
                  <p className="font-medium text-gray-800">{val}</p>
                </div>
              ))}
            </div>
            {c.description && (
              <div className="mt-5 pt-4 border-t">
                <p className="text-xs text-gray-400 mb-1">Description</p>
                <p className="text-sm text-gray-700">{c.description}</p>
              </div>
            )}
            {c.last_action && (
              <div className="mt-3">
                <p className="text-xs text-gray-400 mb-1">Last Action</p>
                <p className="text-sm text-gray-700">{c.last_action}</p>
              </div>
            )}
            {c.next_action && (
              <div className="mt-3">
                <p className="text-xs text-indigo-500 mb-1">Next Action Required</p>
                <p className="text-sm text-indigo-700 font-medium">{c.next_action}</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="bg-white rounded-xl border shadow-sm p-6">
            <p className="text-sm font-semibold text-gray-700 mb-4">Complete Activity Timeline</p>
            <div className="space-y-4">
              {history.map((h, i) => (
                <div key={h.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`w-3 h-3 rounded-full mt-1 ${h.new_status ? 'bg-indigo-700' : 'bg-gray-300'}`} />
                    {i < history.length - 1 && <div className="w-0.5 flex-1 bg-gray-200 mt-1" />}
                  </div>
                  <div className="pb-4 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {h.new_status && <StatusBadge status={h.new_status} />}
                      <span className="text-xs font-semibold text-gray-600 uppercase">{h.action_type?.replace('_', ' ')}</span>
                      <span className="text-xs text-gray-400">{new Date(h.performed_at).toLocaleString()}</span>
                    </div>
                    <p className="text-sm text-gray-700 mt-0.5">{h.action_description}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      By: {h.officer_name} ({h.officer_role?.replace('_', ' ')}) — {h.bureau || 'N/A'}
                    </p>
                    {h.remarks && <p className="text-xs italic text-gray-500 mt-0.5">"{h.remarks}"</p>}
                    {h.document_url && (
                      <a href={h.document_url} target="_blank" rel="noreferrer"
                        className="text-xs text-indigo-600 hover:underline mt-0.5 inline-block">
                        📎 {h.document_name}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'actions' && !isReadOnly && c.status === 'disposed' && user?.role !== 'admin' && (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 text-center">
            <p className="text-gray-500 font-medium">This case has been disposed.</p>
            <p className="text-gray-400 text-sm mt-1">No further actions can be recorded on a disposed case.</p>
          </div>
        )}
        {activeTab === 'actions' && !isReadOnly && (c.status !== 'disposed' || user?.role === 'admin') && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border shadow-sm p-6">
              <p className="text-sm font-semibold text-gray-700 mb-4">Update Case Status</p>
              <div className="space-y-3">
                <select value={statusForm.status} onChange={e => setStatusForm(p => ({ ...p, status: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                  <option value="">Select new status</option>
                  {(nextStatuses[c.status] || []).map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
                {statusForm.status === 'transferred' && (
                  <div className="grid grid-cols-2 gap-3">
                    <select value={statusForm.transferred_to_bureau} onChange={e => setStatusForm(p => ({ ...p, transferred_to_bureau: e.target.value }))}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                      <option value="">Transfer to Bureau</option>
                      {BUREAUS.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <select value={statusForm.transferred_to_officer} onChange={e => setStatusForm(p => ({ ...p, transferred_to_officer: e.target.value }))}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                      <option value="">Transfer to Officer (optional)</option>
                      {officers.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                  </div>
                )}
                <input type="text" placeholder="Last action taken *"
                  value={statusForm.last_action} onChange={e => setStatusForm(p => ({ ...p, last_action: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                <input type="text" placeholder="Next action required"
                  value={statusForm.next_action} onChange={e => setStatusForm(p => ({ ...p, next_action: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                <textarea rows={2} placeholder="Remarks"
                  value={statusForm.remarks} onChange={e => setStatusForm(p => ({ ...p, remarks: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                <button onClick={handleStatusUpdate} disabled={submitting || !statusForm.status}
                  className="w-full bg-indigo-900 text-white py-2 rounded-lg text-sm font-semibold hover:bg-indigo-800 transition disabled:opacity-50">
                  {submitting ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border shadow-sm p-6">
              <p className="text-sm font-semibold text-gray-700 mb-4">Add Remark / Action Note</p>
              <div className="space-y-3">
                <textarea rows={3} placeholder="Remarks / action taken *"
                  value={remarkForm.remarks} onChange={e => setRemarkForm(p => ({ ...p, remarks: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                <input type="text" placeholder="Next action required"
                  value={remarkForm.next_action} onChange={e => setRemarkForm(p => ({ ...p, next_action: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                <div className="border-2 border-dashed border-gray-200 rounded-lg p-3 text-center">
                  <input type="file" id="remark-file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={e => setRemarkFile(e.target.files[0])} className="hidden" />
                  <label htmlFor="remark-file" className="cursor-pointer text-sm text-gray-400">
                    {remarkFile ? <span className="text-green-600">{remarkFile.name}</span> : 'Attach supporting document (optional)'}
                  </label>
                </div>
                <button onClick={handleRemark} disabled={submitting || !remarkForm.remarks}
                  className="w-full bg-gray-700 text-white py-2 rounded-lg text-sm font-semibold hover:bg-gray-600 transition disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Add Remark'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
