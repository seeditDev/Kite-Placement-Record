const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

// POST /api/attendance — Mark/update attendance for multiple students
// Body: { date, session, records: [{student_id, status}, ...] }
router.post('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { date, session = 'Full Day', records } = req.body;
  if (!date || !records || !Array.isArray(records)) return res.status(400).json({ error: 'date and records array required' });
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const rec of records) {
      await client.query(`
        INSERT INTO daily_attendance (student_id, date, session, status, entered_by)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (student_id, date, session) DO UPDATE SET status=EXCLUDED.status, entered_by=EXCLUDED.entered_by
      `, [rec.student_id, date, session, rec.status || 'Present', req.user.id]);
    }
    await client.query('COMMIT');
    res.json({ message: `Attendance saved for ${records.length} students.` });
  } catch(e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// GET /api/attendance?batch_id=2027&date=2026-03-24&session=Full Day
router.get('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { batch_id, date, session } = req.query;
  let query = `
    SELECT da.*, s.name, s.university_roll_no as roll_no, s.register_no
    FROM daily_attendance da
    JOIN students s ON da.student_id = s.id
    WHERE 1=1
  `;
  const params = [];
  if (date) { params.push(date); query += ` AND da.date = $${params.length}`; }
  if (session) { params.push(session); query += ` AND da.session = $${params.length}`; }
  if (batch_id) { params.push(batch_id); query += ` AND s.batch_id = $${params.length}`; }
  query += ' ORDER BY s.name';
  try {
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/attendance/summary?batch_id=2027 — attendance percentage per student
router.get('/summary', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { batch_id } = req.query;
  const query = `
    SELECT s.id, s.name, s.university_roll_no as roll_no, s.register_no,
      COUNT(da.id) FILTER (WHERE da.status = 'Present') as present,
      COUNT(da.id) FILTER (WHERE da.status = 'Absent') as absent,
      COUNT(da.id) as total_marked,
      ROUND(COUNT(da.id) FILTER (WHERE da.status = 'Present') * 100.0 / NULLIF(COUNT(da.id), 0), 2) as attendance_pct
    FROM students s
    LEFT JOIN daily_attendance da ON s.id = da.student_id
    ${batch_id ? 'WHERE s.batch_id = $1' : ''}
    GROUP BY s.id, s.name, s.university_roll_no, s.register_no
    ORDER BY attendance_pct DESC NULLS LAST
  `;
  try {
    const result = await pool.query(query, batch_id ? [batch_id] : []);
    res.json(result.rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
