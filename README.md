<div align="center">

# VidDoc Roadmap

**Turn Any Video into Clear Knowledge, Step-by-Step Roadmaps & Bilingual Study Guides**  
**បំប្លែងវីដេអូសិក្សាទៅជាការយល់ដឹងច្បាស់លាស់ ផែនទីសិក្សាជាជំហានៗ និងឯកសារបច្ចេកទេស (អង់គ្លេស + ខ្មែរ)**

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-JSONB-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Gemini_AI-Flash-D97757?style=flat-square&logo=googlegemini&logoColor=white)

</div>

---

## Overview | អំពីគម្រោង

**English:**  
**VidDoc Roadmap** is a full-stack AI learning studio that accepts video URLs from **YouTube, TikTok, Vimeo, and Facebook**, extracts captions or spoken audio automatically, and converts them into an interactive **step-by-step learning roadmap** and **comprehensive Markdown technical documentation** in **English** or **English + Khmer**.

**ភាសាខ្មែរ៖**  
**VidDoc Roadmap** គឺជាវេទិកាសិក្សាឆ្លាតវៃដែលអាចទទួលតំណវីដេអូពី **YouTube, TikTok, Vimeo និង Facebook** រួចទាញយកអក្សររត់ ឬសំឡេងដោយស្វ័យប្រវត្តិ ដើម្បីបំប្លែងទៅជា **ផែនទីសិក្សាជាជំហានៗ** និង **ឯកសារសិក្សា Markdown ពេញលេញ** ជាភាសា **អង់គ្លេស** ឬ **អង់គ្លេស + ខ្មែរ** សម្រាប់សិស្សនិស្សិត និងអ្នកអភិវឌ្ឍន៍កម្មវិធី ។

---

## Key Features | មុខងារសំខាន់ៗ

| Feature (English) | មុខងារ (ភាសាខ្មែរ) |
| :--- | :--- |
| **Visual Learning Roadmap** — Step-by-step phases with *"In Simple Words"*, numbered walkthroughs, real-world examples, copyable code snippets, and a checkable progress tracker. | **ផែនទីសិក្សាជាជំហានៗ** — មានការពន្យល់ងាយយល់ ជំហានអនុវត្តលម្អិត ឧទាហរណ៍ជាក់ស្តែង កូដគំរូ និងបញ្ជីគូសធីកតាមដានវឌ្ឍនភាព ។ |
| **Full Markdown Study Guide** — Glossaries, deep explanations, common mistakes, and self-check quizzes with 1-click **Copy** & **Export `.md`**. | **ឯកសារសិក្សាពេញលេញ** — មានតារាងពាក្យបច្ចេកទេស ការពន្យល់ស៊ីជម្រៅ កំហុសដែលឧស្សាហ៍ជួប និងសំណួរត្រួតពិនិត្យ រួមទាំងប៊ូតុងចម្លង និងទាញយក `.md` ។ |
| **Bilingual EN & Khmer Experience** — One-click `EN / ខ្មែរ` website toggle with **Poppins** (English) + **Siemreap** (Khmer) cross-browser typography. | **គាំទ្រភាសាអង់គ្លេស និងខ្មែរពេញលេញ** — ប៊ូតុងប្តូរភាសាគេហទំព័រ `EN / ខ្មែរ` ជាមួយពុម្ពអក្សរ **Poppins** និង **Siemreap** ច្បាស់គ្រប់ Browser ។ |
| **Google OAuth & Role Management** — Sign in with **Google Account** or **Gmail + Password** supporting **User** (`2 links/day`, `7-day auto-delete`) and **Admin** (unlimited, permanent storage). | **ចូលគណនី Google និងប្រព័ន្ធសិទ្ធិ** — ចូលជាមួយ **Google Account** ឬ **Gmail** ដោយមានសិទ្ធិ **User** (២ តំណ/ថ្ងៃ, លុបស្វ័យប្រវត្តិក្នុង ៧ថ្ងៃ) និង **Admin** (គ្មានកំណត់, រក្សាទុកអចិន្ត្រៃយ៍) ។ |
| **Admin Control Center** — Customize each user's daily URL limit, enable/disable accounts in real time, and monitor usage stats. | **ផ្ទាំងគ្រប់គ្រង Admin** — កំណត់ចំនួនតំណប្រចាំថ្ងៃសម្រាប់អ្នកប្រើម្នាក់ៗ បើក ឬបិទគណនី និងតាមដានស្ថិតិប្រើប្រាស់ ។ |
| **Responsive & Animated UI** — Warm editorial interface with circular Dark/Light mode ripple animation, lazy-loaded chunks, and smooth mobile/tablet/desktop layouts. | **រចនាបថទំនើប និងរលូន** — មាន Animation ប្តូរ Dark/Light Mode បែបរង្វង់រលូន ដំណើរការលឿន និងគាំទ្រទូរស័ព្ទ Tablet និងកុំព្យូទ័រ ។ |

---

## Tech Stack | បច្ចេកវិទ្យាដែលបានប្រើ

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18 (Vite), Tailwind CSS, `lucide-react`, `react-markdown` + `remark-gfm`, `useReducer` |
| **Backend** | Node.js, Express.js (ES Modules, MVC architecture) |
| **Database** | PostgreSQL (`pg` + `JSONB` caching) |
| **AI & Media** | `@google/genai` (`gemini-3-flash-preview` + fallback), `yt-dlp`, `ffmpeg` |
| **Auth** | Google OAuth 2.0, HS256 JWT, `scrypt` password hashing |

---

## Quick Start | របៀបដំឡើង និងដំណើរការ

### 1. System Prerequisites (Fedora Linux)
```bash
sudo dnf install -y yt-dlp ffmpeg postgresql-server
sudo systemctl enable --now postgresql
```

### 2. Setup PostgreSQL Database
```bash
sudo -u postgres psql -c "CREATE DATABASE viddoc_roadmap;"
sudo -u postgres psql -d viddoc_roadmap -f backend/schema.sql
```

### 3. Configure Environment & Run Backend
Create `backend/.env` with your PostgreSQL URL, `GEMINI_API_KEY`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`, then run:
```bash
cd backend
npm install
npm run dev
```

### 4. Run Frontend
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Author & Contact | អ្នកបង្កើត និងទំនាក់ទំនង

Designed & Developed by **Yorn Pheareak**

- **Website:** [www.ypheareak.site](https://www.ypheareak.site)
- **GitHub:** [github.com/RAKk77](https://github.com/RAKk77) · [github.com/PheaRak77](https://github.com/PheaRak77)
- **Email:** [yornpheareak168@gmail.com](mailto:yornpheareak168@gmail.com)
