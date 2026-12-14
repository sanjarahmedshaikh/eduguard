<div align="center">

# 🛡️ EduGuard

### Secure Online Examination & Anti-Cheat Proctoring Platform

[![Live App](https://img.shields.io/badge/Live_App-Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://eduguardsecure.netlify.app)
[![Backend API](https://img.shields.io/badge/API-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://eduguard-2xfk.onrender.com)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/Database-MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Tailwind CSS](https://img.shields.io/badge/UI-Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

</div>

---

## 🌐 Live Application

Visit **[eduguardsecure.netlify.app](https://eduguardsecure.netlify.app)** and register as a **Teacher** or **Student** to get started.

> ⏳ *Note: The backend runs on Render's free tier, so the first request after idle may take ~30–45 seconds to wake up.*

---

## ✨ Features

- 🛡️ **Anti-Cheat & Server-Side Grading**
  - Detects tab/window focus loss during exams and dynamically swaps active questions from a reserve penalty pool.
  - Strips `correctIndex` answers from student-facing exam payloads and enforces deadlines, single-submission rules, and server-side `ExamSession` validation.
- 🔐 **Authentication & Security**
  - Salted `crypto.scrypt` password hashing with timing-safe verification.
  - Role-based **JWT** authentication (`jsonwebtoken`), **Helmet**, strict **CORS**, and **CSP** security headers.
- 👨‍🏫 **Teacher Portal**
  - Create, review, publish, draft, or delete exams with custom durations, passing grades, and validity deadlines.
  - View class averages, submission counts, and per-student violation (`shuffleCount`) audits.
- 🎓 **Student Portal & Mobile UX**
  - Responsive across desktop, tablet, and mobile with a custom touch-swipeable floating pill navigation bar.
  - Live countdown timer, submission history, and MongoDB-persisted profile editing.

---

## 🗂️ Project Structure

```text
eduguard/
├── backend/
│   ├── server.js          # Express REST API, JWT auth, scrypt hashing & Mongoose models
│   └── package.json       # Backend dependencies
└── frontend/
    ├── config.js          # Auto API base URL, HTML escaping & mobile swipe pill nav
    ├── _headers           # Netlify CSP & security headers
    ├── index.html         # Login & registration portal
    ├── teacher-dashboard.html
    ├── create-exam.html
    ├── review-exam.html
    ├── teacher-results.html
    ├── student-dashboard.html
    ├── student-exam.html
    ├── student-results.html
    └── profile.html
```

---

## ⚡ Local Setup

### 1. Install backend dependencies
```bash
git clone https://github.com/sanjarahmedshaikh/eduguard.git
cd eduguard/backend
npm install
```

### 2. Configure environment
Create `backend/.env`:
```env
PORT=5500
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/eduguard
JWT_SECRET=your_long_random_secret
```

### 3. Run locally
```bash
# Terminal 1 — Backend (http://127.0.0.1:5500)
cd backend
npm start

# Terminal 2 — Frontend
cd frontend
npx serve .
```

---

## 📡 API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/register` | Public | Register Teacher or Student (`scrypt` hashed password) |
| `POST` | `/api/login` | Public | Authenticate user and issue JWT token |
| `PUT` | `/api/profile` | User | Update user display name in MongoDB |
| `GET` | `/api/exams` | Public / Teacher | Fetch exams (answers stripped for non-teachers) |
| `POST` | `/api/exams` | Teacher | Create or update an exam and penalty pool |
| `DELETE` | `/api/exams/:id` | Teacher | Delete exam and related submissions |
| `POST` | `/api/submit` | Student | Grade submission and log violation metadata |
| `GET` | `/api/submissions/:examId` | Teacher | Fetch all submissions for an exam |
| `GET` | `/api/submissions/student/:studentId` | Student (JWT) | Fetch a student's submission history |

---

## 👨‍💻 Author

**Sanjarahmed Shaikh** · [@sanjarahmedshaikh](https://github.com/sanjarahmedshaikh)
