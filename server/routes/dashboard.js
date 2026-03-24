const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/auth');
const router = express.Router();

/**
 * GET /api/dashboard/:batch
 * Returns the aggregated data structure that the React frontend expects
 */
router.get('/:batch', async (req, res) => {
  const { batch } = req.params;

  try {
    // 1. Weekly assessments aggregation
    const weeklyQ = `
      SELECT a.id, a.title as label, a.date,
        COUNT(sc.id) as participation_count,
        ROUND(AVG(sc.score), 2) as average_marks,
        MAX(sc.score) as max_marks
      FROM assessments a
      LEFT JOIN scores sc ON a.id = sc.assessment_id
      WHERE a.batch_id = $1 AND a.type = 'weekly'
      GROUP BY a.id, a.title, a.date
      ORDER BY a.date ASC
    `;
    const weekly = await pool.query(weeklyQ, [batch]);

    // 2. Daily coding aggregation
    const dailyQ = `
      SELECT a.id, a.title as date, a.date as sort_date,
        COUNT(sc.id) as participation_count,
        ROUND(AVG(sc.score), 2) as average_marks
      FROM assessments a
      LEFT JOIN scores sc ON a.id = sc.assessment_id
      WHERE a.batch_id = $1 AND a.type = 'daily'
      GROUP BY a.id, a.title, a.date
      ORDER BY a.date ASC
    `;
    const daily = await pool.query(dailyQ, [batch]);

    // 3. Class assessment aggregation (2028 only)
    const classQ = `
      SELECT a.title as label, a.date,
        COUNT(sc.id) as participation_count,
        ROUND(AVG(sc.score), 2) as average_marks,
        MAX(sc.score) as max_marks
      FROM assessments a
      LEFT JOIN scores sc ON a.id = sc.assessment_id
      WHERE a.batch_id = $1 AND a.type = 'class'
      GROUP BY a.title, a.date ORDER BY a.date
    `;
    const classData = await pool.query(classQ, [batch]);

    // 4. Student details
    const studentsQ = `
      SELECT s.id, s.name, s.register_no as id_code, s.university_roll_no as roll_no,
        d.name as branch,
        c.name as category,
        s.section,
        COUNT(DISTINCT sc.id) FILTER (WHERE a.type='weekly' AND sc.score > 0) as weekly_taken,
        COUNT(DISTINCT sc.id) FILTER (WHERE a.type='daily' AND sc.score > 0) as daily_taken,
        COALESCE(SUM(sc.score), 0) as total_score,
        json_object_agg(a.title, sc.score) FILTER (WHERE a.type='weekly' AND sc.score > 0) as weekly_scores,
        json_object_agg(a.title, json_build_object('mark', sc.score, 'date', a.title, 'problem', a.title)) FILTER (WHERE a.type='daily' AND sc.score > 0) as daily_score_map
      FROM students s
      LEFT JOIN departments d ON s.department_id = d.id
      LEFT JOIN categories c ON s.category_id = c.id
      LEFT JOIN scores sc ON sc.student_id = s.id
      LEFT JOIN assessments a ON sc.assessment_id = a.id AND a.batch_id = $1
      WHERE s.batch_id = $1
      GROUP BY s.id, s.name, s.register_no, s.university_roll_no, d.name, c.name, s.section
      ORDER BY total_score DESC
    `;
    const students = await pool.query(studentsQ, [batch]);

    // 5. Elite attendance
    let eliteAttendanceData = null;
    let eliteTotalSessions = null;
    if (batch === '2027-ELITE') {
      const attQ = `
        SELECT s.name, s.university_roll_no as roll_no, s.register_no,
          d.name as branch, ea.total_sessions, ea.present_sessions,
          ROUND(ea.present_sessions * 100.0 / NULLIF(ea.total_sessions, 0), 1) as attendance_pct
        FROM elite_attendance ea
        JOIN students s ON ea.student_id = s.id
        LEFT JOIN departments d ON s.department_id = d.id
        ORDER BY s.name
      `;
      const attResult = await pool.query(attQ);
      eliteAttendanceData = attResult.rows;
      if (attResult.rows.length > 0) eliteTotalSessions = attResult.rows[0].total_sessions;
    }

    // 6. MCQ Data
    const mcqQ = `
      SELECT s.name, s.university_roll_no as roll_no, a.title as test_title,
        sc.score, sc.total_questions, sc.duration, sc.violations, sc.timestamp,
        CASE WHEN sc.total_questions > 0 THEN ROUND(sc.score * 100.0 / sc.total_questions, 2) ELSE 0 END as percent
      FROM scores sc
      JOIN students s ON sc.student_id = s.id
      JOIN assessments a ON sc.assessment_id = a.id
      WHERE a.batch_id = $1 AND a.type = 'mcq'
      ORDER BY sc.timestamp DESC
    `;
    const mcqResult = await pool.query(mcqQ, [batch]);

    // 7. Total count and consistency
    const totalStudents = students.rows.length;
    const totalWeeklyTests = weekly.rows.length;
    const highlyConsistent = students.rows.filter(s => s.weekly_taken >= totalWeeklyTests && totalWeeklyTests > 0).length;
    const consistencyPercent = totalWeeklyTests > 0 ? ((highlyConsistent / (totalStudents || 1)) * 100).toFixed(1) : '0';

    // Format student details to match existing frontend shape
    const studentDetails = students.rows.map(s => ({
      id: s.id_code || s.roll_no,
      rollNo: s.roll_no,
      name: s.name,
      branch: s.branch,
      section: s.section,
      weeklyTaken: parseInt(s.weekly_taken) || 0,
      dailyTaken: parseInt(s.daily_taken) || 0,
      totalScore: parseFloat(s.total_score) || 0,
      weeklyScores: s.weekly_scores || {},
      dailyScores: s.daily_score_map ? Object.values(s.daily_score_map) : [],
      attendancePct: batch === '2027-ELITE' && eliteAttendanceData 
        ? (eliteAttendanceData.find(e => e.register_no === s.id_code)?.attendance_pct || 0) 
        : undefined
    }));

    res.json({
      summaries: weekly.rows,
      weeklyAssessments: weekly.rows.map(w => ({
        label: w.label,
        participationCount: parseInt(w.participation_count) || 0,
        averageMarks: w.average_marks || '0',
        maxMarks: w.max_marks || 0,
        date: w.date
      })),
      dailySummary: daily.rows.map(d => ({
        date: d.date,
        label: d.date,
        participationCount: parseInt(d.participation_count) || 0,
        averageMarks: d.average_marks || '0'
      })),
      classAssessmentDetails: classData.rows,
      totalStudents,
      consistencyPercent,
      studentDetails,
      eliteAttendanceData,
      eliteTotalSessions,
      eliteMCQData: mcqResult.rows.length > 0 ? mcqResult.rows : null
    });

  } catch(e) {
    console.error('Dashboard Error:', e);
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
