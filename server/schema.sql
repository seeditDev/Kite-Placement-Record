-- PostgreSQL Schema for Assessment Dashboard

-- 1. Batches Table
CREATE TABLE IF NOT EXISTS batches (
    id VARCHAR(50) PRIMARY KEY, -- e.g., '2027', '2028', '2027-ELITE'
    description TEXT
);

-- 2. Departments Table
CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL
);

-- 3. Categories Table
CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL
);

-- 4. Students Table
CREATE TABLE IF NOT EXISTS students (
    id SERIAL PRIMARY KEY,
    register_no VARCHAR(50) UNIQUE NOT NULL, -- UUID/Register number
    university_roll_no VARCHAR(50), 
    name VARCHAR(255) NOT NULL,
    dob DATE,
    gender VARCHAR(20),
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    section VARCHAR(50),
    professional_email VARCHAR(255),
    personal_email VARCHAR(255),
    mobile_number VARCHAR(20),
    alternate_mobile_number VARCHAR(20),
    current_backlogs INTEGER DEFAULT 0,
    arear_history VARCHAR(255),
    marks_10th NUMERIC(5,2),
    marks_12th NUMERIC(5,2),
    diploma_percent NUMERIC(5,2),
    graduation_degree VARCHAR(100),
    branch VARCHAR(100),
    aggregate_percent_graduation NUMERIC(5,2),
    college_name VARCHAR(255),
    github_link VARCHAR(255),
    linkedin_link VARCHAR(255),
    profile_photo_link TEXT,
    resume_link TEXT,
    is_diploma BOOLEAN DEFAULT FALSE,
    batch_id VARCHAR(50) REFERENCES batches(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_students_batch ON students(batch_id);
CREATE INDEX IF NOT EXISTS idx_students_department ON students(department_id);
CREATE INDEX IF NOT EXISTS idx_students_category ON students(category_id);

-- 5. Assessments Table
CREATE TABLE IF NOT EXISTS assessments (
    id SERIAL PRIMARY KEY,
    batch_id VARCHAR(50) REFERENCES batches(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'weekly', 'daily', 'class', 'mcq'
    title VARCHAR(255) NOT NULL,
    date DATE
);

CREATE INDEX IF NOT EXISTS idx_assessments_batch ON assessments(batch_id);

-- 6. Scores Table (For Test Marks)
CREATE TABLE IF NOT EXISTS scores (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
    assessment_id INTEGER REFERENCES assessments(id) ON DELETE CASCADE,
    score NUMERIC NOT NULL,
    total_questions INTEGER, -- optional parameter
    duration VARCHAR(50),
    violations JSONB, -- Stored as JSONB for fast and structured querying
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, assessment_id)
);

CREATE INDEX IF NOT EXISTS idx_scores_student ON scores(student_id);
CREATE INDEX IF NOT EXISTS idx_scores_assessment ON scores(assessment_id);

-- 7. Staff Table (For Staff Portal Authentication)
CREATE TABLE IF NOT EXISTS staff (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL, -- Must use bcrypt
    name VARCHAR(255),
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    role VARCHAR(50) DEFAULT 'staff',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 8. Daily Attendance Table (To be entered securely by staff)
CREATE TABLE IF NOT EXISTS daily_attendance (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    session VARCHAR(50), -- e.g., 'Morning', 'Afternoon', 'Full Day'
    status VARCHAR(20) NOT NULL, -- 'Present', 'Absent', 'Late', 'Excused'
    entered_by INTEGER REFERENCES staff(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, date, session)
);

CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON daily_attendance(student_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON daily_attendance(date);

-- 9. Elite Attendance View or Summary
CREATE TABLE IF NOT EXISTS elite_attendance (
    student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    total_sessions INTEGER NOT NULL DEFAULT 48,
    present_sessions INTEGER NOT NULL DEFAULT 0
);

-- 10. Admins Table (For Super Admin Dashboard)
CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL, -- Must use bcrypt
    role VARCHAR(50) DEFAULT 'superadmin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
