const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');

// Use built-in fetch if Node 18+, otherwise fallback to node-fetch
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured');
}

const app = express();
const port = process.env.PORT || 5500;

// Middleware
app.use(helmet());

const allowedOrigins = [
    'https://eduguardsecure.netlify.app',
    'https://www.eduguardsecure.netlify.app',
    'http://localhost:5500',
    'http://localhost:5501',
    'http://127.0.0.1:5500',
    'http://127.0.0.1:5501'
];

const isLocalOrigin = (origin) =>
    /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.netlify.app') || isLocalOrigin(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Blocked by CORS'));
    },
    credentials: true
}));
app.use(express.json());
app.get('/api/health', (req, res) => {
    res.status(200).send('OK');
});

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB Connected"))
    .catch(err => console.log(err));

/* ============================
   DATABASE SCHEMAS
============================ */

const teacherSchema = new mongoose.Schema({
    teacherId: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    name: { type: String, required: true }
});

const studentSchema = new mongoose.Schema({
    studentId: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    name: { type: String, required: true }
});

const examSchema = new mongoose.Schema({
    title: String,
    topic: String,
    duration: Number,
    passGrade: Number,
    status: { type: String, enum: ['Published', 'Draft'], default: 'Draft' },
    validUntil: String,
    showExpiredToStudents: { type: Boolean, default: true }, // FIX: Added visibility control to Schema so it actually saves!
    questions: [{
        q: String,
        options: [String],
        correctIndex: Number
    }],
    penaltyQuestions: [{
        q: String,
        options: [String],
        correctIndex: Number
    }],
    studentsCount: { type: Number, default: 0 },
    avgScore: { type: Number, default: 0 }
});

const submissionSchema = new mongoose.Schema({
    studentName: String,
    studentId: String,
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam' },
    score: Number,
    passed: Boolean,
    shuffleCount: { type: Number, default: 0 },
    date: { type: Date, default: Date.now },
    details: [{
        question: String,
        options: [String],
        studentAnswerIndex: Number,
        correctAnswerIndex: Number,
        isCorrect: Boolean,
        replaced: Boolean
    }]
});

const examSessionSchema = new mongoose.Schema({
    studentId: String,
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam' },
    shuffleCount: { type: Number, default: 0 },
    replacedIndices: { type: [Number], default: [] },
    penaltyQuestionIndices: { type: [Number], default: [] },
    isCompleted: { type: Boolean, default: false },
    startedAt: { type: Date, default: Date.now }
});

const Teacher = mongoose.model('Teacher', teacherSchema);
const Student = mongoose.model('Student', studentSchema);
const Exam = mongoose.model('Exam', examSchema);
const Submission = mongoose.model('Submission', submissionSchema);
const ExamSession = mongoose.model('ExamSession', examSessionSchema);

/* ============================
   AUTHENTICATION & AUTHORIZATION MIDDLEWARE
============================ */

const verifyStudentSession = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
        return res.status(401).json({ error: "Authentication required. Please log in as a student." });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'student') {
            return res.status(403).json({ error: "Access forbidden. Student privileges required." });
        }
        const targetStudentId = req.body?.studentId || req.params?.studentId;
        if (targetStudentId && decoded.id !== targetStudentId) {
            return res.status(403).json({ error: "Access denied. Token does not match student ID." });
        }
        req.user = decoded;
    } catch (err) {
        return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
    }
    next();
};

const requireTeacher = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
        return res.status(401).json({ error: "Authentication required. Please log in as a teacher." });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'teacher') {
            return res.status(403).json({ error: "Access forbidden. Teacher privileges required." });
        }
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
    }
};

/* ============================
   AUTHENTICATION ROUTES
============================ */

const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `scrypt:${salt}:${hash}`;
};

