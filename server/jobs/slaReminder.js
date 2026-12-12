const cron = require('node-cron');
const pool = require('../config/db');
const { DEADLINE_WINDOW_DAYS } = require('../config/constants');

// Deadline monitoring. Runs daily at 08:00 and can be triggered manually by an
// admin (POST /api/admin/run-deadline-check).
//
// Covers:
//   - cases due within DEADLINE_WINDOW_DAYS days  -> assigned officer
//   - overdue cases                                -> assigned officer + bureau officers + admins + senior management
//   - active cases with no assigned officer        -> bureau administrators
//
// Unassigned cases are never excluded. Duplicate notifications are prevented by
// checking for an existing row of the same type for the same user, case and day.

const insertOnce = async (userId, complaintId, type, message, client = pool) => {
  const { rows } = await client.query(
    `SELECT id FROM notifications
     WHERE user_id = $1 AND complaint_id = $2 AND type = $3 AND created_at::date = NOW()::date
     LIMIT 1`,
    [userId, complaintId, type]
  );
  if (rows.length > 0) return false;
  await client.query(
    'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
    [userId, message, type, complaintId]
  );
  return true;
};

const bureauOfficers = async (bureau) => {
  const { rows } = await pool.query(
    `SELECT id FROM users WHERE is_active IS NOT FALSE AND (
       (role = 'rb_officer' AND $1 = 'RB')
       OR (role = 'pgrc_officer' AND $1 = 'PGRC')
       OR (role = 'bureau_officer' AND bureau_cell = $1)
     )`, [bureau]
  );
  return rows.map((r) => r.id);
};

const globalAdministrators = async () => {
  const { rows } = await pool.query(
    "SELECT id FROM users WHERE is_active IS NOT FALSE AND role IN ('admin','senior_management')"
  );
  return rows.map((r) => r.id);
};

const runSlaCheck = async () => {
  const { rows: cases } = await pool.query(`
    SELECT c.id, c.case_id, c.assigned_officer, c.assigned_bureau, c.expected_disposal_date,
           (c.expected_disposal_date::date - NOW()::date) AS days_remaining,
           i.name AS institution_name
    FROM complaints c
    JOIN institutions i ON c.institution_id = i.id
    WHERE c.status NOT IN ('disposed')
      AND c.expected_disposal_date IS NOT NULL
  `);

  const adminIds = await globalAdministrators();
  const summary = { due_soon: 0, overdue: 0, unassigned: 0, notifications: 0 };
  const bureauCache = new Map();
  const officersFor = async (bureau) => {
    if (!bureauCache.has(bureau)) bureauCache.set(bureau, await bureauOfficers(bureau));
    return bureauCache.get(bureau);
  };

  for (const c of cases) {
    const days = parseInt(c.days_remaining, 10);

    if (days < 0) {
      summary.overdue++;
      const targets = new Set();
      if (c.assigned_officer) targets.add(c.assigned_officer);
      (await officersFor(c.assigned_bureau)).forEach((id) => targets.add(id));
      adminIds.forEach((id) => targets.add(id));
      const msg = `Overdue: Case ${c.case_id} for "${c.institution_name}" is ${Math.abs(days)} day(s) past its disposal date (${new Date(c.expected_disposal_date).toLocaleDateString()}).`;
      for (const uid of targets) {
        if (await insertOnce(uid, c.id, 'overdue', msg)) summary.notifications++;
      }
    } else if (days <= DEADLINE_WINDOW_DAYS) {
      summary.due_soon++;
      const label = days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`;
      const msg = `Deadline Alert: Case ${c.case_id} for "${c.institution_name}" is due ${label} (${new Date(c.expected_disposal_date).toLocaleDateString()}).`;
      const targets = c.assigned_officer
        ? [c.assigned_officer, ...(await officersFor(c.assigned_bureau))]
        : [...(await officersFor(c.assigned_bureau)), ...adminIds];
      for (const uid of targets) {
        if (await insertOnce(uid, c.id, 'sla_reminder', msg)) summary.notifications++;
      }
    }

    if (!c.assigned_officer) {
      summary.unassigned++;
      const msg = `Unassigned case approaching monitoring: ${c.case_id} for "${c.institution_name}" (${c.assigned_bureau}) has no assigned officer. Due ${new Date(c.expected_disposal_date).toLocaleDateString()}.`;
      const targets = [...(await officersFor(c.assigned_bureau)), ...adminIds];
      for (const uid of targets) {
        if (await insertOnce(uid, c.id, 'unassigned_deadline', msg)) summary.notifications++;
      }
    }
  }

  return { cases_checked: cases.length, ...summary };
};

const startSlaReminderJob = () => {
  cron.schedule('0 8 * * *', async () => {
    console.log('[Deadline Monitor] Running daily deadline check...');
    try {
      const result = await runSlaCheck();
      console.log('[Deadline Monitor]', JSON.stringify(result));
    } catch (err) {
      console.error('[Deadline Monitor] Job failed:', err.message);
    }
  });
  console.log('[Deadline Monitor] Daily 8 AM deadline job scheduled.');
};

module.exports = { startSlaReminderJob, runSlaCheck };
