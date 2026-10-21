const pool = require('../config/db');

const getDashboardStats = async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE status = 'under_process') AS under_process,
        COUNT(*) FILTER (WHERE status = 'transferred') AS transferred,
        COUNT(*) FILTER (WHERE status = 'escalated') AS escalated,
        COUNT(*) FILTER (WHERE status = 'disposed') AS disposed,
        COUNT(*) FILTER (WHERE expected_disposal_date < NOW() AND status NOT IN ('disposed')) AS sla_breached
      FROM complaints
    `);

    const byBureau = await pool.query(`
      SELECT assigned_bureau, COUNT(*) as total,
             COUNT(*) FILTER (WHERE status != 'disposed') as active
      FROM complaints GROUP BY assigned_bureau ORDER BY total DESC
    `);

    const byRegion = await pool.query(`
      SELECT i.region, COUNT(*) as total,
             COUNT(*) FILTER (WHERE c.status != 'disposed') as active
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      GROUP BY i.region ORDER BY total DESC
    `);

    const overlapCount = await pool.query(
      'SELECT COUNT(*) as count FROM overlap_flags WHERE is_resolved = FALSE'
    );

    const recentActivity = await pool.query(`
      SELECT c.case_id, c.status, c.updated_at, c.assigned_bureau, i.name as institution_name
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ORDER BY c.updated_at DESC LIMIT 8
    `);

    const slaBreaching = await pool.query(`
      SELECT c.case_id, c.status, c.expected_disposal_date, c.assigned_bureau, i.name as institution_name,
             NOW()::date - c.expected_disposal_date::date as days_overdue
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      WHERE c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed')
      ORDER BY c.expected_disposal_date ASC LIMIT 10
    `);

    const pendingReminders = await pool.query(`
      SELECT c.id, c.case_id, c.status, c.date_of_receipt, c.assigned_bureau, c.priority,
             i.name as institution_name,
             NOW()::date - c.date_of_receipt::date as days_pending
      FROM complaints c
      JOIN institutions i ON c.institution_id = i.id
      WHERE c.status IN ('pending', 'under_process')
        AND NOW()::date - c.date_of_receipt::date >= 15
      ORDER BY days_pending DESC
      LIMIT 10
    `);

    res.json({
      stats: stats.rows[0],
      byBureau: byBureau.rows,
      byRegion: byRegion.rows,
      overlapCount: parseInt(overlapCount.rows[0].count),
      recentActivity: recentActivity.rows,
      slaBreaching: slaBreaching.rows,
      pendingReminders: pendingReminders.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = { getDashboardStats };
