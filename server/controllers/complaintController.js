const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const SLA_DAYS = parseInt(process.env.SLA_DAYS || '30');

const sendOverlapNotifications = async (complaintId, otherId, institutionId, matchType, client) => {
  const allOfficers = await client.query(
    `SELECT DISTINCT assigned_officer FROM complaints WHERE id IN ($1,$2) AND assigned_officer IS NOT NULL`,
    [complaintId, otherId]
  );
  const admins = await client.query("SELECT id FROM users WHERE role = 'admin'");
  const targets = [...allOfficers.rows.map(r => r.assigned_officer), ...admins.rows.map(r => r.id)];
  const unique = [...new Set(targets)];

  const inst = await client.query('SELECT name FROM institutions WHERE id = $1', [institutionId]);
  const label = matchType === 'fuzzy' ? 'AI-Detected Potential Overlap' : 'Overlap Alert';
  const msg = `${label}: Multiple bureaus handling complaints for "${inst.rows[0]?.name}". Coordination required.`;

  for (const uid of unique) {
    await client.query(
      'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
      [uid, msg, 'overlap', complaintId]
    );
  }
};

const createOverlapFlag = async (complaintId, otherId, institutionId, matchType, client) => {
  const exists = await client.query(
    `SELECT id FROM overlap_flags
     WHERE ((complaint_id_1 = $1 AND complaint_id_2 = $2) OR (complaint_id_1 = $2 AND complaint_id_2 = $1))
       AND is_resolved = FALSE`,
    [complaintId, otherId]
  );
  if (exists.rows.length > 0) return;

  await client.query(
    'INSERT INTO overlap_flags (complaint_id_1, complaint_id_2, institution_id, match_type) VALUES ($1,$2,$3,$4)',
    [complaintId, otherId, institutionId, matchType]
  );
  await sendOverlapNotifications(complaintId, otherId, institutionId, matchType, client);
};

const detectOverlap = async (complaintId, institutionId, bureau, client) => {
  // Pass 1: Exact institution match — complaints for the same institution handled by a different bureau
  const exactOthers = await client.query(
    `SELECT id FROM complaints
     WHERE institution_id = $1 AND id != $2 AND assigned_bureau != $3 AND status NOT IN ('disposed')`,
    [institutionId, complaintId, bureau]
  );
  for (const other of exactOthers.rows) {
    await createOverlapFlag(complaintId, other.id, institutionId, 'exact', client);
  }

  // Pass 1b: Same institution, same bureau — flag as potential duplicate (match_type='same_bureau')
  const sameBureauOthers = await client.query(
    `SELECT id FROM complaints
     WHERE institution_id = $1 AND id != $2 AND assigned_bureau = $3 AND status NOT IN ('disposed')`,
    [institutionId, complaintId, bureau]
  );
  for (const other of sameBureauOthers.rows) {
    await createOverlapFlag(complaintId, other.id, institutionId, 'same_bureau', client);
  }

  // Pass 2: Fuzzy institution name match — catches variant spellings / near-duplicate institution records
  // Requires pg_trgm extension (migration 001_ai_overlap.sql)
  // SAVEPOINT prevents a failed similarity() from aborting the outer transaction
  let fuzzyInstitutions = { rows: [] };
  try {
    await client.query('SAVEPOINT fuzzy_check');
    fuzzyInstitutions = await client.query(
      `SELECT i2.id
       FROM institutions i1
       JOIN institutions i2 ON i2.id != i1.id
       WHERE i1.id = $1 AND similarity(i1.name, i2.name) > 0.5`,
      [institutionId]
    );
    await client.query('RELEASE SAVEPOINT fuzzy_check');
  } catch (_) {
    await client.query('ROLLBACK TO SAVEPOINT fuzzy_check');
  }

  for (const simInst of fuzzyInstitutions.rows) {
    const fuzzyOthers = await client.query(
      `SELECT id FROM complaints
       WHERE institution_id = $1 AND assigned_bureau != $2 AND status NOT IN ('disposed')`,
      [simInst.id, bureau]
    );
    for (const other of fuzzyOthers.rows) {
      await createOverlapFlag(complaintId, other.id, institutionId, 'fuzzy', client);
    }
  }
};

