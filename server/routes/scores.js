const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const { Readable } = require('stream');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

// POST /api/scores/import — Bulk CSV import
// CSV format: roll_no, score (and optionally total_questions, duration)
router.post('/import', authenticate(['superadmin', 'staff']), upload.single('file'), async (req, res) => {
  const { assessment_id } = req.body;
  if (!assessment_id) return res.status(400).json({ error: 'assessment_id is required' });
  if (!req.file) return res.status(400).json({ error: 'CSV file is required' });

  const results = [];
  const errors = [];

  // Parse the uploaded CSV buffer
  const stream = Readable.from(req.file.buffer.toString('utf8'));
  const rows = [];
  await new Promise((resolve, reject) => {
    stream.pipe(csv())
      .on('data', data => rows.push(data))
      .on('end', resolve)
      .on('error', reject);
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const row of rows) {
      const roll = (row['roll_no'] || row['Roll No'] || row['RollNo'] || row['register_no'] || '').trim().toUpperCase();
      const score = parseFloat(row['score'] || row['Score'] || row['marks'] || row['Marks'] || 0);
      const total_q = parseInt(row['total_questions'] || row['Total Questions'] || 0) || null;
      const duration = (row['duration'] || row['Duration'] || '').trim() || null;

      if (!roll) { errors.push({ row, error: 'Missing roll number' }); continue; }
      if (isNaN(score)) { errors.push({ row, error: 'Invalid score' }); continue; }

      const studentRes = await client.query(
        'SELECT id FROM students WHERE UPPER(register_no)=$1 OR UPPER(university_roll_no)=$1',
        [roll]
      );

      if (studentRes.rows.length === 0) {
        errors.push({ roll, error: 'Student not found' }); continue;
      }
      const student_id = studentRes.rows[0].id;

      await client.query(`
        INSERT INTO scores (student_id, assessment_id, score, total_questions, duration)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (student_id, assessment_id) DO UPDATE SET score=EXCLUDED.score, total_questions=EXCLUDED.total_questions, duration=EXCLUDED.duration
      `, [student_id, parseInt(assessment_id), score, total_q, duration]);
      results.push({ roll, score });
    }
    await client.query('COMMIT');
    res.json({ success: true, imported: results.length, errors });
  } catch(e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// POST /api/scores — Add or update a single score
router.post('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { student_id, assessment_id, score, total_questions, duration } = req.body;
  if (!student_id || !assessment_id || score === undefined) return res.status(400).json({ error: 'student_id, assessment_id and score required' });
  try {
    const result = await pool.query(`
      INSERT INTO scores (student_id, assessment_id, score, total_questions, duration)
      VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (student_id, assessment_id) DO UPDATE SET score=EXCLUDED.score, total_questions=EXCLUDED.total_questions, duration=EXCLUDED.duration
      RETURNING *
    `, [student_id, assessment_id, score, total_questions||null, duration||null]);
    res.json(result.rows[0]);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/scores/:id
router.delete('/:id', authenticate(['superadmin']), async (req, res) => {
  try {
    await pool.query('DELETE FROM scores WHERE id=$1', [req.params.id]);
    res.json({ message: 'Score deleted' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