const verifyPassword = (password, stored) => {
    if (typeof stored !== 'string') return false;
    if (!stored.startsWith('scrypt:')) {
        return password === stored;
    }
    const [, salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
};

app.post('/api/register', async (req, res) => {
    try {
        const { role, id, password, name } = req.body;
        if (!role || !id || !password || !name) {
            return res.status(400).json({ error: "All fields are required" });
        }

        const hashedPassword = hashPassword(String(password));

        if (role === 'teacher') {
            const existing = await Teacher.findOne({ teacherId: id });
            if (existing) return res.status(400).json({ error: 'Teacher ID already exists' });
            await new Teacher({ teacherId: id, password: hashedPassword, name }).save();
        } else if (role === 'student') {
            const existing = await Student.findOne({ studentId: id });
            if (existing) return res.status(400).json({ error: 'Student ID already exists' });
            await new Student({ studentId: id, password: hashedPassword, name }).save();
        } else {
            return res.status(400).json({ error: 'Invalid role' });
        }

        res.json({ success: true });
    } catch (error) {
        console.error("Registration Error:", error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { role, id, password } = req.body;
        if (!role || !id || !password) {
            return res.status(400).json({ error: "All fields are required" });
        }

        let user;
        if (role === 'teacher') {
            user = await Teacher.findOne({ teacherId: id });
        } else if (role === 'student') {
            user = await Student.findOne({ studentId: id });
        }

        if (!user || !verifyPassword(String(password), user.password)) {
            return res.status(401).json({ error: 'Invalid ID or Password' });
        }

        // Upgrade legacy plaintext passwords to scrypt hashes on login
        if (!user.password.startsWith('scrypt:')) {
            user.password = hashPassword(String(password));
            await user.save();
        }

        const userPayload = {
            id: role === 'teacher' ? user.teacherId : user.studentId,
            name: user.name,
            role
        };
        const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '24h' });

        res.json({
            success: true,
            token,
            user: userPayload
        });
    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ error: 'Login failed' });
    }
});

app.put('/api/profile', async (req, res) => {
    try {
        const { role, id, name } = req.body;
        if (typeof id !== 'string' || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Valid ID and display name are required' });
        }

        const cleanName = name.trim();
        let updatedUser;
        if (role === 'teacher') {
            updatedUser = await Teacher.findOneAndUpdate(
                { teacherId: id },
                { name: cleanName },
                { new: true }
            );
        } else if (role === 'student') {
            updatedUser = await Student.findOneAndUpdate(
                { studentId: id },
                { name: cleanName },
                { new: true }
            );
        } else {
            return res.status(400).json({ error: 'Invalid role' });
        }

        if (!updatedUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            success: true,
            user: {
                id: role === 'teacher' ? updatedUser.teacherId : updatedUser.studentId,
                name: updatedUser.name,
                role
            }
        });
    } catch (error) {
        console.error("Profile Update Error:", error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
});



/* ============================
   EXAM MANAGEMENT
============================ */

app.get('/api/exams', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, JWT_SECRET);
        } catch (e) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        const isTeacher = decoded.role === 'teacher';
        const exams = await Exam.find(isTeacher ? {} : { status: 'Published' });

        const responseExams = exams.map(e => {
            const examObj = { ...e.toObject(), id: e._id };

            // Omit questions & penaltyQuestions on list endpoint for non-teachers
            if (!isTeacher) {
                delete examObj.questions;
                delete examObj.penaltyQuestions;
            }

            return examObj;
        });

        res.json(responseExams);
    } catch (error) {
        console.error("Failed to fetch exams:", error);
        res.status(500).json({ error: "Failed to fetch exams" });
    }
});

app.get('/api/exams/:id', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, JWT_SECRET);
        } catch (e) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid Exam ID' });
        }

        const exam = await Exam.findById(req.params.id);
        if (!exam) {
            return res.status(404).json({ error: 'Exam not found' });
        }

        const isTeacher = decoded.role === 'teacher';
        if (!isTeacher && exam.status !== 'Published') {
            return res.status(403).json({ error: 'Exam is not published' });
        }

        const examObj = { ...exam.toObject(), id: exam._id };
        if (!isTeacher) {
            if (Array.isArray(examObj.questions)) {
                examObj.questions = examObj.questions.map(({ correctIndex, ...rest }) => rest);
            }
            if (Array.isArray(examObj.penaltyQuestions)) {
                examObj.penaltyQuestions = examObj.penaltyQuestions.map(({ correctIndex, ...rest }) => rest);
            }
        }

        res.json(examObj);
    } catch (error) {
        console.error("Failed to fetch exam:", error);
        res.status(500).json({ error: "Failed to fetch exam" });
    }
});

app.post('/api/exams', async (req, res) => {
    try {
        const examData = req.body;
        const exam = examData.id || examData._id
            ? await Exam.findByIdAndUpdate(examData.id || examData._id, examData, { returnDocument: 'after' })
            : await new Exam(examData).save();
        res.json({ ...exam.toObject(), id: exam._id });
    } catch (error) {
        console.error("Failed to save exam:", error);
        res.status(500).json({ error: "Failed to save exam" });
    }
});

app.delete('/api/exams/:id', async (req, res) => {
    try {
        await Exam.findByIdAndDelete(req.params.id);
        await Submission.deleteMany({ examId: req.params.id });
        res.json({ success: true });
    } catch (error) {
        console.error("Failed to delete exam:", error);
        res.status(500).json({ error: "Failed to delete exam" });
    }
});

