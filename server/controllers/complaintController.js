const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');
const {
  BUREAUS, OVERLAP_BUREAUS, STATUSES, STATUS_LABELS, REGIONS, CATEGORIES, COORDINATION_ROLES,
} = require('../config/constants');
const { buildScope, inScope, isUnrestricted } = require('../middleware/scope');

const SLA_DAYS = parseInt(process.env.SLA_DAYS || '30', 10);

/* ------------------------------------------------------------------ helpers */

const distinctBureaus = async (client = pool) => {
  const { rows } = await client.query(`
    SELECT DISTINCT assigned_bureau AS b FROM complaints WHERE assigned_bureau IS NOT NULL
    UNION SELECT DISTINCT bureau_cell FROM users WHERE bureau_cell IS NOT NULL
  `);
  const found = rows.map((r) => r.b).filter(Boolean);
  return [...new Set([...BUREAUS, ...found])].sort((a, b) => {
    const ai = OVERLAP_BUREAUS.indexOf(a); const bi = OVERLAP_BUREAUS.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.localeCompare(b);
  });
};

const distinctRegions = async (client = pool) => {
  const { rows } = await client.query('SELECT DISTINCT region FROM institutions WHERE region IS NOT NULL ORDER BY region');
  return [...new Set([...rows.map((r) => r.region), ...REGIONS])];
};

const canCoordinate = (user) => !!user && COORDINATION_ROLES.includes(user.role);

const isBureauInList = async (bureau) => {
  if (!bureau) return false;
  const list = await distinctBureaus();
  return list.includes(bureau);
};

const notifyUsers = async (userIds, message, type, complaintId, client = pool) => {
  const unique = [...new Set(userIds.filter(Boolean))];
  for (const uid of unique) {
    await client.query(
      'INSERT INTO notifications (user_id, message, type, complaint_id) VALUES ($1,$2,$3,$4)',
      [uid, message, type, complaintId || null]
    );
  }
  return unique.length;
};

/** Officers of a bureau plus admins: the people who administer it. */
const bureauAdministrators = async (bureau, client = pool) => {
  const { rows } = await client.query(
    `SELECT id FROM users WHERE is_active IS NOT FALSE AND (
       role = 'admin'
       OR (role = 'rb_officer' AND $1 = 'RB')
       OR (role = 'pgrc_officer' AND $1 = 'PGRC')
       OR (role = 'bureau_officer' AND bureau_cell = $1)
     )`,
    [bureau]
  );
  return rows.map((r) => r.id);
};

