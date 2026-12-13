import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  getComplaintById, updateStatus, addRemark, getOfficers, getMeta, coordinateCase,
} from '../api';
import { BUREAUS, STATUS_LABELS, WRITE_ROLES, COORDINATION_ROLES } from '../constants';
import StatusBadge from '../components/StatusBadge';
import {
  PageHeader, Card, CardBody, CardHeader, Button, Badge, Tabs, Input, Select, Textarea,
  SkeletonCard, EmptyState,
} from '../components/ui';
import toast from 'react-hot-toast';
import {
  AlertTriangle, Building2, Calendar, FileText, MapPin, User, Paperclip, Upload,
  ArrowRightLeft, Link2, MessagesSquare, ShieldAlert,
} from 'lucide-react';

const NEXT_STATUSES = {
  pending: ['under_process', 'transferred', 'escalated', 'disposed'],
  under_process: ['transferred', 'escalated', 'disposed'],
  transferred: ['under_process', 'escalated', 'disposed'],
  escalated: ['under_process', 'disposed'],
  disposed: ['pending'],
};

const Field = ({ icon: Icon, label, children }) => (
  <div className="flex items-start gap-2.5 border-b border-gov-line py-2 last:border-0">
    {Icon && <Icon size={14} className="mt-0.5 shrink-0 text-[#8ba7c6]" />}
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-gov-muted">{label}</p>
      <div className="text-sm font-medium text-gov-ink">{children}</div>
    </div>
  </div>
);

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState({ bureaus: BUREAUS });
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [statusForm, setStatusForm] = useState({
    status: '', remarks: '', next_action: '', last_action: '',
    transferred_to_bureau: '', transferred_to_officer: '', transfer_reason: '', transfer_remarks: '',
  });
  const [remarkForm, setRemarkForm] = useState({ remarks: '', next_action: '' });
  const [remarkFile, setRemarkFile] = useState(null);
  const [coordNote, setCoordNote] = useState('');

  const load = () => {
    setLoading(true);
    getComplaintById(id)
      .then((r) => { setData(r.data); setError(''); })
      .catch((err) => setError(err.response?.data?.message || 'Could not load this case.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    getOfficers().then((r) => setOfficers(r.data)).catch(() => {});
    getMeta().then((r) => setMeta(r.data)).catch(() => {});
  }, [id]);

  const canWrite = WRITE_ROLES.includes(user?.role);
  const canCoordinate = COORDINATION_ROLES.includes(user?.role);

  const submitStatus = async () => {
    if (!statusForm.status) return;
    if (statusForm.status === 'transferred' && !statusForm.transferred_to_bureau) {
      toast.error('Select the receiving bureau');
      return;
    }
    setSubmitting(true);
    try {
      await updateStatus(id, statusForm);
      toast.success('Case updated');
      setStatusForm({
        status: '', remarks: '', next_action: '', last_action: '',
        transferred_to_bureau: '', transferred_to_officer: '', transfer_reason: '', transfer_remarks: '',
      });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSubmitting(false);
    }
  };

  const submitRemark = async () => {
    if (!remarkForm.remarks.trim()) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('remarks', remarkForm.remarks);
      fd.append('next_action', remarkForm.next_action);
      if (remarkFile) fd.append('document', remarkFile);
      await addRemark(id, fd);
      setRemarkForm({ remarks: '', next_action: '' });
      setRemarkFile(null);
      toast.success('Remark recorded');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the remark');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCoordination = async (isCoordinated) => {
    setSubmitting(true);
    try {
      await coordinateCase(id, { note: coordNote, is_coordinated: isCoordinated });
      setCoordNote('');
      toast.success(isCoordinated ? 'Case marked coordinated' : 'Coordination re-opened');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not record coordination');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="space-y-4"><SkeletonCard /><SkeletonCard /></div>;
  if (error) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-gov-red">{error}</p>
          <Link to="/complaints" className="gov-link-plain mt-2 inline-block text-sm">Back to all cases</Link>
        </CardBody>
      </Card>
    );
  }

  const { complaint: c, history, transfers, overlaps, related, related_hidden_count, coordination } = data;

  const overview = (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>Case information</CardHeader>
        <CardBody className="grid gap-x-6 sm:grid-cols-2">
          <div>
            <Field icon={FileText} label="Case ID">{c.case_id}</Field>
            <Field icon={FileText} label="Category">{c.category}</Field>
            <Field icon={FileText} label="Priority">
              <span className="capitalize">{c.priority}</span>
            </Field>
            <Field icon={Calendar} label="Date of receipt">
              {new Date(c.date_of_receipt).toLocaleDateString()}
            </Field>
            <Field icon={Calendar} label="Expected disposal">
              {c.expected_disposal_date ? new Date(c.expected_disposal_date).toLocaleDateString() : 'Not set'}
              {c.sla_breached && <Badge color="red" className="ml-2">Overdue</Badge>}
            </Field>
          </div>
          <div>
            <Field icon={Building2} label="Bureau / cell">{c.assigned_bureau}</Field>
            <Field icon={User} label="Assigned officer">
              {c.officer_name || <span className="text-gov-red">Unassigned</span>}
            </Field>
            <Field icon={User} label="Complainant">{c.complainant_name || 'Not recorded'}</Field>
            <Field icon={User} label="Contact">{c.complainant_contact || 'Not recorded'}</Field>
            <Field icon={ArrowRightLeft} label="Transfers recorded">{transfers.length}</Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>Institution</CardHeader>
        <CardBody>
          <Field icon={Building2} label="Institution">
            <Link to={`/institutions/${c.institution_id}`} className="gov-link-plain">{c.institution_name}</Link>
          </Field>
          <Field icon={Building2} label="AICTE permanent ID">{c.aicte_id}</Field>
          <Field icon={MapPin} label="Region">{c.inst_region || '—'}</Field>
          <Field icon={MapPin} label="State">{c.state || '—'}</Field>
          <Field icon={Link2} label="Lead bureau (institution)">
            {c.lead_bureau || <span className="text-gov-muted">Not assigned</span>}
          </Field>
        </CardBody>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>Complaint narrative</CardHeader>
        <CardBody className="space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-gov-muted">Description</p>
            <p className="text-sm text-gov-ink">{c.description || 'No description recorded.'}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-gov-muted">Last action taken</p>
              <p className="text-sm text-gov-ink">{c.last_action || '—'}</p>
              {c.last_action_date && (
                <p className="text-[11px] text-gov-muted">{new Date(c.last_action_date).toLocaleString()}</p>
              )}
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-gov-muted">Next action required</p>
              <p className="text-sm text-gov-ink">{c.next_action || '—'}</p>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>Coordination status</CardHeader>
        <CardBody>
          <Field icon={MessagesSquare} label="Case coordination">
            {c.is_coordinated
              ? <Badge color="green">Coordinated</Badge>
              : <Badge color="amber">Not coordinated</Badge>}
          </Field>
          <Field icon={ShieldAlert} label="Institution coordination">
            <span className="capitalize">{c.coordination_status || 'open'}</span>
          </Field>
          <Link to="/coordination" className="gov-link-plain mt-2 inline-block text-xs">
            Open Bureau Coordination
          </Link>
        </CardBody>
      </Card>
    </div>
  );

  const timeline = (
    <Card>
      <CardHeader>Status and action timeline</CardHeader>
      <CardBody>
        {history.length === 0 ? (
          <EmptyState title="No actions recorded" message="Actions will appear here as the case progresses." />
        ) : (
          <ol className="relative border-l border-gov-line pl-4">
            {history.map((h) => (
              <li key={h.id} className="mb-4 last:mb-0">
                <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-gov-blue" />
                <div className="flex flex-wrap items-center gap-2">
                  {h.new_status && <StatusBadge status={h.new_status} />}
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gov-muted">
                    {h.action_type?.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-gov-muted">{new Date(h.performed_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-sm text-gov-ink">{h.action_description}</p>
                <p className="text-[11px] text-gov-muted">
                  By {h.officer_name || 'system'}{h.officer_role ? ` (${h.officer_role.replace(/_/g, ' ')})` : ''} · {h.bureau || 'no bureau'}
                </p>
                {h.remarks && (
                  <p className="mt-1 border-l-2 border-gov-line pl-2 text-xs italic text-gov-muted">{h.remarks}</p>
                )}
                {h.document_url && (
                  <a href={h.document_url} target="_blank" rel="noreferrer" className="gov-link-plain mt-1 inline-flex items-center gap-1 text-xs">
                    <Paperclip size={11} /> {h.document_name}
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardBody>
    </Card>
  );

  const transferTab = (
    <Card>
      <CardHeader>Bureau movement history</CardHeader>
      <CardBody className="space-y-3">
        <p className="text-xs text-gov-muted">
          Every transfer is stored separately. Earlier movements are never replaced when the case moves again.
        </p>
        {transfers.length === 0 ? (
          <EmptyState title="No transfers recorded" message="This case has stayed with its original bureau." />
        ) : (
          <div className="overflow-x-auto border border-gov-line">
            <table className="gov-table">
              <thead>
                <tr>
                  <th>#</th><th>From</th><th>To</th><th>Date and time</th><th>Transferred by</th><th>Reason</th><th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map((t, i) => (
                  <tr key={t.id}>
                    <td>{i + 1}</td>
                    <td>{t.from_bureau || <span className="text-gov-muted">not recorded</span>}</td>
                    <td className="font-medium">{t.to_bureau || <span className="text-gov-muted">not recorded</span>}</td>
                    <td className="whitespace-nowrap text-xs">{new Date(t.transferred_at).toLocaleString()}</td>
                    <td className="text-xs">{t.transferred_by_name || '—'}</td>
                    <td className="max-w-[220px] text-xs">{t.reason || '—'}</td>
                    <td className="max-w-[220px] text-xs">{t.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  );

  const relatedTab = (
    <div className="space-y-4">
      {overlaps.length > 0 && (
        <Card>
          <CardHeader>Active overlap flags</CardHeader>
          <CardBody className="space-y-2">
            {overlaps.map((o) => {
              const otherId = o.complaint_id_1 === c.id ? o.complaint_id_2 : o.complaint_id_1;
              const otherCase = o.complaint_id_1 === c.id ? o.case2_id : o.case1_id;
              const otherBureau = o.complaint_id_1 === c.id ? o.bureau2 : o.bureau1;
              return (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border border-gov-line px-3 py-2">
                  <div className="text-sm">
                    <span className="font-medium">{otherCase}</span>
                    <span className="text-gov-muted"> · {otherBureau} · </span>
                    <Badge color={o.match_type === 'fuzzy' ? 'purple' : o.match_type === 'same_bureau' ? 'amber' : 'blue'}>
                      {o.match_type === 'fuzzy' ? 'AI-detected' : o.match_type === 'same_bureau' ? 'Possible duplicate' : 'Cross-bureau'}
                    </Badge>
                  </div>
                  <Link to={`/complaints/${otherId}`} className="gov-link-plain text-xs">Open case</Link>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader>Other cases for this institution</CardHeader>
        <CardBody className="space-y-2">
          {related.length === 0 ? (
            <p className="text-sm text-gov-muted">No other cases in your scope for this institution.</p>
          ) : (
            <div className="overflow-x-auto border border-gov-line">
              <table className="gov-table">
                <thead>
                  <tr><th>Case ID</th><th>Bureau</th><th>Status</th><th>Category</th><th>Officer</th><th>Due</th></tr>
                </thead>
                <tbody>
                  {related.map((r) => (
                    <tr key={r.id}>
                      <td><Link to={`/complaints/${r.id}`} className="gov-link-plain font-medium">{r.case_id}</Link></td>
                      <td>{r.assigned_bureau}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td>{r.category}</td>
                      <td>{r.officer_name || 'Unassigned'}</td>
                      <td className={`whitespace-nowrap text-xs ${r.sla_breached ? 'font-semibold text-gov-red' : 'text-gov-muted'}`}>
                        {r.expected_disposal_date ? new Date(r.expected_disposal_date).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {related_hidden_count > 0 && (
            <p className="text-xs text-gov-muted">
              {related_hidden_count} more case{related_hidden_count === 1 ? '' : 's'} exist for this institution outside your
              bureau's scope. See Bureau Coordination for the institution-level overlap.
            </p>
          )}
        </CardBody>
      </Card>
    </div>
  );

  const coordinationTab = (
    <Card>
      <CardHeader action={<Link to="/coordination" className="gov-link-plain text-xs">Bureau Coordination</Link>}>
        Coordination discussion
      </CardHeader>
      <CardBody className="space-y-3">
        {!data.can_coordinate && (
          <p className="border-l-4 border-gov-line bg-gov-mist px-3 py-2 text-xs text-gov-muted">
            Coordination notes are visible to coordinating roles only.
          </p>
        )}
        {data.can_coordinate && (
          <div className="space-y-2">
            <Textarea label="Record a coordination remark" rows={2} value={coordNote}
              onChange={(e) => setCoordNote(e.target.value)}
              placeholder="Decision, joint action, or reason for handling the cases separately" />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" disabled={submitting || !coordNote.trim()}
                onClick={() => submitCoordination(c.is_coordinated === false ? false : true)}>
                {c.is_coordinated ? 'Update coordination' : 'Mark case coordinated'}
              </Button>
              {c.is_coordinated && (
                <Button size="sm" variant="ghost" disabled={submitting} onClick={() => submitCoordination(false)}>
                  Re-open coordination
                </Button>
              )}
            </div>
          </div>
        )}
        {coordination.length === 0 ? (
          <p className="text-sm text-gov-muted">No coordination notes recorded for this institution.</p>
        ) : (
          <ul className="space-y-2">
            {coordination.map((n) => (
              <li key={n.id} className="border-b border-gov-line pb-2 last:border-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-gov-muted">
                  <Badge color={n.note_type === 'lead_bureau' ? 'blue' : n.note_type === 'coordinated' ? 'green' : 'gray'}>
                    {n.note_type.replace(/_/g, ' ')}
                  </Badge>
                  <span>{new Date(n.created_at).toLocaleString()}</span>
                  <span>· {n.created_by_name || 'system'}</span>
                  {n.lead_bureau && <span>· lead: {n.lead_bureau}</span>}
                </div>
                <p className="mt-1 text-sm text-gov-ink">{n.note}</p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );

  const actionsTab = !canWrite ? (
    <Card><CardBody><p className="text-sm text-gov-muted">Your role has read-only access to case actions.</p></CardBody></Card>
  ) : (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>Update status</CardHeader>
        <CardBody className="space-y-3">
          <Select label="New status" value={statusForm.status}
            onChange={(e) => setStatusForm((p) => ({ ...p, status: e.target.value }))}>
            <option value="">Select status</option>
            {(NEXT_STATUSES[c.status] || []).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </Select>

          {statusForm.status === 'transferred' && (
            <div className="space-y-3 border border-gov-line bg-gov-mist p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gov-muted">
                Transfer from {c.assigned_bureau}
              </p>
              <Select label="Receiving bureau / cell" required value={statusForm.transferred_to_bureau}
                onChange={(e) => setStatusForm((p) => ({ ...p, transferred_to_bureau: e.target.value }))}>
                <option value="">Select bureau</option>
                {(meta.bureaus || BUREAUS).filter((b) => b !== c.assigned_bureau).map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </Select>
              <Select label="Receiving officer (optional)" value={statusForm.transferred_to_officer}
                onChange={(e) => setStatusForm((p) => ({ ...p, transferred_to_officer: e.target.value }))}>
                <option value="">Unassigned</option>
                {officers.filter((o) => o.bureau_cell === statusForm.transferred_to_bureau).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
              <Input label="Reason for transfer" value={statusForm.transfer_reason}
                onChange={(e) => setStatusForm((p) => ({ ...p, transfer_reason: e.target.value }))}
                placeholder="e.g. PGRC holds the connected grievance" />
              <Textarea label="Transfer remarks" rows={2} value={statusForm.transfer_remarks}
                onChange={(e) => setStatusForm((p) => ({ ...p, transfer_remarks: e.target.value }))} />
            </div>
          )}

          <Input label="Last action taken" value={statusForm.last_action}
            onChange={(e) => setStatusForm((p) => ({ ...p, last_action: e.target.value }))} />
          <Input label="Next action required" value={statusForm.next_action}
            onChange={(e) => setStatusForm((p) => ({ ...p, next_action: e.target.value }))} />
          <Textarea label="Remarks" rows={2} value={statusForm.remarks}
            onChange={(e) => setStatusForm((p) => ({ ...p, remarks: e.target.value }))} />
          <Button className="w-full" onClick={submitStatus} disabled={submitting || !statusForm.status}>
            {submitting ? 'Saving…' : 'Save status change'}
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>Record a remark or action note</CardHeader>
        <CardBody className="space-y-3">
          <Textarea label="Remarks" rows={3} required value={remarkForm.remarks}
            onChange={(e) => setRemarkForm((p) => ({ ...p, remarks: e.target.value }))} />
          <Input label="Next action required" value={remarkForm.next_action}
            onChange={(e) => setRemarkForm((p) => ({ ...p, next_action: e.target.value }))} />
          <div className="flex items-center gap-2 border border-dashed border-gov-line px-3 py-2">
            <Upload size={15} className="text-gov-muted" />
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
              onChange={(e) => setRemarkFile(e.target.files[0])} className="text-sm" />
          </div>
          <Button variant="secondary" className="w-full" onClick={submitRemark}
            disabled={submitting || !remarkForm.remarks.trim()}>
            {submitting ? 'Saving…' : 'Add remark'}
          </Button>
        </CardBody>
      </Card>
    </div>
  );

  const tabs = [
    { label: 'Overview', content: overview },
    { label: `Timeline (${history.length})`, content: timeline },
    { label: `Transfers (${transfers.length})`, content: transferTab },
    { label: `Related cases (${related.length + overlaps.length})`, content: relatedTab },
    { label: 'Coordination', content: coordinationTab },
    ...(canWrite ? [{ label: 'Actions', content: actionsTab }] : []),
  ];

  return (
    <div>
      <PageHeader
        title={c.case_id}
        subtitle={c.institution_name}
        breadcrumbs={[
          { label: 'Home', to: '/dashboard' },
          { label: 'All Cases', to: '/complaints' },
          { label: c.case_id },
        ]}
        actions={(
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={c.status} />
            {c.sla_breached && <Badge color="red">Overdue</Badge>}
            {c.has_overlap && <Badge color="orange">Overlap</Badge>}
            {c.is_coordinated && <Badge color="green">Coordinated</Badge>}
          </div>
        )}
      />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div className="mt-4">{tabs[tab]?.content}</div>
    </div>
  );
}