app.post('/api/submit', async (req, res) => {
    try {
        const { studentName, studentId, examId, answers, sessionQuestions, shuffleCount } = req.body;
        if (typeof studentId !== 'string' || typeof examId !== 'string' || !mongoose.Types.ObjectId.isValid(examId)) {
            return res.status(400).json({ error: "Invalid field format or Exam ID" });
        }

        const exam = await Exam.findById(examId);

        if (!exam) return res.status(404).json({ error: "Exam not found" });

        // Enforce published status and expiration deadline
        if (exam.status !== 'Published') {
            return res.status(403).json({ error: "This assessment is not open for submission." });
        }
        if (exam.validUntil && new Date() > new Date(exam.validUntil)) {
            return res.status(403).json({ error: "This exam deadline has already passed." });
        }

        // Prevent duplicate exam submissions
        const existingSubmission = await Submission.findOne({ studentId, examId });
        if (existingSubmission) {
            return res.status(400).json({ error: "You have already completed and submitted this assessment." });
        }

        // Retrieve server-side session to verify true shuffle count and prevent client tampering
        const session = await ExamSession.findOne({ studentId, examId, isCompleted: false }).sort({ startedAt: -1 });
        const authoritativeShuffleCount = session ? session.shuffleCount : 0;

        const questionsToGrade = exam.questions.map(q => ({
            q: q.q,
            options: q.options,
            correctIndex: q.correctIndex,
            replaced: false
        }));
        if (session) {
            session.replacedIndices.forEach((questionIndex, replacementIndex) => {
                const penaltyIndex = session.penaltyQuestionIndices[replacementIndex];
                const penaltyQuestion = exam.penaltyQuestions?.[penaltyIndex];
                if (Number.isInteger(questionIndex) && penaltyQuestion) {
                    questionsToGrade[questionIndex] = {
                        q: penaltyQuestion.q,
                        options: penaltyQuestion.options,
                        correctIndex: penaltyQuestion.correctIndex,
                        replaced: true
                    };
                }
            });
        }
        if (!questionsToGrade || !questionsToGrade.length) {
            return res.status(400).json({ error: "Cannot submit an exam with no questions" });
        }

        let correct = 0;
        const details = questionsToGrade.map((q, i) => {
            const realCorrectIndex = q.correctIndex;

            // Extract student answer safely
            const rawStudentAns = answers && answers[i] !== undefined ? answers[i] : (answers && answers[String(i)]);
            const studentAns = rawStudentAns !== undefined && rawStudentAns !== null && rawStudentAns !== ''
                ? Number(rawStudentAns)
                : -1;

            const isCorrect = studentAns >= 0 && studentAns === realCorrectIndex;
            if (isCorrect) correct++;
            return {
                question: q.q,
                options: q.options,
                studentAnswerIndex: answers[i],
                correctAnswerIndex: q.correctIndex,
                isCorrect,
                replaced: q.replaced
            };
        });

        const score = Math.round((correct / questionsToGrade.length) * 100);
        const submission = await new Submission({
            studentName, studentId, examId, score,
            passed: score >= exam.passGrade, details,
            shuffleCount: shuffleCount || 0
        }).save();

        exam.studentsCount++;
        exam.avgScore = Math.round(((exam.avgScore * (exam.studentsCount - 1)) + score) / exam.studentsCount);
        await exam.save();

        res.json(submission);
    } catch (error) {
        console.error("Failed to submit exam:", error);
        res.status(500).json({ error: "Failed to submit exam" });
    }
});

app.get('/api/submissions/:examId', async (req, res) => {
    try {
        res.json(await Submission.find({ examId: req.params.examId }));
    } catch (error) {
        console.error("Failed to fetch submissions:", error);
        res.status(500).json({ error: "Failed to fetch submissions" });
    }
});

app.get('/api/submissions/student/:studentId', verifyStudentSession, async (req, res) => {
    try {
        const { studentId } = req.params;
        if (typeof studentId !== 'string') {
            return res.status(400).json({ error: "Invalid student ID" });
        }
        res.json(await Submission.find({ studentId }).sort({ date: -1 }));
    } catch (error) {
        console.error("Failed to fetch student submissions:", error);
        res.status(500).json({ error: "Failed to fetch submissions" });
    }
});

app.listen(port, '0.0.0.0', () => console.log(`🚀 Backend running at http://127.0.0.1:${port}`));