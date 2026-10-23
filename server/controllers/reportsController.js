const pool = require('../config/db');

const bureauReport = async (req, res) => {
  const { period, year, month, quarter } = req.query;
  try {
    let dateFilter = '';
    const params = [];

    if (period === 'monthly' && year && month) {
      dateFilter = `WHERE EXTRACT(YEAR FROM date_of_receipt) = $1 AND EXTRACT(MONTH FROM date_of_receipt) = $2`;
      params.push(year, month);
    } else if (period === 'quarterly' && year && quarter) {
      const qStart = (parseInt(quarter) - 1) * 3 + 1;
      const qEnd = qStart + 2;
      dateFilter = `WHERE EXTRACT(YEAR FROM date_of_receipt) = $1 AND EXTRACT(MONTH FROM date_of_receipt) BETWEEN $2 AND $3`;
      params.push(year, qStart, qEnd);
    } else if (period === 'yearly' && year) {
      dateFilter = `WHERE EXTRACT(YEAR FROM date_of_receipt) = $1`;
      params.push(year);
    }

    const result = await pool.query(`
      SELECT assigned_bureau,
             COUNT(*) as total,
             COUNT(*) FILTER (WHERE status='pending') as pending,
             COUNT(*) FILTER (WHERE status='under_process') as under_process,
             COUNT(*) FILTER (WHERE status='transferred') as transferred,
             COUNT(*) FILTER (WHERE status='escalated') as escalated,
             COUNT(*) FILTER (WHERE status='disposed') as disposed,
             COUNT(*) FILTER (WHERE expected_disposal_date < NOW() AND status != 'disposed') as sla_breached,
             ROUND(COUNT(*) FILTER (WHERE status='disposed')::numeric / NULLIF(COUNT(*),0) * 100, 1) as disposal_rate
      FROM complaints
      ${dateFilter}
      GROUP BY assigned_bureau ORDER BY total DESC
    `, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const regionReport = async (req, res) => {
  const { period, year, month, quarter } = req.query;
  try {
    let dateFilter = '';
    const params = [];
    if (period === 'monthly' && year && month) {
      dateFilter = `WHERE EXTRACT(YEAR FROM c.date_of_receipt) = $1 AND EXTRACT(MONTH FROM c.date_of_receipt) = $2`;
      params.push(year, month);
    } else if (period === 'quarterly' && year && quarter) {
      const qStart = (parseInt(quarter) - 1) * 3 + 1;
      dateFilter = `WHERE EXTRACT(YEAR FROM c.date_of_receipt) = $1 AND EXTRACT(MONTH FROM c.date_of_receipt) BETWEEN $2 AND $3`;
      params.push(year, qStart, qStart + 2);
    } else if (period === 'yearly' && year) {
      dateFilter = `WHERE EXTRACT(YEAR FROM c.date_of_receipt) = $1`;
      params.push(year);
    }
    const result = await pool.query(`
      SELECT i.region,
             COUNT(*) as total,
             COUNT(*) FILTER (WHERE c.status='pending') as pending,
             COUNT(*) FILTER (WHERE c.status='disposed') as disposed,
             COUNT(*) FILTER (WHERE c.expected_disposal_date < NOW() AND c.status != 'disposed') as sla_breached,
             ROUND(COUNT(*) FILTER (WHERE c.status='disposed')::numeric / NULLIF(COUNT(*),0) * 100, 1) as disposal_rate
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      ${dateFilter}
      GROUP BY i.region ORDER BY total DESC
    `, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const institutionReport = async (req, res) => {
  const { period, year, month, quarter } = req.query;
  try {
    let joinFilter = '';
    const params = [];
    if (period === 'monthly' && year && month) {
      joinFilter = `AND EXTRACT(YEAR FROM c.date_of_receipt) = $1 AND EXTRACT(MONTH FROM c.date_of_receipt) = $2`;
      params.push(year, month);
    } else if (period === 'quarterly' && year && quarter) {
      const qStart = (parseInt(quarter) - 1) * 3 + 1;
      joinFilter = `AND EXTRACT(YEAR FROM c.date_of_receipt) = $1 AND EXTRACT(MONTH FROM c.date_of_receipt) BETWEEN $2 AND $3`;
      params.push(year, qStart, qStart + 2);
    } else if (period === 'yearly' && year) {
      joinFilter = `AND EXTRACT(YEAR FROM c.date_of_receipt) = $1`;
      params.push(year);
    }
    const result = await pool.query(`
      SELECT i.id, i.name, i.aicte_id, i.region,
             COUNT(c.id) as total_complaints,
             COUNT(c.id) FILTER (WHERE c.status='pending') as pending,
             COUNT(c.id) FILTER (WHERE c.status='disposed') as disposed,
             COUNT(c.id) FILTER (WHERE c.expected_disposal_date < NOW() AND c.status != 'disposed') as sla_breached,
             MAX(c.submitted_at) as last_complaint_date
      FROM institutions i
      LEFT JOIN complaints c ON i.id = c.institution_id ${joinFilter}
      GROUP BY i.id, i.name, i.aicte_id, i.region
      ORDER BY total_complaints DESC
    `, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const ageingReport = async (req, res) => {
  const { period, year, month, quarter } = req.query;
  try {
    let dateFilter = "WHERE status != 'disposed'";
    const params = [];
    if (period === 'monthly' && year && month) {
      dateFilter += ` AND EXTRACT(YEAR FROM date_of_receipt) = $1 AND EXTRACT(MONTH FROM date_of_receipt) = $2`;
      params.push(year, month);
    } else if (period === 'quarterly' && year && quarter) {
      const qStart = (parseInt(quarter) - 1) * 3 + 1;
      dateFilter += ` AND EXTRACT(YEAR FROM date_of_receipt) = $1 AND EXTRACT(MONTH FROM date_of_receipt) BETWEEN $2 AND $3`;
      params.push(year, qStart, qStart + 2);
    } else if (period === 'yearly' && year) {
      dateFilter += ` AND EXTRACT(YEAR FROM date_of_receipt) = $1`;
      params.push(year);
    }
    const result = await pool.query(`
      SELECT
        SUM(CASE WHEN NOW()::date - date_of_receipt::date <= 7 THEN 1 ELSE 0 END) as within_7_days,
        SUM(CASE WHEN NOW()::date - date_of_receipt::date BETWEEN 8 AND 30 THEN 1 ELSE 0 END) as days_8_to_30,
        SUM(CASE WHEN NOW()::date - date_of_receipt::date BETWEEN 31 AND 60 THEN 1 ELSE 0 END) as days_31_to_60,
        SUM(CASE WHEN NOW()::date - date_of_receipt::date > 60 THEN 1 ELSE 0 END) as over_60_days
      FROM complaints ${dateFilter}
    `, params);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const overlapReport = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT o.id, o.detected_at, o.is_resolved, o.resolution_note,
             i.name as institution_name, i.aicte_id,
             c1.case_id as case1_id, c1.assigned_bureau as bureau1, c1.status as status1,
             c2.case_id as case2_id, c2.assigned_bureau as bureau2, c2.status as status2,
             u.name as resolved_by
      FROM overlap_flags o
      JOIN institutions i ON o.institution_id = i.id
      JOIN complaints c1 ON o.complaint_id_1 = c1.id
      JOIN complaints c2 ON o.complaint_id_2 = c2.id
      LEFT JOIN users u ON o.resolved_by = u.id
      ORDER BY o.is_resolved ASC, o.detected_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = { bureauReport, regionReport, institutionReport, ageingReport, overlapReport };
