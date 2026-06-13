# ⚡ ShortsForge: Local AI-Powered Video-to-Shorts Automator

> **Turn any video or YouTube stream into a viral Short — entirely locally.**  
> Powered by local AI (Ollama + Whisper) for highlight detection, transcription, and captioning. Renders directly to 9:16 and supports auto-upload to YouTube.

![ShortsForge Banner](https://img.shields.io/badge/ShortsForge-v1.0.0-6C63FF?style=for-the-badge&logo=youtube&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Ollama](https://img.shields.io/badge/Ollama-Local_AI-orange?style=for-the-badge)
![FastAPI](https://img.shields.io/badge/FastAPI-0.11x-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)

---

## 🎬 What is ShortsForge?

**ShortsForge** is a full-stack desktop web app that automates the entire YouTube Shorts pipeline in one place, using entirely local, privacy-first AI models:

1. **Import** any local video file or paste a YouTube video URL
2. **Detect** the most engaging highlight moments via local multimodal AI (Ollama)
3. **Preview & trim** clips in-browser with a visual editor
4. **Render** a 9:16 vertical Short with AI-generated captions, layout effects, and background music
5. **Upload** directly to your YouTube channel — all without leaving the app

Built as a **Progressive Web App (PWA)** so it works offline and can be installed like a native desktop app.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🤖 **Local AI Highlight Detection** | Leverages local Ollama models (e.g., `gemma3:4b`) to analyze transcripts and video keyframes (multimodal) to surface the top viral moments. |
| 🗣️ **Local Transcription** | Uses `faster-whisper` for fast, entirely local audio transcription of uploaded videos. |
| ✍️ **AI Caption Generation & Learning** | Auto-generates punchy, high-energy overlay captions. Features a **Few-Shot Feedback Loop**: edit AI captions and teach the local LLM your preferred phrasing and grammar for future videos! |
| 🎨 **Dynamic Caption Styling** | Full control over caption position (Top, Center, Bottom) and alignment (Left, Center, Right), burned-in via custom FFmpeg ASS filters. |
| 🎞️ **3 Layout Modes** | Portrait Crop · Split Screen · Background Blur — all rendered via FFmpeg at 1080×1920. |
| 🎵 **Background Music** | Upload local tracks (.mp3/.wav/.m4a) and mix them at custom volume over the rendered Short. |
| 📤 **Auto YouTube Upload** | Publish directly to YouTube (public / unlisted / private) via OAuth2 — no manual steps. |
| 📁 **Project Manager** | Save, reload, and delete named projects with full configuration snapshots. |

---

## 🏗️ Tech Stack

### Frontend
- **React 19** + **Vite 6** (module bundler)
- **Tailwind CSS v4** + **shadcn/ui** component library
- **Lucide React** icons

### Backend
- **Python 3.11** + **FastAPI** REST API
- **Ollama** — Local AI model execution for highlights and captions
- **faster-whisper** — Local audio transcription
- **yt-dlp** — YouTube video downloads
- **FFmpeg** — video processing, layout, subtitle burn-in, audio mixing
- **Google API Python Client** — YouTube Data API v3 for upload

---

## 📋 Prerequisites

Make sure the following are installed **before** running the app:

| Dependency | Notes |
|---|---|
| **Python 3.11+** | [python.org](https://www.python.org/downloads/) |
| **Node.js 18+** | [nodejs.org](https://nodejs.org/) |
| **Ollama** | Install from [ollama.com](https://ollama.com/) and pull a model (e.g., `ollama pull gemma3:4b`) |
| **FFmpeg** (with ffprobe) | Install via `winget install Gyan.FFmpeg` or [ffmpeg.org](https://ffmpeg.org/download.html) |
| **yt-dlp** | Install via `pip install yt-dlp` |

> ⚠️ **Windows only** — FFmpeg and yt-dlp paths are currently hardcoded for a Windows environment. See [Configuration](#%EF%B8%8F-configuration) to update them.

---

## 🚀 Quick Start

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/YT-auto-shorts.git
cd YT-auto-shorts
```

### 2. Install dependencies

```bash
# Python backend
pip install -r requirements.txt

# Node frontend
npm install
```

### 3. Setup Ollama
Make sure Ollama is running (`ollama serve`) and pull the required model:
```bash
ollama pull gemma3:4b
```

### 4. Build and Start
```bash
# Build the frontend
npm run build

# Start the FastAPI server
python server.py
```

Open your browser at **http://127.0.0.1:8000** 🎉

> 💡 For active development, run `npm run dev` in a second terminal and point your browser to `http://localhost:5173` instead.

---

## ⚙️ Configuration

### Tool Paths (`highlighter.py` & `renderer.py`)
Update these constants to match your system's actual paths if they differ:
```python
FFMPEG_PATH  = r"C:\path\to\ffmpeg.exe"
FFPROBE_PATH = r"C:\path\to\ffprobe.exe"
YT_DLP_PATH  = r"C:\path\to\yt-dlp.exe"
PYTHON_PATH  = r"C:\path\to\python.exe"
```

### Environment Variables
You can configure the Ollama connection via a `.env` file:
```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gemma3:4b
```

### YouTube Auto-Upload
To enable one-click publishing to YouTube:
1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Enable the **YouTube Data API v3**
3. Create an **OAuth 2.0 Client ID** → Desktop App
4. Download the JSON file
5. In the app UI: **Settings → YouTube Integration → Upload `client_secrets.json`**

---

## 🖥️ Usage Walkthrough

1. Open the app → upload a local video or paste a YouTube URL.
2. Click **"Detect Highlights"** (uses local Ollama model to find best clips).
3. Select a highlight clip from the list.
4. Adjust start/end time with the timeline editor.
5. Pick a layout: Portrait Crop / Split Screen / Background Blur.
6. Generate AI Captions (via Ollama). Edit the text segments if needed and click **"Save & Teach AI"** to improve future generations!
7. Customize Caption settings: Position, Alignment, Font Size, and Color.
8. (Optional) Select background music from the Audio panel.
9. Click **"Render Short"** → watch the progress bar.
10. Preview the rendered video in-app.
11. Click **"Publish to YouTube"** or open the renders folder.

---

## 🤝 Contributing

Contributions are welcome!
1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License
This project is licensed under the **MIT License**.

---

<p align="center">Made with ❤️ and local AI · <a href="https://github.com/YOUR_USERNAME/YT-auto-shorts">⭐ Star it if it saves you time!</a></p>
