import os
import subprocess
import json
from typing import List

# Paths to dependencies (using absolute paths found on target system)
FFMPEG_PATH = r"C:\Users\admin\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.1-full_build\bin\ffmpeg.exe"
FFPROBE_PATH = r"C:\Users\admin\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.1-full_build\bin\ffprobe.exe"
YT_DLP_PATH = r"C:\Users\admin\AppData\Local\Programs\Python\Python311\Scripts\yt-dlp.exe"

def format_color_to_ass(hex_color: str) -> str:
    """Converts a standard hex color (e.g. #FF5733) to ASS BGR format (e.g. &H003357FF)."""
    hex_color = hex_color.lstrip("#")
    if len(hex_color) == 6:
        r, g, b = hex_color[0:2], hex_color[2:4], hex_color[4:6]
        # ASS is &HAABBGGRR where AA is transparency (00 is opaque)
        return f"&H00{b}{g}{r}"
    return "&H00FFFFFF"  # Fallback to white

def write_srt_file(subtitles: List[dict], srt_path: str):
    """Writes a standard SRT subtitle file from subtitle segments."""
    with open(srt_path, "w", encoding="utf-8") as f:
        for idx, sub in enumerate(subtitles, 1):
            start = sub["start"]
            end = sub["end"]
            text = sub["text"]
            
            # Convert seconds to SRT timestamp format (HH:MM:SS,mmm)
            s_h, s_m, s_s = int(start // 3600), int((start % 3600) // 60), int(start % 60)
            s_ms = int((start % 1) * 1000)
            e_h, e_m, e_s = int(end // 3600), int((end % 3600) // 60), int(end % 60)
            e_ms = int((end % 1) * 1000)
            
            start_str = f"{s_h:02d}:{s_m:02d}:{s_s:02d},{s_ms:03d}"
            end_str = f"{e_h:02d}:{e_m:02d}:{e_s:02d},{e_ms:03d}"
            
            f.write(f"{idx}\n{start_str} --> {end_str}\n{text}\n\n")

def render_short(
    source_path: str,
    output_path: str,
    start_time: float,
    end_time: float,
    layout_mode: str = "portrait_crop",
    subtitles: List[dict] = None,
    font_family: str = "Arial",
    font_size: int = 24,
    font_color: str = "#FFFFFF",
    caption_position: str = "center",
    caption_alignment: str = "center",
    bg_music_path: str = None,
    bg_music_volume: float = 0.15,
    is_youtube: bool = False
) -> bool:
    """
    Renders a vertical 9:16 YouTube Short from a source video file or YouTube URL.
    Uses ffmpeg to crop, layout, overlay captions, mix music, and output a high-quality video.
    """
    workspace_dir = os.path.dirname(os.path.abspath(__file__))
    temp_raw = os.path.join(workspace_dir, "temp_raw.mp4")
    
    # 1. Download or cut segment
    if is_youtube:
        print(f"Downloading section {start_time} to {end_time} from YouTube...")
        if os.path.exists(temp_raw):
            try: os.remove(temp_raw)
            except: pass
            
        cmd = [
            YT_DLP_PATH,
            "--ffmpeg-location", FFMPEG_PATH,
            "--download-sections", f"*{start_time}-{end_time}",
            "--format", "bestvideo[height<=1080]+bestaudio/best",
            "--merge-output-format", "mp4",
            "-o", temp_raw,
            source_path
        ]
        subprocess.run(cmd, check=True)
        video_input = temp_raw
        # For the FFmpeg render, the segment starts at 0 since we only downloaded the section
        segment_start = 0.0
        segment_duration = end_time - start_time
    else:
        video_input = source_path
        segment_start = start_time
        segment_duration = end_time - start_time

    # 2. Write subtitles to local file if provided
    srt_path = os.path.join(workspace_dir, "temp_subs.srt")
    use_subs = False
    if subtitles:
        # Adjust subtitle timestamps relative to the clip start
        adjusted_subs = []
        for s in subtitles:
            adj_start = max(0.0, s["start"] - start_time)
            adj_end = max(0.0, s["end"] - start_time)
            if adj_start < segment_duration:
                adjusted_subs.append({
                    "start": adj_start,
                    "end": min(segment_duration, adj_end),
                    "text": s["text"]
                })
        write_srt_file(adjusted_subs, srt_path)
        use_subs = True

    # 3. Formulate visual filters based on layout_mode
    video_filter = ""
    if layout_mode == "portrait_crop":
        # Crop to 9:16 and scale to 1080x1920
        video_filter = "[0:v]crop=ih*9/16:ih:(in_w-out_w)/2:0,scale=1080:1920[temp_v]"
    elif layout_mode == "split_screen":
        # Split source video, crop top and bottom, then stack
        video_filter = (
            "[0:v]split=2[top_src][bottom_src]; "
            "[top_src]crop=ih:ih:(in_w-in_h)/2:0,scale=1080:800[top]; "
            "[bottom_src]crop=in_w:in_w*9/16:0:0,scale=1080:1120[bottom]; "
            "[top][bottom]vstack=inputs=2[temp_v]"
        )
    elif layout_mode == "background_blur":
        # Split source video, scale/blur background, scale foreground, then overlay
        video_filter = (
            "[0:v]split=2[bg_src][fg_src]; "
            "[bg_src]scale=1080:1920,boxblur=20:5[bg]; "
            "[fg_src]scale=1080:-1[fg]; "
            "[bg][fg]overlay=(W-w)/2:(H-h)/2[temp_v]"
        )
    else:
        # Fallback to standard crop
        video_filter = "[0:v]crop=ih*9/16:ih:(in_w-out_w)/2:0,scale=1080:1920[temp_v]"

    # Burn subtitles if available using relative path to avoid Windows drive-colon escape errors
    if use_subs:
        ass_color = format_color_to_ass(font_color)
        
        # Calculate ASS Alignment
        # Top: 7, 8, 9 | Mid: 4, 5, 6 | Bottom: 1, 2, 3
        pos_offset = {"top": 6, "center": 3, "bottom": 0}.get(caption_position.lower(), 0)
        align_offset = {"left": 1, "center": 2, "right": 3}.get(caption_alignment.lower(), 2)
        ass_alignment = pos_offset + align_offset
        
        # Calculate MarginV
        margin_v = 0 if caption_position.lower() == "center" else 150
        
        subtitle_filter = (
            f"subtitles=temp_subs.srt:force_style="
            f"'Fontname={font_family},Fontsize={font_size},PrimaryColour={ass_color},"
            f"Outline=2,OutlineColour=&H00000000,Alignment={ass_alignment},MarginV={margin_v}'"
        )
        video_filter = f"{video_filter}; [temp_v]{subtitle_filter}[out_v]"
    else:
        video_filter = f"{video_filter}; [temp_v]null[out_v]"

    # 4. Formulate the final FFmpeg command
    cmd = [FFMPEG_PATH, "-y"]
    
    # Input video (with seeking if local)
    if not is_youtube:
        cmd.extend(["-ss", str(segment_start)])
    cmd.extend(["-i", video_input])
    
    # Limit duration
    cmd.extend(["-t", str(segment_duration)])
    
    filter_complex = ""
    audio_mix = False
    
    # Add background music input and mix
    if bg_music_path and os.path.exists(bg_music_path):
        cmd.extend(["-i", bg_music_path])
        # Complex filter to mix video and audio tracks
        filter_complex = (
            f"{video_filter}; "
            f"[0:a]volume=1.0[v_audio]; "
            f"[1:a]volume={bg_music_volume}[bg_audio]; "
            f"[v_audio][bg_audio]amix=inputs=2:duration=first[out_audio]"
        )
        audio_mix = True
    else:
        filter_complex = video_filter
        
    cmd.extend(["-filter_complex", filter_complex])
    cmd.extend(["-map", "[out_v]"])
    if audio_mix:
        cmd.extend(["-map", "[out_audio]"])
    else:
        cmd.extend(["-map", "0:a?"])
        
    cmd.extend([
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "22",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "192k",
        output_path
    ])
    
    print("Running FFmpeg render...")
    try:
        # Run inside workspace dir to ensure temp_subs.srt relative mapping works
        subprocess.run(cmd, cwd=workspace_dir, check=True, capture_output=True)
        print(f"Successfully rendered Short at: {output_path}")
        return True
    except subprocess.CalledProcessError as e:
        print(f"FFmpeg failed with exit code: {e.returncode}")
        print(f"FFmpeg stdout: {e.stdout}")
        print(f"FFmpeg stderr: {e.stderr}")
        return False
    finally:
        # Clean up temp files
        if is_youtube and os.path.exists(temp_raw):
            try: os.remove(temp_raw)
            except: pass
        if os.path.exists(srt_path):
            try: os.remove(srt_path)
            except: pass

if __name__ == "__main__":
    # Test rendering logic
    print("Testing renderer...")
    # Generate simple test subs
    test_subs = [
        {"start": 1.0, "end": 4.0, "text": "Welcome to the highlight!"},
        {"start": 4.5, "end": 7.0, "text": "This was edited autonomously."}
    ]
    
    # We can test with Rick Astley section (using download)
    youtube_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    out_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_short.mp4")
    
    success = render_short(
        source_path=youtube_url,
        output_path=out_file,
        start_time=10.0,
        end_time=18.0,
        layout_mode="background_blur",
        subtitles=test_subs,
        font_family="Impact",
        font_size=32,
        font_color="#00FFFF",
        is_youtube=True
    )
    print("Render successful:", success)
