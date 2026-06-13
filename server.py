import os
import shutil
import asyncio
import subprocess
import re
from datetime import datetime
from fastapi import FastAPI, BackgroundTasks, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
from dotenv import load_dotenv

load_dotenv()  # Load .env variables before anything else

import db
import highlighter
import renderer
import uploader

app = FastAPI(title="ShortsForge API Server")

def get_youtube_video_title(youtube_url: str) -> str:
    """Gets the title of a YouTube video using yt-dlp."""
    try:
        from highlighter import YT_DLP_PATH
        cmd = [
            YT_DLP_PATH,
            "--get-title",
            youtube_url
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=15)
        title = result.stdout.strip()
        if title:
            return title
    except Exception as e:
        print(f"Error fetching YouTube title: {e}")
    return "ShortsForge_Render"

def clean_filename(name: str) -> str:
    # Remove characters invalid in Windows filenames: \ / : * ? " < > |
    cleaned = re.sub(r'[\\/*?:"<>|]', "", name)
    # Replace whitespace and tabs with a single underscore
    cleaned = re.sub(r'\s+', "_", cleaned)
    # Remove duplicate underscores
    cleaned = re.sub(r'_+', "_", cleaned)
    return cleaned.strip("_")


# Allow CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

WORKSPACE_DIR = os.path.dirname(os.path.abspath(__file__))
RENDERS_DIR = os.path.join(WORKSPACE_DIR, "renders")
AUDIO_DIR = os.path.join(WORKSPACE_DIR, "audio")
UPLOADS_DIR = os.path.join(WORKSPACE_DIR, "uploads")

os.makedirs(RENDERS_DIR, exist_ok=True)
os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(UPLOADS_DIR, exist_ok=True)

# Global status tracker for rendering tasks
processing_tasks = {}

class ProjectSaveRequest(BaseModel):
    name: str
    config: dict

class HighlightRequest(BaseModel):
    youtube_url: str
    use_gemini: bool = False          # kept for API compatibility, now ignored
    gemini_api_key: Optional[str] = None  # kept for API compatibility, now ignored
    local_video_path: Optional[str] = None  # Set when detecting from a local file
    ollama_model: Optional[str] = None   # Override model at runtime
    ollama_url: Optional[str] = None     # Override Ollama base URL at runtime
    custom_rules: Optional[str] = None   # Custom visual/transcript rules for prompting
    use_mock: Optional[bool] = False     # Toggle mock mode

class ProcessRequest(BaseModel):
    project_name: str
    youtube_url: str
    local_video_path: Optional[str] = None  # Set when using a locally uploaded file
    start_time: float
    end_time: float
    layout_mode: str
    subtitles: Optional[List[dict]] = None
    font_family: str
    font_size: int
    font_color: str
    caption_position: str = "center"
    caption_alignment: str = "center"
    bg_music: Optional[str] = None
    bg_music_volume: float
    auto_upload: bool
    privacy_status: str

class CaptionRequest(BaseModel):
    clip_description: str
    start_time: float
    end_time: float
    gemini_api_key: Optional[str] = None  # kept for API compatibility, now ignored
    ollama_model: Optional[str] = None    # Override model at runtime
    ollama_url: Optional[str] = None      # Override Ollama base URL at runtime
    use_mock: Optional[bool] = False     # Toggle mock mode

class OllamaConfigRequest(BaseModel):
    base_url: Optional[str] = None
    model: Optional[str] = None

class FeedbackRequest(BaseModel):
    project_name: str
    video_url: str
    feedback: str
    clip_details: Optional[dict] = None
    transcript: Optional[List[dict]] = None

class CaptionFeedbackRequest(BaseModel):
    original: List[dict]
    corrected: List[dict]


@app.get("/api/projects")
def get_projects():
    return db.load_projects()

@app.post("/api/projects")
def save_project(req: ProjectSaveRequest):
    try:
        hash_id = db.save_project(req.name, req.config)
        return {"status": "success", "hash_id": hash_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/projects/{name}")
def delete_project(name: str):
    success = db.delete_project(name)
    if not success:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"status": "success"}

