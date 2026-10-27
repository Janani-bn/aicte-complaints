import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createComplaint, getInstitutions, getOfficers } from '../api';
import { BUREAUS, CATEGORIES } from '../constants';
import { PageHeader, Card, CardBody, Button, Input, Select, Textarea } from '../components/ui';
import toast from 'react-hot-toast';
import { Building2, FileText, CheckCircle, Upload, Search, ChevronRight, ChevronLeft, Check } from 'lucide-react';

const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

const steps = [
  { label: 'Institution', icon: Building2 },
  { label: 'Case Details', icon: FileText },
  { label: 'Review & Submit', icon: CheckCircle },
];

export default function NewComplaint() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    institution_id: '', date_of_receipt: new Date().toISOString().split('T')[0],
    category: '', description: '', complainant_name: '', complainant_contact: '',
    assigned_bureau: '', assigned_officer: '', priority: 'normal',
    expected_disposal_date: '', next_action: '',
  });
  const [institutions, setInstitutions] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [instSearch, setInstSearch] = useState('');
  const [selectedInst, setSelectedInst] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { getOfficers().then((r) => setOfficers(r.data)); }, []);

  useEffect(() => {
    if (instSearch.length >= 2) {
      getInstitutions({ search: instSearch }).then((r) => setInstitutions(r.data));
    } else {
      setInstitutions([]);
    }
  }, [instSearch]);

  const filteredOfficers = officers.filter(
    (o) => !form.assigned_bureau || o.bureau_cell === form.assigned_bureau || o.role === 'admin'
  );

  const f = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = async () => {
    setError('');
    if (!form.institution_id) return setError('Please select an institution.');
    if (!form.category) return setError('Please select a category.');
    if (!form.assigned_bureau) return setError('Please assign a bureau.');
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('document', file);
      await createComplaint(fd);
      toast.success('Case registered successfully');
      navigate('/complaints');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to register case.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto animate-fade-in">
      <PageHeader
        title="Register New Case"
        breadcrumbs={[
          { label: 'Cases', to: '/complaints' },
          { label: 'New Case' },
        ]}
      />

      <div className="flex items-center justify-between mb-8 px-4">
        {steps.map((s, i) => (
          <div key={i} className="flex items-center gap-3 flex-1">
            <div className="flex items-center gap-2">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition-colors ${
                  i < step
                    ? 'bg-emerald-100 text-emerald-700'
                    : i === step
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                {i < step ? <Check size={16} /> : i + 1}
              </div>
              <span className={`text-sm font-medium hidden sm:inline ${
                i <= step ? 'text-slate-800' : 'text-slate-400'
              }`}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-px mx-2 ${i < step ? 'bg-emerald-300' : 'bg-slate-200'}`} />
            )}
          </div>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 text-red-700 text-sm p-3 rounded-lg mb-5 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0" />
          {error}
        </div>
      )}

      {step === 0 && (
        <Card className="animate-slide-up">
          <CardBody className="space-y-5">
            <h3 className="text-sm font-semibold text-slate-800">Select Institution</h3>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                placeholder="Search by institution name or AICTE ID..."
                value={instSearch}
                onChange={(e) => { setInstSearch(e.target.value); f('institution_id', ''); setSelectedInst(null); }}
                className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-btn text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors"
              />
            </div>
            {institutions.length > 0 && !selectedInst && (
              <div className="border border-slate-200 rounded-lg max-h-48 overflow-y-auto scrollbar-thin">
                {institutions.map((i) => (
                  <div
                    key={i.id}
                    onClick={() => {
                      f('institution_id', i.id);
                      setInstSearch(`${i.name} (${i.aicte_id})`);
                      setSelectedInst(i);
                      setInstitutions([]);
                    }}
                    className="px-4 py-3 text-sm cursor-pointer hover:bg-brand-50 transition-colors border-b border-slate-50 last:border-0"
                  >
                    <p className="font-medium text-slate-800">{i.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {i.aicte_id} · {i.region} · {i.type}
                    </p>
                  </div>
                ))}
              </div>
            )}
            {selectedInst && (
              <div className="flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 rounded-lg p-3">
                <Check size={16} />
                <span className="font-medium">{selectedInst.name}</span>
                <span className="text-emerald-500">({selectedInst.aicte_id})</span>
              </div>
            )}
            <div className="flex justify-end">
              <Button
                onClick={() => setStep(1)}
                disabled={!form.institution_id}
              >
                Next <ChevronRight size={16} />
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {step === 1 && (
        <Card className="animate-slide-up">
          <CardBody className="space-y-5">
            <h3 className="text-sm font-semibold text-slate-800">Case Details</h3>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Date of Receipt *"
                type="date"
                value={form.date_of_receipt}
                onChange={(e) => f('date_of_receipt', e.target.value)}
              />
              <Select
                label="Category *"
                value={form.category}
                onChange={(e) => f('category', e.target.value)}
              >
                <option value="">Select category</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>

            <Textarea
              label="Description"
              placeholder="Brief description of the complaint/case..."
              value={form.description}
              onChange={(e) => f('description', e.target.value)}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Complainant Name"
                value={form.complainant_name}
                onChange={(e) => f('complainant_name', e.target.value)}
              />
              <Input
                label="Complainant Contact"
                value={form.complainant_contact}
                onChange={(e) => f('complainant_contact', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Assign to Bureau *"
                value={form.assigned_bureau}
                onChange={(e) => f('assigned_bureau', e.target.value)}
              >
                <option value="">Select bureau</option>
                {BUREAUS.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
              <Select
                label="Assign to Officer"
                value={form.assigned_officer}
                onChange={(e) => f('assigned_officer', e.target.value)}
              >
                <option value="">Select officer (optional)</option>
                {filteredOfficers.map((o) => (
                  <option key={o.id} value={o.id}>{o.name} ({o.bureau_cell || o.role})</option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Priority"
                value={form.priority}
                onChange={(e) => f('priority', e.target.value)}
              >
                {PRIORITIES.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
              </Select>
              <Input
                label="Expected Disposal Date"
                type="date"
                value={form.expected_disposal_date}
                onChange={(e) => f('expected_disposal_date', e.target.value)}
              />
            </div>

            <Input
              label="Next Action Required"
              placeholder="e.g. Await response from institution, Schedule hearing..."
              value={form.next_action}
              onChange={(e) => f('next_action', e.target.value)}
            />

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Supporting Document
              </label>
              <div className="border-2 border-dashed border-slate-200 rounded-lg p-5 text-center hover:border-brand-300 transition-colors">
                <input
                  type="file"
                  id="doc-file"
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  onChange={(e) => setFile(e.target.files[0])}
                  className="hidden"
                />
                <label htmlFor="doc-file" className="cursor-pointer flex flex-col items-center gap-2">
                  <Upload size={20} className="text-slate-400" />
                  {file ? (
                    <span className="text-sm text-emerald-600 font-medium">{file.name}</span>
                  ) : (
                    <span className="text-sm text-slate-400">Click to attach document</span>
                  )}
                </label>
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="secondary" onClick={() => setStep(0)}>
                <ChevronLeft size={16} /> Back
              </Button>
              <Button onClick={() => setStep(2)}>
                Review <ChevronRight size={16} />
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {step === 2 && (
        <Card className="animate-slide-up">
          <CardBody className="space-y-5">
            <h3 className="text-sm font-semibold text-slate-800">Review & Submit</h3>
            <div className="bg-slate-50 rounded-lg p-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-4">
                {[
                  ['Institution', selectedInst?.name || 'Selected'],
                  ['Category', form.category || '—'],
                  ['Bureau', form.assigned_bureau || '—'],
                  ['Priority', form.priority],
                  ['Date of Receipt', form.date_of_receipt],
                  ['Expected Disposal', form.expected_disposal_date || '—'],
                  ['Complainant', form.complainant_name || '—'],
                  ['Contact', form.complainant_contact || '—'],
                ].map(([label, val]) => (
                  <div key={label}>
                    <p className="text-xs text-slate-400">{label}</p>
                    <p className="font-medium text-slate-800 capitalize">{val}</p>
                  </div>
                ))}
              </div>
              {form.description && (
                <div className="pt-3 border-t border-slate-200">
                  <p className="text-xs text-slate-400">Description</p>
                  <p className="text-slate-700 mt-0.5">{form.description}</p>
                </div>
              )}
              {file && (
                <div className="pt-3 border-t border-slate-200">
                  <p className="text-xs text-slate-400">Attached Document</p>
                  <p className="text-brand-600 font-medium mt-0.5">{file.name}</p>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ChevronLeft size={16} /> Back
              </Button>
              <Button onClick={handleSubmit} disabled={loading}>
                {loading ? 'Registering...' : 'Register Case'}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
