const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

// GET /api/staff — all staff
router.get('/', authenticate(['superadmin']), async (req, res) => {
  try {
    const result = await pool.query('SELECT id, username, name, role, created_at FROM staff ORDER BY id');
    res.json(result.rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// POST /api/staff — create staff member
router.post('/', authenticate(['superadmin']), async (req, res) => {
  const { username, password, name, department, role = 'staff' } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  try {
    const hash = await bcrypt.hash(password, 10);
    let dept_id = null;
    if (department) {
      const d = await pool.query('INSERT INTO departments(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id', [department]);
      dept_id = d.rows[0].id;
    }
    const result = await pool.query(
      'INSERT INTO staff (username, password_hash, name, department_id, role) VALUES ($1,$2,$3,$4,$5) RETURNING id, username, name, role',
      [username, hash, name, dept_id, role]
    );
    res.json(result.rows[0]);
  } catch(e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Username already exists' });
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/staff/:id — update staff (reset password or name)
router.put('/:id', authenticate(['superadmin']), async (req, res) => {
  const { name, password } = req.body;
  try {
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await pool.query('UPDATE staff SET name=COALESCE($1,name), password_hash=$2 WHERE id=$3', [name, hash, req.params.id]);
    } else {
      await pool.query('UPDATE staff SET name=COALESCE($1,name) WHERE id=$2', [name, req.params.id]);
    }
    res.json({ message: 'Staff updated' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/staff/:id
router.delete('/:id', authenticate(['superadmin']), async (req, res) => {
  try {
    await pool.query('DELETE FROM staff WHERE id=$1', [req.params.id]);
    res.json({ message: 'Staff deleted' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