const createComplaint = async (req, res) => {
  const {
    institution_id, date_of_receipt, category, description,
    complainant_name, complainant_contact, assigned_bureau,
    assigned_officer, priority, expected_disposal_date,
    next_action
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const case_id = 'CASE-' + Date.now() + '-' + uuidv4().slice(0, 6).toUpperCase();
    const disposal_date = expected_disposal_date || new Date(Date.now() + SLA_DAYS * 86400000).toISOString().split('T')[0];

    const document_url = req.file ? `/uploads/${req.file.filename}` : null;
    const document_name = req.file ? req.file.originalname : null;

    const result = await client.query(
      `INSERT INTO complaints
        (case_id, institution_id, date_of_receipt, category, description, complainant_name, complainant_contact,
         assigned_bureau, assigned_officer, priority, expected_disposal_date, next_action)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [case_id, institution_id, date_of_receipt, category, description, complainant_name, complainant_contact,
       assigned_bureau, assigned_officer || null, priority || 'normal', disposal_date, next_action || null]
    );
    const complaint = result.rows[0];

    await client.query(
      `INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, remarks, document_url, document_name, new_status)
       VALUES ($1,'created','Complaint registered',$2,$3,$4,$5,$6,'pending')`,
      [complaint.id, req.user.id, assigned_bureau, description, document_url, document_name]
    );

    if (assigned_officer) {
      await client.query(
        'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
        [assigned_officer, `New case assigned to you: ${case_id}`, 'assignment', complaint.id]
      );
    }

    await detectOverlap(complaint.id, institution_id, assigned_bureau, client);

    await client.query('COMMIT');
    res.status(201).json({ message: 'Complaint registered.', complaint });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  } finally {
    client.release();
  }
};

const getComplaints = async (req, res) => {
  const { status, bureau, region, category, search, date_from, date_to, institution_id } = req.query;
  try {
    let query = `
      SELECT c.*, i.name as institution_name, i.aicte_id, i.region as inst_region,
             u.name as officer_name, u.bureau_cell as officer_bureau,
             CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END as sla_breached,
             EXISTS(SELECT 1 FROM overlap_flags o WHERE (o.complaint_id_1 = c.id OR o.complaint_id_2 = c.id) AND o.is_resolved = FALSE) as has_overlap
      FROM complaints c
      JOIN institutions i ON c.institution_id = i.id
      LEFT JOIN users u ON c.assigned_officer = u.id
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (req.user.role === 'rb_officer') { query += ` AND c.assigned_bureau = 'RB'`; }
    else if (req.user.role === 'pgrc_officer') { query += ` AND c.assigned_bureau = 'PGRC'`; }
    else if (req.user.role === 'bureau_officer') { query += ` AND c.assigned_bureau = $${idx++}`; params.push(req.user.bureau_cell); }
    else if (req.user.role === 'regional_officer') { query += ` AND i.region = $${idx++}`; params.push(req.user.region); }

    if (status) { query += ` AND c.status = $${idx++}`; params.push(status); }
    if (bureau) { query += ` AND c.assigned_bureau = $${idx++}`; params.push(bureau); }
    if (region) { query += ` AND i.region = $${idx++}`; params.push(region); }
    if (category) { query += ` AND c.category = $${idx++}`; params.push(category); }
    if (institution_id) { query += ` AND c.institution_id = $${idx++}`; params.push(institution_id); }
    if (date_from) { query += ` AND c.date_of_receipt >= $${idx++}`; params.push(date_from); }
    if (date_to) { query += ` AND c.date_of_receipt <= $${idx++}`; params.push(date_to); }
    if (search) {
      query += ` AND (i.name ILIKE $${idx} OR i.aicte_id ILIKE $${idx} OR c.case_id ILIKE $${idx} OR c.category ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }

    query += ' ORDER BY c.submitted_at DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const getComplaintById = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT c.*, i.name as institution_name, i.aicte_id, i.region as inst_region, i.address, i.state, i.type,
              u.name as officer_name, u.bureau_cell as officer_bureau,
              CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END as sla_breached,
              EXISTS(SELECT 1 FROM overlap_flags o WHERE (o.complaint_id_1 = c.id OR o.complaint_id_2 = c.id) AND o.is_resolved = FALSE) as has_overlap
       FROM complaints c
       JOIN institutions i ON c.institution_id = i.id
       LEFT JOIN users u ON c.assigned_officer = u.id
       WHERE c.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Complaint not found.' });

    const history = await pool.query(
      `SELECT ah.*, u.name as officer_name, u.role as officer_role
       FROM action_history ah
       LEFT JOIN users u ON ah.performed_by = u.id
       WHERE ah.complaint_id = $1
       ORDER BY ah.performed_at ASC`,
      [id]
    );

    const overlaps = await pool.query(
      `SELECT o.*,
              c1.case_id as case1_id, c1.assigned_bureau as bureau1, c1.status as status1,
              c2.case_id as case2_id, c2.assigned_bureau as bureau2, c2.status as status2
       FROM overlap_flags o
       JOIN complaints c1 ON o.complaint_id_1 = c1.id
       JOIN complaints c2 ON o.complaint_id_2 = c2.id
       WHERE (o.complaint_id_1 = $1 OR o.complaint_id_2 = $1) AND o.is_resolved = FALSE`,
      [id]
    );

    res.json({ complaint: result.rows[0], history: history.rows, overlaps: overlaps.rows });
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const updateComplaintStatus = async (req, res) => {
  const { id } = req.params;
  const { status, remarks, next_action, last_action, transferred_to_bureau, transferred_to_officer } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curr = await client.query('SELECT * FROM complaints WHERE id = $1', [id]);
    if (curr.rows.length === 0) return res.status(404).json({ message: 'Not found.' });

    const complaint = curr.rows[0];
    let updateQuery = `UPDATE complaints SET status=$1, last_action=$2, next_action=$3, last_action_date=NOW(), updated_at=NOW()`;
    const params = [status, last_action || remarks, next_action || null];
    let idx = 4;

    if (status === 'transferred' && transferred_to_bureau) {
      updateQuery += `, assigned_bureau=$${idx++}`;
      params.push(transferred_to_bureau);
      if (transferred_to_officer) { updateQuery += `, assigned_officer=$${idx++}`; params.push(transferred_to_officer); }
    }
    updateQuery += ` WHERE id=$${idx}`;
    params.push(id);
    await client.query(updateQuery, params);

    await client.query(
      `INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, remarks, new_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, status === 'transferred' ? 'transfer' : status === 'escalated' ? 'escalation' : 'status_change',
       last_action || remarks || `Status changed to ${status}`, req.user.id, req.user.bureau_cell, remarks || null, status]
    );

    if (status === 'transferred' && transferred_to_bureau) {
      await detectOverlap(parseInt(id), complaint.institution_id, transferred_to_bureau, client);
    }

    await client.query('COMMIT');
    res.json({ message: `Status updated to ${status}.` });

    if (status === 'escalated') {
      pool.query(`SELECT id FROM users WHERE role IN ('senior_management', 'admin')`)
        .then(async ({ rows: targets }) => {
          const instRes = await pool.query('SELECT name FROM institutions WHERE id = $1', [complaint.institution_id]);
          const instName = instRes.rows[0]?.name || 'Unknown';
          const msg = `Escalation Alert: Case ${complaint.case_id} for "${instName}" has been escalated and requires senior review.`;
          for (const u of targets) {
            await pool.query(
              'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
              [u.id, msg, 'escalation', complaint.id]
            );
          }
        })
        .catch(err => console.error('Escalation notification error (non-fatal):', err.message));
    }
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  } finally {
    client.release();
  }
};

