const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

// GET /api/students?batch_id=2027
router.get('/', authenticate(['superadmin', 'staff']), async (req, res) => {
  const { batch_id, search } = req.query;
  let query = `
    SELECT s.*, b.description as batch_name, d.name as department_name, c.name as category_name
    FROM students s
    LEFT JOIN batches b ON s.batch_id = b.id
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN categories c ON s.category_id = c.id
    WHERE 1=1
  `;
  const params = [];
  if (batch_id) { params.push(batch_id); query += ` AND s.batch_id = $${params.length}`; }
  if (search) { params.push(`%${search}%`); query += ` AND (s.name ILIKE $${params.length} OR s.register_no ILIKE $${params.length} OR s.university_roll_no ILIKE $${params.length})`; }
  query += ' ORDER BY s.name';
  try {
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/students — create or update a single student
router.post('/', authenticate(['superadmin']), async (req, res) => {
  const {
    register_no, university_roll_no, name, dob, gender, department, category, section,
    professional_email, personal_email, mobile_number, alternate_mobile_number,
    current_backlogs, arear_history, marks_10th, marks_12th, diploma_percent,
    graduation_degree, branch, aggregate_percent_graduation, college_name,
    github_link, linkedin_link, profile_photo_link, resume_link, is_diploma, batch_id
  } = req.body;
  try {
    let dept_id = null, cat_id = null;
    if (department) {
      const d = await pool.query('INSERT INTO departments(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id', [department]);
      dept_id = d.rows[0].id;
    }
    if (category) {
      const c = await pool.query('INSERT INTO categories(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id', [category]);
      cat_id = c.rows[0].id;
    }
    const q = `
      INSERT INTO students (register_no, university_roll_no, name, dob, gender, department_id, category_id, section,
        professional_email, personal_email, mobile_number, alternate_mobile_number, current_backlogs, arear_history,
        marks_10th, marks_12th, diploma_percent, graduation_degree, branch, aggregate_percent_graduation,
        college_name, github_link, linkedin_link, profile_photo_link, resume_link, is_diploma, batch_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
      ON CONFLICT (register_no) DO UPDATE SET
        name=EXCLUDED.name, university_roll_no=EXCLUDED.university_roll_no, dob=EXCLUDED.dob,
        gender=EXCLUDED.gender, department_id=EXCLUDED.department_id, category_id=EXCLUDED.category_id,
        section=EXCLUDED.section, professional_email=EXCLUDED.professional_email,
        personal_email=EXCLUDED.personal_email, mobile_number=EXCLUDED.mobile_number,
        alternate_mobile_number=EXCLUDED.alternate_mobile_number, current_backlogs=EXCLUDED.current_backlogs,
        arear_history=EXCLUDED.arear_history, marks_10th=EXCLUDED.marks_10th, marks_12th=EXCLUDED.marks_12th,
        diploma_percent=EXCLUDED.diploma_percent, graduation_degree=EXCLUDED.graduation_degree,
        branch=EXCLUDED.branch, aggregate_percent_graduation=EXCLUDED.aggregate_percent_graduation,
        college_name=EXCLUDED.college_name, github_link=EXCLUDED.github_link,
        linkedin_link=EXCLUDED.linkedin_link, profile_photo_link=EXCLUDED.profile_photo_link,
        resume_link=EXCLUDED.resume_link, is_diploma=EXCLUDED.is_diploma, batch_id=EXCLUDED.batch_id
      RETURNING *`;
    const values = [register_no, university_roll_no, name, dob||null, gender, dept_id, cat_id, section,
      professional_email, personal_email, mobile_number, alternate_mobile_number,
      current_backlogs||0, arear_history, marks_10th||null, marks_12th||null, diploma_percent||null,
      graduation_degree, branch, aggregate_percent_graduation||null,
      college_name, github_link, linkedin_link, profile_photo_link, resume_link, is_diploma||false, batch_id];
    const result = await pool.query(q, values);
    res.json(result.rows[0]);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/students/:id
router.delete('/:id', authenticate(['superadmin']), async (req, res) => {
  try {
    await pool.query('DELETE FROM students WHERE id = $1', [req.params.id]);
    res.json({ message: 'Student deleted' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/students/:id — single student profile with scores
router.get('/:id', authenticate(['superadmin', 'staff']), async (req, res) => {
  try {
    const s = await pool.query('SELECT s.*, d.name as dept, c.name as cat FROM students s LEFT JOIN departments d ON s.department_id=d.id LEFT JOIN categories c ON s.category_id=c.id WHERE s.id=$1', [req.params.id]);
    if (!s.rows.length) return res.status(404).json({ error: 'Not found' });
    const sc = await pool.query(`SELECT sc.*, a.title, a.type, a.date FROM scores sc JOIN assessments a ON sc.assessment_id=a.id WHERE sc.student_id=$1 ORDER BY a.date`, [req.params.id]);
    res.json({ ...s.rows[0], scores: sc.rows });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
