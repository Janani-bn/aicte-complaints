export const STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_process', label: 'Under Process' },
  { value: 'transferred', label: 'Transferred' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'disposed', label: 'Disposed' },
];

export const BUREAUS = [
  'Administration Bureau',
  'Finance Bureau',
  'Academic Bureau',
  'Planning Bureau',
  'Research Bureau',
  'Examination Bureau',
  'Approval Bureau',
];

export const REGIONS = [
  'Northern Region',
  'Southern Region',
  'Western Region',
  'Eastern Region',
  'Central Region',
  'North-West Region',
  'South-West Region',
];

export const CATEGORIES = [
  'Fee Related',
  'Infrastructure',
  'Faculty Related',
  'Examination',
  'Ragging',
  'Admission',
  'Others',
];

export const STATUS_COLORS = {
  pending: { bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-500' },
  under_process: { bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-500' },
  transferred: { bg: 'bg-purple-50', text: 'text-purple-700', dot: 'bg-purple-500' },
  escalated: { bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' },
  disposed: { bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' },
};

export const STATUS_LABELS = {
  pending: 'Pending',
  under_process: 'Under Process',
  transferred: 'Transferred',
  escalated: 'Escalated',
  disposed: 'Disposed',
};
