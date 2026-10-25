const pool = require('../config/db');
const bcrypt = require('bcryptjs');

const getUsers = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email, role, bureau_cell, region, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const updateUser = async (req, res) => {
  const { id } = req.params;
  const { name, role, bureau_cell, region } = req.body;
  try {
    const result = await pool.query(
      `UPDATE users SET name = COALESCE($1, name), role = COALESCE($2, role),
       bureau_cell = COALESCE($3, bureau_cell), region = COALESCE($4, region)
       WHERE id = $5 RETURNING id, name, email, role, bureau_cell, region, is_active`,
      [name, role, bureau_cell, region, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'User not found.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const toggleUserActive = async (req, res) => {
  const { id } = req.params;
  try {
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ message: 'Cannot deactivate your own account.' });
    }
    const result = await pool.query(
      'UPDATE users SET is_active = NOT is_active WHERE id = $1 RETURNING id, name, email, role, is_active',
      [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'User not found.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const resetUserPassword = async (req, res) => {
  const { id } = req.params;
  const { password } = req.body;
  try {
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'UPDATE users SET password = $1 WHERE id = $2 RETURNING id, name, email',
      [hashed, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'User not found.' });
    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const buildScope = (role, bureau_cell, region) => {
  if (role === 'rb_officer') return { cond: "c.assigned_bureau = 'RB'", params: [] };
  if (role === 'pgrc_officer') return { cond: "c.assigned_bureau = 'PGRC'", params: [] };
  if (role === 'bureau_officer' && bureau_cell) return { cond: 'c.assigned_bureau = $1', params: [bureau_cell] };
  if (role === 'regional_officer' && region) return { cond: 'i.region = $1', params: [region] };
  return { cond: null, params: [] };
};

const getDashboardStats = async (req, res) => {
  try {
    const { role, bureau_cell, region } = req.user;
    const scope = buildScope(role, bureau_cell, region);
    const w = scope.cond ? `WHERE ${scope.cond}` : '';
    const p = scope.params;

    const stats = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE c.status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE c.status = 'under_process') AS under_process,
        COUNT(*) FILTER (WHERE c.status = 'transferred') AS transferred,
        COUNT(*) FILTER (WHERE c.status = 'escalated') AS escalated,
        COUNT(*) FILTER (WHERE c.status = 'disposed') AS disposed,
        COUNT(*) FILTER (WHERE c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed')) AS sla_breached
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${w}
    `, p);

    const byBureau = await pool.query(`
      SELECT c.assigned_bureau, COUNT(*) as total,
             COUNT(*) FILTER (WHERE c.status != 'disposed') as active
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${w}
      GROUP BY c.assigned_bureau ORDER BY total DESC
    `, p);

    const byRegion = await pool.query(`
      SELECT i.region, COUNT(*) as total,
             COUNT(*) FILTER (WHERE c.status != 'disposed') as active
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${w}
      GROUP BY i.region ORDER BY total DESC
    `, p);

    const overlapCount = await pool.query(
      'SELECT COUNT(*) as count FROM overlap_flags WHERE is_resolved = FALSE'
    );

    const recentActivity = await pool.query(`
      SELECT c.case_id, c.id, c.status, c.updated_at, c.assigned_bureau, i.name as institution_name
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${w}
      ORDER BY c.updated_at DESC LIMIT 8
    `, p);

    const slaBreaching = await pool.query(`
      SELECT c.case_id, c.id, c.status, c.expected_disposal_date, c.assigned_bureau, i.name as institution_name,
             NOW()::date - c.expected_disposal_date::date as days_overdue
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${scope.cond ? `WHERE ${scope.cond} AND` : 'WHERE'} c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed')
      ORDER BY c.expected_disposal_date ASC LIMIT 10
    `, p);

    const pendingReminders = await pool.query(`
      SELECT c.id, c.case_id, c.status, c.date_of_receipt, c.assigned_bureau, c.priority,
             i.name as institution_name,
             NOW()::date - c.date_of_receipt::date as days_pending
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${scope.cond ? `WHERE ${scope.cond} AND` : 'WHERE'} c.status IN ('pending', 'under_process')
        AND NOW()::date - c.date_of_receipt::date >= 15
      ORDER BY days_pending DESC LIMIT 10
    `, p);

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

module.exports = { getDashboardStats, getUsers, updateUser, toggleUserActive, resetUserPassword };
