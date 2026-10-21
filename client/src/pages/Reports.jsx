import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBureauReport, getRegionReport, getInstitutionReport, getAgeingReport, getOverlapReport } from '../api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const currentYear = new Date().getFullYear();
const YEARS = [currentYear, currentYear - 1, currentYear - 2];

export default function Reports() {
  const [tab, setTab] = useState('bureau');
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

  const loadBureau = () => {
    setLoading(true);
    const params = period !== 'all' ? { period, year, month, quarter } : {};
    getBureauReport(params).then(r => setBureauData(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    const loaders = {
      bureau: loadBureau,
      region: () => getRegionReport().then(r => setRegionData(r.data)).finally(() => setLoading(false)),
      institution: () => getInstitutionReport().then(r => setInstitutionData(r.data)).finally(() => setLoading(false)),
      ageing: () => getAgeingReport().then(r => setAgeingData(r.data)).finally(() => setLoading(false)),
      overlap: () => getOverlapReport().then(r => setOverlapData(r.data)).finally(() => setLoading(false)),
    };
    loaders[tab]?.();
  }, [tab]);

  useEffect(() => {
    if (tab === 'bureau') loadBureau();
  }, [period, year, month, quarter]);

  const tabs = [
    { key: 'bureau', label: 'Bureau-wise' },
    { key: 'region', label: 'Region-wise' },
    { key: 'institution', label: 'Institution-wise' },
    { key: 'ageing', label: 'Ageing Analysis' },
    { key: 'overlap', label: 'Overlap Report' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Reports & Analytics</h1>
        <p className="text-gray-500 text-sm mb-6">Comprehensive data-driven insights on complaint management</p>

        <div className="flex gap-2 mb-6 flex-wrap border-b">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`pb-2 px-3 text-sm font-medium border-b-2 -mb-px transition
                ${tab === t.key ? 'border-indigo-700 text-indigo-700' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
              {t.label}
            </button>
          ))}
        </div>

        {loading ? <div className="text-center text-gray-400 py-16">Loading report...</div> : (
          <>
            {tab === 'bureau' && (
              <div className="space-y-5">
                <div className="bg-white rounded-xl border shadow-sm p-4 flex flex-wrap items-center gap-3">
                  <span className="text-sm font-medium text-gray-600">Period:</span>
                  {['all', 'monthly', 'quarterly', 'yearly'].map(p => (
                    <button key={p} onClick={() => setPeriod(p)}
                      className={`px-3 py-1 rounded-full text-sm font-medium transition capitalize
                        ${period === p ? 'bg-indigo-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                      {p === 'all' ? 'All Time' : p}
                    </button>
                  ))}
                  {period !== 'all' && (
                    <select value={year} onChange={e => setYear(e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                      {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  )}
                  {period === 'monthly' && (
                    <select value={month} onChange={e => setMonth(e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                      {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                    </select>
                  )}
                  {period === 'quarterly' && (
                    <select value={quarter} onChange={e => setQuarter(e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                      <option value={1}>Q1 (Jan–Mar)</option>
                      <option value={2}>Q2 (Apr–Jun)</option>
                      <option value={3}>Q3 (Jul–Sep)</option>
                      <option value={4}>Q4 (Oct–Dec)</option>
                    </select>
                  )}
                </div>
                <div className="bg-white rounded-xl border shadow-sm p-5">
                  <p className="text-sm font-semibold text-gray-700 mb-4">Bureau / Cell Performance</p>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={bureauData} margin={{ left: -20 }}>
                      <XAxis dataKey="assigned_bureau" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="total" name="Total" fill="#c7d2fe" radius={[4,4,0,0]} />
                      <Bar dataKey="disposed" name="Disposed" fill="#10b981" radius={[4,4,0,0]} />
                      <Bar dataKey="sla_breached" name="SLA Breached" fill="#ef4444" radius={[4,4,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>{['Bureau/Cell','Total','Pending','Under Process','Transferred','Escalated','Disposed','SLA Breached','Disposal Rate'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody>
                      {bureauData.map((r, i) => (
                        <tr key={i} className="border-t hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-gray-800">{r.assigned_bureau}</td>
                          <td className="px-4 py-3">{r.total}</td>
                          <td className="px-4 py-3 text-yellow-600">{r.pending}</td>
                          <td className="px-4 py-3 text-blue-600">{r.under_process}</td>
                          <td className="px-4 py-3 text-purple-600">{r.transferred}</td>
                          <td className="px-4 py-3 text-red-600">{r.escalated}</td>
                          <td className="px-4 py-3 text-green-600">{r.disposed}</td>
                          <td className="px-4 py-3 text-red-700 font-semibold">{r.sla_breached}</td>
                          <td className="px-4 py-3">{r.disposal_rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'region' && (
              <div className="space-y-5">
                <div className="bg-white rounded-xl border shadow-sm p-5">
                  <p className="text-sm font-semibold text-gray-700 mb-4">Region-wise Case Distribution</p>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={regionData} margin={{ left: -20 }}>
                      <XAxis dataKey="region" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="total" name="Total" fill="#4f46e5" radius={[4,4,0,0]}>
                        {regionData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>{['Region','Total','Pending','Disposed','SLA Breached','Disposal Rate'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody>
                      {regionData.map((r, i) => (
                        <tr key={i} className="border-t hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-gray-800">{r.region || 'N/A'}</td>
                          <td className="px-4 py-3">{r.total}</td>
                          <td className="px-4 py-3 text-yellow-600">{r.pending}</td>
                          <td className="px-4 py-3 text-green-600">{r.disposed}</td>
                          <td className="px-4 py-3 text-red-700 font-semibold">{r.sla_breached}</td>
                          <td className="px-4 py-3">{r.disposal_rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'institution' && (
              <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>{['Institution','AICTE ID','Region','Total','Pending','Disposed','SLA Breached','Last Complaint'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {institutionData.map((r, i) => (
                      <tr key={i} className="border-t hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-indigo-700">
                        <Link to={`/institutions/${r.id}`} className="hover:underline">{r.name}</Link>
                      </td>
                        <td className="px-4 py-3 text-gray-500">{r.aicte_id}</td>
                        <td className="px-4 py-3">{r.region}</td>
                        <td className="px-4 py-3 font-semibold">{r.total_complaints}</td>
                        <td className="px-4 py-3 text-yellow-600">{r.pending}</td>
                        <td className="px-4 py-3 text-green-600">{r.disposed}</td>
                        <td className="px-4 py-3 text-red-700 font-semibold">{r.sla_breached}</td>
                        <td className="px-4 py-3 text-gray-400">{r.last_complaint_date ? new Date(r.last_complaint_date).toLocaleDateString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'ageing' && ageingData && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Within 7 days', value: ageingData.within_7_days, color: 'text-green-600 bg-green-50' },
                    { label: '8 – 30 days', value: ageingData.days_8_to_30, color: 'text-yellow-600 bg-yellow-50' },
                    { label: '31 – 60 days', value: ageingData.days_31_to_60, color: 'text-orange-600 bg-orange-50' },
                    { label: 'Over 60 days', value: ageingData.over_60_days, color: 'text-red-700 bg-red-50' },
                  ].map(s => (
                    <div key={s.label} className={`rounded-xl border p-5 text-center ${s.color}`}>
                      <p className="text-xs font-medium mb-2">{s.label}</p>
                      <p className="text-3xl font-bold">{s.value || 0}</p>
                      <p className="text-xs mt-1">active cases</p>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-xl border shadow-sm p-5">
                  <p className="text-sm font-semibold text-gray-700 mb-4">Pending Case Age Distribution</p>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={[
                      { name: '≤ 7 days', value: parseInt(ageingData.within_7_days || 0) },
                      { name: '8-30 days', value: parseInt(ageingData.days_8_to_30 || 0) },
                      { name: '31-60 days', value: parseInt(ageingData.days_31_to_60 || 0) },
                      { name: '> 60 days', value: parseInt(ageingData.over_60_days || 0) },
                    ]} margin={{ left: -20 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Cases" radius={[4,4,0,0]}>
                        {['#10b981','#f59e0b','#f97316','#ef4444'].map((c, i) => <Cell key={i} fill={c} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {tab === 'overlap' && (
              <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>{['Institution','Case 1','Bureau 1','Case 2','Bureau 2','Detected','Status','Resolved By'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {overlapData.map((r, i) => (
                      <tr key={i} className={`border-t hover:bg-gray-50 ${!r.is_resolved ? 'bg-orange-50' : ''}`}>
                        <td className="px-4 py-3 font-medium text-gray-800">{r.institution_name}</td>
                        <td className="px-4 py-3 text-indigo-600">{r.case1_id}</td>
                        <td className="px-4 py-3">{r.bureau1}</td>
                        <td className="px-4 py-3 text-indigo-600">{r.case2_id}</td>
                        <td className="px-4 py-3">{r.bureau2}</td>
                        <td className="px-4 py-3 text-gray-400">{new Date(r.detected_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3">
                          {r.is_resolved
                            ? <span className="text-green-600 font-medium">Resolved</span>
                            : <span className="text-orange-600 font-medium">Active</span>}
                        </td>
                        <td className="px-4 py-3 text-gray-500">{r.resolved_by || '—'}</td>
                      </tr>
                    ))}
                    {overlapData.length === 0 && (
                      <tr><td colSpan={8} className="text-center py-8 text-gray-400">No overlap data</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
