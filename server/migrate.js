const fs = require('fs');
const path = require('path');
const Papa = require('papaparse');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://kite_placement_db_user:VkGWIc1EVAolLhKLunpmUM59dSK51MPp@dpg-d714kg5actks738n2d10-a.oregon-postgres.render.com/kite_placement_db',
  ssl: { rejectUnauthorized: false }
});

const DATA_DIR = path.join(__dirname, '../public/data');

const readCSV = (fileName, options = {}) => {
  const filePath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(filePath)) return null;
  const content = fs.readFileSync(filePath, 'utf8');
  return new Promise(resolve => {
    Papa.parse(content, {
      header: options.header !== false,
      skipEmptyLines: true,
      complete: results => resolve(results.data)
    });
  });
};

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // 1. Insert batches
    const batches = [
      { id: '2027', description: 'Batch 2027 General' },
      { id: '2028', description: 'Batch 2028 General' },
      { id: '2027-ELITE', description: 'Batch 2027 Elite' }
    ];
    for (let b of batches) {
      await client.query('INSERT INTO batches (id, description) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [b.id, b.description]);
    }
    
    console.log('✅ Batches inserted.');
    
    // Create categories & departments
    const catRes = await client.query('INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id', ['ELITE']);
    const eliteCatId = catRes.rows[0].id;

    // Helper to upsert student
    const upsertStudent = async (id, name, rollNo, batchId, branch = null, catId = null) => {
      const uniqueReg = (rollNo || id || '').trim().toUpperCase();
      if (!uniqueReg) return null;
      let deptId = null;
      if (branch) {
         const dRes = await client.query('INSERT INTO departments (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id', [branch]);
         deptId = dRes.rows[0].id;
      }
      
      const insertQuery = `
        INSERT INTO students (register_no, university_roll_no, name, batch_id, department_id, category_id, branch)
        VALUES ($1, $1, $2, $3, $4, $5, $6)
        ON CONFLICT (register_no) DO UPDATE SET
          name = EXCLUDED.name,
          batch_id = COALESCE(students.batch_id, EXCLUDED.batch_id),
          department_id = COALESCE(students.department_id, EXCLUDED.department_id),
          category_id = COALESCE(students.category_id, EXCLUDED.category_id),
          branch = COALESCE(students.branch, EXCLUDED.branch)
        RETURNING id
      `;
      const res = await client.query(insertQuery, [uniqueReg, name || uniqueReg, batchId, deptId, catId, branch]);
      return res.rows[0].id;
    };

    // Helper to upsert assessment
    const upsertAssessment = async (batchId, type, title, date) => {
        const d = date ? new Date(date).toISOString().split('T')[0] : null;
        const insertQuery = `
          INSERT INTO assessments (batch_id, type, title, date)
          VALUES ($1, $2, $3, $4)
          RETURNING id
        `;
        const res = await client.query(insertQuery, [batchId, type, title, d]);
        return res.rows[0].id;
    };

    // Helper to insert score
    const insertScore = async (studentId, assessmentId, mark, totalQs, duration, percent, violations) => {
        if (!studentId || !assessmentId) return;
        const insertQuery = `
          INSERT INTO scores (student_id, assessment_id, score, total_questions, duration, violations) 
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (student_id, assessment_id) DO UPDATE SET
            score = EXCLUDED.score,
            violations = COALESCE(scores.violations, EXCLUDED.violations)
        `;
        let violationsJson = violations ? JSON.stringify(violations) : null;
        await client.query(insertQuery, [studentId, assessmentId, mark, totalQs || null, duration || null, violationsJson]);
    };

    console.log('✅ Migrating Elite Attendance...');
    // Parse Elite
    const eliteRows = await readCSV('2027 Elite Attendance - Sheet1.csv', { header: false });
    if (eliteRows && eliteRows.length > 2) {
      for (let i = 2; i < eliteRows.length; i++) {
        const row = eliteRows[i];
        if (!row || row.length < 3) continue;
        const rollNo = (row[2] || '').trim();
        const name = (row[1] || '').trim();
        const branch = (row[3] || '').trim();
        const present = parseInt(row[4]) || 0;
        if (rollNo && name) {
          const sId = await upsertStudent(rollNo, name, rollNo, '2027-ELITE', branch, eliteCatId);
          await client.query('INSERT INTO elite_attendance (student_id, total_sessions, present_sessions) VALUES ($1, $2, $3) ON CONFLICT(student_id) DO UPDATE SET present_sessions=$3', [sId, 48, present]);
        }
      }
    }

    console.log('Migration Complete.');
    await client.query('COMMIT');
  } catch(e) {
    await client.query('ROLLBACK');
    console.error('Migration Error:', e);
  } finally {
    client.release();
  }
}

migrate();
