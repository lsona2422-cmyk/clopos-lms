const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { pool, initializeDatabase } = require('./db');

// File upload setup
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static('public'));

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// Store verification codes in memory (replace with Redis in production)
const verificationCodes = new Map();

// Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'No token provided' });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

// Auth Routes
app.post('/api/register', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) return res.status(400).json({ error: 'Email required' });

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) return res.status(400).json({ error: 'Email already registered' });

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    verificationCodes.set(email, { code, timestamp: Date.now() });

    // Send email
    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: email,
      subject: 'CLOPOS LMS - Verification Code',
      html: `<h2>Welcome to CLOPOS LMS</h2><p>Your verification code is: <strong>${code}</strong></p>`
    }).catch(err => console.log('Email send error:', err));

    res.json({ message: 'Verification code sent', email });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/verify-code', async (req, res) => {
  try {
    const { email, code, password } = req.body;

    if (!email || !code || !password) return res.status(400).json({ error: 'Missing fields' });

    const stored = verificationCodes.get(email);
    if (!stored || stored.code !== code) return res.status(400).json({ error: 'Invalid code' });

    if (Date.now() - stored.timestamp > 300000) return res.status(400).json({ error: 'Code expired' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id, email, role',
      [email, hashedPassword, 'student']
    );

    verificationCodes.delete(email);

    const token = jwt.sign({ id: result.rows[0].id, email: result.rows[0].email, role: result.rows[0].role }, process.env.JWT_SECRET);
    res.json({ token, user: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (!result.rows.length) return res.status(401).json({ error: 'Invalid credentials' });

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET);
    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Lessons Routes
app.get('/api/lessons', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT id, lesson_number, title, description FROM lessons ORDER BY lesson_number');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/lessons/:id', authenticateToken, async (req, res) => {
  try {
    const lesson = await pool.query('SELECT * FROM lessons WHERE id = $1', [req.params.id]);
    if (!lesson.rows.length) return res.status(404).json({ error: 'Lesson not found' });
    res.json(lesson.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Questions Routes
app.get('/api/lessons/:lessonId/questions', authenticateToken, async (req, res) => {
  try {
    const { lessonId } = req.params;
    let query = 'SELECT id, lesson_id, question_number, question_text, type, options, correct_answer FROM questions WHERE lesson_id = $1 ORDER BY question_number';

    // For students, only show questions without correct_answer
    if (req.user.role === 'student') {
      query = 'SELECT id, lesson_id, question_number, question_text, type, options FROM questions WHERE lesson_id = $1 ORDER BY question_number';
    }

    const result = await pool.query(query, [lessonId]);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Test Results Routes
app.post('/api/test-results', authenticateToken, async (req, res) => {
  try {
    const { lessonId, answers } = req.body;
    const studentId = req.user.id;

    // Calculate score for multiple choice questions
    const questionsResult = await pool.query(
      'SELECT id, type, correct_answer FROM questions WHERE lesson_id = $1 AND type = $2',
      [lessonId, 'multiple_choice']
    );

    let score = 0;
    const questions = questionsResult.rows;
    questions.forEach(q => {
      if (answers[q.id] && answers[q.id] === q.correct_answer) score += 1;
    });

    const percentage = Math.round((score / (questions.length + 20)) * 100); // 30 MC + 20 open

    const result = await pool.query(
      'INSERT INTO test_results (student_id, lesson_id, score, answers, status) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (student_id, lesson_id) DO UPDATE SET answers = $4, updated_at = CURRENT_TIMESTAMP RETURNING *',
      [studentId, lessonId, percentage, JSON.stringify(answers), 'in_progress']
    );

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/test-results/:lessonId', authenticateToken, async (req, res) => {
  try {
    const { lessonId } = req.params;
    const result = await pool.query(
      'SELECT * FROM test_results WHERE student_id = $1 AND lesson_id = $2',
      [req.user.id, lessonId]
    );

    if (!result.rows.length) return res.status(404).json({ error: 'No test results found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// File upload routes
app.post('/api/lessons/:lessonId/files', authenticateToken, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });
    if (req.user.role !== 'owner') return res.status(403).json({ error: 'Only owners can upload files' });

    const { lessonId } = req.params;
    const result = await pool.query(
      'INSERT INTO lesson_files (lesson_id, file_name, file_path, uploaded_by) VALUES ($1, $2, $3, $4) RETURNING *',
      [lessonId, req.file.originalname, req.file.filename, req.user.id]
    );

    res.json({ success: true, file: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/lessons/:lessonId/files', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM lesson_files WHERE lesson_id = $1 ORDER BY uploaded_at DESC',
      [req.params.lessonId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/files/:fileId/download', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM lesson_files WHERE id = $1', [req.params.fileId]);
    if (!result.rows.length) return res.status(404).json({ error: 'File not found' });

    const file = result.rows[0];
    const filePath = path.join(uploadsDir, file.file_path);
    res.download(filePath, file.file_name);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/files/:fileId', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'owner') return res.status(403).json({ error: 'Only owners can delete files' });

    const result = await pool.query('SELECT * FROM lesson_files WHERE id = $1', [req.params.fileId]);
    if (!result.rows.length) return res.status(404).json({ error: 'File not found' });

    const file = result.rows[0];
    fs.unlinkSync(path.join(uploadsDir, file.file_path));
    await pool.query('DELETE FROM lesson_files WHERE id = $1', [req.params.fileId]);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Owner only routes
app.get('/api/owner/students', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'owner') return res.status(403).json({ error: 'Forbidden' });
    const result = await pool.query('SELECT id, email, created_at FROM users WHERE role = $1', ['student']);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/owner/results/:studentId', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'owner') return res.status(403).json({ error: 'Forbidden' });
    const result = await pool.query(
      'SELECT * FROM test_results WHERE student_id = $1 ORDER BY created_at DESC',
      [req.params.studentId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/owner/evaluate', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'owner') return res.status(403).json({ error: 'Forbidden' });
    const { testResultId, feedback, score } = req.body;

    const result = await pool.query(
      'UPDATE test_results SET owner_feedback = $1, score = $2, status = $3 WHERE id = $4 RETURNING *',
      [JSON.stringify(feedback), score, 'evaluated', testResultId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Initialize and start
(async () => {
  await initializeDatabase();

  // Create owner account
  const owner = await pool.query('SELECT id FROM users WHERE email = $1', [process.env.OWNER_EMAIL]);
  if (!owner.rows.length) {
    const hashedPassword = await bcrypt.hash(process.env.OWNER_PASSWORD, 10);
    await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)',
      [process.env.OWNER_EMAIL, hashedPassword, 'owner']
    );
    console.log('Owner account created');
  }

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
})();
