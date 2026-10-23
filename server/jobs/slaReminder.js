const cron = require('node-cron');
const pool = require('../config/db');

// Runs every day at 8:00 AM — notifies assigned officers of cases due within 3 days
const startSlaReminderJob = () => {
  cron.schedule('0 8 * * *', async () => {
    console.log('[SLA Reminder] Running daily SLA check...');
    try {
      // Cases due within the next 3 days that are still active
      const { rows: cases } = await pool.query(`
        SELECT c.id, c.case_id, c.assigned_officer, c.assigned_bureau,
               c.expected_disposal_date,
               (c.expected_disposal_date::date - NOW()::date) AS days_remaining,
               i.name AS institution_name
        FROM complaints c
        JOIN institutions i ON c.institution_id = i.id
        WHERE c.status NOT IN ('disposed')
          AND c.expected_disposal_date IS NOT NULL
          AND c.expected_disposal_date::date BETWEEN NOW()::date AND (NOW() + INTERVAL '3 days')::date
          AND c.assigned_officer IS NOT NULL
      `);

      if (cases.length === 0) {
        console.log('[SLA Reminder] No cases approaching deadline today.');
        return;
      }

      let sent = 0;
      for (const c of cases) {
        const days = parseInt(c.days_remaining);
        const label = days === 0 ? 'TODAY' : `in ${days} day${days !== 1 ? 's' : ''}`;
        const msg = `SLA Reminder: Case ${c.case_id} for "${c.institution_name}" is due ${label} (${new Date(c.expected_disposal_date).toLocaleDateString()}).`;

        // Skip if an unread reminder for this case was already sent today
        const { rows: existing } = await pool.query(
          `SELECT id FROM notifications
           WHERE user_id = $1 AND complaint_id = $2 AND type = 'sla_reminder'
             AND created_at::date = NOW()::date`,
          [c.assigned_officer, c.id]
        );
        if (existing.length > 0) continue;

        await pool.query(
          'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
          [c.assigned_officer, msg, 'sla_reminder', c.id]
        );
        sent++;
      }

      console.log(`[SLA Reminder] Sent ${sent} reminder(s) for ${cases.length} case(s) approaching deadline.`);
    } catch (err) {
      console.error('[SLA Reminder] Job failed:', err.message);
    }
  });

  console.log('[SLA Reminder] Daily 8 AM reminder job scheduled.');
};

module.exports = { startSlaReminderJob };
