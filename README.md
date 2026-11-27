# VidDoc Roadmap

**VidDoc Roadmap** is a full-stack developer workspace that converts technical videos (YouTube, TikTok, Vimeo, Facebook) into structured GitHub Flavored Markdown documentation and an interactive, checkable step-by-step learning roadmap.

## Architecture Overview

- **Frontend:** React (Vite), Tailwind CSS + `@tailwindcss/typography`, `lucide-react`, `react-markdown` + `remark-gfm`, `useReducer` state management, dark/light mode, and local progress persistence.
- **Backend:** Node.js + Express (ES Modules) in MVC structure (`routes/`, `controllers/`, `services/`, `config/`).
- **Database:** PostgreSQL (`pg`) with `JSONB` caching for generated roadmaps.
- **Media & AI Pipeline:**
  1. `yt-dlp` extracts video metadata and attempts to download auto-generated/manual subtitles (`.vtt`/`.srt`) into `./backend/temp/<jobId>`.
  2. If subtitles are unavailable, `yt-dlp` + `ffmpeg` extracts a compressed `.mp3` locally and uploads it to the **Gemini File API**.
  3. **Gemini 2.5 Flash** (`@google/genai`) generates structured JSON (`title`, `summary`, `prerequisites`, `roadmap`, `documentationMarkdown`) in `English` or `English + Khmer`.
  4. All temporary local files and remote Gemini File API uploads are cleaned up automatically in `finally` blocks.

---

## 1. Fedora Linux System Prerequisites

Install `yt-dlp`, `ffmpeg`, and PostgreSQL on Fedora Linux:

```bash
# Enable RPM Fusion (if ffmpeg is not already enabled on your Fedora setup)
sudo dnf install -y \
  https://mirrors.rpmfusion.org/free/fedora/rpmfusion-free-release-$(rpm -E %fedora).noarch.rpm

# Install yt-dlp and ffmpeg
sudo dnf install -y yt-dlp ffmpeg

# Verify installations
yt-dlp --version
ffmpeg -version
```

Install and start PostgreSQL (if not already running):

```bash
sudo dnf install -y postgresql-server postgresql-contrib
sudo postgresql-setup --initdb
sudo systemctl enable --now postgresql
```

---

## 2. Database Setup (PostgreSQL)

Create the database and apply `backend/schema.sql`:

```bash
sudo -u postgres psql -c "CREATE DATABASE viddoc_roadmap;"
sudo -u postgres psql -d viddoc_roadmap -f backend/schema.sql
```

*(If your local `postgres` user needs a password for TCP connections from Node.js:)*

```bash
sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD 'postgres';"
```

---

## 3. Backend Setup

```bash
cd backend
cp .env.example .env
# Edit .env and set your GEMINI_API_KEY and PostgreSQL credentials
npm install
npm run dev
```

The backend API runs at `http://localhost:5000`.

### API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/lessons/process` | Process a video URL (`{ url, targetLanguage }`) or return cached PostgreSQL record |
| `GET` | `/api/lessons` | List all saved lessons ordered by `created_at DESC` |
| `GET` | `/api/lessons/:id` | Fetch a single lesson's full roadmap, documentation, and transcript |
| `DELETE` | `/api/lessons/:id` | Delete a lesson from history |

---

## 4. Frontend Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

