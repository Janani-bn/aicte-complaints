require('dotenv').config();
const pool = require('./config/db');
const bcrypt = require('bcryptjs');

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Users
    const passwords = await Promise.all([
      bcrypt.hash('admin123', 10),
      bcrypt.hash('password123', 10),
      bcrypt.hash('password123', 10),
      bcrypt.hash('password123', 10),
      bcrypt.hash('password123', 10),
    ]);

    await client.query(`
      INSERT INTO users (name, email, password, role, bureau_cell, region) VALUES
      ('System Admin', 'admin@aicte.in', $1, 'admin', NULL, NULL),
      ('Rajesh Kumar', 'rb.officer@aicte.in', $2, 'rb_officer', 'RB', 'South'),
      ('Priya Sharma', 'pgrc.officer@aicte.in', $3, 'pgrc_officer', 'PGRC', 'North'),
      ('Anand Verma', 'bureau.officer@aicte.in', $4, 'bureau_officer', 'Approval Bureau', 'West'),
      ('Sunita Rao', 'senior@aicte.in', $5, 'senior_management', NULL, NULL)
      ON CONFLICT (email) DO NOTHING
    `, passwords);

    // Institutions
    await client.query(`
      INSERT INTO institutions (aicte_id, name, address, region, state, type) VALUES
      ('1-123456789', 'St. Joseph''s College of Engineering', 'Chennai, Tamil Nadu', 'South', 'Tamil Nadu', 'Engineering'),
      ('1-987654321', 'Narsee Monjee Institute of Management Studies', 'Delhi, NCR', 'North', 'Delhi', 'Management'),
      ('1-456789123', 'Veermata Jijabai Technological Institute', 'Mumbai, Maharashtra', 'West', 'Maharashtra', 'Engineering'),
      ('1-321654987', 'RV College of Engineering', 'Bengaluru, Karnataka', 'South', 'Karnataka', 'Engineering'),
      ('1-654321789', 'Indian Institute of Engineering Science and Technology', 'Kolkata, West Bengal', 'East', 'West Bengal', 'Science')
      ON CONFLICT (aicte_id) DO NOTHING
    `);

    const instResult = await client.query('SELECT id, aicte_id FROM institutions ORDER BY id');
    const institutions = instResult.rows;

    const userResult = await client.query("SELECT id, bureau_cell FROM users WHERE role != 'senior_management' ORDER BY id");
    const users = userResult.rows;

    const adminResult = await client.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    const adminId = adminResult.rows[0]?.id || users[0].id;

    // Complaints
    const complaints = [
      { inst: 0, category: 'Fee Refund', bureau: 'PGRC', desc: 'Students not receiving fee refund after leaving college.', complainant: 'Ravi Menon', status: 'pending', priority: 'high' },
      { inst: 0, category: 'Faculty Issues', bureau: 'RB', desc: 'Insufficient qualified faculty in CSE department.', complainant: 'Parent Association', status: 'under_process', priority: 'normal' },
      { inst: 1, category: 'Infrastructure', bureau: 'Approval Bureau', desc: 'Hostel facilities not as per AICTE norms.', complainant: 'Student Council', status: 'under_process', priority: 'normal' },
      { inst: 1, category: 'Accreditation', bureau: 'RB', desc: 'Institution using fake accreditation certificate.', complainant: 'Anonymous', status: 'escalated', priority: 'urgent' },
      { inst: 2, category: 'Fee Refund', bureau: 'PGRC', desc: 'Excess fees collected beyond approved fee structure.', complainant: 'Meera Iyer', status: 'transferred', priority: 'high' },
      { inst: 2, category: 'Admission', bureau: 'RB', desc: 'Admissions done beyond sanctioned intake.', complainant: 'State Govt', status: 'under_process', priority: 'urgent' },
      { inst: 3, category: 'Placement', bureau: 'Academic Bureau', desc: 'False placement records submitted to AICTE.', complainant: 'Alumni Group', status: 'disposed', priority: 'normal' },
      { inst: 3, category: 'Examination', bureau: 'PGRC', desc: 'Mass copying reported in end semester exams.', complainant: 'University Board', status: 'pending', priority: 'high' },
      { inst: 4, category: 'Infrastructure', bureau: 'Approval Bureau', desc: 'Labs not equipped as per approved DPR.', complainant: 'Inspection Team', status: 'pending', priority: 'normal' },
      { inst: 0, category: 'Faculty Issues', bureau: 'PGRC', desc: 'Salary not paid to faculty for 3 months.', complainant: 'Faculty Union', status: 'under_process', priority: 'urgent' },
    ];

    const today = new Date();
    const pastDate = (days) => new Date(today - days * 86400000).toISOString().split('T')[0];
    const futureDate = (days) => new Date(today.getTime() + days * 86400000).toISOString().split('T')[0];

    for (let i = 0; i < complaints.length; i++) {
      const c = complaints[i];
      const inst = institutions[c.inst];
      const officer = users.find(u => u.bureau_cell === c.bureau) || users[0];
      const case_id = `CASE-${Date.now()}-${String(i + 1).padStart(3, '0')}`;
      const disposal_date = c.status === 'disposed' ? pastDate(5) : i % 3 === 0 ? pastDate(10) : futureDate(20);
      const receipt_date = pastDate(30 + i * 3);

      const res = await client.query(`
        INSERT INTO complaints
          (case_id, institution_id, date_of_receipt, category, description, complainant_name,
           assigned_bureau, assigned_officer, status, priority, expected_disposal_date,
           last_action, next_action, last_action_date)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id
      `, [
        case_id, inst.id, receipt_date, c.category, c.desc, c.complainant,
        c.bureau, officer.id, c.status, c.priority, disposal_date,
        'Initial review completed', c.status === 'disposed' ? null : 'Await response from institution',
        new Date(today - 2 * 86400000)
      ]);

      const complaintId = res.rows[0].id;

      await client.query(`
        INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, new_status)
        VALUES ($1, 'created', 'Complaint registered', $2, $3, 'pending')
      `, [complaintId, adminId, c.bureau]);

      if (c.status !== 'pending') {
        await client.query(`
          INSERT INTO action_history (complaint_id, action_type, action_description, performed_by, bureau, new_status)
          VALUES ($1, 'status_change', $2, $3, $4, $5)
        `, [complaintId, `Status updated to ${c.status}`, officer.id, c.bureau, c.status]);
      }

      await client.query(`
        INSERT INTO notifications (user_id, message, type, complaint_id)
        VALUES ($1, $2, 'assignment', $3)
      `, [officer.id, `Case assigned: ${case_id}`, complaintId]);
    }

    // Overlap flags for complaints on same institution (inst 0 has cases in PGRC and RB)
    const inst0Cases = await client.query(
      `SELECT id, assigned_bureau FROM complaints WHERE institution_id = $1 ORDER BY id`,
      [institutions[0].id]
    );
    if (inst0Cases.rows.length >= 2) {
      const c1 = inst0Cases.rows[0];
      const c2 = inst0Cases.rows[1];
      await client.query(`
        INSERT INTO overlap_flags (complaint_id_1, complaint_id_2, institution_id)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING
      `, [c1.id, c2.id, institutions[0].id]);

      await client.query(`
        INSERT INTO notifications (user_id, message, type, complaint_id)
        VALUES ($1, $2, 'overlap', $3)
      `, [adminId, `Overlap Alert: Multiple bureaus handling complaints for "${institutions[0].aicte_id}". Coordination required.`, c1.id]);
    }

    // Another overlap for inst 2
    const inst2Cases = await client.query(
      `SELECT id, assigned_bureau FROM complaints WHERE institution_id = $1 ORDER BY id`,
      [institutions[2].id]
    );
    if (inst2Cases.rows.length >= 2) {
      const c1 = inst2Cases.rows[0];
      const c2 = inst2Cases.rows[1];
      await client.query(`
        INSERT INTO overlap_flags (complaint_id_1, complaint_id_2, institution_id)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING
      `, [c1.id, c2.id, institutions[2].id]);
    }

    await client.query('COMMIT');
    console.log('✅ Seed complete!');
    console.log('\nLogin credentials:');
    console.log('  Admin:          admin@aicte.in         / admin123');
    console.log('  RB Officer:     rb.officer@aicte.in    / password123');
    console.log('  PGRC Officer:   pgrc.officer@aicte.in  / password123');
    console.log('  Bureau Officer: bureau.officer@aicte.in / password123');
    console.log('  Senior Mgmt:    senior@aicte.in        / password123');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seed failed:', err.message);
  } finally {
    client.release();
    process.exit();
  }
}

seed();