const addRemark = async (req, res) => {
  const { id } = req.params;
  const { remarks, next_action } = req.body;
  try {
    await pool.query(
      `UPDATE complaints SET last_action=$1, next_action=$2, last_action_date=NOW(), updated_at=NOW() WHERE id=$3`,
      [remarks, next_action || null, id]
    );
    const doc_url = req.file ? `/uploads/${req.file.filename}` : null;
    const doc_name = req.file ? req.file.originalname : null;
    await pool.query(
      `INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, remarks, document_url, document_name)
       VALUES ($1,'remark',$2,$3,$4,$5,$6,$7)`,
      [id, remarks, req.user.id, req.user.bureau_cell, remarks, doc_url, doc_name]
    );
    res.json({ message: 'Remark added.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const resolveOverlap = async (req, res) => {
  const { id } = req.params;
  const { resolution_note } = req.body;
  try {
    await pool.query(
      'UPDATE overlap_flags SET is_resolved=TRUE, resolved_at=NOW(), resolved_by=$1, resolution_note=$2 WHERE id=$3',
      [req.user.id, resolution_note || null, id]
    );
    res.json({ message: 'Overlap resolved.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const getOverlapAlerts = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.*, i.name as institution_name, i.aicte_id,
              c1.case_id as case1_id, c1.assigned_bureau as bureau1, c1.status as status1, c1.category as cat1,
              c2.case_id as case2_id, c2.assigned_bureau as bureau2, c2.status as status2, c2.category as cat2,
              u.name as resolved_by_name
       FROM overlap_flags o
       JOIN institutions i ON o.institution_id = i.id
       JOIN complaints c1 ON o.complaint_id_1 = c1.id
       JOIN complaints c2 ON o.complaint_id_2 = c2.id
       LEFT JOIN users u ON o.resolved_by = u.id
       ORDER BY o.is_resolved ASC, o.detected_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const getNotifications = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const markNotificationsRead = async (req, res) => {
  try {
    await pool.query('UPDATE notifications SET is_read=TRUE WHERE user_id=$1', [req.user.id]);
    res.json({ message: 'Done.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const updateInstitution = async (req, res) => {
  const { id } = req.params;
  const { name, address, region, state, type } = req.body;
  try {
    const result = await pool.query(
      'UPDATE institutions SET name=$1, address=$2, region=$3, state=$4, type=$5 WHERE id=$6 RETURNING *',
      [name, address, region, state, type, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const getInstitutions = async (req, res) => {
  const { search } = req.query;
  try {
    let q = 'SELECT * FROM institutions WHERE 1=1';
    const p = [];
    if (search) { q += ' AND (name ILIKE $1 OR aicte_id ILIKE $1)'; p.push(`%${search}%`); }
    q += ' ORDER BY name LIMIT 50';
    const result = await pool.query(q, p);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const createInstitution = async (req, res) => {
  const { aicte_id, name, address, region, state, type } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO institutions (aicte_id, name, address, region, state, type) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [aicte_id, name, address, region, state, type]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ message: 'AICTE ID already exists.' });
    res.status(500).json({ message: 'Server error.' });
  }
};

const getInstitutionProfile = async (req, res) => {
  const { id } = req.params;
  try {
    const inst = await pool.query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (inst.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });

    const stats = await pool.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status='pending') as pending,
        COUNT(*) FILTER (WHERE status='under_process') as under_process,
        COUNT(*) FILTER (WHERE status='transferred') as transferred,
        COUNT(*) FILTER (WHERE status='escalated') as escalated,
        COUNT(*) FILTER (WHERE status='disposed') as disposed,
        COUNT(*) FILTER (WHERE expected_disposal_date < NOW() AND status != 'disposed') as sla_breached
      FROM complaints WHERE institution_id = $1
    `, [id]);

    const complaints = await pool.query(`
      SELECT c.*, u.name as officer_name,
             CASE WHEN c.expected_disposal_date < NOW() AND c.status != 'disposed' THEN TRUE ELSE FALSE END as sla_breached
      FROM complaints c
      LEFT JOIN users u ON c.assigned_officer = u.id
      WHERE c.institution_id = $1
      ORDER BY c.submitted_at DESC
    `, [id]);

    const overlaps = await pool.query(`
      SELECT COUNT(*) as count FROM overlap_flags
      WHERE institution_id = $1 AND is_resolved = FALSE
    `, [id]);

    res.json({
      institution: inst.rows[0],
      stats: stats.rows[0],
      complaints: complaints.rows,
      active_overlaps: parseInt(overlaps.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = {
  createComplaint, getComplaints, getComplaintById, updateComplaintStatus,
  addRemark, resolveOverlap, getOverlapAlerts, getNotifications,
  markNotificationsRead, getInstitutions, createInstitution, updateInstitution, getInstitutionProfile
};
