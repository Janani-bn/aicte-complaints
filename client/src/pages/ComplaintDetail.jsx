import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getComplaintById, updateStatus, addRemark, resolveOverlap, getOfficers } from '../api';
import { BUREAUS } from '../constants';
import StatusBadge from '../components/StatusBadge';
import { PageHeader, Card, CardBody, Button, Badge, Tabs, ConfirmDialog, Input, Select, Textarea } from '../components/ui';
import { SkeletonCard } from '../components/ui/LoadingSkeleton';
import toast from 'react-hot-toast';
import {
  AlertTriangle, Building2, Calendar, FileText, MapPin,
  User, Clock, Paperclip, Upload, ChevronRight,
} from 'lucide-react';

const READ_ONLY = ['senior_management'];

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusForm, setStatusForm] = useState({
    status: '', remarks: '', next_action: '', last_action: '',
    transferred_to_bureau: '', transferred_to_officer: '',
  });
  const [remarkForm, setRemarkForm] = useState({ remarks: '', next_action: '' });
  const [remarkFile, setRemarkFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [resolveDialog, setResolveDialog] = useState({ open: false, overlapId: null });

  const isReadOnly = READ_ONLY.includes(user?.role);

  const load = () => {
    getComplaintById(id).then((r) => setData(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    getOfficers().then((r) => setOfficers(r.data));
  }, [id]);

  const handleStatusUpdate = async () => {
    if (!statusForm.status) return;
    setSubmitting(true);
    try {
      await updateStatus(id, statusForm);
      setStatusForm({ status: '', remarks: '', next_action: '', last_action: '', transferred_to_bureau: '', transferred_to_officer: '' });
      toast.success('Status updated');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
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
      toast.success('Remark added');
      load();
    } catch {
      toast.error('Failed to add remark');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveOverlap = async (note) => {
    try {
      await resolveOverlap(resolveDialog.overlapId, { resolution_note: note || '' });
      setResolveDialog({ open: false, overlapId: null });
      toast.success('Overlap resolved');
      load();
    } catch {
      toast.error('Failed to resolve overlap');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4 animate-fade-in">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto text-center py-16">
        <p className="text-slate-500 font-medium">Case not found.</p>
      </div>
    );
  }

  const { complaint: c, history, overlaps } = data;
  const nextStatuses = {
    pending: ['under_process', 'transferred', 'escalated', 'disposed'],
    under_process: ['transferred', 'escalated', 'disposed'],
    transferred: ['under_process', 'escalated', 'disposed'],
    escalated: ['under_process', 'disposed'],
    disposed: user?.role === 'admin' ? ['pending'] : [],
  };

  const DetailField = ({ icon: Icon, label, children }) => (
    <div className="flex items-start gap-3 py-3">
      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon size={14} className="text-slate-500" />
      </div>
      <div>
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{label}</p>
        <div className="text-sm font-medium text-slate-800 mt-0.5">{children}</div>
      </div>
    </div>
  );

  const detailsContent = (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 animate-fade-in">
      <div className="lg:col-span-2 space-y-5">
        <Card>
          <CardBody>
            <h3 className="text-sm font-semibold text-slate-800 mb-1">Case Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="space-y-0 pr-0 sm:pr-5">
                <DetailField icon={FileText} label="Case ID">{c.case_id}</DetailField>
                <DetailField icon={FileText} label="Category">{c.category}</DetailField>
                <DetailField icon={FileText} label="Priority">
                  <Badge color={c.priority === 'urgent' ? 'red' : c.priority === 'high' ? 'orange' : 'gray'}>
                    {c.priority || 'Normal'}
                  </Badge>
                </DetailField>
                <DetailField icon={Calendar} label="Date of Receipt">
                  {new Date(c.date_of_receipt).toLocaleDateString()}
                </DetailField>
                <DetailField icon={Calendar} label="Expected Disposal">
                  {c.expected_disposal_date ? new Date(c.expected_disposal_date).toLocaleDateString() : 'N/A'}
                </DetailField>
              </div>
              <div className="space-y-0 pl-0 sm:pl-5 pt-0">
                <DetailField icon={User} label="Assigned Bureau">{c.assigned_bureau}</DetailField>
                <DetailField icon={User} label="Assigned Officer">{c.officer_name || 'Unassigned'}</DetailField>
                <DetailField icon={User} label="Complainant">{c.complainant_name || 'N/A'}</DetailField>
                <DetailField icon={User} label="Contact">{c.complainant_contact || 'N/A'}</DetailField>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <h3 className="text-sm font-semibold text-slate-800 mb-1">Institution</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-0">
              <DetailField icon={Building2} label="Institution">
                <Link to={`/institutions/${c.institution_id}`} className="text-brand-600 hover:text-brand-700 hover:underline">
                  {c.institution_name}
                </Link>
              </DetailField>
              <DetailField icon={Building2} label="AICTE ID">{c.aicte_id}</DetailField>
              <DetailField icon={MapPin} label="Region">{c.inst_region}</DetailField>
              <DetailField icon={MapPin} label="State">{c.state || 'N/A'}</DetailField>
            </div>
          </CardBody>
        </Card>

        {(c.description || c.last_action || c.next_action) && (
          <Card>
            <CardBody className="space-y-4">
              {c.description && (
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">Description</p>
                  <p className="text-sm text-slate-700 leading-relaxed">{c.description}</p>
                </div>
              )}
              {c.last_action && (
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">Last Action</p>
                  <p className="text-sm text-slate-700">{c.last_action}</p>
                </div>
              )}
              {c.next_action && (
                <div>
                  <p className="text-xs font-medium text-brand-500 uppercase tracking-wide mb-1">Next Action Required</p>
                  <p className="text-sm text-brand-700 font-medium">{c.next_action}</p>
                </div>
              )}
            </CardBody>
          </Card>
        )}
      </div>

      <div className="space-y-5">
        <Card>
          <CardBody>
            <h3 className="text-sm font-semibold text-slate-800 mb-3">Activity Timeline</h3>
            <div className="space-y-0">
              {history.slice(0, 8).map((h, i) => (
                <div key={h.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`w-2.5 h-2.5 rounded-full mt-1.5 ${h.new_status ? 'bg-brand-600' : 'bg-slate-300'}`} />
                    {i < Math.min(history.length, 8) - 1 && <div className="w-0.5 flex-1 bg-slate-200 mt-1" />}
                  </div>
                  <div className="pb-4 flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {h.new_status && <StatusBadge status={h.new_status} />}
                      <span className="text-[10px] font-semibold text-slate-500 uppercase">
                        {h.action_type?.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{h.action_description}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {h.officer_name} · {new Date(h.performed_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );

  const timelineContent = (
    <Card className="animate-fade-in">
      <CardBody>
        <h3 className="text-sm font-semibold text-slate-800 mb-5">Complete Activity Timeline</h3>
        <div className="space-y-0">
          {history.map((h, i) => (
            <div key={h.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className={`w-3 h-3 rounded-full mt-1 ${h.new_status ? 'bg-brand-600' : 'bg-slate-300'}`} />
                {i < history.length - 1 && <div className="w-0.5 flex-1 bg-slate-200 mt-1" />}
              </div>
              <div className="pb-5 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {h.new_status && <StatusBadge status={h.new_status} />}
                  <span className="text-xs font-semibold text-slate-600 uppercase">
                    {h.action_type?.replace('_', ' ')}
                  </span>
                  <span className="text-xs text-slate-400">
                    {new Date(h.performed_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-slate-700 mt-1">{h.action_description}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  By: {h.officer_name} ({h.officer_role?.replace('_', ' ')}) — {h.bureau || 'N/A'}
                </p>
                {h.remarks && (
                  <p className="text-xs italic text-slate-500 mt-1 pl-3 border-l-2 border-slate-200">
                    "{h.remarks}"
                  </p>
                )}
                {h.document_url && (
                  <a
                    href={h.document_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 mt-1"
                  >
                    <Paperclip size={11} />
                    {h.document_name}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );

  const actionsContent =
    c.status === 'disposed' && user?.role !== 'admin' ? (
      <Card className="animate-fade-in">
        <CardBody className="text-center py-10">
          <p className="text-slate-500 font-medium">This case has been disposed.</p>
          <p className="text-sm text-slate-400 mt-1">No further actions can be recorded.</p>
        </CardBody>
      </Card>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-fade-in">
        <Card>
          <CardBody>
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Update Case Status</h3>
            <div className="space-y-3">
              <Select
                label="New Status"
                value={statusForm.status}
                onChange={(e) => setStatusForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="">Select new status</option>
                {(nextStatuses[c.status] || []).map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </Select>
              {statusForm.status === 'transferred' && (
                <div className="grid grid-cols-2 gap-3">
                  <Select
                    value={statusForm.transferred_to_bureau}
                    onChange={(e) => setStatusForm((p) => ({ ...p, transferred_to_bureau: e.target.value }))}
                  >
                    <option value="">Transfer to Bureau</option>
                    {BUREAUS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </Select>
                  <Select
                    value={statusForm.transferred_to_officer}
                    onChange={(e) => setStatusForm((p) => ({ ...p, transferred_to_officer: e.target.value }))}
                  >
                    <option value="">Transfer to Officer</option>
                    {officers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </Select>
                </div>
              )}
              <Input
                label="Last Action Taken"
                placeholder="What was done?"
                value={statusForm.last_action}
                onChange={(e) => setStatusForm((p) => ({ ...p, last_action: e.target.value }))}
              />
              <Input
                label="Next Action Required"
                placeholder="What needs to happen next?"
                value={statusForm.next_action}
                onChange={(e) => setStatusForm((p) => ({ ...p, next_action: e.target.value }))}
              />
              <Textarea
                label="Remarks"
                placeholder="Additional notes..."
                value={statusForm.remarks}
                onChange={(e) => setStatusForm((p) => ({ ...p, remarks: e.target.value }))}
              />
              <Button
                onClick={handleStatusUpdate}
                disabled={submitting || !statusForm.status}
                className="w-full"
              >
                {submitting ? 'Updating...' : 'Update Status'}
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Add Remark / Action Note</h3>
            <div className="space-y-3">
              <Textarea
                label="Remarks"
                placeholder="Action taken or notes..."
                value={remarkForm.remarks}
                onChange={(e) => setRemarkForm((p) => ({ ...p, remarks: e.target.value }))}
              />
              <Input
                label="Next Action Required"
                placeholder="What needs to happen next?"
                value={remarkForm.next_action}
                onChange={(e) => setRemarkForm((p) => ({ ...p, next_action: e.target.value }))}
              />
              <div className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center hover:border-brand-300 transition-colors">
                <input
                  type="file"
                  id="remark-file"
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  onChange={(e) => setRemarkFile(e.target.files[0])}
                  className="hidden"
                />
                <label htmlFor="remark-file" className="cursor-pointer flex flex-col items-center gap-2">
                  <Upload size={20} className="text-slate-400" />
                  {remarkFile ? (
                    <span className="text-sm text-emerald-600 font-medium">{remarkFile.name}</span>
                  ) : (
                    <span className="text-sm text-slate-400">Attach supporting document</span>
                  )}
                </label>
              </div>
              <Button
                variant="secondary"
                onClick={handleRemark}
                disabled={submitting || !remarkForm.remarks}
                className="w-full"
              >
                {submitting ? 'Saving...' : 'Add Remark'}
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    );

  const tabs = [
    { label: 'Details', content: detailsContent },
    { label: 'Activity Timeline', content: timelineContent },
    ...(!isReadOnly ? [{ label: 'Actions', content: actionsContent }] : []),
  ];

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <PageHeader
        title={c.case_id}
        breadcrumbs={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Cases', to: '/complaints' },
          { label: c.case_id },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={c.status} />
            {c.sla_breached && <Badge color="red">SLA Breached</Badge>}
            {c.has_overlap && <Badge color="orange">Overlap</Badge>}
          </div>
        }
      />

      {overlaps.length > 0 && (
        <Card className="border-orange-200 mb-5">
          <CardBody>
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={16} className="text-orange-600" />
              <p className="font-semibold text-orange-700 text-sm">
                Potential Overlapping Cases — Coordination Required
              </p>
              {overlaps.some((o) => o.match_type === 'same_bureau') && (
                <Badge color="amber">Possible duplicates</Badge>
              )}
            </div>
            <div className="space-y-2">
              {overlaps.map((o) => (
                <div
                  key={o.id}
                  className="bg-slate-50 rounded-lg p-3 text-sm flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="text-slate-700">
                      <strong>{o.case1_id}</strong> ({o.bureau1}, {o.status1}) &amp;{' '}
                      <strong>{o.case2_id}</strong> ({o.bureau2}, {o.status2})
                    </span>
                    <span className="text-slate-400 ml-2">— {o.institution_name}</span>
                  </div>
                  {!isReadOnly && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setResolveDialog({ open: true, overlapId: o.id })}
                    >
                      Mark Resolved
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      <Tabs tabs={tabs} />

      <ConfirmDialog
        open={resolveDialog.open}
        onClose={() => setResolveDialog({ open: false, overlapId: null })}
        onConfirm={handleResolveOverlap}
        title="Resolve Overlap"
        message="Are you sure you want to mark this overlap as resolved?"
        confirmLabel="Resolve"
        withNote
        notePlaceholder="Resolution note (optional)..."
      />
    </div>
  );
}
