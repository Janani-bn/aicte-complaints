import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBureauReport, getRegionReport, getInstitutionReport, getAgeingReport, getOverlapReport } from '../api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { downloadCSV, downloadPDF } from '../utils/exportUtils';
import { PageHeader, Card, CardBody, Tabs, Button, Badge, DataTable, StatCard } from '../components/ui';
import { SkeletonCard, SkeletonTable } from '../components/ui/LoadingSkeleton';
import { Download, ChevronDown, Clock, AlertTriangle, CheckCircle, Timer } from 'lucide-react';

const COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const currentYear = new Date().getFullYear();
const YEARS = [currentYear, currentYear - 1, currentYear - 2];

function ExportDropdown({ onCSV, onPDF }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button variant="secondary" size="sm" onClick={() => setOpen(!open)}>
        <Download size={14} /> Export <ChevronDown size={14} />
      </Button>
      {open && (
        <div className="absolute right-0 mt-1 w-32 bg-white rounded-lg border border-slate-200 shadow-modal z-10 animate-scale-in overflow-hidden">
          <button onClick={() => { onCSV(); setOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 transition-colors">
            CSV
          </button>
          <button onClick={() => { onPDF(); setOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 transition-colors border-t border-slate-50">
            PDF
          </button>
        </div>
      )}
    </div>
  );
}

function PeriodSelector({ period, setPeriod, year, setYear, month, setMonth, quarter, setQuarter }) {
  return (
    <Card className="mb-5">
      <CardBody className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-slate-600">Period:</span>
        {['all', 'monthly', 'quarterly', 'yearly'].map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors capitalize ${
              period === p
                ? 'bg-brand-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {p === 'all' ? 'All Time' : p}
          </button>
        ))}
        {period !== 'all' && (
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="border border-slate-300 rounded-btn px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
        {period === 'monthly' && (
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="border border-slate-300 rounded-btn px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
        )}
        {period === 'quarterly' && (
          <select
            value={quarter}
            onChange={(e) => setQuarter(e.target.value)}
            className="border border-slate-300 rounded-btn px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            <option value={1}>Q1 (Jan–Mar)</option>
            <option value={2}>Q2 (Apr–Jun)</option>
            <option value={3}>Q3 (Jul–Sep)</option>
            <option value={4}>Q4 (Oct–Dec)</option>
          </select>
        )}
      </CardBody>
    </Card>
  );
}

const tooltipStyle = { borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 };

export default function Reports() {
  const [tab, setTab] = useState(0);
  const tabKeys = ['bureau', 'region', 'institution', 'ageing', 'overlap'];
  const [bureauData, setBureauData] = useState([]);
  const [regionData, setRegionData] = useState([]);
  const [institutionData, setInstitutionData] = useState([]);
  const [ageingData, setAgeingData] = useState(null);
  const [overlapData, setOverlapData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState('all');
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [quarter, setQuarter] = useState(Math.ceil((new Date().getMonth() + 1) / 3));

  const periodParams = period !== 'all' ? { period, year, month, quarter } : {};
  const currentTab = tabKeys[tab];

  const loaders = {
    bureau: () => getBureauReport(periodParams).then((r) => setBureauData(r.data)),
    region: () => getRegionReport(periodParams).then((r) => setRegionData(r.data)),
    institution: () => getInstitutionReport(periodParams).then((r) => setInstitutionData(r.data)),
    ageing: () => getAgeingReport(periodParams).then((r) => setAgeingData(r.data)),
    overlap: () => getOverlapReport().then((r) => setOverlapData(r.data)),
  };

  const loadTab = () => {
    setLoading(true);
    loaders[currentTab]?.().finally(() => setLoading(false));
  };

  useEffect(() => { loadTab(); }, [tab]);
  useEffect(() => { if (currentTab !== 'overlap') loadTab(); }, [period, year, month, quarter]);

  const periodProps = { period, setPeriod, year, setYear, month, setMonth, quarter, setQuarter };

  const bureauCols = [
    { header: 'Bureau/Cell', key: 'assigned_bureau' },
    { header: 'Total', key: 'total' },
    { header: 'Pending', key: 'pending' },
    { header: 'Under Process', key: 'under_process' },
    { header: 'Transferred', key: 'transferred' },
    { header: 'Escalated', key: 'escalated' },
    { header: 'Disposed', key: 'disposed' },
    { header: 'SLA Breached', key: 'sla_breached' },
    { header: 'Disposal Rate %', key: 'disposal_rate' },
  ];

  const regionCols = [
    { header: 'Region', key: 'region' },
    { header: 'Total', key: 'total' },
    { header: 'Pending', key: 'pending' },
    { header: 'Disposed', key: 'disposed' },
    { header: 'SLA Breached', key: 'sla_breached' },
    { header: 'Disposal Rate %', key: 'disposal_rate' },
  ];

  const instCols = [
    { header: 'Institution', key: 'name' },
    { header: 'AICTE ID', key: 'aicte_id' },
    { header: 'Region', key: 'region' },
    { header: 'Total', key: 'total_complaints' },
    { header: 'Pending', key: 'pending' },
    { header: 'Disposed', key: 'disposed' },
    { header: 'SLA Breached', key: 'sla_breached' },
  ];

  const bureauContent = loading ? <SkeletonTable /> : (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <PeriodSelector {...periodProps} />
        <ExportDropdown
          onCSV={() => downloadCSV(bureauCols, bureauData, 'bureau-report.csv')}
          onPDF={() => downloadPDF('Bureau-wise Report', bureauCols, bureauData, 'bureau-report.pdf')}
        />
      </div>
      <Card className="overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-brand-500 to-brand-400" />
        <CardBody>
          <p className="text-sm font-semibold text-slate-800 mb-4">Bureau / Cell Performance</p>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={bureauData} margin={{ left: -20 }}>
              <XAxis dataKey="assigned_bureau" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="total" name="Total" fill="#c7d2fe" radius={[4, 4, 0, 0]} />
              <Bar dataKey="disposed" name="Disposed" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="sla_breached" name="SLA Breached" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
      <DataTable
        columns={[
          { key: 'assigned_bureau', label: 'Bureau/Cell', render: (r) => <span className="font-medium">{r.assigned_bureau}</span> },
          { key: 'total', label: 'Total', render: (r) => <span className="font-semibold">{r.total}</span> },
          { key: 'pending', label: 'Pending', render: (r) => <span className="text-amber-600">{r.pending}</span> },
          { key: 'under_process', label: 'In Progress', render: (r) => <span className="text-blue-600">{r.under_process}</span> },
          { key: 'transferred', label: 'Transferred', render: (r) => <span className="text-purple-600">{r.transferred}</span> },
          { key: 'escalated', label: 'Escalated', render: (r) => <span className="text-red-600">{r.escalated}</span> },
          { key: 'disposed', label: 'Disposed', render: (r) => <span className="text-emerald-600">{r.disposed}</span> },
          { key: 'sla_breached', label: 'SLA Breached', render: (r) => <span className="text-red-700 font-semibold">{r.sla_breached}</span> },
          { key: 'disposal_rate', label: 'Rate', render: (r) => `${r.disposal_rate}%` },
        ]}
        data={bureauData}
        pageSize={20}
      />
    </div>
  );

  const regionContent = loading ? <SkeletonTable /> : (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <PeriodSelector {...periodProps} />
        <ExportDropdown
          onCSV={() => downloadCSV(regionCols, regionData, 'region-report.csv')}
          onPDF={() => downloadPDF('Region-wise Report', regionCols, regionData, 'region-report.pdf')}
        />
      </div>
      <Card className="overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-violet-500 to-purple-400" />
        <CardBody>
          <p className="text-sm font-semibold text-slate-800 mb-4">Region-wise Case Distribution</p>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={regionData} margin={{ left: -20 }}>
              <XAxis dataKey="region" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]}>
                {regionData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
      <DataTable
        columns={[
          { key: 'region', label: 'Region', render: (r) => <span className="font-medium">{r.region || 'N/A'}</span> },
          { key: 'total', label: 'Total', render: (r) => <span className="font-semibold">{r.total}</span> },
          { key: 'pending', label: 'Pending', render: (r) => <span className="text-amber-600">{r.pending}</span> },
          { key: 'disposed', label: 'Disposed', render: (r) => <span className="text-emerald-600">{r.disposed}</span> },
          { key: 'sla_breached', label: 'SLA Breached', render: (r) => <span className="text-red-700 font-semibold">{r.sla_breached}</span> },
          { key: 'disposal_rate', label: 'Rate', render: (r) => `${r.disposal_rate}%` },
        ]}
        data={regionData}
        pageSize={20}
      />
    </div>
  );

  const institutionContent = loading ? <SkeletonTable /> : (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <PeriodSelector {...periodProps} />
        <ExportDropdown
          onCSV={() => downloadCSV(instCols, institutionData, 'institution-report.csv')}
          onPDF={() => downloadPDF('Institution-wise Report', instCols, institutionData, 'institution-report.pdf')}
        />
      </div>
      <DataTable
        columns={[
          { key: 'name', label: 'Institution', render: (r) => (
            <Link to={`/institutions/${r.id}`} className="font-medium text-brand-600 hover:text-brand-700 hover:underline">{r.name}</Link>
          )},
          { key: 'aicte_id', label: 'AICTE ID', render: (r) => <span className="text-slate-500">{r.aicte_id}</span> },
          { key: 'region', label: 'Region' },
          { key: 'total_complaints', label: 'Total', render: (r) => <span className="font-semibold">{r.total_complaints}</span> },
          { key: 'pending', label: 'Pending', render: (r) => <span className="text-amber-600">{r.pending}</span> },
          { key: 'disposed', label: 'Disposed', render: (r) => <span className="text-emerald-600">{r.disposed}</span> },
          { key: 'sla_breached', label: 'SLA Breached', render: (r) => <span className="text-red-700 font-semibold">{r.sla_breached}</span> },
          { key: 'last_complaint_date', label: 'Last Complaint', render: (r) => (
            <span className="text-slate-400">{r.last_complaint_date ? new Date(r.last_complaint_date).toLocaleDateString() : '—'}</span>
          )},
        ]}
        data={institutionData}
        pageSize={15}
      />
    </div>
  );

  const ageingContent = loading ? <SkeletonTable /> : ageingData && (
    <div className="space-y-5 animate-fade-in">
      <PeriodSelector {...periodProps} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={CheckCircle} label="Within 7 days" value={ageingData.within_7_days || 0} color="green" />
        <StatCard icon={Clock} label="8 – 30 days" value={ageingData.days_8_to_30 || 0} color="amber" />
        <StatCard icon={Timer} label="31 – 60 days" value={ageingData.days_31_to_60 || 0} color="orange" />
        <StatCard icon={AlertTriangle} label="Over 60 days" value={ageingData.over_60_days || 0} color="red" />
      </div>
      <Card className="overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-amber-500 to-orange-400" />
        <CardBody>
          <p className="text-sm font-semibold text-slate-800 mb-4">Pending Case Age Distribution</p>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              data={[
                { name: '≤ 7 days', value: parseInt(ageingData.within_7_days || 0) },
                { name: '8-30 days', value: parseInt(ageingData.days_8_to_30 || 0) },
                { name: '31-60 days', value: parseInt(ageingData.days_31_to_60 || 0) },
                { name: '> 60 days', value: parseInt(ageingData.over_60_days || 0) },
              ]}
              margin={{ left: -20 }}
            >
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Cases" radius={[6, 6, 0, 0]}>
                {['#10b981', '#f59e0b', '#f97316', '#ef4444'].map((c, i) => (
                  <Cell key={i} fill={c} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
    </div>
  );

  const overlapContent = loading ? <SkeletonTable /> : (
    <div className="space-y-5 animate-fade-in">
      <div className="flex justify-end">
        <ExportDropdown
          onCSV={() => downloadCSV(
            [
              { header: 'Institution', key: 'institution_name' },
              { header: 'Case 1', key: 'case1_id' },
              { header: 'Bureau 1', key: 'bureau1' },
              { header: 'Case 2', key: 'case2_id' },
              { header: 'Bureau 2', key: 'bureau2' },
              { header: 'Match Type', key: 'match_type' },
              { header: 'Status', key: 'status_label' },
            ],
            overlapData.map((r) => ({ ...r, status_label: r.is_resolved ? 'Resolved' : 'Active' })),
            'overlap-report.csv'
          )}
          onPDF={() => downloadPDF(
            'Overlap Report',
            [
              { header: 'Institution', key: 'institution_name' },
              { header: 'Case 1', key: 'case1_id' },
              { header: 'Case 2', key: 'case2_id' },
              { header: 'Status', key: 'status_label' },
            ],
            overlapData.map((r) => ({ ...r, status_label: r.is_resolved ? 'Resolved' : 'Active' })),
            'overlap-report.pdf'
          )}
        />
      </div>
      <DataTable
        columns={[
          { key: 'institution_name', label: 'Institution', render: (r) => <span className="font-medium">{r.institution_name}</span> },
          { key: 'case1_id', label: 'Case 1', render: (r) => <span className="text-brand-600">{r.case1_id}</span> },
          { key: 'bureau1', label: 'Bureau 1' },
          { key: 'case2_id', label: 'Case 2', render: (r) => <span className="text-brand-600">{r.case2_id}</span> },
          { key: 'bureau2', label: 'Bureau 2' },
          { key: 'detected_at', label: 'Detected', render: (r) => (
            <span className="text-slate-400">{new Date(r.detected_at).toLocaleDateString()}</span>
          )},
          { key: 'is_resolved', label: 'Status', render: (r) => (
            r.is_resolved
              ? <Badge color="green">Resolved</Badge>
              : <Badge color="orange">Active</Badge>
          )},
          { key: 'resolved_by', label: 'Resolved By', render: (r) => <span className="text-slate-500">{r.resolved_by || '—'}</span> },
        ]}
        data={overlapData}
        pageSize={15}
        emptyTitle="No overlap data"
      />
    </div>
  );

  const reportTabs = [
    { label: 'Bureau-wise', content: bureauContent },
    { label: 'Region-wise', content: regionContent },
    { label: 'Institution-wise', content: institutionContent },
    { label: 'Ageing Analysis', content: ageingContent },
    { label: 'Overlap Report', content: overlapContent },
  ];

  return (
    <div className="max-w-6xl mx-auto animate-fade-in">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Comprehensive data-driven insights on complaint management"
      />
      <Tabs tabs={reportTabs} onChange={(i) => setTab(i)} />
    </div>
  );
}
