import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import session from "express-session";
import bcrypt from "bcryptjs";
import multer from "multer";
import fs from "fs";
import { createServer } from "http";
import { Server } from "socket.io";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});
const PORT = process.env.PORT || 1999;

// Configure multer for file uploads with dynamic destination
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // folderPath should be set by fields parsed before file
    const folderPath = req.body.folderPath || `./uploads/${Date.now()}`;
    const uploadPath = path.join(__dirname, folderPath);
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, file.originalname);
  }
});

const upload = multer({ storage: storage });

// Database configuration
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '', // Replace with your actual MySQL password
  database: 'mfu_exam_system',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

const pool = mysql.createPool(dbConfig);

// Session configuration
app.use(session({
  secret: 'mfu-exam-secret-key-2025',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true if using HTTPS
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use('/assets', express.static(path.join(__dirname, "assets")));
app.use('/uploads', express.static(path.join(__dirname, "uploads")));

// Middleware to check if lecturer is authenticated
function requireAuth(req, res, next) {
  if (!req.session.lecturerId) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

// ========== LECTURER AUTHENTICATION ROUTES ==========

// Lecturer login
app.post("/api/lecturer/login", async (req, res) => {
  try {
    const { lecturerId, email, password } = req.body;

    // Validate email domain
    if (!email.endsWith('@mfu.ac.th')) {
      return res.status(400).json({ error: 'Email must be from @mfu.ac.th domain' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM lecturers WHERE lecturer_id = ? AND email = ?',
      [lecturerId, email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const lecturer = rows[0];
    const isValidPassword = await bcrypt.compare(password, lecturer.password);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Set session
    req.session.lecturerId = lecturer.id;
    req.session.lecturerName = lecturer.name;

    res.json({ 
      message: 'Login successful',
      lecturer: {
        id: lecturer.id,
        lecturerId: lecturer.lecturer_id,
        email: lecturer.email,
        name: lecturer.name
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current lecturer info
app.get("/api/lecturer/me", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, lecturer_id, email, name FROM lecturers WHERE id = ?',
      [req.session.lecturerId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lecturer not found' });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error('Get lecturer error:', error);
    res.status(500).json({ error: 'Failed to get lecturer info' });
  }
});

// Lecturer logout
app.post("/api/lecturer/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ message: 'Logout successful' });
  });
});

// ========== STUDENT AUTHENTICATION ROUTES ==========

// Middleware to check if student is authenticated
function requireStudentAuth(req, res, next) {
  if (!req.session.studentId) {
    return res.status(401).json({ error: 'Student authentication required' });
  }
  next();
}

// Student login/registration
app.post("/api/student/login", async (req, res) => {
  try {
    const { email, firstName, lastName } = req.body;

    // Validate email domain
    if (!email.endsWith('@lamduan.mfu.ac.th')) {
      return res.status(400).json({ error: 'Email must be from @lamduan.mfu.ac.th domain' });
    }

    // Extract student ID from email (part before @)
    const studentId = email.split('@')[0];
    
    if (!studentId) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    let authTableAvailable = true;

    try {
      const [rows] = await pool.query(
        'SELECT student_id FROM student_auth WHERE student_id = ?',
        [studentId]
      );

      if (rows.length === 0) {
        await pool.query(
          'INSERT INTO student_auth (student_id, email, first_name, last_name) VALUES (?, ?, ?, ?)',
          [studentId, email, firstName, lastName]
        );
      } else {
        await pool.query(
          'UPDATE student_auth SET email = ?, first_name = ?, last_name = ? WHERE student_id = ?',
          [email, firstName, lastName, studentId]
        );
      }
    } catch (authError) {
      if (authError.code === 'ER_NO_SUCH_TABLE') {
        authTableAvailable = false;
        console.warn('student_auth table missing; continuing login without persisting auth record');
      } else {
        throw authError;
      }
    }

    // Get enrolled courses from students table
    const [enrollments] = await pool.query(
      'SELECT DISTINCT course_id, student_name FROM students WHERE student_id = ?',
      [studentId]
    );

    // Set session
    req.session.studentId = studentId;
    req.session.studentName = `${firstName} ${lastName}`;
    req.session.enrolledCourses = enrollments.map(e => e.course_id);

    res.json({ 
      message: 'Login successful',
      student: { 
        studentId, 
        firstName, 
        lastName, 
        email,
        enrolledCourses: enrollments.length,
        courses: enrollments
      }
    });
  } catch (error) {
    console.error('Student login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Lookup student info by email prior to login
app.get("/api/student/lookup", async (req, res) => {
  try {
    const email = (req.query.email ?? "").toString().trim();

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    if (!email.endsWith('@lamduan.mfu.ac.th')) {
      return res.status(400).json({ error: 'Email must be from @lamduan.mfu.ac.th domain' });
    }

    const studentId = email.split('@')[0];

    const [enrollments] = await pool.query(
      'SELECT DISTINCT student_id, student_name FROM students WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (enrollments.length > 0) {
      const fullName = (enrollments[0].student_name ?? '').trim();
      const nameParts = fullName.length > 0 ? fullName.split(/\s+/) : [];
      const firstName = nameParts[0] ?? '';
      const lastName = nameParts.slice(1).join(' ') ?? '';

      return res.json({
        studentId: enrollments[0].student_id,
        firstName,
        lastName,
        email,
        fromEnrollment: true
      });
    }

    let studentAuthRecord = null;

    try {
      const [rows] = await pool.query(
        'SELECT student_id AS studentId, email, first_name AS firstName, last_name AS lastName FROM student_auth WHERE student_id = ?',
        [studentId]
      );
      if (rows.length > 0) {
        studentAuthRecord = rows[0];
      }
    } catch (queryError) {
      if (queryError.code !== 'ER_NO_SUCH_TABLE') {
        throw queryError;
      }
      console.warn('student_auth table missing, continuing without it');
    }

    if (studentAuthRecord) {
      return res.json(studentAuthRecord);
    }

    return res.status(404).json({ error: 'Student not found' });
  } catch (error) {
    console.error('Student lookup error:', error);
    res.status(500).json({ error: 'Lookup failed', details: error.message });
  }
});

// Get current student info
app.get("/api/student/me", requireStudentAuth, async (req, res) => {
  try {
    const studentId = req.session.studentId;

    // Prefer students table (enrollment data) so dashboard works even without student_auth
    const [enrollmentRows] = await pool.query(
      'SELECT student_id, student_name, created_at FROM students WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (enrollmentRows.length > 0) {
      const fullName = (enrollmentRows[0].student_name ?? '').trim();
      const parts = fullName.length > 0 ? fullName.split(/\s+/) : [];
      const firstName = parts[0] ?? '';
      const lastName = parts.slice(1).join(' ');

      return res.json({
        student_id: studentId,
        email: `${studentId}@lamduan.mfu.ac.th`,
        first_name: firstName,
        last_name: lastName,
        source: 'students'
      });
    }

    try {
      const [rows] = await pool.query(
        'SELECT student_id, email, first_name, last_name FROM student_auth WHERE student_id = ?',
        [studentId]
      );

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Student not found' });
      }

      res.json({ ...rows[0], source: 'student_auth' });
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE') {
        console.warn('student_auth table missing when fetching /api/student/me');
        return res.status(404).json({ error: 'Student not found' });
      }
      throw error;
    }
  } catch (error) {
    console.error('Get student error:', error);
    res.status(500).json({ error: 'Failed to get student info' });
  }
});

// Student logout
app.post("/api/student/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ message: 'Logout successful' });
  });
});

// Check if exam exists and if student has already taken it
app.get("/api/student/check-exam/:courseCode", requireStudentAuth, async (req, res) => {
  try {
    const { courseCode } = req.params;

    // Find course by code
    const [courses] = await pool.query(
      'SELECT id, course_code, course_name FROM courses WHERE course_code = ?',
      [courseCode]
    );

    if (courses.length === 0) {
      return res.status(404).json({ error: 'Course not found' });
    }

    const course = courses[0];

    // Check if student has already taken this exam
    const [results] = await pool.query(
      'SELECT * FROM exam_results WHERE student_id = ? AND course_id = ?',
      [req.session.studentId, course.id]
    );

    if (results.length > 0) {
      return res.json({
        alreadyTaken: true,
        result: results[0],
        courseName: course.course_name
      });
    }

    res.json({
      alreadyTaken: false,
      courseId: course.id,
      courseName: course.course_name,
      courseCode: course.course_code
    });
  } catch (error) {
    console.error('Check exam error:', error);
    res.status(500).json({ error: 'Failed to check exam status' });
  }
});

// Get student exam history
app.get("/api/student/exam-history", requireStudentAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT er.*, c.course_code, c.course_name 
       FROM exam_results er
       JOIN courses c ON er.course_id = c.id
       WHERE er.student_id = ?
       ORDER BY er.submitted_at DESC`,
      [req.session.studentId]
    );

    res.json(rows);
  } catch (error) {
    console.error('Get exam history error:', error);
    res.status(500).json({ error: 'Failed to get exam history' });
  }
});

// ========== COURSES ROUTES ==========

// Get all courses for lecturer
app.get("/api/lecturer/courses", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM courses WHERE lecturer_id = ? ORDER BY created_at DESC',
      [req.session.lecturerId]
    );
    res.json(rows);
  } catch (error) {
    console.error('Get courses error:', error);
    res.status(500).json({ error: 'Failed to get courses' });
  }
});

// Create new course
app.post("/api/lecturer/courses", requireAuth, async (req, res) => {
  try {
    const { courseCode, courseName } = req.body;

    if (!courseCode || !courseName) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const [result] = await pool.query(
      'INSERT INTO courses (lecturer_id, course_code, course_name) VALUES (?, ?, ?)',
      [req.session.lecturerId, courseCode, courseName]
    );

    // Create default settings for the new course
    const courseId = result.insertId;
    const defaultSettings = [
      { name: 'cursor_boundary', value: 'true' },
      { name: 'camera_warning_count', value: '5' },
      { name: 'tab_switching_count', value: '3' }
    ];

    for (const setting of defaultSettings) {
      await pool.query(
        'INSERT INTO exam_settings (course_id, setting_name, setting_value) VALUES (?, ?, ?)',
        [courseId, setting.name, setting.value]
      );
    }

    res.json({ message: 'Course created successfully', id: courseId });
  } catch (error) {
    console.error('Create course error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Course code already exists' });
    }
    res.status(500).json({ error: 'Failed to create course' });
  }
});

// Delete course
app.delete("/api/lecturer/courses/:id", requireAuth, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM courses WHERE id = ? AND lecturer_id = ?',
      [req.params.id, req.session.lecturerId]
    );
    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Delete course error:', error);
    res.status(500).json({ error: 'Failed to delete course' });
  }
});

// ========== STUDENT ACCESS MANAGEMENT ROUTES ==========

// Add single student to course
app.post("/api/lecturer/courses/:courseId/students", requireAuth, async (req, res) => {
  try {
    const { courseId } = req.params;
    const { studentId, studentName } = req.body;

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Check if student already enrolled
    const [existing] = await pool.query(
      'SELECT * FROM students WHERE course_id = ? AND student_id = ?',
      [courseId, studentId]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Student already enrolled in this course' });
    }

    // Add student to course
    await pool.query(
      'INSERT INTO students (course_id, student_id, student_name) VALUES (?, ?, ?)',
      [courseId, studentId, studentName]
    );

    res.json({ message: 'Student added successfully' });
  } catch (error) {
    console.error('Add student error:', error);
    res.status(500).json({ error: 'Failed to add student' });
  }
});

// Bulk add students from Excel
app.post("/api/lecturer/courses/:courseId/students/bulk", requireAuth, async (req, res) => {
  try {
    const { courseId } = req.params;
    const { students } = req.body;

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    let added = 0;
    let skipped = 0;

    for (const student of students) {
      try {
        // Check if student already enrolled
        const [existing] = await pool.query(
          'SELECT * FROM students WHERE course_id = ? AND student_id = ?',
          [courseId, student.studentId]
        );

        if (existing.length === 0) {
          await pool.query(
            'INSERT INTO students (course_id, student_id, student_name) VALUES (?, ?, ?)',
            [courseId, student.studentId, student.studentName]
          );
          added++;
        } else {
          skipped++;
        }
      } catch (error) {
        console.error(`Error adding student ${student.studentId}:`, error);
        skipped++;
      }
    }

    res.json({ 
      message: 'Bulk upload completed', 
      added, 
      skipped 
    });
  } catch (error) {
    console.error('Bulk add students error:', error);
    res.status(500).json({ error: 'Failed to add students' });
  }
});

// Get all students for a course
app.get("/api/lecturer/courses/:courseId/students", requireAuth, async (req, res) => {
  try {
    const { courseId } = req.params;

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [students] = await pool.query(
      'SELECT student_id, student_name, created_at FROM students WHERE course_id = ? ORDER BY student_name',
      [courseId]
    );

    res.json(students);
  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ error: 'Failed to get students' });
  }
});

// Remove student from course
app.delete("/api/lecturer/courses/:courseId/students/:studentId", requireAuth, async (req, res) => {
  try {
    const { courseId, studentId } = req.params;

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await pool.query(
      'DELETE FROM students WHERE course_id = ? AND student_id = ?',
      [courseId, studentId]
    );

    res.json({ message: 'Student removed successfully' });
  } catch (error) {
    console.error('Remove student error:', error);
    res.status(500).json({ error: 'Failed to remove student' });
  }
});

// ========== EXAM SETTINGS ROUTES ==========

// Get settings for a course
app.get("/api/lecturer/settings/:courseId", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT es.setting_name, es.setting_value 
       FROM exam_settings es
       JOIN courses c ON es.course_id = c.id
       WHERE es.course_id = ? AND c.lecturer_id = ?`,
      [req.params.courseId, req.session.lecturerId]
    );

    const settings = {};
    rows.forEach(row => {
      settings[row.setting_name] = row.setting_value;
    });

    res.json(settings);
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

// Save settings for a course
app.post("/api/lecturer/settings/:courseId", requireAuth, async (req, res) => {
  try {
    const { cursor_boundary, camera_warning_count, tab_switching_count } = req.body;
    const courseId = req.params.courseId;

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const settings = [
      { name: 'cursor_boundary', value: cursor_boundary },
      { name: 'camera_warning_count', value: camera_warning_count },
      { name: 'tab_switching_count', value: tab_switching_count }
    ];

    for (const setting of settings) {
      await pool.query(
        `INSERT INTO exam_settings (course_id, setting_name, setting_value) 
         VALUES (?, ?, ?) 
         ON DUPLICATE KEY UPDATE setting_value = ?`,
        [courseId, setting.name, setting.value, setting.value]
      );
    }

    res.json({ message: 'Settings saved successfully' });
  } catch (error) {
    console.error('Save settings error:', error);
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// ========== QUESTIONS ROUTES ==========

// Get all questions for a course
app.get("/api/lecturer/questions/:courseId", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT q.* FROM questions q
       JOIN courses c ON q.course_id = c.id
       WHERE q.course_id = ? AND c.lecturer_id = ?
       ORDER BY q.created_at DESC`,
      [req.params.courseId, req.session.lecturerId]
    );
    res.json(rows);
  } catch (error) {
    console.error('Get questions error:', error);
    res.status(500).json({ error: 'Failed to get questions' });
  }
});

// Create new question for a course
app.post("/api/lecturer/questions/:courseId", requireAuth, async (req, res) => {
  try {
    const { questionType, questionText, options, correctAnswer, points } = req.body;
    const courseId = req.params.courseId;

    if (!questionType || !questionText || !correctAnswer) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Verify course belongs to lecturer
    const [courses] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND lecturer_id = ?',
      [courseId, req.session.lecturerId]
    );

    if (courses.length === 0) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [result] = await pool.query(
      `INSERT INTO questions (course_id, question_type, question_text, options, correct_answer, points) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [courseId, questionType, questionText, JSON.stringify(options), correctAnswer, points || 1]
    );

    res.json({ message: 'Question created successfully', id: result.insertId });
  } catch (error) {
    console.error('Create question error:', error);
    res.status(500).json({ error: 'Failed to create question' });
  }
});

// Delete question
app.delete("/api/lecturer/questions/:courseId/:questionId", requireAuth, async (req, res) => {
  try {
    await pool.query(
      `DELETE q FROM questions q
       JOIN courses c ON q.course_id = c.id
       WHERE q.id = ? AND q.course_id = ? AND c.lecturer_id = ?`,
      [req.params.questionId, req.params.courseId, req.session.lecturerId]
    );
    res.json({ message: 'Question deleted successfully' });
  } catch (error) {
    console.error('Delete question error:', error);
    res.status(500).json({ error: 'Failed to delete question' });
  }
});

// ========== EXAM RESULTS ROUTES ==========

// Get exam results for a course
app.get("/api/lecturer/results/:courseId", requireAuth, async (req, res) => {
  try {
    const courseId = req.params.courseId;
    let query, params;
    
    if (courseId && courseId !== '' && courseId !== 'all') {
      // Get results for specific course
      query = `SELECT er.*, c.course_code, c.course_name FROM exam_results er
               JOIN courses c ON er.course_id = c.id
               WHERE er.course_id = ? AND c.lecturer_id = ?
               ORDER BY er.submitted_at DESC`;
      params = [courseId, req.session.lecturerId];
    } else {
      // Get all results for all lecturer's courses
      query = `SELECT er.*, c.course_code, c.course_name FROM exam_results er
               JOIN courses c ON er.course_id = c.id
               WHERE c.lecturer_id = ?
               ORDER BY er.submitted_at DESC`;
      params = [req.session.lecturerId];
    }
    
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Get results error:', error);
    res.status(500).json({ error: 'Failed to get results' });
  }
});

// Export exam results as CSV
app.get("/api/lecturer/results/:courseId/export", requireAuth, async (req, res) => {
  try {
    const courseId = req.params.courseId;
    let query, params;
    
    if (courseId && courseId !== '' && courseId !== 'all') {
      query = `SELECT er.student_id, er.first_name, er.last_name, er.score, er.total_questions, 
               er.camera_warnings, er.tab_violations, er.is_terminated, er.submitted_at, 
               c.course_code, c.course_name 
               FROM exam_results er
               JOIN courses c ON er.course_id = c.id
               WHERE er.course_id = ? AND c.lecturer_id = ?
               ORDER BY er.submitted_at DESC`;
      params = [courseId, req.session.lecturerId];
    } else {
      query = `SELECT er.student_id, er.first_name, er.last_name, er.score, er.total_questions, 
               er.camera_warnings, er.tab_violations, er.is_terminated, er.submitted_at, 
               c.course_code, c.course_name 
               FROM exam_results er
               JOIN courses c ON er.course_id = c.id
               WHERE c.lecturer_id = ?
               ORDER BY er.submitted_at DESC`;
      params = [req.session.lecturerId];
    }
    
    const [rows] = await pool.query(query, params);
    
    // Generate CSV
    let csv = 'Student ID,First Name,Last Name,Course Code,Course Name,Score,Total Questions,Percentage,Camera Warnings,Tab Violations,Status,Submitted At\n';
    
    rows.forEach(row => {
      const percentage = ((row.score / row.total_questions) * 100).toFixed(2);
      const status = row.is_terminated ? 'Terminated' : 'Completed';
      const submittedAt = new Date(row.submitted_at).toLocaleString();
      
      csv += `${row.student_id},${row.first_name || ''},${row.last_name || ''},${row.course_code},"${row.course_name}",${row.score},${row.total_questions},${percentage}%,${row.camera_warnings},${row.tab_violations},${status},${submittedAt}\n`;
    });
    
    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="exam_results_${courseId || 'all'}_${Date.now()}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Export results error:', error);
    res.status(500).json({ error: 'Failed to export results' });
  }
});

// ========== STUDENT EXAM ROUTES ==========

// Get exam settings for a course (public)
app.get("/api/exam/settings/:courseId", async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT setting_name, setting_value FROM exam_settings WHERE course_id = ?',
      [req.params.courseId]
    );

    const settings = {};
    rows.forEach(row => {
      settings[row.setting_name] = row.setting_value;
    });

    res.json(settings);
  } catch (error) {
    console.error('Get exam settings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

// Get questions for exam (public)
app.get("/api/exam/questions/:courseId", async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, question_type, question_text, options FROM questions WHERE course_id = ? ORDER BY RAND()',
      [req.params.courseId]
    );

    if (rows.length > 0) {
      const questions = rows.map(q => ({
        id: `q${q.id}`,
        text: q.question_text,
        options: JSON.parse(q.options || '[]'),
        type: q.question_type
      }));
      return res.json({ questions });
    }

    res.json({ questions: [] });
  } catch (error) {
    console.error('Get exam questions error:', error);
    res.status(500).json({ error: 'Failed to get questions' });
  }
});

// Get existing violations for student (to resume exam with existing counts)
app.get("/api/exam/violations/:courseId", async (req, res) => {
  try {
    const courseId = req.params.courseId;
    const studentId = req.session?.studentId;

    if (!studentId) {
      return res.json({ violations: null });
    }

    const [rows] = await pool.query(
      'SELECT camera_warnings, tab_violations FROM exam_results WHERE student_id = ? AND course_id = ? ORDER BY submitted_at DESC LIMIT 1',
      [studentId, courseId]
    );

    if (rows.length > 0) {
      res.json({ violations: rows[0] });
    } else {
      res.json({ violations: null });
    }
  } catch (error) {
    console.error('Get violations error:', error);
    res.status(500).json({ error: 'Failed to get violations' });
  }
});

// Submit exam (public)
app.post("/api/exam/submit/:courseId", async (req, res) => {
  const { answers, warnings, tabViolations, terminated, studentId, firstName, lastName, flaggedQuestions, folderPath } = req.body ?? {};
  const courseId = req.params.courseId;

  if (!answers || typeof answers !== "object") {
    return res.status(400).json({ error: "Invalid payload" });
  }

  // Get student ID from session if available, otherwise use provided studentId
  const finalStudentId = req.session?.studentId || studentId || 'anonymous';
  const finalFirstName = req.session?.studentId ? null : (firstName || null);
  const finalLastName = req.session?.studentId ? null : (lastName || null);

  // If we have a session student ID, get their info from database
  let studentInfo = { first_name: finalFirstName, last_name: finalLastName };
  if (req.session?.studentId) {
    try {
      const [studentRows] = await pool.query(
        'SELECT first_name, last_name FROM student_auth WHERE student_id = ?',
        [req.session.studentId]
      );
      if (studentRows.length > 0) {
        studentInfo = studentRows[0];
      }
    } catch (err) {
      console.error('Error fetching student info:', err);
    }
  }

  try {
    // Get correct answers from database
    const [dbQuestions] = await pool.query(
      'SELECT id, correct_answer, question_type FROM questions WHERE course_id = ?',
      [courseId]
    );
    
    let questionsMap = {};
    dbQuestions.forEach(q => {
      questionsMap[`q${q.id}`] = {
        correctAnswer: q.correct_answer,
        questionType: q.question_type
      };
    });

    const score = Object.keys(answers).reduce((acc, questionId) => {
      const questionData = questionsMap[questionId];
      if (!questionData) return acc;
      
      const studentAnswer = answers[questionId];
      const correctAnswer = questionData.correctAnswer;
      
      // Handle multiple_choice (correct_answer stored as JSON array)
      if (questionData.questionType === 'multiple_choice') {
        try {
          const correctAnswers = JSON.parse(correctAnswer);
          const studentAnswers = Array.isArray(studentAnswer) ? studentAnswer : [studentAnswer];
          
          // Check if arrays match (same length and same items)
          if (correctAnswers.length === studentAnswers.length &&
              correctAnswers.every(ans => studentAnswers.includes(ans))) {
            return acc + 1;
          }
        } catch (e) {
          console.error('Error parsing multiple_choice answer:', e);
        }
        return acc;
      }
      
      // Handle single answer questions
      return acc + (studentAnswer === correctAnswer ? 1 : 0);
    }, 0);

    const summary = {
      score,
      total: Object.keys(questionsMap).length,
      warnings: warnings ?? 0,
      tabViolations: tabViolations ?? 0,
      terminated: Boolean(terminated)
    };

    // Use provided folderPath or generate new one
    const finalFolderPath = folderPath || (() => {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const studentName = studentInfo.first_name && studentInfo.last_name 
        ? `${studentInfo.first_name}_${studentInfo.last_name}` 
        : finalStudentId;
      return `uploads/${courseId}/${studentName}_${timestamp}`;
    })();

    // Save to database
    await pool.query(
      `INSERT INTO exam_results 
       (student_id, first_name, last_name, course_id, score, total_questions, camera_warnings, tab_violations, is_terminated, flagged_questions, folder_path, answers) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        finalStudentId,
        studentInfo.first_name,
        studentInfo.last_name,
        courseId,
        score,
        summary.total,
        warnings ?? 0,
        tabViolations ?? 0,
        terminated ? 1 : 0,
        JSON.stringify(flaggedQuestions || []),
        finalFolderPath,
        JSON.stringify(answers)
      ]
    );

    console.log("Exam submission received", summary);
    res.json({ message: "Submission received", summary, folderPath: finalFolderPath });
  } catch (error) {
    console.error('Submit error:', error);
    res.status(500).json({ error: 'Failed to submit exam' });
  }
});

// Upload photo endpoint
app.post("/api/exam/upload-photo", upload.single('photo'), async (req, res) => {
  try {
    console.log('Photo uploaded:', req.file?.path, 'Reason:', req.body.reason);
    
    // Save photo metadata with reason
    if (req.file && req.body.reason && req.body.folderPath) {
      const metadataPath = path.join(__dirname, req.body.folderPath, 'metadata.json');
      let metadata = { photos: [] };
      
      // Read existing metadata if it exists
      if (fs.existsSync(metadataPath)) {
        try {
          const data = fs.readFileSync(metadataPath, 'utf8');
          metadata = JSON.parse(data);
        } catch (e) {
          console.error('Error reading metadata:', e);
        }
      }
      
      // Add new photo entry
      metadata.photos.push({
        filename: req.file.filename,
        reason: req.body.reason,
        timestamp: Date.now(),
        uploadedAt: new Date().toISOString()
      });
      
      // Save updated metadata
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
    }
    
    res.json({ success: true, path: req.file?.path });
  } catch (error) {
    console.error('Photo upload error:', error);
    res.status(500).json({ error: 'Failed to upload photo' });
  }
});

// Upload video endpoint
app.post("/api/exam/upload-video", upload.single('video'), async (req, res) => {
  try {
    console.log('Video uploaded:', req.file?.path);
    res.json({ success: true, path: req.file?.path });
  } catch (error) {
    console.error('Video upload error:', error);
    res.status(500).json({ error: 'Failed to upload video' });
  }
});

// Get folder contents API
app.get("/api/folder-contents", async (req, res) => {
  try {
    const folderPath = req.query.path;
    if (!folderPath) {
      return res.status(400).json({ error: 'Folder path required' });
    }

    const fullPath = path.join(__dirname, folderPath);
    
    // Check if folder exists
    if (!fs.existsSync(fullPath)) {
      return res.json({ 
        folderName: folderPath.split('/').pop(),
        video: null, 
        photos: [] 
      });
    }

    const files = fs.readdirSync(fullPath);
    
    // Separate video and photos
    const video = files.find(f => f.endsWith('.webm'));
    const photoFiles = files.filter(f => f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png'));
    
    // Read metadata for photo reasons
    let metadata = { photos: [] };
    const metadataPath = path.join(fullPath, 'metadata.json');
    if (fs.existsSync(metadataPath)) {
      try {
        const data = fs.readFileSync(metadataPath, 'utf8');
        metadata = JSON.parse(data);
      } catch (e) {
        console.error('Error reading metadata:', e);
      }
    }
    
    // Map photos with their reasons
    const photos = photoFiles.map(filename => {
      const photoMeta = metadata.photos.find(p => p.filename === filename);
      return {
        path: path.join(folderPath, filename).replace(/\\/g, '/'),
        filename: filename,
        reason: photoMeta?.reason || 'Unknown reason',
        timestamp: photoMeta?.timestamp || null
      };
    });

    res.json({
      folderName: folderPath.split('/').pop(),
      video: video ? path.join(folderPath, video).replace(/\\/g, '/') : null,
      photos: photos
    });
  } catch (error) {
    console.error('Folder contents error:', error);
    res.status(500).json({ error: 'Failed to read folder' });
  }
});

// Legacy routes (for backward compatibility)
const demoQuestions = [
  {
    id: "q1",
    text: "Which HTTP method is typically used to retrieve data from a server?",
    options: ["GET", "POST", "PUT", "DELETE"],
    answer: "GET"
  },
  {
    id: "q2",
    text: "What does CSS stand for?",
    options: [
      "Computer Style Sheets",
      "Cascading Style Sheets",
      "Creative Styling System",
      "Central Styling Standard"
    ],
    answer: "Cascading Style Sheets"
  },
  {
    id: "q3",
    text: "Which Node.js module is commonly used to create a web server?",
    options: ["express", "mongoose", "lodash", "webpack"],
    answer: "express"
  }
];

app.get("/api/questions", async (_req, res) => {
  try {
    // Try to get questions from database first
    const [rows] = await pool.query(
      'SELECT id, question_type, question_text, options FROM questions ORDER BY RAND() LIMIT 10'
    );

    if (rows.length > 0) {
      // Convert database questions to expected format
      const questions = rows.map(q => ({
        id: `q${q.id}`,
        text: q.question_text,
        options: JSON.parse(q.options || '[]'),
        type: q.question_type
      }));
      return res.json({ questions });
    }

    // Fallback to demo questions if no questions in database
    res.json({ questions: demoQuestions.map(({ answer, ...rest }) => rest) });
  } catch (error) {
    console.error('Get questions error:', error);
    // Fallback to demo questions on error
    res.json({ questions: demoQuestions.map(({ answer, ...rest }) => rest) });
  }
});

app.post("/api/submit", async (req, res) => {
  const { answers, warnings, tabViolations, terminated, studentId } = req.body ?? {};

  if (!answers || typeof answers !== "object") {
    return res.status(400).json({ error: "Invalid payload" });
  }

  try {
    // Get correct answers from database
    const [dbQuestions] = await pool.query('SELECT id, correct_answer FROM questions');
    
    let questionsMap = {};
    let useDemo = false;

    if (dbQuestions.length > 0) {
      dbQuestions.forEach(q => {
        questionsMap[`q${q.id}`] = q.correct_answer;
      });
    } else {
      useDemo = true;
      demoQuestions.forEach(q => {
        questionsMap[q.id] = q.answer;
      });
    }

    const score = Object.keys(answers).reduce((acc, questionId) => {
      return acc + (answers[questionId] === questionsMap[questionId] ? 1 : 0);
    }, 0);

    const summary = {
      score,
      total: Object.keys(questionsMap).length,
      warnings: warnings ?? 0,
      tabViolations: tabViolations ?? 0,
      terminated: Boolean(terminated)
    };

    // Save to database if not using demo
    if (!useDemo) {
      // Get first lecturer ID for results (in production, this would be based on exam assignment)
      const [lecturers] = await pool.query('SELECT id FROM lecturers LIMIT 1');
      
      if (lecturers.length > 0) {
        await pool.query(
          `INSERT INTO exam_results 
           (student_id, lecturer_id, score, total_questions, camera_warnings, tab_violations, is_terminated, answers) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            studentId || 'anonymous',
            lecturers[0].id,
            score,
            summary.total,
            warnings ?? 0,
            tabViolations ?? 0,
            terminated ? 1 : 0,
            JSON.stringify(answers)
          ]
        );
      }
    }

    console.log("Exam submission received", summary);
    res.json({ message: "Submission received", summary });
  } catch (error) {
    console.error('Submit error:', error);
    
    // Fallback to demo scoring
    const score = demoQuestions.reduce((acc, question) => {
      return acc + (answers[question.id] === question.answer ? 1 : 0);
    }, 0);

    const summary = {
      score,
      total: demoQuestions.length,
      warnings: warnings ?? 0,
      tabViolations: tabViolations ?? 0,
      terminated: Boolean(terminated)
    };

    console.log("Exam submission received (demo mode)", summary);
    res.json({ message: "Submission received", summary });
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Socket.IO for real-time video monitoring
const activeStudents = new Map(); // socketId -> student info
const roomStudents = new Map(); // roomId -> Map<socketId, studentInfo>
const roomLecturers = new Map(); // roomId -> Set<socketId>
const lecturerRooms = new Map(); // lecturer socketId -> roomId

const getRoomId = (courseId) => `course:${courseId}`;

const removeLecturerFromRoom = (socketId, roomId) => {
  if (!roomId) {
    return;
  }
  const lecturers = roomLecturers.get(roomId);
  if (lecturers) {
    lecturers.delete(socketId);
    if (lecturers.size === 0) {
      roomLecturers.delete(roomId);
    }
  }
  lecturerRooms.delete(socketId);
};

io.on("connection", (socket) => {
  console.log("New connection:", socket.id);

  // Student joins exam monitoring for a specific course room
  socket.on("student-join", async (data = {}) => {
    const {
      studentId,
      studentName: incomingStudentName,
      courseId,
      audioMuted = true
    } = data;
    if (!studentId || !courseId) {
      return;
    }

    const roomId = getRoomId(courseId);
    socket.join(roomId);
    socket.data.role = "student";
    socket.data.roomId = roomId;

    let resolvedStudentName = (incomingStudentName ?? "").toString().trim();

    if (resolvedStudentName.length === 0) {
      try {
        const [nameRows] = await pool.query(
          "SELECT student_name FROM students WHERE student_id = ? LIMIT 1",
          [studentId]
        );
        if (nameRows.length > 0) {
          resolvedStudentName = (nameRows[0].student_name ?? "").toString().trim();
        }
      } catch (lookupError) {
        console.warn("Student name lookup failed", studentId, lookupError.message);
      }
    }

    if (resolvedStudentName.length === 0) {
      resolvedStudentName = studentId;
    }

    const studentInfo = {
      studentId,
      studentName: resolvedStudentName,
      courseId,
      socketId: socket.id,
      joinedAt: new Date(),
      audioMuted: Boolean(audioMuted)
    };

    activeStudents.set(socket.id, studentInfo);

    if (!roomStudents.has(roomId)) {
      roomStudents.set(roomId, new Map());
    }
    roomStudents.get(roomId)?.set(socket.id, studentInfo);

    console.log(`Student joined room ${roomId}: ${resolvedStudentName ?? studentId}`);

    const lecturers = roomLecturers.get(roomId);
    if (lecturers) {
      lecturers.forEach((lecturerSocketId) => {
        io.to(lecturerSocketId).emit("student-joined", studentInfo);
      });
    }
  });

  // Lecturer joins monitoring for a specific course room
  socket.on("lecturer-join", (data = {}) => {
    const { courseId } = data;
    if (!courseId) {
      return;
    }

    const roomId = getRoomId(courseId);
    const previousRoomId = lecturerRooms.get(socket.id);
    if (previousRoomId && previousRoomId !== roomId) {
      removeLecturerFromRoom(socket.id, previousRoomId);
    }

    socket.join(roomId);
    socket.data.role = "lecturer";
    socket.data.roomId = roomId;

    if (!roomLecturers.has(roomId)) {
      roomLecturers.set(roomId, new Set());
    }
    roomLecturers.get(roomId)?.add(socket.id);
    lecturerRooms.set(socket.id, roomId);

    console.log(`Lecturer joined monitoring room ${roomId}`);

    const studentsInRoom = roomStudents.get(roomId);
    socket.emit(
      "active-students",
      studentsInRoom ? Array.from(studentsInRoom.values()) : []
    );
  });

  // Handle video stream chunks from students (forward to lecturers in room)
  socket.on("video-stream", (data) => {
    const student = activeStudents.get(socket.id);
    if (!student) {
      return;
    }

    const lecturerSet = roomLecturers.get(getRoomId(student.courseId));
    if (!lecturerSet) {
      return;
    }

    lecturerSet.forEach((lecturerSocketId) => {
      io.to(lecturerSocketId).emit("student-video", {
        socketId: socket.id,
        studentData: student,
        stream: data
      });
    });
  });

  socket.on("audio-chunk", (data = {}) => {
    const student = activeStudents.get(socket.id);
    if (!student) {
      console.log('Audio chunk from unknown student:', socket.id);
      return;
    }
    
    if (student.audioMuted) {
      return;
    }

    const { chunk, sampleRate, channels } = data;
    if (!chunk) {
      console.log('Empty audio chunk from student:', student.studentId);
      return;
    }

    const lecturerSet = roomLecturers.get(getRoomId(student.courseId));
    if (!lecturerSet || lecturerSet.size === 0) {
      return;
    }

    const chunkSize = chunk.byteLength || chunk.length || 0;
    console.log(`Audio chunk from ${student.studentId}: ${chunkSize} bytes, sampleRate: ${sampleRate ?? 'n/a'}, channels: ${channels ?? 'n/a'}, muted: ${student.audioMuted}, lecturers: ${lecturerSet.size}`);

    lecturerSet.forEach((lecturerSocketId) => {
      io.to(lecturerSocketId).emit("student-audio", {
        socketId: socket.id,
        studentData: student,
        chunk,
        sampleRate: sampleRate ?? 16000,
        channels: channels ?? 1
      });
    });
  });

  // Handle student mute/unmute updates
  socket.on("toggle-audio", (data = {}) => {
    const student = activeStudents.get(socket.id);
    if (!student) {
      return;
    }

    student.audioMuted = Boolean(data.muted);

    const lecturerSet = roomLecturers.get(getRoomId(student.courseId));
    if (lecturerSet) {
      lecturerSet.forEach((lecturerSocketId) => {
        io.to(lecturerSocketId).emit("student-audio-status", {
          socketId: socket.id,
          muted: student.audioMuted
        });
      });
    }
  });

  // Lecturer requests to mute a student within their room
  socket.on("lecturer-mute-student", (data = {}) => {
    const { studentSocketId } = data;
    const lecturerRoomId = lecturerRooms.get(socket.id);
    if (!studentSocketId || !lecturerRoomId) {
      return;
    }

    const student = activeStudents.get(studentSocketId);
    if (student && getRoomId(student.courseId) === lecturerRoomId) {
      io.to(studentSocketId).emit("force-mute");
    }
  });

  socket.on("disconnect", () => {
    const role = socket.data?.role;
    const roomId = socket.data?.roomId;

    if (role === "student" && roomId) {
      const studentInfo = activeStudents.get(socket.id);
      if (studentInfo) {
        console.log(`Student disconnected from ${roomId}: ${studentInfo.studentName ?? studentInfo.studentId}`);
      }

      activeStudents.delete(socket.id);
      const studentsMap = roomStudents.get(roomId);
      if (studentsMap) {
        studentsMap.delete(socket.id);
        if (studentsMap.size === 0) {
          roomStudents.delete(roomId);
        }
      }

      const lecturerSet = roomLecturers.get(roomId);
      if (lecturerSet) {
        lecturerSet.forEach((lecturerSocketId) => {
          io.to(lecturerSocketId).emit("student-left", { socketId: socket.id });
        });
      }
    }

    if (role === "lecturer") {
      removeLecturerFromRoom(socket.id, roomId);
      console.log("Lecturer disconnected from monitoring", roomId ?? "");
    }
  });
});

httpServer.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Exam proctoring demo running at http://localhost:${PORT}`);
});

