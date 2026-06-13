import os
import re
import json
import subprocess
import requests
from pydantic import BaseModel, Field
from typing import List, Optional

# Paths to dependencies (using absolute paths found on target system)
FFMPEG_PATH = r"C:\Users\admin\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.1-full_build\bin\ffmpeg.exe"
FFPROBE_PATH = r"C:\Users\admin\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.1-full_build\bin\ffprobe.exe"
PYTHON_PATH = r"C:\Users\admin\AppData\Local\Programs\Python\Python311\python.exe"
YT_DLP_PATH = r"C:\Users\admin\AppData\Local\Programs\Python\Python311\Scripts\yt-dlp.exe"

# Ollama config — reads from env, falls back to defaults
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "gemma3:4b")

class HighlightClip(BaseModel):
    start: float = Field(description="Start time of the highlight clip in seconds")
    end: float = Field(description="End time of the highlight clip in seconds")
    score: int = Field(description="Engagement/Virality score from 0 to 100")
    description: str = Field(description="A brief description of what happens in this clip")

class HighlightResponse(BaseModel):
    clips: List[HighlightClip]


# ---------------------------------------------------------------------------
# Ollama helper
# ---------------------------------------------------------------------------

def ollama_generate(prompt: str, model: str = None, base_url: str = None, images: List[str] = None) -> str:
    """
    Sends a prompt to the local Ollama API and returns the response text.
    Uses the /api/chat endpoint (works with all current Ollama versions).
    """
    _model = model or OLLAMA_MODEL
    _base_url = base_url or OLLAMA_BASE_URL

    # Pre-check: verify the model is available locally
    try:
        tags_resp = requests.get(f"{_base_url}/api/tags", timeout=5)
        if tags_resp.ok:
            available = [m["name"] for m in tags_resp.json().get("models", [])]
            # Normalize: gemma3:4b might show as gemma3:4b or gemma3
            base_name = _model.split(":")[0]
            if available and not any(
                m == _model or m.startswith(base_name + ":") or m == base_name
                for m in available
            ):
                raise RuntimeError(
                    f"Model '{_model}' is not downloaded yet. "
                    f"Run: ollama pull {_model}\n"
                    f"Available models: {available if available else 'none'}"
                )
    except RuntimeError:
        raise
    except Exception:
        pass  # If tags check fails, try anyway

    url = f"{_base_url}/api/chat"
    message = {"role": "user", "content": prompt}
    if images:
        message["images"] = images

    payload = {
        "model": _model,
        "messages": [message],
        "stream": False,
        "format": "json",   # Ask Ollama to return valid JSON
        "options": {
            "temperature": 0.2,   # Low temp for consistent structured output
            "num_predict": 1024,
        }
    }
    try:
        resp = requests.post(url, json=payload, timeout=120)
        if resp.status_code == 404:
            raise RuntimeError(
                f"Model '{_model}' not found in Ollama. "
                f"Run: ollama pull {_model}"
            )
        resp.raise_for_status()
        data = resp.json()
        # /api/chat returns message content
        return data.get("message", {}).get("content", "").strip()
    except RuntimeError:
        raise
    except requests.exceptions.ConnectionError:
        raise RuntimeError(
            f"Cannot connect to Ollama at {_base_url}. "
            "Make sure Ollama is running (run: ollama serve)."
        )
    except Exception as e:
        raise RuntimeError(f"Ollama request failed: {e}")


def ollama_is_online(base_url: str = None) -> bool:
    """Returns True if the Ollama server is reachable."""
    try:
        resp = requests.get(f"{base_url or OLLAMA_BASE_URL}/api/tags", timeout=3)
        return resp.status_code == 200
    except Exception:
        return False


def ollama_list_models(base_url: str = None) -> List[str]:
    """Returns a list of locally available model names from Ollama."""
    try:
        resp = requests.get(f"{base_url or OLLAMA_BASE_URL}/api/tags", timeout=5)
        resp.raise_for_status()
        data = resp.json()
        return [m["name"] for m in data.get("models", [])]
    except Exception:
        return []