const sendOverlapNotifications = async (complaintId, otherId, institutionId, matchType, client) => {
  const allOfficers = await client.query(
    `SELECT DISTINCT assigned_officer FROM complaints WHERE id IN ($1,$2) AND assigned_officer IS NOT NULL`,
    [complaintId, otherId]
  );
  const admins = await client.query("SELECT id FROM users WHERE role = 'admin'");
  const coordinators = await client.query("SELECT id FROM users WHERE role IN ('rb_officer','pgrc_officer')");
  const targets = [
    ...allOfficers.rows.map((r) => r.assigned_officer),
    ...admins.rows.map((r) => r.id),
    ...coordinators.rows.map((r) => r.id),
  ];
  const inst = await client.query('SELECT name FROM institutions WHERE id = $1', [institutionId]);
  const label = matchType === 'fuzzy' ? 'AI-Detected Potential Overlap' : 'Overlap Alert';
  const msg = `${label}: Multiple bureaus handling complaints for "${inst.rows[0]?.name}". Coordination required.`;
  await notifyUsers(targets, msg, 'overlap', complaintId, client);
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
  const exactOthers = await client.query(
    `SELECT id FROM complaints
     WHERE institution_id = $1 AND id != $2 AND assigned_bureau != $3 AND status NOT IN ('disposed')`,
    [institutionId, complaintId, bureau]
  );
  for (const other of exactOthers.rows) {
    await createOverlapFlag(complaintId, other.id, institutionId, 'exact', client);
  }

  const sameBureauOthers = await client.query(
    `SELECT id FROM complaints
     WHERE institution_id = $1 AND id != $2 AND assigned_bureau = $3 AND status NOT IN ('disposed')`,
    [institutionId, complaintId, bureau]
  );
  for (const other of sameBureauOthers.rows) {
    await createOverlapFlag(complaintId, other.id, institutionId, 'same_bureau', client);
  }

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

/* ------------------------------------------------------------ reference data */

const getMeta = async (req, res) => {
  try {
    const [bureaus, regions] = await Promise.all([distinctBureaus(), distinctRegions()]);
    res.json({
      bureaus,
      regions,
      categories: CATEGORIES,
      statuses: STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
      overlap_bureaus: OVERLAP_BUREAUS,
      can_coordinate: canCoordinate(req.user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* ---------------------------------------------------------- duplicate check */

// GET /api/complaints/duplicates?institution_id=&category=&description=
// Read-only pre-submission check. It warns; it never blocks registration.
const checkDuplicates = async (req, res) => {
  const { institution_id, category, description } = req.query;
  if (!institution_id) return res.status(400).json({ message: 'institution_id is required.' });
  try {
    const inst = await pool.query('SELECT * FROM institutions WHERE id = $1', [institution_id]);
    if (inst.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });

    const { rows } = await pool.query(
      `SELECT c.id, c.case_id, c.assigned_bureau, c.status, c.category, c.priority,
              c.date_of_receipt, c.expected_disposal_date, c.submitted_at,
              c.is_coordinated, u.name AS officer_name,
              CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END AS sla_breached,
              CASE WHEN $2::text IS NOT NULL AND length(trim($2::text)) > 0 AND c.description IS NOT NULL
                   THEN ROUND(similarity(c.description, $2::text)::numeric, 2) ELSE 0 END AS description_similarity
       FROM complaints c
       LEFT JOIN users u ON c.assigned_officer = u.id
       WHERE c.institution_id = $1 AND c.status NOT IN ('disposed')
       ORDER BY c.submitted_at DESC`,
      [institution_id, description || null]
    );

    const visible = rows.filter((r) => inScope(req.user, { ...r, inst_region: inst.rows[0].region }));
    const hidden = rows.filter((r) => !visible.includes(r));
    const bureausInvolved = [...new Set(rows.map((r) => r.assigned_bureau))];
    const rbPgrc = OVERLAP_BUREAUS.filter((b) => bureausInvolved.includes(b));

    res.json({
      institution: {
        id: inst.rows[0].id, name: inst.rows[0].name, aicte_id: inst.rows[0].aicte_id,
        region: inst.rows[0].region, lead_bureau: inst.rows[0].lead_bureau || null,
      },
      existing: visible,
      // Counts only for bureaus outside the caller's scope: enough to warn about a
      // coordination issue, no case data.
      other_bureau_summary: hidden.length > 0
        ? { cases: hidden.length, bureaus: [...new Set(hidden.map((r) => r.assigned_bureau))] }
        : null,
      has_duplicate_risk: rows.length > 0,
      rb_pgrc_overlap: rbPgrc.length === 2,
      rb_pgrc_bureaus: rbPgrc,
      same_category: category ? rows.filter((r) => r.category === category).map((r) => r.case_id) : [],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* ---------------------------------------------------------------- create case */

const createComplaint = async (req, res) => {
  const {
    institution_id, date_of_receipt, category, description,
    complainant_name, complainant_contact, assigned_bureau,
    assigned_officer, priority, expected_disposal_date, next_action,
  } = req.body;

  if (!institution_id) return res.status(400).json({ message: 'Institution is required.' });
  if (!category) return res.status(400).json({ message: 'Category is required.' });
  if (!assigned_bureau) return res.status(400).json({ message: 'Assigned bureau is required.' });
  if (!date_of_receipt) return res.status(400).json({ message: 'Date of receipt is required.' });

  if (!(await isBureauInList(assigned_bureau))) {
    return res.status(400).json({ message: `Unknown bureau: ${assigned_bureau}` });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const inst = await client.query('SELECT id, region FROM institutions WHERE id = $1', [institution_id]);
    if (inst.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Institution not found.' });
    }
    if (req.user.role === 'regional_officer' && req.user.region && inst.rows[0].region !== req.user.region) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Institution is outside your region.' });
    }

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
      await notifyUsers([assigned_officer], `New case assigned to you: ${case_id}`, 'assignment', complaint.id, client);
    } else {
      const admins = await bureauAdministrators(assigned_bureau, client);
      await notifyUsers(admins,
        `Unassigned case registered: ${case_id} (${assigned_bureau}). Assign an officer and monitor its deadline.`,
        'unassigned_case', complaint.id, client);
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

/* --------------------------------------------------------------- read cases */

const getComplaints = async (req, res) => {
  const { status, bureau, region, category, search, date_from, date_to, institution_id, overdue, due_soon, unassigned } = req.query;
  try {
    const scope = buildScope(req.user, 'c', 1);
    const params = [...scope.params];
    let idx = params.length + 1;
    let query = `
      SELECT c.*, i.name as institution_name, i.aicte_id, i.region as inst_region,
             u.name as officer_name, u.bureau_cell as officer_bureau,
             CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END as sla_breached,
             (c.expected_disposal_date::date - NOW()::date) as days_remaining,
             EXISTS(SELECT 1 FROM overlap_flags o WHERE (o.complaint_id_1 = c.id OR o.complaint_id_2 = c.id) AND o.is_resolved = FALSE) as has_overlap,
             (SELECT COUNT(*) FROM case_transfers t WHERE t.complaint_id = c.id) as transfer_count
      FROM complaints c
      JOIN institutions i ON c.institution_id = i.id
      LEFT JOIN users u ON c.assigned_officer = u.id
      WHERE ${scope.sql}
    `;

    if (status) { query += ` AND c.status = $${idx++}`; params.push(status); }
    if (bureau) { query += ` AND c.assigned_bureau = $${idx++}`; params.push(bureau); }
    if (region) { query += ` AND i.region = $${idx++}`; params.push(region); }
    if (category) { query += ` AND c.category = $${idx++}`; params.push(category); }
    if (institution_id) { query += ` AND c.institution_id = $${idx++}`; params.push(institution_id); }
    if (date_from) { query += ` AND c.date_of_receipt >= $${idx++}`; params.push(date_from); }
    if (date_to) { query += ` AND c.date_of_receipt <= $${idx++}`; params.push(date_to); }
    if (overdue === 'true') { query += ` AND c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed')`; }
    if (due_soon === 'true') { query += ` AND c.status NOT IN ('disposed') AND c.expected_disposal_date::date BETWEEN NOW()::date AND (NOW() + INTERVAL '3 days')::date`; }
    if (unassigned === 'true') { query += ` AND c.assigned_officer IS NULL`; }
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
              i.lead_bureau, i.coordination_status,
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

    const row = result.rows[0];
    // Strict scope: a case outside your bureau/region is not readable, even when
    // an overlap flag links it. Cross-bureau coordination is served by the
    // coordination endpoints, which only authorized roles can call.
    if (!inScope(req.user, row)) {
      return res.status(403).json({ message: 'This case is outside your assigned bureau or region.' });
    }

    const history = await pool.query(
      `SELECT ah.*, u.name as officer_name, u.role as officer_role
       FROM action_history ah
       LEFT JOIN users u ON ah.performed_by = u.id
       WHERE ah.complaint_id = $1
       ORDER BY ah.performed_at ASC`,
      [id]
    );

    const transfers = await pool.query(
      `SELECT t.*, fb.name AS transferred_by_name, fo.name AS from_officer_name, tu.name AS to_officer_name
       FROM case_transfers t
       LEFT JOIN users fb ON t.transferred_by = fb.id
       LEFT JOIN users fo ON t.from_officer = fo.id
       LEFT JOIN users tu ON t.to_officer = tu.id
       WHERE t.complaint_id = $1
       ORDER BY t.transferred_at ASC`,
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

    // Related cases for the same institution, limited to the caller's scope.
    const scope = buildScope(req.user, 'c', 3);
    const related = await pool.query(
      `SELECT c.id, c.case_id, c.assigned_bureau, c.status, c.category, c.priority,
              c.date_of_receipt, c.expected_disposal_date, u.name AS officer_name,
              CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END AS sla_breached
       FROM complaints c
       JOIN institutions i ON c.institution_id = i.id
       LEFT JOIN users u ON c.assigned_officer = u.id
       WHERE c.institution_id = $1 AND c.id != $2 AND ${scope.sql}
       ORDER BY c.submitted_at DESC`,
      [row.institution_id, parseInt(id, 10), ...scope.params]
    );

    const others = await pool.query(
      `SELECT COUNT(*)::int AS n FROM complaints c
       WHERE c.institution_id = $1 AND c.id != $2 AND c.status NOT IN ('disposed')`,
      [row.institution_id, id]
    );

    let coordination = [];
    if (canCoordinate(req.user) || isUnrestricted(req.user)) {
      coordination = (await pool.query(
        `SELECT n.*, u.name AS created_by_name FROM coordination_notes n
         LEFT JOIN users u ON n.created_by = u.id
         WHERE n.institution_id = $1 ORDER BY n.created_at DESC`,
        [row.institution_id]
      )).rows;
    }

    res.json({
      complaint: row,
      history: history.rows,
      transfers: transfers.rows,
      overlaps: overlaps.rows,
      related: related.rows,
      related_hidden_count: Math.max(0, others.rows[0].n - related.rows.length),
      coordination,
      can_coordinate: canCoordinate(req.user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* ------------------------------------------------------------- case movement */

const updateComplaintStatus = async (req, res) => {
  const { id } = req.params;
  const {
    status, remarks, next_action, last_action,
    transferred_to_bureau, transferred_to_officer, transfer_reason, transfer_remarks,
  } = req.body;

  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: `Invalid status. Allowed: ${STATUSES.join(', ')}` });
  }

  const knownBureaus = await distinctBureaus();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curr = await client.query(
      `SELECT c.*, i.region AS inst_region FROM complaints c
       JOIN institutions i ON c.institution_id = i.id WHERE c.id = $1`,
      [id]
    );
    if (curr.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Not found.' });
    }

    const complaint = curr.rows[0];
    if (!inScope(req.user, complaint)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'This case is outside your assigned bureau or region.' });
    }

    const isTransfer = status === 'transferred';
    if (isTransfer) {
      if (!transferred_to_bureau) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: 'A transfer needs a receiving bureau.' });
      }
      if (!knownBureaus.includes(transferred_to_bureau)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: `Unknown bureau: ${transferred_to_bureau}` });
      }
      if (transferred_to_bureau === complaint.assigned_bureau) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: 'The receiving bureau is the same as the current bureau.' });
      }
    }

    let updateQuery = `UPDATE complaints SET status=$1, last_action=$2, next_action=$3, last_action_date=NOW(), updated_at=NOW()`;
    const params = [status, last_action || remarks || `Status changed to ${STATUS_LABELS[status]}`, next_action || null];
    let idx = 4;

    if (isTransfer) {
      updateQuery += `, assigned_bureau=$${idx++}, transfer_reason=$${idx++}, assigned_officer=$${idx++}`;
      params.push(transferred_to_bureau, transfer_reason || null, transferred_to_officer || null);
    }
    updateQuery += ` WHERE id=$${idx}`;
    params.push(id);
    await client.query(updateQuery, params);

    const description = isTransfer
      ? `Case transferred from ${complaint.assigned_bureau} to ${transferred_to_bureau}`
      : status === 'escalated' ? 'Case escalated' : `Status changed to ${STATUS_LABELS[status]}`;

    await client.query(
      `INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, remarks, new_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, isTransfer ? 'transfer' : status === 'escalated' ? 'escalation' : 'status_change',
        description, req.user.id, req.user.bureau_cell, transfer_remarks || remarks || null, status]
    );

    if (isTransfer) {
      // Append-only: earlier movement records are never rewritten.
      await client.query(
        `INSERT INTO case_transfers
          (complaint_id, from_bureau, to_bureau, from_officer, to_officer, transferred_by, reason, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, complaint.assigned_bureau, transferred_to_bureau, complaint.assigned_officer || null,
          transferred_to_officer || null, req.user.id, transfer_reason || null, transfer_remarks || remarks || null]
      );

      if (transferred_to_officer) {
        await notifyUsers([transferred_to_officer],
          `Case ${complaint.case_id} transferred to you from ${complaint.assigned_bureau}`, 'transfer', complaint.id, client);
      } else {
        const admins = await bureauAdministrators(transferred_to_bureau, client);
        await notifyUsers(admins,
          `Case ${complaint.case_id} transferred to ${transferred_to_bureau} without an assigned officer.`, 'transfer', complaint.id, client);
      }

      await detectOverlap(parseInt(id, 10), complaint.institution_id, transferred_to_bureau, client);
    }

    await client.query('COMMIT');
    res.json({ message: `Status updated to ${STATUS_LABELS[status]}.` });

    if (status === 'escalated') {
      pool.query(`SELECT id FROM users WHERE role IN ('senior_management', 'admin')`)
        .then(async ({ rows: targets }) => {
          const instRes = await pool.query('SELECT name FROM institutions WHERE id = $1', [complaint.institution_id]);
          const instName = instRes.rows[0]?.name || 'Unknown';
          const msg = `Escalation Alert: Case ${complaint.case_id} for "${instName}" has been escalated and requires senior review.`;
          await notifyUsers(targets.map((u) => u.id), msg, 'escalation', complaint.id);
        })
        .catch((err) => console.error('Escalation notification error (non-fatal):', err.message));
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
  if (!remarks || !remarks.trim()) return res.status(400).json({ message: 'A remark is required.' });
  try {
    const curr = await pool.query(
      `SELECT c.*, i.region AS inst_region FROM complaints c JOIN institutions i ON c.institution_id = i.id WHERE c.id = $1`,
      [id]
    );
    if (curr.rows.length === 0) return res.status(404).json({ message: 'Not found.' });
    if (!inScope(req.user, curr.rows[0])) {
      return res.status(403).json({ message: 'This case is outside your assigned bureau or region.' });
    }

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
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* ------------------------------------------------------------ coordination */

// POST /api/complaints/:id/coordinate — mark a case coordinated with a note.
const coordinateCase = async (req, res) => {
  const { id } = req.params;
  const { note, is_coordinated } = req.body;
  try {
    if (!canCoordinate(req.user) && !isUnrestricted(req.user)) {
      return res.status(403).json({ message: 'Only coordinating roles can record coordination decisions.' });
    }
    const curr = await pool.query(
      `SELECT c.*, i.region AS inst_region FROM complaints c JOIN institutions i ON c.institution_id = i.id WHERE c.id = $1`,
      [id]
    );
    if (curr.rows.length === 0) return res.status(404).json({ message: 'Not found.' });
    const complaint = curr.rows[0];

    const flag = is_coordinated === false ? false : true;
    await pool.query(
      `UPDATE complaints SET is_coordinated=$1, coordinated_at=CASE WHEN $1 THEN NOW() ELSE NULL END,
       coordinated_by=CASE WHEN $1 THEN $2 ELSE NULL END WHERE id=$3`,
      [flag, req.user.id, id]
    );
    await pool.query(
      `INSERT INTO coordination_notes (institution_id, complaint_id, note_type, note, created_by)
       VALUES ($1,$2,$3,$4,$5)`,
      [complaint.institution_id, id, flag ? 'case_coordinated' : 'case_reopened', note || null, req.user.id]
    );
    res.json({ message: flag ? 'Case marked coordinated.' : 'Case coordination re-opened.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

// GET /api/complaints/institutions/:id/coordination
const getInstitutionCoordination = async (req, res) => {
  const { id } = req.params;
  try {
    const inst = await pool.query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (inst.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });

    // Aggregates per bureau are safe for every role: they carry no case data.
    const perBureau = await pool.query(
      `SELECT assigned_bureau, COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status NOT IN ('disposed'))::int AS active,
              COUNT(*) FILTER (WHERE expected_disposal_date < NOW() AND status NOT IN ('disposed'))::int AS overdue
       FROM complaints WHERE institution_id = $1 GROUP BY assigned_bureau ORDER BY assigned_bureau`,
      [id]
    );

    const scope = buildScope(req.user, 'c', 2);
    const cases = await pool.query(
      `SELECT c.id, c.case_id, c.assigned_bureau, c.status, c.category, c.priority,
              c.date_of_receipt, c.expected_disposal_date, c.is_coordinated, u.name AS officer_name,
              CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END AS sla_breached
       FROM complaints c JOIN institutions i ON c.institution_id = i.id
       LEFT JOIN users u ON c.assigned_officer = u.id
       WHERE c.institution_id = $1 AND ${scope.sql}
       ORDER BY c.submitted_at DESC`,
      [id, ...scope.params]
    );

    const notes = canCoordinate(req.user) || isUnrestricted(req.user)
      ? (await pool.query(
        `SELECT n.*, u.name AS created_by_name FROM coordination_notes n
         LEFT JOIN users u ON n.created_by = u.id WHERE n.institution_id = $1
         ORDER BY n.created_at DESC`, [id]
      )).rows
      : [];

    res.json({
      institution: {
        id: inst.rows[0].id, name: inst.rows[0].name, aicte_id: inst.rows[0].aicte_id,
        region: inst.rows[0].region, lead_bureau: inst.rows[0].lead_bureau,
        coordination_status: inst.rows[0].coordination_status || 'open',
        coordinated_at: inst.rows[0].coordinated_at,
      },
      per_bureau: perBureau.rows,
      cases: cases.rows,
      hidden_case_count: Math.max(0, perBureau.rows.reduce((a, r) => a + r.total, 0) - cases.rows.length),
      notes,
      can_coordinate: canCoordinate(req.user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

// POST /api/complaints/institutions/:id/coordination
const recordCoordination = async (req, res) => {
  const { id } = req.params;
  const { note, lead_bureau, mark_coordinated, note_type } = req.body;
  try {
    if (!canCoordinate(req.user) && !isUnrestricted(req.user)) {
      return res.status(403).json({ message: 'Only coordinating roles can record coordination decisions.' });
    }
    const inst = await pool.query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (inst.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });

    if (lead_bureau && !OVERLAP_BUREAUS.includes(lead_bureau)) {
      return res.status(400).json({ message: 'Lead bureau must be RB or PGRC.' });
    }
    if (!note && !lead_bureau && mark_coordinated === undefined) {
      return res.status(400).json({ message: 'Nothing to record.' });
    }

    if (lead_bureau) {
      await pool.query('UPDATE institutions SET lead_bureau = $1 WHERE id = $2', [lead_bureau, id]);
      await pool.query(
        `INSERT INTO coordination_notes (institution_id, note_type, note, lead_bureau, created_by)
         VALUES ($1,'lead_bureau',$2,$3,$4)`,
        [id, note || `Lead bureau set to ${lead_bureau}`, lead_bureau, req.user.id]
      );
    }

    if (mark_coordinated !== undefined) {
      const flag = !!mark_coordinated;
      await pool.query(
        `UPDATE institutions SET coordination_status=$1,
           coordinated_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
           coordinated_by = CASE WHEN $2 THEN $3::int ELSE NULL END
         WHERE id=$4`,
        [flag ? 'coordinated' : 'open', flag, req.user.id, id]
      );
      await pool.query(
        `INSERT INTO coordination_notes (institution_id, note_type, note, created_by)
         VALUES ($1,$2,$3,$4)`,
        [id, flag ? 'coordinated' : 'reopened', note || (flag ? 'Overlap coordinated' : 'Coordination re-opened'), req.user.id]
      );
      if (flag) {
        await pool.query(
          `UPDATE complaints SET is_coordinated = TRUE, coordinated_at = NOW(), coordinated_by = $1
           WHERE institution_id = $2 AND status NOT IN ('disposed')`,
          [req.user.id, id]
        );
      }
    }

    if (note && !lead_bureau && mark_coordinated === undefined) {
      await pool.query(
        `INSERT INTO coordination_notes (institution_id, note_type, note, created_by)
         VALUES ($1,$2,$3,$4)`,
        [id, note_type === 'decision' ? 'decision' : 'remark', note, req.user.id]
      );
    }

    res.json({ message: 'Coordination recorded.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* --------------------------------------------------------- overlap / RB+PGRC */

// GET /api/complaints/institution-overlaps
// Institutions where RB and PGRC both hold active cases. Aggregates are visible
// to every signed-in role; case rows are limited to the caller's scope.
const getInstitutionOverlaps = async (req, res) => {
  try {
    // The register is for the bureaus that must coordinate. Other roles see only
    // the institutions they already work on, and regional officers only their region.
    let instScope = '1=1';
    const instParams = [];
    if (req.user.role === 'regional_officer') {
      if (!req.user.region) instScope = '1=0';
      else { instScope = 'i.region = $1'; instParams.push(req.user.region); }
    } else if (req.user.role === 'bureau_officer') {
      if (!req.user.bureau_cell) instScope = '1=0';
      else {
        instScope = `EXISTS (SELECT 1 FROM complaints c3 WHERE c3.institution_id = i.id
                     AND c3.assigned_bureau = $1 AND c3.status NOT IN ('disposed'))`;
        instParams.push(req.user.bureau_cell);
      }
    } else if (!['admin', 'senior_management', 'rb_officer', 'pgrc_officer'].includes(req.user.role)) {
      instScope = '1=0';
    }

    const { rows: institutions } = await pool.query(`
      SELECT i.id, i.name, i.aicte_id, i.region, i.lead_bureau, i.coordination_status,
             COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'RB')::int AS rb_active,
             COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'PGRC')::int AS pgrc_active,
             COUNT(c.id)::int AS active_total,
             COUNT(c.id) FILTER (WHERE c.expected_disposal_date < NOW())::int AS overdue,
             MAX(c.updated_at) AS last_activity
      FROM institutions i
      JOIN complaints c ON c.institution_id = i.id AND c.status NOT IN ('disposed')
      WHERE c.assigned_bureau IN ('RB','PGRC') AND ${instScope}
      GROUP BY i.id, i.name, i.aicte_id, i.region, i.lead_bureau, i.coordination_status
      HAVING COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'RB') > 0
         AND COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'PGRC') > 0
      ORDER BY (COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'RB') + COUNT(c.id) FILTER (WHERE c.assigned_bureau = 'PGRC')) DESC,
               i.name ASC
    `, instParams);

    if (institutions.length === 0) {
      return res.json({ institutions: [], can_coordinate: canCoordinate(req.user) });
    }

    const scope = buildScope(req.user, 'c', 2);
    const ids = institutions.map((i) => i.id);
    const { rows: cases } = await pool.query(
      `SELECT c.id, c.institution_id, c.case_id, c.assigned_bureau, c.status, c.category, c.priority,
              c.date_of_receipt, c.expected_disposal_date, c.is_coordinated, u.name AS officer_name,
              CASE WHEN c.expected_disposal_date < NOW() AND c.status NOT IN ('disposed') THEN TRUE ELSE FALSE END AS sla_breached
       FROM complaints c JOIN institutions i ON c.institution_id = i.id
       LEFT JOIN users u ON c.assigned_officer = u.id
       WHERE c.institution_id = ANY($1::int[]) AND c.status NOT IN ('disposed') AND ${scope.sql}
       ORDER BY c.submitted_at DESC`,
      [ids, ...scope.params]
    );

    const notes = canCoordinate(req.user) || isUnrestricted(req.user)
      ? (await pool.query(
        `SELECT n.institution_id, n.note, n.note_type, n.lead_bureau, n.created_at, u.name AS created_by_name
         FROM coordination_notes n LEFT JOIN users u ON n.created_by = u.id
         WHERE n.institution_id = ANY($1::int[]) ORDER BY n.created_at DESC`, [ids]
      )).rows
      : [];

    const payload = institutions.map((inst) => {
      const instCases = cases.filter((c) => c.institution_id === inst.id);
      return {
        ...inst,
        cases: instCases,
        hidden_case_count: Math.max(0, inst.active_total - instCases.length),
        latest_note: notes.find((n) => n.institution_id === inst.id) || null,
      };
    });

    res.json({ institutions: payload, can_coordinate: canCoordinate(req.user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const resolveOverlap = async (req, res) => {
  const { id } = req.params;
  const { resolution_note } = req.body;
  try {
    if (!canCoordinate(req.user) && !isUnrestricted(req.user)) {
      return res.status(403).json({ message: 'Only coordinating roles can resolve an overlap.' });
    }
    const flag = await pool.query('SELECT * FROM overlap_flags WHERE id = $1', [id]);
    if (flag.rows.length === 0) return res.status(404).json({ message: 'Overlap not found.' });

    await pool.query(
      'UPDATE overlap_flags SET is_resolved=TRUE, resolved_at=NOW(), resolved_by=$1, resolution_note=$2 WHERE id=$3',
      [req.user.id, resolution_note || null, id]
    );
    await pool.query(
      `INSERT INTO coordination_notes (institution_id, complaint_id, note_type, note, created_by)
       VALUES ($1,$2,'overlap_resolved',$3,$4)`,
      [flag.rows[0].institution_id, flag.rows[0].complaint_id_1, resolution_note || 'Overlap resolved', req.user.id]
    );
    res.json({ message: 'Overlap resolved.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

// Pairwise flags stay available, but only rows the caller may see are returned.
const getOverlapAlerts = async (req, res) => {
  try {
    const scope = buildScope(req.user, 'c1', 1);
    const result = await pool.query(
      `SELECT o.*, i.name as institution_name, i.aicte_id, i.lead_bureau, i.coordination_status,
              c1.case_id as case1_id, c1.assigned_bureau as bureau1, c1.status as status1, c1.category as cat1,
              c2.case_id as case2_id, c2.assigned_bureau as bureau2, c2.status as status2, c2.category as cat2,
              u.name as resolved_by_name
       FROM overlap_flags o
       JOIN institutions i ON o.institution_id = i.id
       JOIN complaints c1 ON o.complaint_id_1 = c1.id
       JOIN complaints c2 ON o.complaint_id_2 = c2.id
       LEFT JOIN users u ON o.resolved_by = u.id
       WHERE ${scope.sql}
       ORDER BY o.is_resolved ASC, o.detected_at DESC`,
      scope.params
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* -------------------------------------------------------------- notifications */

const getNotifications = async (req, res) => {
  const { unread_only } = req.query;
  try {
    const result = await pool.query(
      `SELECT n.*, c.case_id FROM notifications n
       LEFT JOIN complaints c ON n.complaint_id = c.id
       WHERE n.user_id = $1 ${unread_only === 'true' ? 'AND n.is_read = FALSE' : ''}
       ORDER BY n.created_at DESC LIMIT 100`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const markNotificationsRead = async (req, res) => {
  const { id } = req.body || {};
  try {
    if (id) {
      await pool.query('UPDATE notifications SET is_read=TRUE WHERE user_id=$1 AND id=$2', [req.user.id, id]);
    } else {
      await pool.query('UPDATE notifications SET is_read=TRUE WHERE user_id=$1', [req.user.id]);
    }
    res.json({ message: 'Done.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

/* --------------------------------------------------------------- institutions */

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
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const createInstitution = async (req, res) => {
  const { aicte_id, name, address, region, state, type } = req.body;
  if (!aicte_id || !name) return res.status(400).json({ message: 'AICTE ID and name are required.' });
  try {
    const result = await pool.query(
      'INSERT INTO institutions (aicte_id, name, address, region, state, type) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [aicte_id, name, address, region, state, type]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ message: 'AICTE ID already exists.' });
    console.error(err);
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
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const getInstitutionProfile = async (req, res) => {
  const { id } = req.params;
  try {
    const inst = await pool.query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (inst.rows.length === 0) return res.status(404).json({ message: 'Institution not found.' });

    // Aggregate counters carry no case data and stay visible to every role.
    const stats = await pool.query(`
      SELECT COUNT(*)::int as total,
        COUNT(*) FILTER (WHERE status='pending')::int as pending,
        COUNT(*) FILTER (WHERE status='under_process')::int as under_process,
        COUNT(*) FILTER (WHERE status='transferred')::int as transferred,
        COUNT(*) FILTER (WHERE status='escalated')::int as escalated,
        COUNT(*) FILTER (WHERE status='disposed')::int as disposed,
        COUNT(*) FILTER (WHERE expected_disposal_date < NOW() AND status != 'disposed')::int as sla_breached
      FROM complaints WHERE institution_id = $1
    `, [id]);

    const scope = buildScope(req.user, 'c', 2);
    const complaints = await pool.query(`
      SELECT c.*, u.name as officer_name,
             CASE WHEN c.expected_disposal_date < NOW() AND c.status != 'disposed' THEN TRUE ELSE FALSE END as sla_breached
      FROM complaints c JOIN institutions i ON c.institution_id = i.id
      LEFT JOIN users u ON c.assigned_officer = u.id
      WHERE c.institution_id = $1 AND ${scope.sql}
      ORDER BY c.submitted_at DESC
    `, [id, ...scope.params]);

    const perBureau = await pool.query(
      `SELECT assigned_bureau, COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status NOT IN ('disposed'))::int AS active
       FROM complaints WHERE institution_id = $1 GROUP BY assigned_bureau ORDER BY assigned_bureau`,
      [id]
    );

    const overlaps = await pool.query(
      'SELECT COUNT(*)::int as count FROM overlap_flags WHERE institution_id = $1 AND is_resolved = FALSE', [id]
    );

    res.json({
      institution: inst.rows[0],
      stats: stats.rows[0],
      complaints: complaints.rows,
      hidden_case_count: Math.max(0, stats.rows[0].total - complaints.rows.length),
      per_bureau: perBureau.rows,
      active_overlaps: overlaps.rows[0].count,
      can_coordinate: canCoordinate(req.user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = {
  createComplaint, getComplaints, getComplaintById, updateComplaintStatus,
  addRemark, resolveOverlap, getOverlapAlerts, getNotifications,
  markNotificationsRead, getInstitutions, createInstitution, updateInstitution, getInstitutionProfile,
  getMeta, checkDuplicates, getInstitutionOverlaps, getInstitutionCoordination,
  recordCoordination, coordinateCase,
};
