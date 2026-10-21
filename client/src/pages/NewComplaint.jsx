import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { createComplaint, getInstitutions, getOfficers } from '../api';

const BUREAUS = ['RB', 'PGRC', 'Approval Bureau', 'Finance Bureau', 'Academic Bureau', 'Regional Office'];
const CATEGORIES = ['Fee Refund', 'Faculty Issues', 'Infrastructure', 'Accreditation', 'Admission', 'Examination', 'Placement', 'Other'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

export default function NewComplaint() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    institution_id: '', date_of_receipt: new Date().toISOString().split('T')[0],
    category: '', description: '', complainant_name: '', complainant_contact: '',
    assigned_bureau: '', assigned_officer: '', priority: 'normal',
    expected_disposal_date: '', next_action: '',
  });
  const [institutions, setInstitutions] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [instSearch, setInstSearch] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getOfficers().then(r => setOfficers(r.data));
  }, []);

  useEffect(() => {
    if (instSearch.length >= 2) {
      getInstitutions({ search: instSearch }).then(r => setInstitutions(r.data));
    }
  }, [instSearch]);

  const filteredOfficers = officers.filter(o =>
    !form.assigned_bureau || o.bureau_cell === form.assigned_bureau || o.role === 'admin'
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.institution_id) return setError('Please select an institution.');
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('document', file);
      await createComplaint(fd);
      navigate('/complaints');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to register case.');
    } finally {
      setLoading(false);
    }
  };

  const f = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto px-4">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/complaints" className="text-indigo-600 hover:underline text-sm">← Back</Link>
          <h1 className="text-2xl font-bold text-gray-900">Register New Case</h1>
        </div>

        <div className="bg-white rounded-xl shadow-sm border p-8">
          {error && <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg mb-5">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Institution *</label>
              <input
                placeholder="Search by institution name or AICTE ID..."
                value={instSearch} onChange={e => setInstSearch(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 mb-2"
              />
              {institutions.length > 0 && (
                <div className="border border-gray-200 rounded-lg max-h-40 overflow-y-auto">
                  {institutions.map(i => (
                    <div key={i.id}
                      onClick={() => { f('institution_id', i.id); setInstSearch(`${i.name} (${i.aicte_id})`); setInstitutions([]); }}
                      className={`px-4 py-2.5 text-sm cursor-pointer hover:bg-indigo-50 transition border-b last:border-0
                        ${form.institution_id === i.id ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-700'}`}>
                      <span className="font-medium">{i.name}</span>
                      <span className="text-gray-400 ml-2 text-xs">{i.aicte_id} · {i.region}</span>
                    </div>
                  ))}
                </div>
              )}
              {form.institution_id && <p className="text-xs text-green-600 mt-1">✓ Institution selected</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date of Receipt *</label>
                <input type="date" required value={form.date_of_receipt} onChange={e => f('date_of_receipt', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                <select required value={form.category} onChange={e => f('category', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                  <option value="">Select category</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea rows={3} value={form.description} onChange={e => f('description', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                placeholder="Brief description of the complaint/case..." />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Complainant Name</label>
                <input type="text" value={form.complainant_name} onChange={e => f('complainant_name', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Complainant Contact</label>
                <input type="text" value={form.complainant_contact} onChange={e => f('complainant_contact', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Assign to Bureau *</label>
                <select required value={form.assigned_bureau} onChange={e => f('assigned_bureau', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                  <option value="">Select bureau</option>
                  {BUREAUS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Assign to Officer</label>
                <select value={form.assigned_officer} onChange={e => f('assigned_officer', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                  <option value="">Select officer (optional)</option>
                  {filteredOfficers.map(o => <option key={o.id} value={o.id}>{o.name} ({o.bureau_cell || o.role})</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                <select value={form.priority} onChange={e => f('priority', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                  {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expected Disposal Date</label>
                <input type="date" value={form.expected_disposal_date} onChange={e => f('expected_disposal_date', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Next Action Required</label>
              <input type="text" value={form.next_action} onChange={e => f('next_action', e.target.value)}
                placeholder="e.g. Await response from institution, Schedule hearing..."
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Supporting Document (optional)</label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-indigo-400 transition">
                <input type="file" id="doc-file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  onChange={e => setFile(e.target.files[0])} className="hidden" />
                <label htmlFor="doc-file" className="cursor-pointer text-sm text-gray-500">
                  {file ? <span className="text-green-600 font-medium">{file.name}</span> : 'Click to attach document'}
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={loading}
                className="flex-1 bg-indigo-900 text-white py-2.5 rounded-lg font-semibold hover:bg-indigo-800 transition disabled:opacity-50">
                {loading ? 'Registering...' : 'Register Case'}
              </button>
              <Link to="/complaints"
                className="flex-1 text-center border border-gray-300 text-gray-600 py-2.5 rounded-lg font-semibold hover:bg-gray-50 transition">
                Cancel
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