def parse_ollama_clips(raw: str, duration: float) -> List[dict]:
    """
    Tries to extract a JSON array of highlight clips from the Ollama response.
    Handles common issues like wrapping objects, markdown fences, etc.
    """
    # Strip markdown code fences if present
    raw = raw.replace("```json", "").replace("```", "").strip()

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        # Try to find the first JSON array or object
        match = re.search(r'(\{.*\}|\[.*\])', raw, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
            except json.JSONDecodeError:
                return []
        else:
            return []

    # Accept either {"clips": [...]} or [...]
    if isinstance(parsed, dict):
        clips = parsed.get("clips", [])
    elif isinstance(parsed, list):
        clips = parsed
    else:
        return []

    # Validate and normalise each clip
    valid = []
    for c in clips:
        if not isinstance(c, dict):
            continue
        try:
            start = float(c.get("start", 0))
            end = float(c.get("end", start + 30))
            score = int(c.get("score", 80))
            desc = str(c.get("description", "Highlight moment"))
            # Clamp to video duration
            end = min(end, duration)
            start = max(0.0, start)
            if end - start >= 10:  # Must be at least 10s long
                valid.append({"start": round(start, 1), "end": round(end, 1),
                              "score": score, "description": desc})
        except (TypeError, ValueError):
            continue

    return valid


# ---------------------------------------------------------------------------
# Whisper transcription (for local video audio)
# ---------------------------------------------------------------------------

def transcribe_audio_whisper(audio_path: str) -> str:
    """
    Uses faster-whisper to transcribe an audio file locally.
    Returns the plain-text transcript.
    Falls back gracefully if faster-whisper is not installed.
    """
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("[whisper] faster-whisper not installed. Run: pip install faster-whisper")
        return ""

    try:
        print("[whisper] Loading Whisper model (tiny.en)...")
        # 'tiny.en' is fast (~80MB). Use 'base.en' or 'small.en' for better quality.
        model = WhisperModel("tiny.en", device="cpu", compute_type="int8")
        print("[whisper] Transcribing audio...")
        segments, info = model.transcribe(audio_path, beam_size=5)
        lines = []
        for seg in segments:
            mm = int(seg.start // 60)
            ss = int(seg.start % 60)
            lines.append(f"[{mm:02d}:{ss:02d}] {seg.text.strip()}")
        transcript = "\n".join(lines)
        print(f"[whisper] Transcription complete ({len(lines)} segments, lang={info.language})")
        return transcript
    except Exception as e:
        print(f"[whisper] Transcription failed: {e}")
        return ""


# ---------------------------------------------------------------------------
# Utility helpers (unchanged)
# ---------------------------------------------------------------------------

def clean_html(text):
    """Clean HTML tags and timestamps from transcript text."""
    clean = re.compile("<.*?>")
    return re.sub(clean, "", text)

def parse_vtt(vtt_path: str) -> str:
    """Parses a WebVTT subtitle file and returns raw speech transcript with rough time hints."""
    if not os.path.exists(vtt_path):
        return ""
        
    transcript_lines = []
    current_time = "00:00"
    
    with open(vtt_path, "r", encoding="utf-8") as f:
        lines = f.readlines()
        
    for line in lines:
        line = line.strip()
        if not line:
            continue
            
        # Parse timestamp lines (e.g. 00:01:23.456 --> 00:01:26.789)
        time_match = re.match(r"(\d{2}:\d{2}:\d{2})\.\d{3} -->", line)
        if time_match:
            current_time = time_match.group(1)
            continue
            
        # Skip headers or metadata
        if line.startswith("WEBVTT") or line.startswith("Kind:") or line.startswith("Language:"):
            continue
            
        cleaned = clean_html(line)
        if cleaned and cleaned not in transcript_lines[-3:]:  # Avoid repeating same lines
            transcript_lines.append(f"[{current_time}] {cleaned}")
            
    return "\n".join(transcript_lines)

def get_video_duration(youtube_url: str) -> float:
    """Gets the duration of a YouTube video in seconds using yt-dlp."""
    try:
        cmd = [
            YT_DLP_PATH,
            "--get-duration",
            youtube_url
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        duration_str = result.stdout.strip()
        
        # Parse duration string (e.g. "1:23:45" or "12:34" or "45")
        parts = list(map(int, duration_str.split(":")))
        if len(parts) == 3:
            return parts[0] * 3600 + parts[1] * 60 + parts[2]
        elif len(parts) == 2:
            return parts[0] * 60 + parts[1]
        elif len(parts) == 1:
            return parts[0]
    except Exception as e:
        print(f"Error getting duration: {e}")
    return 600.0  # Fallback to 10 minutes

def get_local_video_duration(video_path: str) -> float:
    """Gets the duration of a local video file in seconds using ffprobe."""
    try:
        cmd = [
            FFPROBE_PATH,
            "-v", "quiet",
            "-print_format", "json",
            "-show_format",
            video_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        import json as _json
        data = _json.loads(result.stdout)
        duration = float(data["format"]["duration"])
        return duration
    except Exception as e:
        print(f"Error getting local video duration: {e}")
    return 300.0  # Fallback to 5 minutes

def extract_audio_for_analysis(video_path: str, output_path: str, max_duration: float = 600.0) -> bool:
    """
    Extracts audio from a local video file as a mono MP3 for Whisper/Ollama analysis.
    Limits to max_duration seconds to keep file small.
    Returns True on success.
    """
    try:
        cmd = [
            FFMPEG_PATH, "-y",
            "-i", video_path,
            "-t", str(min(max_duration, 600)),
            "-vn",           # no video
            "-ac", "1",      # mono
            "-ar", "16000",  # 16kHz sample rate (optimal for Whisper)
            "-b:a", "64k",   # low bitrate to keep file small
            output_path
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return os.path.exists(output_path)
    except Exception as e:
        print(f"Audio extraction failed: {e}")
        return False

def fetch_transcript(youtube_url: str) -> str:
    """Downloads subtitles/transcript from YouTube using yt-dlp."""
    temp_prefix = os.path.join(os.path.dirname(os.path.abspath(__file__)), "temp_sub")
    
    # Try downloading manual English subs first, then auto-subs
    cmd = [
        YT_DLP_PATH,
        "--write-subs",
        "--write-auto-subs",
        "--skip-download",
        "--sub-langs", "en",
        "--sub-format", "vtt",
        "--output", temp_prefix,
        youtube_url
    ]
    
    try:
        subprocess.run(cmd, capture_output=True, text=True, check=True)
        
        # Locate the downloaded VTT file
        vtt_file = temp_prefix + ".en.vtt"
        if os.path.exists(vtt_file):
            transcript = parse_vtt(vtt_file)
            try:
                os.remove(vtt_file)  # Clean up
            except:
                pass
            return transcript
    except Exception as e:
        print(f"Error fetching transcript: {e}")
        
    return ""


# ---------------------------------------------------------------------------
# Highlight detection — local video
# ---------------------------------------------------------------------------

def extract_video_keyframes(video_path: str, max_frames: int = 25) -> List[dict]:
    """
    Extracts up to max_frames keyframes from the video, downscaling them to 480x270.
    Returns a list of dicts: [{"timestamp": float, "base64": str}]
    """
    import base64
    import tempfile
    import shutil
    import glob

    duration = get_local_video_duration(video_path)
    if duration <= 0:
        return []

    # Calculate interval to get max_frames
    interval = max(1.0, duration / max_frames)

    # Create a temp directory to output frames
    temp_dir = tempfile.mkdtemp()

    frames_data = []
    try:
        out_pattern = os.path.join(temp_dir, "frame_%04d.jpg")
        cmd = [
            FFMPEG_PATH, "-y",
            "-i", video_path,
            "-vf", f"fps=1/{interval},scale=480:270",
            "-vsync", "vscf",
            out_pattern
        ]
        print(f"[AI] Running ffmpeg keyframe extraction: {' '.join(cmd)}")
        subprocess.run(cmd, capture_output=True, check=True)

        files = sorted(glob.glob(os.path.join(temp_dir, "frame_*.jpg")))
        for idx, fpath in enumerate(files):
            # timestamp is idx * interval
            ts = round(idx * interval, 1)
            if ts > duration:
                break
            with open(fpath, "rb") as image_file:
                encoded = base64.b64encode(image_file.read()).decode("utf-8")
                frames_data.append({
                    "timestamp": ts,
                    "base64": encoded
                })
    except Exception as e:
        print(f"[AI] Keyframe extraction error: {e}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)

    return frames_data


def detect_highlights_local(video_path: str, api_key: str = None,
                             ollama_model: str = None, ollama_url: str = None,
                             custom_rules: str = None, use_mock: bool = False) -> List[dict]:
    """
    Detects highlights in a local video file using keyframe analysis (multimodal) + Ollama.
    Falls back to simulated highlights if Ollama is unreachable.

    Parameters:
        video_path    : Path to the local video file
        api_key       : Ignored (kept for API compatibility)
        ollama_model  : Override the Ollama model (optional)
        ollama_url    : Override the Ollama base URL (optional)
        custom_rules  : Custom prompt guidelines provided by the user (optional)
        use_mock      : Force mock simulated highlights bypassing LLM (optional)
    """
    duration = get_local_video_duration(video_path)

    if use_mock:
        print("[AI] Mock AI Mode enabled — using simulated highlights.")
        return get_simulated_highlights(duration)

    # Check Ollama availability
    if not ollama_is_online(ollama_url):
        print("[AI] Ollama not reachable — falling back to simulation.")
        return get_simulated_highlights(duration)

    try:
        print("[AI] Extracting keyframes from local video for visual analysis...")
        keyframes = extract_video_keyframes(video_path, max_frames=25)

        if not keyframes:
            print("[AI] Keyframe extraction failed or returned empty — falling back to simulation.")
            return get_simulated_highlights(duration)

        # Build list of base64 images
        images = [kf["base64"] for kf in keyframes]

        # Analyze keyframes with Ollama
        print(f"[AI] Analyzing video keyframes with Ollama ({ollama_model or OLLAMA_MODEL})...")
        
        # Build prompt describing the mapping of frames to timestamps
        frame_timestamps = "\n".join([
            f"- Image {idx+1}: timestamp {kf['timestamp']:.1f}s"
            for idx, kf in enumerate(keyframes)
        ])
        
        # Visual heuristics & few-shot examples
        heuristics = """
Visual Cues to Identify Highlights:
1. Reaction Shots: Facecam showing strong mouth movement (speaking, yelling, laughing), wide eyes, head tilts, hands in the air, or physical gestures.
2. High Motion & Action: Major differences between consecutive frames, indicating rapid movements, intense gameplay scenes, camera pans, zoom-ins, or sudden edits.
3. Graphics & UI Events: Appearance of on-screen elements like victory screens, text popups, red alerts, score changes, special effects, or visual overlays.
4. Scene Transitions: A sudden shift in style or layout of frames that introduces a new focal point or hook.
"""

        few_shots = """
Few-Shot Visual Examples for Guidance:
Example 1:
- Inputs: 5 frames at timestamps 0.0s, 10.0s, 20.0s, 30.0s, 40.0s. Frame 3 (20s) shows a large "VICTORY" banner. Frame 4 (30s) shows player hands raised in celebration.
- Outputs: {"start": 18.0, "end": 35.0, "score": 95, "description": "Visual climax showing game victory overlay followed by celebratory player reaction."}

Example 2:
- Inputs: 5 frames at timestamps 120.0s, 130.0s, 140.0s, 150.0s, 160.0s. Frame 2 (130s) shows player mouth wide open with hands on headphones. Frame 3 (140s) shows close-up dynamic edit.
- Outputs: {"start": 125.0, "end": 148.0, "score": 90, "description": "Streamer shocked expression and facecam zoom reaction."}
"""

        custom_guidelines = ""
        if custom_rules:
            custom_guidelines = f"\nUser Custom Visual Guidelines:\n{custom_rules}\n"
        
        prompt = f"""You are an expert video editor specialized in creating viral YouTube Shorts, TikToks, and Reels.
We have extracted a sequence of {len(keyframes)} keyframes from a video that is {duration:.0f} seconds long.
The keyframes are passed chronologically as image inputs.

Each keyframe corresponds to a timestamp in the video:
{frame_timestamps}
{heuristics}
{few_shots}
{custom_guidelines}
Analyze these keyframes visually to identify the top 3-5 most engaging visual highlight moments (e.g. action gameplay, visual climax, emotional expression, high energy scenes) that would make great short clips.

Rules:
- Each clip MUST be between 15 and 58 seconds long
- All timestamps must be within 0 and {duration:.0f} seconds
- Return ONLY valid JSON, no explanation, no markdown

Return this exact JSON structure:
{{"clips": [{{"start": 10.0, "end": 45.0, "score": 92, "description": "Brief description of what visually happens in this clip"}}]}}"""

        raw = ollama_generate(prompt, model=ollama_model, base_url=ollama_url, images=images)
        clips = parse_ollama_clips(raw, duration)
        if clips:
            print(f"[AI] Detected {len(clips)} visual highlight clips.")
            return clips

    except Exception as e:
        print(f"[AI] Local visual highlight analysis failed: {e}. Falling back to simulation.")

    return get_simulated_highlights(duration)


# ---------------------------------------------------------------------------
# Highlight detection — YouTube URL
# ---------------------------------------------------------------------------

def detect_highlights(youtube_url: str, use_gemini: bool = False, api_key: str = None,
                       ollama_model: str = None, ollama_url: str = None,
                       custom_rules: str = None, use_mock: bool = False) -> List[dict]:
    """
    Detects highlights from a YouTube URL using the video transcript + Ollama.
    Falls back to simulated highlights if Ollama is unreachable or no transcript found.

    Parameters:
        youtube_url  : YouTube video URL
        use_gemini   : Ignored (kept for API compatibility — AI is always Ollama now)
        api_key      : Ignored (kept for API compatibility)
        ollama_model : Override the Ollama model (optional)
        ollama_url   : Override the Ollama base URL (optional)
        custom_rules : Custom prompt guidelines provided by the user (optional)
        use_mock     : Force mock simulated highlights bypassing LLM (optional)
    """
    if use_mock:
        print("[AI] Mock AI Mode enabled — using simulated highlights.")
        return get_simulated_highlights(get_video_duration(youtube_url))

    # Check Ollama availability
    if not ollama_is_online(ollama_url):
        print("[AI] Ollama not reachable — falling back to simulation.")
        return get_simulated_highlights(get_video_duration(youtube_url))

    try:
        print("[AI] Fetching YouTube transcript...")
        transcript = fetch_transcript(youtube_url)

        if not transcript:
            print("[AI] No English transcript found — falling back to simulation.")
            return get_simulated_highlights(get_video_duration(youtube_url))

        duration = get_video_duration(youtube_url)
        print(f"[AI] Analyzing transcript with Ollama ({ollama_model or OLLAMA_MODEL})...")

        custom_guidelines = ""
        if custom_rules:
            custom_guidelines = f"\nUser Custom Guidelines:\n{custom_rules}\n"

        prompt = f"""You are an expert video editor specialized in creating viral YouTube Shorts, TikToks, and Reels from live streams.
Analyze the following transcript of a video. Identify the top 3-5 high-engagement highlight moments.

Look for:
- Loud excitement, intense moments, laughter (often marked by text or vocabulary)
- Strong hook phrases or funny quotes
- Sudden shifts in narrative, games, or gameplay climax
- Climax or turning-point moments
{custom_guidelines}
Rules:
- Each clip MUST be between 15 and 58 seconds long
- All timestamps must be within 0 and {duration:.0f} seconds
- Return ONLY valid JSON, no explanation, no markdown

Transcript:
{transcript[:8000]}

Return this exact JSON structure:
{{"clips": [{{"start": 10.0, "end": 45.0, "score": 92, "description": "Brief description of what happens"}}]}}"""

        raw = ollama_generate(prompt, model=ollama_model, base_url=ollama_url)
        clips = parse_ollama_clips(raw, duration)
        if clips:
            print(f"[AI] Detected {len(clips)} highlight clips.")
            return clips

    except Exception as e:
        print(f"[AI] Highlight analysis failed: {e}. Falling back to simulation.")

    return get_simulated_highlights(get_video_duration(youtube_url))


# ---------------------------------------------------------------------------
# Caption generation
# ---------------------------------------------------------------------------

def generate_captions_ollama(clip_description: str, start_time: float, end_time: float,
                              ollama_model: str = None, ollama_url: str = None) -> Optional[List[dict]]:
    """
    Uses Ollama to generate punchy, timed caption segments for a video clip.
    Returns a list of caption dicts or None on failure.
    """
    
    # Load few-shot examples from feedback
    examples_text = ""
    feedback_file = os.path.join(WORKSPACE_DIR, "captions_feedback.jsonl")
    if os.path.exists(feedback_file):
        try:
            with open(feedback_file, "r", encoding="utf-8") as f:
                lines = f.read().splitlines()
                # Get last 3 examples
                examples = []
                for line in lines[-3:]:
                    try:
                        data = json.loads(line)
                        if "corrected" in data:
                            examples.append(json.dumps(data["corrected"], indent=2))
                    except:
                        pass
                if examples:
                    examples_text = "\nHere are examples of the EXACT style, length, and formatting you should use:\n"
                    for i, ex in enumerate(examples):
                        examples_text += f"\nExample {i+1}:\n{ex}\n"
        except Exception as e:
            print(f"[AI] Failed to load caption feedback: {e}")

    duration = end_time - start_time
    prompt = f"""You are a viral YouTube Shorts caption writer.

A video clip runs from {start_time:.1f}s to {end_time:.1f}s (duration: {duration:.1f}s).
Clip topic: "{clip_description}"

Generate 5 to 8 punchy, high-energy SHORT caption phrases (2-5 words each, ALL CAPS)
that would appear as overlay text during this clip to make it go viral.
Space them evenly across the clip duration.

Rules:
- Return ONLY valid JSON, no markdown, no explanation
- All timestamps must be between {start_time:.1f} and {end_time:.1f}

{examples_text}

Return this exact JSON structure:
[{{"start": {start_time:.1f}, "end": {start_time + duration/6:.1f}, "text": "CAPTION TEXT"}}]"""

    try:
        raw = ollama_generate(prompt, model=ollama_model, base_url=ollama_url)
        # Strip markdown fences
        raw = raw.replace("```json", "").replace("```", "").strip()

        parsed = json.loads(raw)
        # Accept either array or {"captions": [...]}
        if isinstance(parsed, dict):
            parsed = parsed.get("captions", parsed.get("clips", []))

        validated = []
        for seg in parsed:
            if isinstance(seg, dict) and "start" in seg and "end" in seg and "text" in seg:
                validated.append({
                    "start": float(seg["start"]),
                    "end": float(seg["end"]),
                    "text": str(seg["text"]).upper()
                })
        return validated if validated else None

    except Exception as e:
        print(f"[AI] Caption generation failed: {e}")
        return None


# ---------------------------------------------------------------------------
# Simulated highlights fallback
# ---------------------------------------------------------------------------

def get_simulated_highlights(duration: float) -> List[dict]:
    """Generates mock highlight clips spread across the video duration."""
    clips = [
        {
            "start": round(duration * 0.1, 1),
            "end": round(duration * 0.1 + 30, 1),
            "score": 95,
            "description": "💥 Climax Scene: Incredible opening gameplay highlight and reaction!"
        },
        {
            "start": round(duration * 0.35, 1),
            "end": round(duration * 0.35 + 40, 1),
            "score": 88,
            "description": "😂 Funny banter & laughter spike in the chat!"
        },
        {
            "start": round(duration * 0.6, 1),
            "end": round(duration * 0.6 + 25, 1),
            "score": 92,
            "description": "🔥 Peak Action: Dynamic battle scene and clutch victory!"
        },
        {
            "start": round(duration * 0.82, 1),
            "end": round(duration * 0.82 + 35, 1),
            "score": 85,
            "description": "😮 Plot Twist: Shocking streamer realization & closing discussion."
        }
    ]
    
    # Make sure clips don't exceed video duration
    valid_clips = []
    for c in clips:
        if c["end"] < duration:
            valid_clips.append(c)
        else:
            c["end"] = duration - 1.0
            c["start"] = max(0.0, c["end"] - 30.0)
            valid_clips.append(c)
            
    return valid_clips


if __name__ == "__main__":
    # Quick sanity check
    print(f"Ollama online: {ollama_is_online()}")
    print(f"Available models: {ollama_list_models()}")
    print("Testing simulation highlights...")
    h = get_simulated_highlights(300)
    print(json.dumps(h, indent=2))