class DeleteRenderRequest(BaseModel):
    video_url: str

@app.post("/api/delete-render")
def delete_render(req: DeleteRenderRequest):
    try:
        url_path = req.video_url.lstrip("/")
        if url_path.startswith("renders/"):
            filename = url_path.split("renders/", 1)[1]
            filepath = os.path.join(RENDERS_DIR, filename)
            if os.path.exists(filepath):
                os.remove(filepath)
                return {"status": "success", "message": f"Deleted file {filename}"}
            else:
                return {"status": "success", "message": "File did not exist on disk"}
        return {"status": "error", "message": "Invalid render path"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/detect-highlights")
def detect_highlights(req: HighlightRequest):
    try:
        if req.local_video_path:
             clips = highlighter.detect_highlights_local(
                video_path=req.local_video_path,
                ollama_model=req.ollama_model,
                ollama_url=req.ollama_url,
                custom_rules=req.custom_rules,
                use_mock=bool(req.use_mock)
            )
        else:
            clips = highlighter.detect_highlights(
                youtube_url=req.youtube_url,
                ollama_model=req.ollama_model,
                ollama_url=req.ollama_url,
                custom_rules=req.custom_rules,
                use_mock=bool(req.use_mock)
            )
        return {"clips": clips}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/feedback")
def submit_feedback(req: FeedbackRequest):
    try:
        feedback_file = os.path.join(WORKSPACE_DIR, "feedback.jsonl")
        import json
        with open(feedback_file, "a") as f:
            f.write(json.dumps(req.dict()) + "\n")
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/generate-captions")
def generate_captions(req: CaptionRequest):
    """
    Uses local Ollama LLM to generate punchy, timed caption segments for a video clip.
    Falls back to a word-split mock if Ollama is not reachable.
    """
    import math

    duration = req.end_time - req.start_time

    def mock_captions():
        """Split description into word-by-word timed segments as fallback."""
        clean = ''.join(c for c in req.clip_description if c.isalnum() or c in ' .,!?-').strip()
        words = [w.upper() for w in clean.split() if w]
        if not words:
            words = ["HIGHLIGHT", "MOMENT"]
        word_dur = duration / len(words)
        return [
            {"start": round(req.start_time + i * word_dur, 2),
             "end": round(req.start_time + (i + 1) * word_dur, 2),
             "text": word}
            for i, word in enumerate(words)
        ]

    # Bypass local Ollama entirely if mock mode is requested
    if req.use_mock:
        print("[captions] Mock AI Mode enabled — using mock captions")
        return {"captions": mock_captions(), "source": "mock"}

    # Check Ollama availability
    if not highlighter.ollama_is_online(req.ollama_url):
        print("[captions] Ollama offline — using mock captions")
        return {"captions": mock_captions(), "source": "mock"}

    try:
        captions = highlighter.generate_captions_ollama(
            clip_description=req.clip_description,
            start_time=req.start_time,
            end_time=req.end_time,
            ollama_model=req.ollama_model,
            ollama_url=req.ollama_url
        )
        if captions:
            return {"captions": captions, "source": "local_ai"}
        return {"captions": mock_captions(), "source": "mock_fallback"}
    except Exception as e:
        print(f"[generate-captions] Ollama error: {e}")
        return {"captions": mock_captions(), "source": "mock_fallback"}


@app.get("/api/ollama-status")
def ollama_status():
    """Checks if the Ollama server is reachable and returns available models."""
    online = highlighter.ollama_is_online()
    models = highlighter.ollama_list_models() if online else []
    current_model = os.environ.get("OLLAMA_MODEL", "gemma3:4b")
    base_url = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
    # Check if the configured model is actually downloaded
    base_name = current_model.split(":")[0]
    model_ready = any(
        m == current_model or m.startswith(base_name + ":") or m == base_name
        for m in models
    ) if models else False
    return {
        "online": online,
        "models": models,
        "current_model": current_model,
        "base_url": base_url,
        "model_ready": model_ready
    }


@app.post("/api/ollama-config")
def update_ollama_config(req: OllamaConfigRequest):
    """Updates the Ollama base URL and/or model at runtime (session only)."""
    if req.base_url:
        os.environ["OLLAMA_BASE_URL"] = req.base_url
        highlighter.OLLAMA_BASE_URL = req.base_url
    if req.model:
        os.environ["OLLAMA_MODEL"] = req.model
        highlighter.OLLAMA_MODEL = req.model
    return {
        "status": "updated",
        "base_url": os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434"),
        "model": os.environ.get("OLLAMA_MODEL", "gemma3:4b")
    }

@app.get("/api/music")
def get_music_list():
    """Returns list of background music tracks available in audio/ folder."""
    files = []
    if os.path.exists(AUDIO_DIR):
        for f in os.listdir(AUDIO_DIR):
            if f.endswith((".mp3", ".wav", ".m4a")):
                files.append(f)
    return files

@app.post("/api/upload-music")
def upload_music(file: UploadFile = File(...)):
    """Allows uploading local background tracks."""
    dest = os.path.join(AUDIO_DIR, file.filename)
    with open(dest, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return {"status": "success", "filename": file.filename}

@app.post("/api/upload-secrets")
def upload_secrets(file: UploadFile = File(...)):
    """Allows uploading client_secrets.json directly from the UI."""
    dest = os.path.join(WORKSPACE_DIR, "client_secrets.json")
    with open(dest, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return {"status": "success"}

@app.post("/api/upload-video")
def upload_video(file: UploadFile = File(...)):
    """Allows uploading a local video file to use as the source for rendering."""
    safe_name = re.sub(r'[^\w\-\.]+', '_', file.filename)
    dest = os.path.join(UPLOADS_DIR, safe_name)
    with open(dest, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    duration = 600.0
    try:
        cmd = [
            "ffprobe", 
            "-v", "error", 
            "-select_streams", "v:0",
            "-show_entries", "stream=duration", 
            "-of", "default=noprint_wrappers=1:nokey=1", 
            dest
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        out = result.stdout.strip()
        if out:
            duration = float(out)
    except Exception as e:
        print(f"Failed to get video duration: {e}")

    return {"status": "success", "filename": safe_name, "path": dest, "duration": duration}

@app.post("/api/open-renders")
def open_renders():
    """Opens the renders directory in Explorer (Windows only)."""
    try:
        if os.path.exists(RENDERS_DIR):
            os.startfile(RENDERS_DIR)
            return {"status": "success"}
        else:
            raise HTTPException(status_code=404, detail="Renders folder does not exist")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/health")
def health_check():
    """Simple health check endpoint for the frontend to poll server status."""
    return {"status": "ok", "server": "ShortsForge API"}

@app.post("/api/start-server")
def start_server_process():
    """
    Opens a new cmd terminal window running the FastAPI server.
    Useful when restarting the server from the UI (e.g. after a crash).
    Windows only.
    """
    try:
        bat_path = os.path.join(WORKSPACE_DIR, "start_server.bat")
        if os.path.exists(bat_path):
            subprocess.Popen(
                ["cmd", "/c", "start", "cmd", "/k", bat_path],
                shell=True,
                cwd=WORKSPACE_DIR
            )
        else:
            # Fallback: open a new cmd window running uvicorn directly
            subprocess.Popen(
                'start cmd /k "python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload"',
                shell=True,
                cwd=WORKSPACE_DIR
            )
        return {"status": "success", "message": "Server terminal opened"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/learn-captions")
def learn_captions(req: CaptionFeedbackRequest):
    """
    Saves AI caption corrections to a local JSONL file to be used
    as few-shot examples for future caption generation.
    """
    import json
    feedback_file = os.path.join(WORKSPACE_DIR, "captions_feedback.jsonl")
    try:
        with open(feedback_file, "a", encoding="utf-8") as f:
            entry = {
                "original": req.original,
                "corrected": req.corrected,
                "timestamp": datetime.now().isoformat()
            }
            f.write(json.dumps(entry) + "\n")
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/process-status/{project_name}")
def get_process_status(project_name: str):
    status = processing_tasks.get(project_name, {
        "status": "idle",
        "progress": 0,
        "video_id": None,
        "video_url": None,
        "error": None
    })
    return status

def run_pipeline(req: ProcessRequest):
    project_name = req.project_name
    is_local = bool(req.local_video_path)
    
    # 1. Retrieve video title for file naming
    if is_local:
        # Use sanitized original filename as title for local files
        base_name = os.path.splitext(os.path.basename(req.local_video_path))[0]
        if base_name.lower().endswith('.dvr'):
            base_name = base_name[:-4]
        video_title = base_name
    else:
        try:
            video_title = get_youtube_video_title(req.youtube_url)
        except Exception as e:
            print(f"Error fetching video title: {e}")
            video_title = "ShortsForge_Render"
        
    cleaned_title = clean_filename(video_title)
    
    # Format current date and time
    date_str = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_filename = f"{date_str}_{cleaned_title}.mp4"
    output_path = os.path.join(RENDERS_DIR, output_filename)
    bg_music_path = os.path.join(AUDIO_DIR, req.bg_music) if req.bg_music else None
    
    # Determine the actual source to pass to the renderer
    source = req.local_video_path if is_local else req.youtube_url
    
    try:
        # Step 1: Downloading and Editing
        processing_tasks[project_name] = {
            "status": "rendering",
            "progress": 15,
            "video_id": None,
            "video_url": f"/renders/{output_filename}",
            "error": None
        }
        
        success = renderer.render_short(
            source_path=source,
            output_path=output_path,
            start_time=req.start_time,
            end_time=req.end_time,
            layout_mode=req.layout_mode,
            subtitles=req.subtitles,
            font_family=req.font_family,
            font_size=req.font_size,
            font_color=req.font_color,
            caption_position=req.caption_position,
            caption_alignment=req.caption_alignment,
            bg_music_path=bg_music_path,
            bg_music_volume=req.bg_music_volume,
            is_youtube=not is_local
        )
        
        if not success:
            raise Exception("FFmpeg rendering failed. Check log for details.")
            
        processing_tasks[project_name]["progress"] = 60
        
        # Step 2: Auto Uploading
        if req.auto_upload:
            processing_tasks[project_name]["status"] = "uploading"
            processing_tasks[project_name]["progress"] = 75
            
            try:
                video_id = uploader.upload_short(
                    filepath=output_path,
                    title=project_name,
                    description=f"Automated Short from stream {req.youtube_url}.\nMade with #ShortsForge",
                    privacy_status=req.privacy_status
                )
                processing_tasks[project_name] = {
                    "status": "published",
                    "progress": 100,
                    "video_id": video_id,
                    "video_url": f"/renders/{output_filename}",
                    "error": None
                }
            except Exception as upload_err:
                print(f"Upload failed: {upload_err}")
                processing_tasks[project_name] = {
                    "status": "render_completed",
                    "progress": 85,
                    "video_id": None,
                    "video_url": f"/renders/{output_filename}",
                    "error": f"Video rendered but upload failed: {str(upload_err)}"
                }
        else:
            processing_tasks[project_name] = {
                "status": "render_completed",
                "progress": 100,
                "video_id": None,
                "video_url": f"/renders/{output_filename}",
                "error": None
            }
            
    except Exception as e:
        print(f"Pipeline error: {e}")
        processing_tasks[project_name] = {
            "status": "failed",
            "progress": 0,
            "video_id": None,
            "video_url": None,
            "error": str(e)
        }

@app.post("/api/process-project")
def process_project(req: ProcessRequest, background_tasks: BackgroundTasks):
    # Register background pipeline execution
    background_tasks.add_task(run_pipeline, req)
    processing_tasks[req.project_name] = {
        "status": "starting",
        "progress": 5,
        "video_id": None,
        "video_url": None,
        "error": None
    }
    return {"status": "started"}

# Serve rendered video files at /renders/...
app.mount("/renders", StaticFiles(directory=RENDERS_DIR), name="renders")

# Serve the static build of the React PWA
app.mount("/", StaticFiles(directory=os.path.join(WORKSPACE_DIR, "dist"), html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    print("Starting FastAPI Server...")
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
