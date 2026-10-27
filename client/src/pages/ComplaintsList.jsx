import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getComplaints } from '../api';
import { BUREAUS, CATEGORIES, REGIONS, STATUSES } from '../constants';
import StatusBadge from '../components/StatusBadge';
import { PageHeader, Button, Card, CardBody, Select, EmptyState, Badge } from '../components/ui';
import { SkeletonCard } from '../components/ui/LoadingSkeleton';
import { FilePlus, Search, SlidersHorizontal, X, FileText, Calendar, User } from 'lucide-react';

export default function ComplaintsList() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    status: '', bureau: '', region: '', category: '', date_from: '', date_to: '',
  });

  const load = useCallback(() => {
    setLoading(true);
    getComplaints(filters).then((r) => setComplaints(r.data)).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (filters.search !== undefined) load();
    }, 400);
    return () => clearTimeout(timeout);
  }, [filters.search]);

  const f = (key, val) => setFilters((prev) => ({ ...prev, [key]: val }));

  const clearFilters = () => {
    const cleared = { search: '', status: '', bureau: '', region: '', category: '', date_from: '', date_to: '' };
    setFilters(cleared);
    setLoading(true);
    getComplaints(cleared).then((r) => setComplaints(r.data)).finally(() => setLoading(false));
  };

  const hasFilters = filters.status || filters.bureau || filters.region || filters.category || filters.date_from || filters.date_to;

  return (
    <div className="max-w-6xl mx-auto animate-fade-in">
      <PageHeader
        title="All Cases"
        subtitle={`${complaints.length} case${complaints.length !== 1 ? 's' : ''} found`}
        actions={
          <Button onClick={() => navigate('/complaints/new')}>
            <FilePlus size={16} />
            Register Case
          </Button>
        }
      />

      <Card className="mb-5">
        <CardBody className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                placeholder="Search institution, AICTE ID, case ID..."
                value={filters.search}
                onChange={(e) => f('search', e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-btn text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors"
              />
            </div>
            <Button
              variant={showFilters ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal size={16} />
              Filters
              {hasFilters && (
                <span className="w-2 h-2 rounded-full bg-brand-500" />
              )}
            </Button>
          </div>

          {showFilters && (
            <div className="animate-slide-up">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <Select value={filters.status} onChange={(e) => f('status', e.target.value)}>
                  <option value="">All Statuses</option>
                  {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </Select>
                <Select value={filters.bureau} onChange={(e) => f('bureau', e.target.value)}>
                  <option value="">All Bureaus</option>
                  {BUREAUS.map((b) => <option key={b} value={b}>{b}</option>)}
                </Select>
                <Select value={filters.region} onChange={(e) => f('region', e.target.value)}>
                  <option value="">All Regions</option>
                  {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </Select>
                <Select value={filters.category} onChange={(e) => f('category', e.target.value)}>
                  <option value="">All Categories</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">From</label>
                  <input
                    type="date"
                    value={filters.date_from}
                    onChange={(e) => f('date_from', e.target.value)}
                    className="w-full border border-slate-300 rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">To</label>
                  <input
                    type="date"
                    value={filters.date_to}
                    onChange={(e) => f('date_to', e.target.value)}
                    className="w-full border border-slate-300 rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
                  />
                </div>
                <Button onClick={load}>Apply Filters</Button>
                {hasFilters && (
                  <Button variant="ghost" onClick={clearFilters}>
                    <X size={14} />
                    Clear all
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : complaints.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No cases found"
          message="Try adjusting your search or filters"
        />
      ) : (
        <div className="space-y-2">
          {complaints.map((c) => (
            <Link
              to={`/complaints/${c.id}`}
              key={c.id}
              className={`block bg-white rounded-card border shadow-card p-4 hover:shadow-card-hover hover:-translate-y-px transition-all duration-150 ${
                c.sla_breached
                  ? 'border-l-4 border-l-red-400'
                  : c.has_overlap
                  ? 'border-l-4 border-l-orange-400'
                  : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-800">{c.institution_name}</span>
                    <span className="text-xs text-slate-400">{c.aicte_id}</span>
                    {c.sla_breached && <Badge color="red">SLA Breached</Badge>}
                    {c.has_overlap && <Badge color="orange">Overlap</Badge>}
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <FileText size={12} /> {c.case_id}
                    </span>
                    <span>{c.category}</span>
                    <span className="inline-flex items-center gap-1">
                      <User size={12} /> {c.assigned_bureau}
                    </span>
                    {c.officer_name && <span>{c.officer_name}</span>}
                  </div>
                  {c.last_action && (
                    <p className="text-xs text-slate-400 mt-1.5">Last: {c.last_action}</p>
                  )}
                  {c.next_action && (
                    <p className="text-xs text-brand-600 mt-0.5">Next: {c.next_action}</p>
                  )}
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <StatusBadge status={c.status} />
                  <p className="text-xs text-slate-400 flex items-center justify-end gap-1">
                    <Calendar size={11} />
                    {new Date(c.date_of_receipt).toLocaleDateString()}
                  </p>
                  {c.expected_disposal_date && (
                    <p className={`text-xs ${c.sla_breached ? 'text-red-500 font-medium' : 'text-slate-400'}`}>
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
  );
}
