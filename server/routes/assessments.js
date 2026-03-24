const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

// GET /api/assessments?batch_id=2027&type=weekly
router.get('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { batch_id, type } = req.query;
  let query = 'SELECT a.*, b.description as batch_name FROM assessments a LEFT JOIN batches b ON a.batch_id=b.id WHERE 1=1';
  const params = [];
  if (batch_id) { params.push(batch_id); query += ` AND a.batch_id=$${params.length}`; }
  if (type) { params.push(type); query += ` AND a.type=$${params.length}`; }
  query += ' ORDER BY a.date ASC, a.id ASC';
  try {
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// POST /api/assessments — create new assessment
router.post('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { batch_id, type, title, date } = req.body;
  if (!batch_id || !type || !title) return res.status(400).json({ error: 'batch_id, type, and title are required' });
  try {
    const result = await pool.query(
      'INSERT INTO assessments (batch_id, type, title, date) VALUES ($1,$2,$3,$4) RETURNING *',
      [batch_id, type, title, date || null]
    );
    res.json(result.rows[0]);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// PUT /api/assessments/:id — update assessment
router.put('/:id', authenticate(['superadmin']), async (req, res) => {
  const { title, date, type } = req.body;
  try {
    const result = await pool.query(
      'UPDATE assessments SET title=COALESCE($1,title), date=COALESCE($2,date), type=COALESCE($3,type) WHERE id=$4 RETURNING *',
      [title, date || null, type, req.params.id]
    );
    res.json(result.rows[0]);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/assessments/:id
router.delete('/:id', authenticate(['superadmin']), async (req, res) => {
  try {
    await pool.query('DELETE FROM assessments WHERE id=$1', [req.params.id]);
    res.json({ message: 'Assessment deleted' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/assessments/:id/scores — get all scores for an assessment
router.get('/:id/scores', authenticate(['superadmin', 'staff']), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT sc.*, s.name, s.university_roll_no as roll_no, s.register_no,
             CASE WHEN sc.total_questions > 0 THEN ROUND(sc.score * 100.0 / sc.total_questions, 2) ELSE NULL END as percentage
      FROM scores sc
      JOIN students s ON sc.student_id = s.id
      WHERE sc.assessment_id = $1
      ORDER BY sc.score DESC
    `, [req.params.id]);
    res.json(result.rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
