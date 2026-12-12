// Canonical reference data for the AICTE complaint portal.
// BUREAUS is the authoritative list of Bureaus/Cells a case can be assigned or
// transferred to. RB (Regional Bureau) and PGRC (Public Grievance Redressal Cell)
// are first-class here; the API also unions any values already present in the DB
// so legacy spellings keep working.

const BUREAUS = [
  'RB',
  'PGRC',
  'Administration Bureau',
  'Finance Bureau',
  'Academic Bureau',
  'Planning Bureau',
  'Research Bureau',
  'Examination Bureau',
  'Approval Bureau',
];

// The two bureaus whose cases must be coordinated when they overlap.
const OVERLAP_BUREAUS = ['RB', 'PGRC'];

// The five statuses the database enforces. Never invent new ones.
const STATUSES = ['pending', 'under_process', 'transferred', 'escalated', 'disposed'];

const STATUS_LABELS = {
  pending: 'Pending',
  under_process: 'Under Process',
  transferred: 'Transferred',
  escalated: 'Escalated',
  disposed: 'Disposed',
};

const REGIONS = [
  'Northern Region',
  'Southern Region',
  'Western Region',
  'Eastern Region',
  'Central Region',
  'North-West Region',
  'South-West Region',
];

const CATEGORIES = [
  'Fee Related',
  'Infrastructure',
  'Faculty Related',
  'Examination',
  'Ragging',
  'Admission',
  'Others',
];

const ROLES = ['admin', 'rb_officer', 'pgrc_officer', 'bureau_officer', 'regional_officer', 'senior_management'];

// Roles allowed to change a case (mirrors the existing route guard).
const WRITE_ROLES = ['admin', 'rb_officer', 'pgrc_officer', 'bureau_officer', 'regional_officer'];

// Roles allowed to set a lead bureau / record coordination decisions.
const COORDINATION_ROLES = ['admin', 'rb_officer', 'pgrc_officer'];

const READ_ONLY_ROLES = ['senior_management'];

const DEADLINE_WINDOW_DAYS = 3;

module.exports = {
  BUREAUS,
  OVERLAP_BUREAUS,
  STATUSES,
  STATUS_LABELS,
  REGIONS,
  CATEGORIES,
  ROLES,
  WRITE_ROLES,
  COORDINATION_ROLES,
  READ_ONLY_ROLES,
  DEADLINE_WINDOW_DAYS,
};
