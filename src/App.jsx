import React, { useState, useEffect, useRef } from "react"
import {
  Sparkles,
  FolderOpen,
  Home,
  Film,
  Trash2,
  Settings2,
  UploadCloud,
  Music,
  Plus,
  Tv,
  Folder,
  Eye,
  CheckCircle2,
  AlertCircle,
  Play,
  Volume2,
  HelpCircle,
  FileJson,
  Loader2,
  ChevronDown,
  Download,
  Wand2,
  Terminal,
  WifiOff,
  RefreshCw,
  ExternalLink,
  Pencil,
  ThumbsUp,
  ThumbsDown,
  Brain
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"

import CanvasPreview from "./components/CanvasPreview"

const API_URL = "http://127.0.0.1:8000"

export default function App() {
  // Navigation
  const [currentView, setCurrentView] = useState("home")

  // Global State
  const [projects, setProjects] = useState({})
  const [activeProject, setActiveProject] = useState(null)
  const [availableMusic, setAvailableMusic] = useState([])

  // Editor states (Active Project Settings)
  const [projectName, setProjectName] = useState("")
  const [editingProjectName, setEditingProjectName] = useState(false)
  const [projectNameDraft, setProjectNameDraft] = useState("")
  const [youtubeUrl, setYoutubeUrl] = useState("")
  const [aiMode, setAiMode] = useState(true)  // Always use local AI via Ollama
  const [ollamaModel, setOllamaModel] = useState("gemma3:4b")
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434")
  const [ollamaStatus, setOllamaStatus] = useState({ online: null, models: [], current_model: "gemma3:4b", model_ready: false })
  const [currentLayout, setCurrentLayout] = useState("portrait_crop")
  const [fontFamily, setFontFamily] = useState("Arial")
  const [fontSize, setFontSize] = useState(32)
  const [fontColor, setFontColor] = useState("#FFFF00")
  const [captionPosition, setCaptionPosition] = useState("center") // top, center, bottom
  const [captionAlignment, setCaptionAlignment] = useState("center") // left, center, right
  const [bgMusic, setBgMusic] = useState("")
  const [musicVol, setMusicVol] = useState(0.15)
  const [autoUpload, setAutoUpload] = useState(true)
  const [privacyStatus, setPrivacyStatus] = useState("unlisted")

  // Highlight Analysis states
  const [detectedClips, setDetectedClips] = useState([])
  const [activeClip, setActiveClip] = useState(null)
  const [activeTranscript, setActiveTranscript] = useState([])
  const [originalAiTranscript, setOriginalAiTranscript] = useState([])
  const [customRules, setCustomRules] = useState("")

  // Loading/Operation states
  const [isDetecting, setIsDetecting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [pipelineStatus, setPipelineStatus] = useState({
    status: "idle",
    progress: 0,
    video_id: null,
    video_url: null,
    error: null
  })

  // Panel Collapsible states
  const [projectCollapse, setProjectCollapse] = useState(false)
  const [settingsCollapse, setSettingsCollapse] = useState(false)
  const [clipsCollapse, setClipsCollapse] = useState(false)
  const [previewBoxCollapse, setPreviewBoxCollapse] = useState(false)
  const [pipelineCollapse, setPipelineCollapse] = useState(false)
  const [captionsCollapse, setCaptionsCollapse] = useState(true)

  // Resizing widths
  const [leftWidth, setLeftWidth] = useState(300)
  const [rightWidth, setRightWidth] = useState(340)
  const [isLargeScreen, setIsLargeScreen] = useState(window.innerWidth >= 1024)

  // PWA Install
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [pwaInstalled, setPwaInstalled] = useState(false)

  // Server health
  const [serverOnline, setServerOnline] = useState(null) // null = checking, true/false
  const [isStartingServer, setIsStartingServer] = useState(false)

  // AI Caption generation
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false)
  const [captionSource, setCaptionSource] = useState(null) // 'local_ai' | 'mock' | null
  const [captionsEnabled, setCaptionsEnabled] = useState(false) // toggle captions on/off
  const [captionMode, setCaptionMode] = useState("auto") // 'auto' | 'manual'
  const [manualCaptionText, setManualCaptionText] = useState("") // raw textarea input

  // File Upload refs
  const secretsFileRef = useRef(null)
  const musicFileRef = useRef(null)
  const localVideoRef = useRef(null)

  // Source mode: 'youtube' | 'local'
  const [sourceMode, setSourceMode] = useState("youtube")
  const [uploadedVideoPath, setUploadedVideoPath] = useState(null)  // server-side path after upload
  const [isUploadingVideo, setIsUploadingVideo] = useState(false)
  const [videoDuration, setVideoDuration] = useState(600)

  // Workspace container ref
  const workspaceRef = useRef(null)

  // Tracker for the latest configurations to avoid stale closures in polling status callbacks
  const latestConfigRef = useRef({})
  useEffect(() => {
    latestConfigRef.current = {
      youtubeUrl,
      currentLayout,
      fontFamily,
      fontSize,
      fontColor,
      bgMusic,
      musicVol,
      autoUpload,
      privacyStatus,
      detectedClips,
      activeClip,
      activeTranscript,
      activeProject,
      aiMode
    }
  })

  // Load Initial Data + PWA install prompt
  useEffect(() => {
    loadProjectsList()
    loadMusicList()

    // Determine initial view (simulate session first-load)
    const sessionInit = sessionStorage.getItem("sf-session-initialized")
    if (!sessionInit) {
      sessionStorage.setItem("sf-session-initialized", "true")
      setCurrentView("editor")
      clearProjectWorkspace()
    } else {
      setCurrentView("home")
    }

    // PWA: capture beforeinstallprompt event
    const handleBeforeInstall = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall)

    // PWA: detect if already installed
    window.addEventListener("appinstalled", () => {
      setDeferredPrompt(null)
      setPwaInstalled(true)
    })

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall)
    }
  }, [])

  useEffect(() => {
    const handleResize = () => setIsLargeScreen(window.innerWidth >= 1024)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Poll server health every 5 seconds
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_URL}/api/health`, { signal: AbortSignal.timeout(3000) })
        if (res.ok) {
          setServerOnline(true)
        } else {
          setServerOnline(false)
        }
      } catch {
        setServerOnline(false)
      }
    }

    checkHealth() // immediate first check
    const interval = setInterval(checkHealth, 5000)
    return () => clearInterval(interval)
  }, [])

  // Fetch Ollama status (called on mount and on demand)
  const fetchOllamaStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/api/ollama-status`, { signal: AbortSignal.timeout(5000) })
      if (res.ok) {
        const data = await res.json()
        setOllamaStatus(data)
        // Sync local state with what server reports
        if (data.current_model) setOllamaModel(data.current_model)
        if (data.base_url) setOllamaUrl(data.base_url)
      }
    } catch {
      setOllamaStatus(prev => ({ ...prev, online: false }))
    }
  }

  // Poll Ollama status on mount and every 15 seconds
  useEffect(() => {
    fetchOllamaStatus()
    const interval = setInterval(fetchOllamaStatus, 15000)
    return () => clearInterval(interval)
  }, [])

  // Poll status when video starts processing
  useEffect(() => {
    let timer
    if (isProcessing && projectName) {
      timer = setInterval(async () => {
        try {
          const res = await fetch(`${API_URL}/api/process-status/${projectName}`)
          const statusData = await res.json()
          setPipelineStatus(statusData)

          if (
            statusData.status === "published" ||
            statusData.status === "render_completed" ||
            statusData.status === "failed"
          ) {
            setIsProcessing(false)
            clearInterval(timer)

            // If success, save project quietly to update rendered URL
            if (statusData.status === "published" || statusData.status === "render_completed") {
              if (statusData.video_url) {
                saveProjectQuietly(projectName, statusData.video_url)
              }
            }
          }
        } catch (err) {
          console.error("Error polling process status:", err)
        }
      }, 2000)
    }
    return () => clearInterval(timer)
  }, [isProcessing, projectName])

  // --- API Calls ---

  const loadProjectsList = async () => {
    try {
      const res = await fetch(`${API_URL}/api/projects`)
      const list = await res.json()
      setProjects(list)
    } catch (err) {
      console.error("Failed to load projects list:", err)
    }
  }

  const loadMusicList = async () => {
    try {
      const res = await fetch(`${API_URL}/api/music`)
      const list = await res.json()
      setAvailableMusic(list)
    } catch (err) {
      console.error("Failed to load music files:", err)
    }
  }

  const loadProjectDetails = async (name) => {
    try {
      const res = await fetch(`${API_URL}/api/projects`)
      const list = await res.json()
      const config = list[name]
      if (!config) return

      // Migrate existing single render to renders list if renders list is missing/empty
      if (config.rendered_video_url) {
        const rendersList = config.renders || []
        if (rendersList.length === 0) {
          rendersList.push({
            video_url: config.rendered_video_url,
            timestamp: new Date().toISOString(),
            start_time: config.active_clip ? config.active_clip.start : 0,
            end_time: config.active_clip ? config.active_clip.end : 30,
            layout_mode: config.layout_mode || "portrait_crop",
            bg_music: config.bg_music || null
          })
          config.renders = rendersList
        }
      } else {
        config.renders = config.renders || []
      }

      setActiveProject({ name, ...config })
      setProjectName(name)

      // Set input values
      setYoutubeUrl(config.youtube_url || "")
      setAiMode(config.ai_mode !== undefined ? config.ai_mode : true)
      setCurrentLayout(config.layout_mode || "portrait_crop")
      setFontFamily(config.font_family || "Arial")
      setFontSize(config.font_size || 32)
      setFontColor(config.font_color || "#FFFF00")
      setBgMusic(config.bg_music || "")
      setMusicVol(config.bg_music_volume !== undefined ? config.bg_music_volume : 0.15)
      setAutoUpload(config.auto_upload !== undefined ? config.auto_upload : true)
      setPrivacyStatus(config.privacy_status || "unlisted")

      setDetectedClips(config.clips || [])
      setActiveClip(config.active_clip || null)
      setActiveTranscript(config.transcript || [])

      if (config.rendered_video_url) {
        setPipelineStatus({
          status: "render_completed",
          progress: 100,
          video_id: null,
          video_url: config.rendered_video_url,
          error: null
        })
      } else {
        setPipelineStatus({
          status: "idle",
          progress: 0,
          video_id: null,
          video_url: null,
          error: null
        })
      }
    } catch (err) {
      console.error("Error loading project details:", err)
    }
  }

  const clearProjectWorkspace = () => {
    setActiveProject(null)
    setProjectName("")
    setYoutubeUrl("")
    setAiMode(true)
    setCurrentLayout("portrait_crop")
    setFontFamily("Arial")
    setFontSize(32)
    setFontColor("#FFFF00")
    setBgMusic("")
    setMusicVol(0.15)
    setAutoUpload(true)
    setPrivacyStatus("unlisted")
    setDetectedClips([])
    setActiveClip(null)
    setActiveTranscript([])
    setPipelineStatus({
      status: "idle",
      progress: 0,
      video_id: null,
      video_url: null,
      error: null
    })
  }

  const saveProject = async () => {
    if (!projectName.trim()) {
      alert("Please enter a valid project name.")
      return
    }

    const config = {
      youtube_url: youtubeUrl.trim(),
      ai_mode: true,
      layout_mode: currentLayout,
      font_family: fontFamily,
      font_size: parseInt(fontSize) || 32,
      font_color: fontColor,
      bg_music: bgMusic,
      bg_music_volume: musicVol,
      auto_upload: autoUpload,
      privacy_status: privacyStatus,
      clips: detectedClips,
      active_clip: activeClip,
      transcript: activeTranscript,
      rendered_video_url: activeProject ? activeProject.rendered_video_url : null,
      renders: activeProject ? (activeProject.renders || []) : []
    }

    try {
      const res = await fetch(`${API_URL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: projectName, config })
      })
      const data = await res.json()
      if (data.status === "success") {
        setActiveProject({ name: projectName, ...config })
        alert("Project saved successfully!")
        loadProjectsList()
      }
    } catch (err) {
      console.error("Error saving project:", err)
      alert("Failed to save project.")
    }
  }

  const saveProjectQuietly = async (name, renderedUrl) => {
    let existingRenders = []
    const latest = latestConfigRef.current
    try {
      const res = await fetch(`${API_URL}/api/projects`)
      const list = await res.json()
      const projectConfig = list[name]
      if (projectConfig) {
        if (projectConfig.renders && projectConfig.renders.length > 0) {
          existingRenders = [...projectConfig.renders]
        } else if (projectConfig.rendered_video_url) {
          existingRenders = [{
            video_url: projectConfig.rendered_video_url,
            timestamp: new Date().toISOString(),
            start_time: projectConfig.active_clip ? projectConfig.active_clip.start : 0,
            end_time: projectConfig.active_clip ? projectConfig.active_clip.end : 30,
            layout_mode: projectConfig.layout_mode || "portrait_crop",
            bg_music: projectConfig.bg_music || null
          }]
        }
      } else if (latest.activeProject && latest.activeProject.name === name && latest.activeProject.renders) {
        existingRenders = [...latest.activeProject.renders]
      }
    } catch (err) {
      console.error("Failed to load existing projects for render tracking:", err)
    }

    if (renderedUrl && !existingRenders.some(r => r.video_url === renderedUrl)) {
      existingRenders.push({
        video_url: renderedUrl,
        timestamp: new Date().toISOString(),
        start_time: latest.activeClip ? latest.activeClip.start : 0,
        end_time: latest.activeClip ? latest.activeClip.end : 30,
        layout_mode: latest.currentLayout,
        bg_music: latest.bgMusic || null
      })
    }

    const config = {
      youtube_url: latest.youtubeUrl.trim(),
      ai_mode: latest.aiMode,
      layout_mode: latest.currentLayout,
      font_family: latest.fontFamily,
      font_size: parseInt(latest.fontSize) || 32,
      font_color: latest.fontColor,
      bg_music: latest.bgMusic,
      bg_music_volume: latest.musicVol,
      auto_upload: latest.autoUpload,
      privacy_status: latest.privacyStatus,
      clips: latest.detectedClips,
      active_clip: latest.activeClip,
      transcript: latest.activeTranscript,
      rendered_video_url: renderedUrl,
      renders: existingRenders
    }

    try {
      await fetch(`${API_URL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, config })
      })
      loadProjectsList()
      if (!latest.activeProject || latest.activeProject.name === name) {
        setActiveProject({ name, ...config })
      }
    } catch (err) {
      console.error("Quiet project save failed:", err)
    }
  }

  const deleteProject = async (name) => {
    if (!confirm(`Are you sure you want to delete project: ${name}?`)) return
    try {
      const res = await fetch(`${API_URL}/api/projects/${name}`, {
        method: "DELETE"
      })
      const data = await res.json()
      if (data.status === "success") {
        if (projectName === name) {
          clearProjectWorkspace()
        }
        loadProjectsList()
        alert("Project deleted successfully.")
      }
    } catch (err) {
      console.error("Error deleting project:", err)
    }
  }

  const deleteRenderFromGallery = async (videoUrl) => {
    if (!confirm("Are you sure you want to remove and delete this render?")) return

    if (!activeProject) return
    const updatedRenders = (activeProject.renders || []).filter(r => r.video_url !== videoUrl)

    const config = {
      youtube_url: youtubeUrl.trim(),
      ai_mode: true,
      layout_mode: currentLayout,
      font_family: fontFamily,
      font_size: parseInt(fontSize) || 32,
      font_color: fontColor,
      bg_music: bgMusic,
      bg_music_volume: musicVol,
      auto_upload: autoUpload,
      privacy_status: privacyStatus,
      clips: detectedClips,
      active_clip: activeClip,
      transcript: activeTranscript,
      rendered_video_url: activeProject.rendered_video_url === videoUrl
        ? (updatedRenders.length > 0 ? updatedRenders[updatedRenders.length - 1].video_url : null)
        : activeProject.rendered_video_url,
      renders: updatedRenders
    }

    try {
      await fetch(`${API_URL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: activeProject.name, config })
      })

      setActiveProject({ name: activeProject.name, ...config })
      loadProjectsList()

      // If we deleted the currently selected preview video, clear or update pipelineStatus
      if (pipelineStatus.video_url === videoUrl) {
        setPipelineStatus(prev => ({
          ...prev,
          video_url: config.rendered_video_url,
          status: config.rendered_video_url ? "render_completed" : "idle",
          progress: config.rendered_video_url ? 100 : 0
        }))
      }

      // Call server endpoint to delete file on disk
      try {
        await fetch(`${API_URL}/api/delete-render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ video_url: videoUrl })
        })
      } catch (err) {
        console.error("Failed to delete file on disk:", err)
      }
    } catch (err) {
      console.error("Failed to delete render:", err)
      alert("Failed to delete render.")
    }
  }

  const openRendersFolder = async () => {
    try {
      const res = await fetch(`${API_URL}/api/open-renders`, {
        method: "POST"
      })
      const data = await res.json()
      if (data.status !== "success") {
        alert("Failed to open renders folder.")
      }
    } catch (err) {
      console.error("Error opening renders folder:", err)
    }
  }

  const handleFeedback = async (type) => {
    if (!pipelineStatus.video_url) return;
    try {
      const res = await fetch(`${API_URL}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: projectName || "Unknown",
          video_url: pipelineStatus.video_url,
          feedback: type,
          clip_details: activeClip,
          transcript: activeTranscript
        })
      });
      if (res.ok) {
        alert("Feedback submitted. Thank you!");
      } else {
        alert("Failed to submit feedback.");
      }
    } catch (err) {
      console.error("Error submitting feedback:", err);
      alert("Failed to submit feedback.");
    }
  }

  // --- Actions ---

  const handleDetectHighlights = async () => {
    if (sourceMode === "local") {
      if (!uploadedVideoPath) {
        alert("Please upload a local video file first.")
        return
      }
    } else {
      if (!youtubeUrl.trim()) {
        alert("Please enter a YouTube video URL.")
        return
      }
    }

    setIsDetecting(true)

    if (aiMode) {
      let attempts = 0
      let ollamaReady = false
      while (attempts < 5) {
        try {
          const checkRes = await fetch(`${API_URL}/api/ollama-status`)
          if (checkRes.ok) {
            const status = await checkRes.json()
            if (status.online) {
              ollamaReady = true
              break
            }
          }
        } catch (e) {
          console.error("Checking Ollama status failed", e)
        }
        attempts++
        if (attempts < 5) {
          await new Promise(resolve => setTimeout(resolve, 1500))
        }
      }

      if (!ollamaReady) {
        alert("Local Ollama LLM is offline or not ready. Please ensure Ollama is serving and try again.")
        setIsDetecting(false)
        return
      }
    }

    try {
      const body =
        sourceMode === "local"
          ? {
            youtube_url: "",
            use_gemini: true,
            ollama_model: ollamaModel,
            ollama_url: ollamaUrl,
            local_video_path: uploadedVideoPath,
            custom_rules: customRules,
            use_mock: !aiMode
          }
          : {
            youtube_url: youtubeUrl.trim(),
            use_gemini: true,
            ollama_model: ollamaModel,
            ollama_url: ollamaUrl,
            custom_rules: customRules,
            use_mock: !aiMode
          }

      const res = await fetch(`${API_URL}/api/detect-highlights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      })
      const data = await res.json()
      const clips = data.clips || []
      setDetectedClips(clips)

      if (clips.length > 0) {
        setActiveClip(clips[0])
        await handleGenerateAICaptions(clips[0])
      } else {
        setActiveClip(null)
        setActiveTranscript([])
      }
    } catch (err) {
      console.error("Highlights detection failed:", err)
      alert("Failed to detect highlights.")
    } finally {
      setIsDetecting(false)
    }
  }

  const handleUploadSecrets = async () => {
    const file = secretsFileRef.current?.files[0]
    if (!file) {
      alert("Please choose a client_secrets.json file first.")
      return
    }

    const formData = new FormData()
    formData.append("file", file)

    try {
      const res = await fetch(`${API_URL}/api/upload-secrets`, {
        method: "POST",
        body: formData
      })
      const data = await res.json()
      if (data.status === "success") {
        alert("Secrets uploaded successfully!")
      }
    } catch (err) {
      alert("Secrets upload failed.")
    }
  }

  const handleUploadLocalVideo = async () => {
    const file = localVideoRef.current?.files[0]
    if (!file) {
      alert("Please choose a video file first.")
      return
    }

    setIsUploadingVideo(true)
    const formData = new FormData()
    formData.append("file", file)

    try {
      const res = await fetch(`${API_URL}/api/upload-video`, {
        method: "POST",
        body: formData
      })
      const data = await res.json()
      if (data.status === "success") {
        setUploadedVideoPath(data.path)
        setIsUploadingVideo(false)
        if (data.duration) {
          setVideoDuration(data.duration)
        }

        const isReadyToDetect = !aiMode || (ollamaStatus.online && ollamaStatus.model_ready)
        if (isReadyToDetect) {
          setIsDetecting(true)
          try {
            const detectRes = await fetch(`${API_URL}/api/detect-highlights`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                youtube_url: "",
                use_gemini: true,
                ollama_model: ollamaModel,
                ollama_url: ollamaUrl,
                local_video_path: data.path,
                custom_rules: customRules
              })
            })
            const detectData = await detectRes.json()
            const clips = detectData.clips || []
            setDetectedClips(clips)

            if (clips.length > 0) {
              setActiveClip(clips[0])
              await handleGenerateAICaptions(clips[0])
            } else {
              setActiveClip(null)
              setActiveTranscript([])
            }
          } catch (err) {
            console.error("Auto highlight detection failed:", err)
          } finally {
            setIsDetecting(false)
          }
        }
        return
      } else {
        alert("Video upload failed.")
      }
    } catch (err) {
      alert("Video upload failed.")
    } finally {
      setIsUploadingVideo(false)
    }
  }

  const handleUploadMusic = async () => {
    const file = musicFileRef.current?.files[0]
    if (!file) {
      alert("Please choose an audio file first.")
      return
    }

    const formData = new FormData()
    formData.append("file", file)

    try {
      const res = await fetch(`${API_URL}/api/upload-music`, {
        method: "POST",
        body: formData
      })
      const data = await res.json()
      if (data.status === "success") {
        alert("Background music added!")
        loadMusicList()
      }
    } catch (err) {
      alert("Music upload failed.")
    }
  }

  const executeRenderPipeline = async () => {
    const activeName = projectName.trim() || "ShortsForge_Render"

    if (sourceMode === "local" && !uploadedVideoPath) {
      alert("Please upload a local video file first.")
      return
    }
    if (sourceMode === "youtube" && !youtubeUrl.trim()) {
      alert("Please enter a YouTube URL.")
      return
    }

    const reqBody = {
      project_name: activeName,
      youtube_url: sourceMode === "youtube" ? youtubeUrl.trim() : "",
      local_video_path: sourceMode === "local" ? uploadedVideoPath : null,
      start_time: activeClip ? activeClip.start : 0,
      end_time: activeClip ? activeClip.end : 30,
      layout_mode: currentLayout,
      subtitles: captionsEnabled ? activeTranscript : [],
      font_family: fontFamily,
      font_size: parseInt(fontSize) || 32,
      font_color: fontColor,
      caption_position: captionPosition,
      caption_alignment: captionAlignment,
      bg_music: bgMusic || null,
      bg_music_volume: musicVol,
      auto_upload: autoUpload,
      privacy_status: "unlisted"
    }

    setIsProcessing(true)
    setPipelineStatus({
      status: "starting",
      progress: 5,
      video_id: null,
      video_url: null,
      error: null
    })

    try {
      const res = await fetch(`${API_URL}/api/process-project`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody)
      })
      const data = await res.json()
      if (data.status !== "started") {
        setIsProcessing(false)
        alert("Failed to start processing.")
      }
    } catch (err) {
      console.error(err)
      setIsProcessing(false)
      alert("Failed to send rendering request.")
    }
  }

  // Parse manual captions from textarea text into timed transcript segments
  // Supported formats per line:
  //   "Some text"              → auto-spaced across clip duration
  //   "0:05-0:08 Some text"   → explicit start-end timestamps
  const parseManualCaptions = (text, clipStart, clipEnd) => {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean)
    if (!lines.length) return []

    const duration = clipEnd - clipStart
    const timestampRe = /^(\d+):?(\d{2})?(?:\.(\d+))?\s*[-–]\s*(\d+):?(\d{2})?(?:\.(\d+))?\s+(.+)$/

    const withTimestamps = []
    const textOnly = []

    lines.forEach(line => {
      const m = line.match(timestampRe)
      if (m) {
        // Parse "MM:SS - MM:SS text" or "SS - SS text"
        const parseTime = (min, sec, ms) =>
          (parseInt(min || 0) * 60) + parseFloat(`${sec || 0}.${ms || 0}`)
        const start = clipStart + parseTime(m[1], m[2], m[3])
        const end = clipStart + parseTime(m[4], m[5], m[6])
        withTimestamps.push({ start, end, text: m[7].toUpperCase().trim() })
      } else {
        textOnly.push(line.toUpperCase().trim())
      }
    })

    if (withTimestamps.length) return withTimestamps

    // Auto-space evenly across clip
    const segDur = duration / textOnly.length
    return textOnly.map((text, i) => ({
      start: clipStart + i * segDur,
      end: clipStart + (i + 1) * segDur,
      text
    }))
  }

  // Generate Mock Transcript (fallback / non-AI mode)
  const generateMockTranscript = (start, end, desc) => {
    const cleanDesc = desc.replace(/[^\w\s\-\.\,\?\!]/g, "").trim()
    const words = cleanDesc.split(" ")
    const duration = end - start
    const wordDuration = duration / words.length

    const transcript = words.map((word, idx) => ({
      start: start + idx * wordDuration,
      end: start + (idx + 1) * wordDuration,
      text: word.toUpperCase()
    }))

    setActiveTranscript(transcript)
    setCaptionSource("mock")
  }

  // Generate AI Captions via local Ollama
  const handleGenerateAICaptions = async (clip) => {
    const targetClip = clip || activeClip
    if (!targetClip) {
      alert("Please select a clip first.")
      return
    }

    setIsGeneratingCaptions(true)
    setCaptionSource(null)

    if (aiMode) {
      let attempts = 0
      let ollamaReady = false
      while (attempts < 5) {
        try {
          const checkRes = await fetch(`${API_URL}/api/ollama-status`)
          if (checkRes.ok) {
            const status = await checkRes.json()
            if (status.online) {
              ollamaReady = true
              break
            }
          }
        } catch (e) {
          console.error("Checking Ollama status failed", e)
        }
        attempts++
        if (attempts < 5) {
          await new Promise(resolve => setTimeout(resolve, 1500))
        }
      }

      if (!ollamaReady) {
        alert("Local Ollama LLM is offline or not ready. Please ensure Ollama is serving and try again.")
        setIsGeneratingCaptions(false)
        return
      }
    }

    try {
      const res = await fetch(`${API_URL}/api/generate-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clip_description: targetClip.description || "Highlight moment",
          start_time: targetClip.start,
          end_time: targetClip.end,
          ollama_model: ollamaModel,
          ollama_url: ollamaUrl,
          use_mock: !aiMode
        })
      })
      const data = await res.json()
      if (data.captions && data.captions.length > 0) {
        setActiveTranscript(data.captions)
        setOriginalAiTranscript(data.captions)
        setCaptionSource(data.source || "local_ai")
      }
    } catch (err) {
      console.error("AI caption generation failed:", err)
      // Silently fall back to mock
      generateMockTranscript(targetClip.start, targetClip.end, targetClip.description)
    } finally {
      setIsGeneratingCaptions(false)
    }
  }

  // Handle PWA install button click
  const handleInstallPWA = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === "accepted") {
      setPwaInstalled(true)
    }
    setDeferredPrompt(null)
  }

  // --- Resize drag events ---

  const handleLeftResize = (e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = leftWidth
    const onMouseMove = (moveEvent) => {
      const delta = moveEvent.clientX - startX
      setLeftWidth(Math.max(260, Math.min(450, startWidth + delta)))
    }
    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove)
      document.removeEventListener("mouseup", onMouseUp)
    }
    document.addEventListener("mousemove", onMouseMove)
    document.addEventListener("mouseup", onMouseUp)
  }

  const handleRightResize = (e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = rightWidth
    const onMouseMove = (moveEvent) => {
      const delta = startX - moveEvent.clientX
      setRightWidth(Math.max(280, Math.min(480, startWidth + delta)))
    }
    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove)
      document.removeEventListener("mouseup", onMouseUp)
    }
    document.addEventListener("mousemove", onMouseMove)
    document.addEventListener("mouseup", onMouseUp)
  }

  // Helper formatting time
  const formatTime = (sec) => {
    const m = Math.floor(sec / 60)
    const s = Math.floor(sec % 60)
    return `${m}:${s < 10 ? "0" : ""}${s}`
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#09090b] text-[#f4f4f5] font-sans selection:bg-zinc-800">
      {/* Premium Header */}
      <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between px-3 lg:px-6 py-2 lg:py-3 border-b border-zinc-800 bg-[#09090b]/80 backdrop-blur-md gap-3 lg:gap-4">
        {/* Logo */}
        <div
          onClick={() => {
            setCurrentView("home")
            loadProjectsList()
          }}
          className="flex items-center gap-2.5 cursor-pointer group shrink-0"
        >
          <div className="flex items-center justify-center w-8 h-8 lg:w-9 lg:h-9 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-zinc-700 transition-all shadow-md">
            <span className="text-base lg:text-lg animate-pulse">⚡</span>
          </div>
          <div className="hidden lg:block">
            <h1 className="text-xl font-bold tracking-tight font-heading bg-gradient-to-r from-zinc-100 to-zinc-400 bg-clip-text text-transparent">
              ShortsForge
            </h1>
            <p className="text-[10px] text-zinc-500 font-semibold tracking-wider uppercase">
              Autonomous Stream-To-Shorts
            </p>
          </div>
        </div>

        {/* Project Selector – visible in editor mode */}
        {currentView === "editor" && (
          <div className="flex items-center gap-2 px-2 lg:px-3 py-1 lg:py-1.5 rounded-xl border border-zinc-800 bg-zinc-900/50 min-w-0 flex-1 max-w-sm">
            <Folder className=" w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <Select
              value={activeProject?.name || "create-new-project"}
              onValueChange={(val) => {
                if (val && val !== "create-new-project") {
                  loadProjectDetails(val)
                } else {
                  clearProjectWorkspace()
                }
              }}
            >
              <SelectTrigger className="h-6 lg:h-7 border-0 bg-transparent p-0 text-xs font-semibold text-zinc-300 focus:ring-0 shadow-none min-w-[80px] lg:min-w-[120px] px-3">
                <SelectValue placeholder="-- New Project --" />
              </SelectTrigger>
              <SelectContent className="border-zinc-800 bg-zinc-950">
                <SelectItem value="create-new-project">-- Create New Project --</SelectItem>
                {Object.keys(projects).map((pname) => (
                  <SelectItem key={pname} value={pname}>{pname}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Inline editable project name */}
            <div className="h-4 w-px bg-zinc-700 mx-1 shrink-0" />
            {editingProjectName ? (
              <input
                autoFocus
                value={projectNameDraft}
                onChange={e => setProjectNameDraft(e.target.value)}
                onBlur={async () => {
                  setEditingProjectName(false)
                  const trimmed = projectNameDraft.trim()
                  if (trimmed && trimmed !== projectName) {
                    setProjectName(trimmed)
                    // Quietly save with new name
                    const config = {
                      youtube_url: youtubeUrl.trim(),
                      ai_mode: aiMode,
                      layout_mode: currentLayout,
                      font_family: fontFamily,
                      font_size: parseInt(fontSize) || 32,
                      font_color: fontColor,
                      bg_music: bgMusic,
                      bg_music_volume: musicVol,
                      auto_upload: autoUpload,
                      privacy_status: "unlisted",
                      clips: detectedClips,
                      active_clip: activeClip,
                      transcript: activeTranscript,
                      rendered_video_url: activeProject?.rendered_video_url || null,
                      renders: activeProject?.renders || []
                    }
                    try {
                      await fetch(`${API_URL}/api/projects`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ name: trimmed, config })
                      })
                      setActiveProject(prev => ({ ...(prev || {}), name: trimmed, ...config }))
                      loadProjectsList()
                    } catch (err) {
                      console.error("Name save failed:", err)
                    }
                  }
                }}
                onKeyDown={e => { if (e.key === "Enter") e.target.blur() }}
                className="bg-transparent text-xs font-bold text-zinc-100 outline-none border-b border-zinc-500 focus:border-zinc-300 min-w-[80px] max-w-[180px] px-0.5"
                placeholder="Project name..."
              />
            ) : (
              <button
                onClick={() => {
                  setProjectNameDraft(projectName)
                  setEditingProjectName(true)
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-zinc-300 hover:text-zinc-100 group/pn transition-colors min-w-0 truncate"
                title="Click to rename"
              >
                <span className="truncate">{projectName || "Untitled Project"}</span>
                <Pencil className="w-2.5 h-2.5 text-zinc-600 group-hover/pn:text-zinc-400 shrink-0 transition-colors" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 lg:gap-3 shrink-0">
          {/* Navigation Toggle */}
          <div className="flex items-center gap-1 bg-zinc-900/60 p-1 rounded-lg border border-zinc-800 shrink-0">
            <button
              onClick={() => {
                setCurrentView("home")
                loadProjectsList()
              }}
              title="Home Dashboard"
              className={`flex items-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-md transition-all text-[11px] font-bold ${currentView === "home"
                ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow"
                : "text-zinc-500 hover:text-zinc-300 border border-transparent"
                }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Home</span>
            </button>
            <button
              onClick={() => setCurrentView("editor")}
              title="Editor Workspace"
              className={`flex items-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-md transition-all text-[11px] font-bold ${currentView === "editor"
                ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow"
                : "text-zinc-500 hover:text-zinc-300 border border-transparent"
                }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Editor</span>
            </button>
          </div>

          {/* PWA Install Button */}
          {deferredPrompt && !pwaInstalled && (
            <Button
              variant="ghost"
              onClick={handleInstallPWA}
              className="gap-2 text-xs font-semibold text-violet-400 hover:text-violet-300 hover:bg-violet-950/30 border border-violet-900/50 hover:border-violet-800 transition-all relative"
            >
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-violet-500 animate-ping" />
              <Download className="w-3.5 h-3.5" />
              Install App
            </Button>
          )}
          {pwaInstalled && (
            <span className="text-[11px] text-violet-400 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Installed
            </span>
          )}

          <div className="flex items-center gap-2 pl-3 border-l border-zinc-800 text-[11px]">
            {serverOnline === null ? (
              <>
                <Loader2 className="w-3 h-3 text-zinc-500 animate-spin" />
                <span className="text-zinc-500 font-medium">Checking...</span>
              </>
            ) : serverOnline ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-zinc-400 font-medium">Engine Active</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-red-400" />
                <span className="text-red-400 font-semibold">Server Offline</span>
                <Button
                  size="sm"
                  disabled={isStartingServer}
                  onClick={async () => {
                    setIsStartingServer(true)
                    try {
                      await fetch(`${API_URL}/api/start-server`, { method: "POST" })
                      setTimeout(async () => {
                        try {
                          const r = await fetch(`${API_URL}/api/health`)
                          setServerOnline(r.ok)
                        } catch { setServerOnline(false) }
                        setIsStartingServer(false)
                      }, 3000)
                    } catch {
                      alert(
                        "Cannot reach the server to send the start command.\n\n" +
                        "To start the server manually:\n" +
                        "  1. Open a terminal in the project folder\n" +
                        "  2. Run: python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload\n\n" +
                        "Or double-click start_server.bat in the project folder."
                      )
                      setIsStartingServer(false)
                    }
                  }}
                  className="h-6 px-2.5 ml-1 text-[10px] font-bold gap-1.5 bg-emerald-900/40 border border-emerald-800 text-emerald-300 hover:bg-emerald-900/70 hover:text-emerald-200 transition-all"
                >
                  {isStartingServer ? (
                    <><RefreshCw className="w-3 h-3 animate-spin" />Starting...</>
                  ) : (
                    <><Terminal className="w-3 h-3" /> Start Server</>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col">
        {currentView === "home" ? (
          /* HOME PAGE VIEW */
          <div className="flex-1 max-w-6xl mx-auto w-full px-6 py-10 flex flex-col gap-8">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-8 rounded-2xl bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-sm">
              <div className="flex flex-col gap-1.5">
                <h2 className="text-3xl font-extrabold tracking-tight font-heading text-zinc-100">
                  ⚡ Project Dashboard
                </h2>
                <p className="text-zinc-400 text-sm max-w-lg">
                  Analyze streams, crop vertical clips, configure caption styles, and render horizontal video spikes into viral vertical shorts.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Button
                  onClick={() => {
                    setCurrentView("editor")
                    clearProjectWorkspace()
                  }}
                  className="gap-2 shadow-lg bg-zinc-100 text-zinc-900 hover:bg-zinc-200"
                >
                  <Plus className="w-4 h-4" />
                  Create New Project
                </Button>
                <Button variant="outline" onClick={openRendersFolder} className="gap-2">
                  <FolderOpen className="w-4 h-4" />
                  Open Renders Folder
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h3 className="text-lg font-bold tracking-tight text-zinc-200">
                  📁 Your Project Workspaces
                </h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-zinc-900 border border-zinc-800 text-zinc-400 rounded-full">
                  {Object.keys(projects).length} Projects
                </span>
              </div>

              {Object.keys(projects).length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 border border-dashed border-zinc-800 rounded-xl bg-zinc-900/10">
                  <Folder className="w-12 h-12 text-zinc-600 mb-3" />
                  <p className="text-zinc-400 text-sm mb-4">No projects found in local workspace.</p>
                  <Button
                    onClick={() => {
                      setCurrentView("editor")
                      clearProjectWorkspace()
                    }}
                    variant="outline"
                    className="gap-2"
                  >
                    Create Your First Project
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {Object.keys(projects).map((name) => {
                    const cfg = projects[name]
                    const hasRender = cfg.rendered_video_url
                    const clipsCount = cfg.clips ? cfg.clips.length : 0
                    const layoutModeLabel = cfg.layout_mode
                      ? cfg.layout_mode.replace("_", " ")
                      : "portrait crop"

                    return (
                      <Card
                        key={name}
                        onClick={() => {
                          loadProjectDetails(name)
                          setCurrentView("editor")
                        }}
                        className="group relative cursor-pointer border-zinc-800 bg-zinc-900/30 hover:bg-zinc-900/60 hover:border-zinc-700 transition-all"
                      >
                        <CardHeader className="p-5 pb-3 flex flex-row items-start justify-between gap-2">
                          <div className="flex flex-col gap-1 min-w-0">
                            <span className="font-bold text-zinc-200 text-base truncate group-hover:text-zinc-100">
                              {name}
                            </span>
                            <span className="text-xs text-zinc-500 font-medium">Workspace Project</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border shrink-0 ${hasRender
                              ? "bg-emerald-950/40 border-emerald-900 text-emerald-400"
                              : "bg-zinc-950/40 border-zinc-800 text-zinc-500"
                              }`}
                          >
                            {hasRender ? "Rendered" : "No Render"}
                          </span>
                        </CardHeader>
                        <CardContent className="p-5 pt-0 flex flex-col gap-4">
                          <p className="text-[11px] font-mono text-zinc-500 truncate" title={cfg.youtube_url}>
                            {cfg.youtube_url || "No source URL defined"}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <span className="text-[10px] font-semibold tracking-wide bg-zinc-900 border border-zinc-800 text-zinc-400 px-2 py-0.5 rounded-md uppercase">
                              📱 {layoutModeLabel}
                            </span>
                            <span className="text-[10px] font-semibold tracking-wide bg-zinc-900 border border-zinc-800 text-zinc-400 px-2 py-0.5 rounded-md uppercase">
                              🎬 {clipsCount} Clips
                            </span>
                            {cfg.bg_music && (
                              <span className="text-[10px] font-semibold tracking-wide bg-zinc-900 border border-zinc-800 text-zinc-400 px-2 py-0.5 rounded-md uppercase">
                                🎵 {cfg.bg_music}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between border-t border-zinc-850 pt-3 mt-1">
                            <span className="text-[10px] text-zinc-500">Ready to edit</span>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation()
                                deleteProject(name)
                              }}
                              className="h-7 w-7 text-zinc-500 hover:text-red-400 hover:bg-red-950/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* EDITOR WORKSPACE VIEW */
          <div
            ref={workspaceRef}
            className={`flex-1 overflow-x-hidden ${isLargeScreen ? 'grid gap-0 overflow-y-hidden' : 'flex flex-col gap-4 overflow-y-auto no-scrollbar'}`}
            style={isLargeScreen ? { gridTemplateColumns: `${leftWidth}px 4px 1fr 4px ${rightWidth}px` } : {}}
          >
            {/* LEFT COLUMN: Configuration Panels */}
            <section className={`flex flex-col gap-4 p-4 lg:border-r border-zinc-900 ${isLargeScreen ? 'overflow-y-auto no-scrollbar' : ''}`}>

              {/* Global Settings Panel */}
              <Card className="border-zinc-800/80 bg-zinc-950/30 overflow-hidden">
                <div
                  onClick={() => setSettingsCollapse(!settingsCollapse)}
                  className="flex items-center justify-between p-3.5 border-b border-zinc-900 cursor-pointer select-none hover:bg-zinc-900/30"
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-zinc-200">
                    <Settings2 className="w-4 h-4 text-zinc-400" />
                    AI & Uploader Settings
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform ${settingsCollapse ? "rotate-180" : ""
                      }`}
                  />
                </div>
                {!settingsCollapse && (
                  <CardContent className="p-4 flex flex-col gap-4">
                    {/* AI Mode Selector Toggle */}
                    <div className="flex items-center justify-between bg-zinc-900/30 p-2.5 rounded-lg border border-zinc-900">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-zinc-250">Local LLM (Ollama)</span>
                        <span className="text-[10px] text-zinc-550 font-medium">
                          {aiMode ? "Using local AI models" : "Using simulated Mock AI"}
                        </span>
                      </div>
                      <Switch checked={aiMode} onCheckedChange={(val) => setAiMode(val)} />
                    </div>

                    {/* Ollama Local AI Status */}
                    <div className={`flex flex-col gap-2 transition-all ${!aiMode ? "opacity-45 pointer-events-none" : ""}`}>
                      <div className="flex items-center justify-between bg-zinc-900/30 p-2.5 rounded-lg border border-zinc-900">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-bold text-zinc-200">Local AI (Ollama)</span>
                          <span className="text-[10px] font-semibold uppercase"
                            style={{
                              color:
                                ollamaStatus.online === null ? '#71717a' :
                                  ollamaStatus.online && ollamaStatus.model_ready ? '#34d399' :
                                    ollamaStatus.online && !ollamaStatus.model_ready ? '#f59e0b' :
                                      '#f87171'
                            }}>
                            {ollamaStatus.online === null
                              ? '⟳ Checking...'
                              : ollamaStatus.online && ollamaStatus.model_ready
                                ? `● Ready · ${ollamaStatus.current_model}`
                                : ollamaStatus.online && !ollamaStatus.model_ready
                                  ? `⚠ Run: ollama pull ${ollamaStatus.current_model}`
                                  : '● Offline — run: ollama serve'}
                          </span>
                        </div>
                        <button
                          onClick={fetchOllamaStatus}
                          title="Refresh Ollama status"
                          className="text-zinc-500 hover:text-zinc-300 transition-colors text-xs px-1.5 py-1 rounded hover:bg-zinc-800"
                        >⟳</button>
                      </div>

                      {ollamaStatus.online && ollamaStatus.models.length > 0 && (
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs text-zinc-400 font-semibold">Active Model</Label>
                          <Select
                            value={ollamaModel}
                            onValueChange={(val) => {
                              setOllamaModel(val)
                              fetch(`${API_URL}/api/ollama-config`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ model: val })
                              })
                            }}
                          >
                            <SelectTrigger className="h-8 text-xs border-zinc-800 bg-zinc-900/50">
                              <SelectValue placeholder="Select model" />
                            </SelectTrigger>
                            <SelectContent>
                              {ollamaStatus.models.map(m => (
                                <SelectItem key={m} value={m} className="text-xs">{m}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div className="flex flex-col gap-1">
                        <Label htmlFor="ollama-url-inp" className="text-xs text-zinc-400 font-semibold">Ollama Server URL</Label>
                        <Input
                          id="ollama-url-inp"
                          type="text"
                          value={ollamaUrl}
                          onChange={(e) => setOllamaUrl(e.target.value)}
                          onBlur={() => {
                            fetch(`${API_URL}/api/ollama-config`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ base_url: ollamaUrl })
                            }).then(() => fetchOllamaStatus())
                          }}
                          className="h-8 border-zinc-800 bg-zinc-900/50 text-xs"
                          placeholder="http://localhost:11434"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-zinc-900">
                      <Label className="text-xs text-zinc-400 font-semibold mb-0.5">
                        YouTube Integration
                      </Label>
                      <div className="flex flex-col gap-2 p-2 rounded-lg bg-zinc-900/30 border border-zinc-900">
                        <Input
                          ref={secretsFileRef}
                          type="file"
                          accept=".json"
                          className="h-8 py-1 px-2 border-zinc-800 bg-zinc-900/60 file:bg-zinc-800 file:text-[#f4f4f5] file:border-none file:text-[10px] file:py-0 file:px-2 text-xs"
                        />
                        <Button
                          size="sm"
                          onClick={handleUploadSecrets}
                          className="h-7 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-150 gap-1.5"
                        >
                          <FileJson className="w-3.5 h-3.5" />
                          Upload secrets.json
                        </Button>
                      </div>
                      <span className="text-[10px] text-zinc-500 font-medium">
                        Enable YouTube Auto-Uploads using a client_secrets.json credentials token.
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1.5 border-t border-zinc-900">
                      <Label className="text-xs text-zinc-400 font-semibold mb-0.5">
                        Background Tracks
                      </Label>
                      <div className="flex flex-col gap-2 p-2 rounded-lg bg-zinc-900/30 border border-zinc-900">
                        <Input
                          ref={musicFileRef}
                          type="file"
                          accept=".mp3,.wav,.m4a"
                          className="h-8 py-1 px-2 border-zinc-800 bg-zinc-900/60 file:bg-zinc-800 file:text-[#f4f4f5] file:border-none file:text-[10px] file:py-0 file:px-2 text-xs"
                        />
                        <Button
                          size="sm"
                          onClick={handleUploadMusic}
                          className="h-7 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-150 gap-1.5"
                        >
                          <Music className="w-3.5 h-3.5" />
                          Add Audio Track
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                )}
              </Card>
            </section>

            {/* Resize handle left */}
            {isLargeScreen && (
              <div
                onMouseDown={handleLeftResize}
                className="w-1 cursor-col-resize hover:bg-zinc-800 bg-[#09090b] transition-colors self-stretch"
              />
            )}

            {/* CENTER COLUMN: Live Canvas Editor & Timeline */}
            <section className={`flex flex-col gap-4 p-4 bg-[#09090b]/50 ${isLargeScreen ? 'overflow-y-auto no-scrollbar' : ''}`}>
              {/* Source Input */}
              <Card className="border-zinc-800/80 bg-zinc-950/30 p-4">
                <div className="flex flex-col gap-3">
                  {/* Source Mode Toggle */}
                  <div className="flex items-center gap-1 bg-zinc-900/60 p-1 rounded-lg border border-zinc-800 self-start">
                    <button
                      onClick={() => { setSourceMode("youtube"); setUploadedVideoPath(null) }}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${sourceMode === "youtube"
                        ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow"
                        : "text-zinc-500 hover:text-zinc-300 border border-transparent"
                        }`}
                    >
                      <Tv className="w-3.5 h-3.5" />
                      YouTube URL
                    </button>
                    <button
                      onClick={() => setSourceMode("local")}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${sourceMode === "local"
                        ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow"
                        : "text-zinc-500 hover:text-zinc-300 border border-transparent"
                        }`}
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      Local File
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5 p-3 rounded-lg bg-zinc-900/40 border border-zinc-800/80 mb-2">
                    <Label htmlFor="custom-rules" className="text-xs text-zinc-300 font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Custom Highlight Rules (Optional)
                    </Label>
                    <textarea
                      id="custom-rules"
                      value={customRules}
                      onChange={(e) => setCustomRules(e.target.value)}
                      placeholder="e.g. Focus on high-action gaming kills, streamer laughing/reacting, or funny visual edits. Keep clips around 30 seconds."
                      className="w-full min-h-[60px] p-2 text-xs rounded border border-zinc-800 bg-zinc-950 text-[#f4f4f5] focus:outline-none focus:border-zinc-700 resize-y"
                    />
                  </div>

                  {sourceMode === "youtube" ? (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="source-url" className="text-xs text-zinc-400 font-semibold">
                        YouTube Stream / Video URL
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          id="source-url"
                          value={youtubeUrl}
                          onChange={(e) => setYoutubeUrl(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=..."
                          className="h-9 border-zinc-800 bg-zinc-900/50 text-sm flex-1"
                        />
                        <Button
                          onClick={handleDetectHighlights}
                          disabled={isDetecting}
                          className="h-9 px-4 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 gap-1.5 shadow font-bold text-xs"
                        >
                          {isDetecting ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Spiking...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              Detect Highlights
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="local-video-inp" className="text-xs text-zinc-400 font-semibold">
                        Local Video File
                      </Label>
                      <div className="flex flex-col gap-2 p-3 rounded-lg bg-zinc-900/30 border border-zinc-900">
                        <Input
                          ref={localVideoRef}
                          id="local-video-inp"
                          type="file"
                          accept="video/*,.mp4,.mov,.mkv,.avi,.webm"
                          className="h-8 py-1 px-2 border-zinc-800 bg-zinc-900/60 file:bg-zinc-800 file:text-[#f4f4f5] file:border-none file:text-[10px] file:py-0 file:px-2 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            onClick={handleUploadLocalVideo}
                            disabled={isUploadingVideo}
                            className="h-8 flex-1 text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-900 gap-1.5 font-bold"
                          >
                            {isUploadingVideo ? (
                              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading...</>
                            ) : (
                              <><UploadCloud className="w-3.5 h-3.5" /> Upload Video</>
                            )}
                          </Button>
                          <Button
                            onClick={handleDetectHighlights}
                            disabled={isDetecting || !uploadedVideoPath || (aiMode && !(ollamaStatus.online && ollamaStatus.model_ready))}
                            className="h-8 flex-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 gap-1.5 shadow font-bold text-xs"
                          >
                            {isDetecting ? (
                              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyzing...</>
                            ) : (
                              <><Sparkles className="w-3.5 h-3.5" /> AI Analyze Highlights</>
                            )}
                          </Button>
                        </div>
                        {uploadedVideoPath && (
                          <>
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400 mt-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="truncate" title={uploadedVideoPath}>
                                Ready: {uploadedVideoPath.split(/[\/\\]/).pop()}
                              </span>
                            </div>
                            {ollamaStatus.online && ollamaStatus.model_ready && (
                              <p className="text-[10px] text-emerald-400 font-medium">
                                ✨ Local AI will analyze video keyframes visually to find the best clips.
                              </p>
                            )}
                            {ollamaStatus.online && !ollamaStatus.model_ready && (
                              <p className="text-[10px] text-amber-400 font-medium">
                                ⚠ Model not downloaded yet. Run: <code className="font-mono">ollama pull {ollamaStatus.current_model}</code>
                              </p>
                            )}
                            {ollamaStatus.online === false && (
                              <p className="text-[10px] text-amber-400 font-medium">
                                ⚠ Ollama offline — will use simulated highlights instead.
                              </p>
                            )}
                          </>
                        )}
                        {!uploadedVideoPath && (
                          <p className="text-[10px] text-zinc-500">
                            Upload a video above, then analyze to detect highlight clips.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </Card>

              {/* Real-time Layout and Crop canvas */}
              <Card className="border-zinc-800/80 bg-zinc-950/30 overflow-hidden flex flex-col">
                <div className="flex items-center justify-between p-4 border-b border-zinc-900 bg-zinc-950/20">
                  <h3 className="font-bold text-sm text-zinc-200 flex items-center gap-1.5">
                    <Tv className="w-4 h-4 text-zinc-400" />
                    Layout & Crop Studio
                  </h3>
                  <div className="flex bg-zinc-900 p-0.5 rounded-lg border border-zinc-850">
                    {[
                      { key: "portrait_crop", label: "📱 Portrait" },
                      { key: "split_screen", label: "🔲 Split Screen" },
                      { key: "background_blur", label: "💧 Blurred BG" }
                    ].map((mode) => (
                      <button
                        key={mode.key}
                        onClick={() => setCurrentLayout(mode.key)}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition-all ${currentLayout === mode.key
                          ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow"
                          : "text-zinc-500 hover:text-zinc-350 border border-transparent"
                          }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-6 flex flex-col items-center gap-5 bg-zinc-950/10">
                  {/* Side-by-side Template Preview & Rendered Preview (when complete) */}
                  <div className="w-full flex items-start justify-center gap-8 flex-wrap">
                    {/* Template Canvas Preview */}
                    <div className="flex flex-col items-center gap-2">
                      <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider text-zinc-400">Template Preview</span>
                      <div className="w-[180px] aspect-[9/16] relative">
                        <CanvasPreview
                          currentLayout={currentLayout}
                          fontFamily={fontFamily}
                          fontColor={fontColor}
                          fontSize={fontSize}
                          activeTranscript={activeTranscript}
                          clipStart={activeClip ? activeClip.start : 0}
                          clipEnd={activeClip ? activeClip.end : 30}
                        />
                      </div>
                    </div>

                    {/* Rendered video preview box - shown only AFTER render is totally complete */}
                    {(pipelineStatus.status === "render_completed" || pipelineStatus.status === "published") && pipelineStatus.video_url && (
                      <div className="flex flex-col items-center gap-2 animate-in fade-in zoom-in-95 duration-200">
                        <span className="text-[10px] font-bold text-[#34d399] uppercase tracking-wider">Rendered Output</span>
                        <div className="w-[180px] aspect-[9/16] rounded-lg border border-zinc-800 overflow-hidden bg-black flex items-center justify-center relative">
                          <video
                            key={pipelineStatus.video_url}
                            controls
                            className="w-full h-full object-contain"
                          >
                            <source
                              src={
                                pipelineStatus.video_url.startsWith("http")
                                  ? pipelineStatus.video_url
                                  : `${API_URL}${pipelineStatus.video_url}`
                              }
                              type="video/mp4"
                            />
                          </video>
                        </div>
                        <div className="flex gap-2 mt-1">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-7 px-2 text-[10px] gap-1 bg-zinc-900 border-zinc-700 hover:bg-emerald-950/40 hover:text-emerald-400"
                            onClick={() => handleFeedback('thumbs_up')}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" /> Good AI
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-7 px-2 text-[10px] gap-1 bg-zinc-900 border-zinc-700 hover:bg-red-950/40 hover:text-red-400"
                            onClick={() => handleFeedback('thumbs_down')}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" /> Bad AI
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Render Gallery Section */}
                  {activeProject && activeProject.renders && activeProject.renders.length > 0 && (
                    <div className="w-full max-w-[424px] mt-2 border-t border-zinc-900 pt-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5 text-zinc-500" />
                          Render Gallery ({activeProject.renders.length})
                        </h4>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={openRendersFolder}
                          className="h-7 px-2 text-[10px] font-bold text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 gap-1.5"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Open Folder
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1 no-scrollbar">
                        {activeProject.renders.map((render, idx) => {
                          const duration = render.end_time - render.start_time
                          const formattedTime = new Date(render.timestamp).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                          const isSelected = pipelineStatus.video_url === render.video_url

                          return (
                            <div
                              key={idx}
                              className={`flex flex-col gap-2 p-2.5 rounded-lg border bg-zinc-900/30 transition-all ${isSelected
                                ? "border-emerald-700/60 bg-emerald-950/10 shadow"
                                : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/50"
                                }`}
                            >
                              {/* Mini Video Player */}
                              <div className="aspect-[9/16] max-h-[140px] rounded bg-black overflow-hidden relative group/vid flex items-center justify-center">
                                <video
                                  src={
                                    render.video_url.startsWith("http")
                                      ? render.video_url
                                      : `${API_URL}${render.video_url}`
                                  }
                                  className="w-full h-full object-contain"
                                  preload="metadata"
                                />

                                {/* Play overlay button */}
                                <button
                                  onClick={() => {
                                    setPipelineStatus(prev => ({
                                      ...prev,
                                      status: "render_completed",
                                      progress: 100,
                                      video_url: render.video_url
                                    }))
                                  }}
                                  className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover/vid:opacity-100 transition-opacity"
                                  title="Load into preview"
                                >
                                  <Play className="w-6 h-6 text-white drop-shadow" />
                                </button>
                              </div>

                              {/* Render Meta details */}
                              <div className="flex flex-col gap-0.5 text-[10px]">
                                <span className="font-bold text-zinc-300 truncate" title={formattedTime}>
                                  {formattedTime}
                                </span>
                                <span className="text-zinc-550 font-semibold">
                                  ⏱️ {render.start_time.toFixed(1)}s - {render.end_time.toFixed(1)}s ({duration.toFixed(1)}s)
                                </span>
                                <span className="text-zinc-550 font-semibold capitalize">
                                  📱 {render.layout_mode.replace('_', ' ')}
                                </span>
                              </div>

                              {/* Action buttons */}
                              <div className="flex gap-1.5 mt-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setPipelineStatus(prev => ({
                                      ...prev,
                                      status: "render_completed",
                                      progress: 100,
                                      video_url: render.video_url
                                    }))
                                  }}
                                  className="h-6 flex-1 text-[9px] font-bold py-0 bg-zinc-950 hover:bg-zinc-900 border-zinc-800"
                                >
                                  Preview
                                </Button>
                                <a
                                  href={
                                    render.video_url.startsWith("http")
                                      ? render.video_url
                                      : `${API_URL}${render.video_url}`
                                  }
                                  download={`Render_${idx + 1}.mp4`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="h-6 px-2 flex items-center justify-center rounded border border-zinc-800 bg-zinc-950 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                                  title="Download file"
                                >
                                  <Download className="w-3 h-3" />
                                </a>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => deleteRenderFromGallery(render.video_url)}
                                  className="h-6 px-2 flex items-center justify-center bg-zinc-950 hover:bg-red-950/20 hover:text-red-400 border-zinc-800 hover:border-red-900/40 text-zinc-400"
                                  title="Delete render"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Timeline controller */}
                  <div className="w-full flex flex-col gap-3 p-3 bg-zinc-900/20 border border-zinc-850 rounded-xl max-w-lg">
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-400 px-1">
                      <span>Start: {formatTime(activeClip ? activeClip.start : 0)}</span>
                      <span className="text-zinc-250">
                        Duration: {activeClip ? (activeClip.end - activeClip.start).toFixed(1) : "30.0"}s (Max 58s)
                      </span>
                      <span>End: {formatTime(activeClip ? activeClip.end : 30)}</span>
                    </div>

                    <div className="px-2">
                      <Slider
                        value={[activeClip ? activeClip.start : 0, activeClip ? activeClip.end : 30]}
                        min={0}
                        max={sourceMode === "local" ? videoDuration : 600}
                        step={0.5}
                        minStepsBetweenThumbs={2}
                        onValueChange={(val) => {
                          let [s, e] = val
                          const oldS = activeClip?.start || 0
                          const oldE = activeClip?.end || 30
                          
                          if (e - s > 58.01) {
                            if (s !== oldS && e === oldE) {
                               e = s + 58
                            } else if (e !== oldE && s === oldS) {
                               s = e - 58
                            } else {
                               e = s + 58
                            }
                          }
                          
                          const updated = {
                            ...activeClip,
                            start: s,
                            end: e,
                            score: activeClip?.score || 85,
                            description: activeClip?.description || "Highlight Spike Segment"
                          }
                          setActiveClip(updated)
                        }}
                        onValueCommit={(val) => {
                          let [s, e] = val
                          if (e - s > 58.01) e = s + 58
                          generateMockTranscript(s, e, activeClip?.description || "Highlight Spike Segment")
                        }}
                        className="py-1 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Collapsible Captions Settings Box */}
                  <div className="w-full max-w-lg mt-1">
                    <Card className="border-zinc-800/80 bg-zinc-950/30 overflow-hidden">
                      <div
                        onClick={() => setCaptionsCollapse(!captionsCollapse)}
                        className="flex items-center justify-between p-3.5 border-b border-zinc-900 cursor-pointer select-none hover:bg-zinc-900/30"
                      >
                        <div className="flex items-center gap-2 font-bold text-xs text-zinc-200">
                          <Settings2 className="w-3.5 h-3.5 text-zinc-400" />
                          Caption & Style Settings
                        </div>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${captionsCollapse ? "rotate-180" : ""
                            }`}
                        />
                      </div>
                      {!captionsCollapse && (
                        <CardContent className="p-4 flex flex-col gap-4">
                          {/* Caption Header: toggle + mode tabs */}
                          <div className="w-full flex items-center justify-between">
                            <div className="flex items-center gap-1 bg-zinc-900/60 p-0.5 rounded-lg border border-zinc-800">
                              <button
                                onClick={() => setCaptionMode("auto")}
                                disabled={!captionsEnabled}
                                className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition-all ${captionMode === "auto" ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow" : "text-zinc-500 hover:text-zinc-350 border border-transparent"} ${!captionsEnabled ? "opacity-50 cursor-not-allowed" : ""}`}
                              >
                                ✨ Auto
                              </button>
                              <button
                                onClick={() => setCaptionMode("manual")}
                                disabled={!captionsEnabled}
                                className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition-all ${captionMode === "manual" ? "bg-zinc-800 text-zinc-100 border border-zinc-700/60 shadow" : "text-zinc-500 hover:text-zinc-350 border border-transparent"} ${!captionsEnabled ? "opacity-50 cursor-not-allowed" : ""}`}
                              >
                                ✏️ Manual
                              </button>
                            </div>
                            <button
                              onClick={() => setCaptionsEnabled(v => !v)}
                              className={`flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1.5 rounded-lg border transition-all ${captionsEnabled ? "bg-emerald-950/40 border-emerald-800 text-emerald-300 hover:bg-emerald-950/70" : "bg-zinc-900 border-zinc-700 text-zinc-500 hover:text-zinc-300"}`}
                            >
                              {captionsEnabled ? (
                                <><CheckCircle2 className="w-3 h-3" /> Captions ON</>
                              ) : (
                                <><AlertCircle className="w-3 h-3" /> Captions OFF</>
                              )}
                            </button>
                          </div>

                          {/* Manual Caption Input */}
                          {captionMode === "manual" && captionsEnabled && (
                            <div className="w-full flex flex-col gap-2 p-3 rounded-xl bg-zinc-900/30 border border-zinc-800">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Caption Lines</span>
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    const clipStart = activeClip?.start ?? 0
                                    const clipEnd = activeClip?.end ?? 30
                                    const parsed = parseManualCaptions(manualCaptionText, clipStart, clipEnd)
                                    if (parsed.length) {
                                      setActiveTranscript(parsed)
                                      setCaptionSource("manual")
                                    } else {
                                      alert("No caption lines found. Type one caption per line.")
                                    }
                                  }}
                                  className="h-6 px-2.5 text-[10px] font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3" /> Apply
                                </Button>
                              </div>
                              <textarea
                                value={manualCaptionText}
                                onChange={e => setManualCaptionText(e.target.value)}
                                placeholder={"One caption per line:\nHELLO WORLD\nTHIS IS AMAZING\n\nOr with timestamps:\n0:00-0:04 OPENING LINE\n0:04-0:08 NEXT CAPTION"}
                                rows={6}
                                className="w-full bg-zinc-950/60 border border-zinc-800 rounded-lg p-2.5 text-[11px] text-zinc-200 font-mono resize-none outline-none focus:border-zinc-600 placeholder:text-zinc-600 leading-relaxed"
                              />
                              <p className="text-[9px] text-zinc-600 leading-relaxed">
                                Plain text → auto-timed across clip. &nbsp;|&nbsp; <span className="text-zinc-500 font-mono">0:05-0:09 TEXT</span> → exact timestamps.
                              </p>
                              {captionSource === "manual" && activeTranscript.length > 0 && (
                                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" /> {activeTranscript.length} segments applied
                                </div>
                              )}
                            </div>
                          )}

                          {/* Auto Caption Editor */}
                          {captionMode === "auto" && captionsEnabled && activeTranscript.length > 0 && (
                            <div className="w-full flex flex-col gap-2 p-3 rounded-xl bg-zinc-900/30 border border-zinc-800">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">AI Captions ({activeTranscript.length})</span>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      const res = await fetch(`${API_URL}/api/learn-captions`, {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          original: originalAiTranscript,
                                          corrected: activeTranscript
                                        })
                                      })
                                      if (res.ok) {
                                        alert("Feedback saved! The AI will learn from your edits for future videos.")
                                      } else {
                                        alert("Failed to save feedback.")
                                      }
                                    } catch(e) {
                                      console.error("Failed to save caption feedback", e)
                                      alert("Error saving feedback.")
                                    }
                                  }}
                                  className="h-6 px-2.5 text-[10px] font-bold bg-emerald-950 hover:bg-emerald-900 text-emerald-200 border border-emerald-800 gap-1"
                                >
                                  <Brain className="w-3 h-3" /> Save & Teach AI
                                </Button>
                              </div>
                              <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1 no-scrollbar">
                                {activeTranscript.map((segment, idx) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    <span className="text-[9px] text-zinc-500 font-mono w-16 text-right shrink-0">
                                      {formatTime(segment.start)}
                                    </span>
                                    <Input 
                                      value={segment.text}
                                      onChange={(e) => {
                                        const updated = [...activeTranscript]
                                        updated[idx].text = e.target.value
                                        setActiveTranscript(updated)
                                      }}
                                      className="h-7 text-[11px] bg-zinc-950/60 border-zinc-800 font-mono"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Caption Style Controls */}
                          <div className={`grid grid-cols-2 gap-4 w-full text-xs transition-opacity ${!captionsEnabled ? "opacity-40 pointer-events-none" : ""}`}>
                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="font-fam" className="text-zinc-400 font-semibold">
                                Caption Font
                              </Label>
                              <Select value={fontFamily} onValueChange={(val) => setFontFamily(val)}>
                                <SelectTrigger id="font-fam" className="h-8 bg-zinc-900/50 border-zinc-800">
                                  <SelectValue placeholder="Font" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-950 border-zinc-800 text-zinc-300">
                                  <SelectItem value="Arial">Arial Black</SelectItem>
                                  <SelectItem value="Impact">Impact</SelectItem>
                                  <SelectItem value="Courier New">Courier New Bold</SelectItem>
                                  <SelectItem value="Comic Sans MS">Comic Sans</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="font-sz" className="text-zinc-400 font-semibold">
                                Font Size
                              </Label>
                              <Input
                                id="font-sz"
                                type="number"
                                min={12}
                                max={72}
                                value={fontSize}
                                onChange={(e) => setFontSize(parseInt(e.target.value) || 32)}
                                className="h-8 bg-zinc-900/50 border-zinc-800 text-xs"
                              />
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="font-col" className="text-zinc-400 font-semibold">
                                Caption Color
                              </Label>
                              <div className="flex items-center gap-2">
                                <Input
                                  id="font-col"
                                  type="color"
                                  value={fontColor}
                                  onChange={(e) => setFontColor(e.target.value)}
                                  className="h-8 w-12 p-0.5 border border-zinc-800 bg-zinc-900/50 cursor-pointer rounded-md"
                                />
                                <span className="font-mono text-[10px] text-zinc-500 uppercase">{fontColor}</span>
                              </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="cap-pos" className="text-zinc-400 font-semibold">
                                Position
                              </Label>
                              <Select value={captionPosition} onValueChange={(val) => setCaptionPosition(val)}>
                                <SelectTrigger id="cap-pos" className="h-8 bg-zinc-900/50 border-zinc-800">
                                  <SelectValue placeholder="Position" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-950 border-zinc-800 text-zinc-300">
                                  <SelectItem value="top">Top</SelectItem>
                                  <SelectItem value="center">Center</SelectItem>
                                  <SelectItem value="bottom">Bottom</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="cap-align" className="text-zinc-400 font-semibold">
                                Alignment
                              </Label>
                              <Select value={captionAlignment} onValueChange={(val) => setCaptionAlignment(val)}>
                                <SelectTrigger id="cap-align" className="h-8 bg-zinc-900/50 border-zinc-800">
                                  <SelectValue placeholder="Alignment" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-950 border-zinc-800 text-zinc-300">
                                  <SelectItem value="left">Left</SelectItem>
                                  <SelectItem value="center">Center</SelectItem>
                                  <SelectItem value="right">Right</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <Label htmlFor="bg-music-sel" className="text-zinc-400 font-semibold">
                                Background Music
                              </Label>
                              <Select value={bgMusic || "none"} onValueChange={(val) => setBgMusic(val === "none" ? "" : val)}>
                                <SelectTrigger id="bg-music-sel" className="h-8 bg-zinc-900/50 border-zinc-800">
                                  <SelectValue placeholder="-- None --" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-950 border-zinc-800 text-zinc-300">
                                  <SelectItem value="none">-- None --</SelectItem>
                                  {availableMusic.map((music) => (
                                    <SelectItem key={music} value={music}>
                                      {music}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="col-span-2 flex flex-col gap-1.5 pt-1.5 border-t border-zinc-900">
                              <div className="flex justify-between items-center text-[11px] text-zinc-400">
                                <span className="flex items-center gap-1">
                                  <Volume2 className="w-3.5 h-3.5" />
                                  Music Volume
                                </span>
                                <span>{Math.round(musicVol * 100)}%</span>
                              </div>
                              <Slider
                                value={[musicVol]}
                                min={0}
                                max={1}
                                step={0.05}
                                onValueChange={(val) => setMusicVol(val[0])}
                                className="py-1 cursor-pointer"
                              />
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  </div>
                </div>
              </Card>
            </section>

            {/* Resize handle right */}
            {isLargeScreen && (
              <div
                onMouseDown={handleRightResize}
                className="w-1 cursor-col-resize hover:bg-zinc-800 bg-[#09090b] transition-colors self-stretch"
              />
            )}

            {/* RIGHT COLUMN: Spikes & Render Status Panels */}
            <section className={`flex flex-col gap-4 p-4 lg:border-l border-zinc-900 ${isLargeScreen ? 'overflow-y-auto no-scrollbar' : ''}`}>
              {/* Highlights spike panel */}
              <Card className="border-zinc-800/80 bg-zinc-950/30 overflow-hidden">
                <div
                  onClick={() => setClipsCollapse(!clipsCollapse)}
                  className="flex items-center justify-between p-3.5 border-b border-zinc-900 cursor-pointer select-none hover:bg-zinc-900/30"
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-zinc-200">
                    <Sparkles className="w-4 h-4 text-zinc-400" />
                    AI Detected Clips
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform ${clipsCollapse ? "rotate-180" : ""
                      }`}
                  />
                </div>
                {!clipsCollapse && (
                  <CardContent className="p-3 flex flex-col gap-2">
                    {detectedClips.length === 0 ? (
                      <div className="text-center text-xs text-zinc-500 py-6 font-medium">
                        No highlights detected yet. Paste a YouTube link and click analyze.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: "360px" }}>
                        {detectedClips.map((clip, index) => {
                          const isActive = activeClip && activeClip.start === clip.start
                          return (
                            <div
                              key={index}
                              className={`rounded-lg border transition-all flex flex-col gap-0 overflow-hidden ${isActive
                                ? "bg-zinc-900 border-zinc-650 shadow"
                                : "bg-zinc-950/20 border-zinc-900"
                                }`}
                            >
                              {/* Clip header row – click to select */}
                              <div
                                onClick={() => {
                                  setActiveClip(clip)
                                  generateMockTranscript(clip.start, clip.end, clip.description)
                                }}
                                className="p-3 text-left cursor-pointer hover:bg-zinc-900/40 flex flex-col gap-1.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-bold text-zinc-300">
                                    ⏱️ {formatTime(clip.start)} - {formatTime(clip.end)}
                                  </span>
                                  <span className="font-semibold text-emerald-400 bg-emerald-950/30 border border-emerald-900/60 px-1.5 py-0.5 rounded text-[10px]">
                                    🔥 {clip.score}%
                                  </span>
                                </div>
                                <p className="text-[11px] text-zinc-400 font-medium leading-relaxed">
                                  {clip.description}
                                </p>
                              </div>
                              {/* AI Captions button – only for selected clip */}
                              {isActive && (
                                <div className="flex items-center gap-2 px-3 pb-3">
                                  <Button
                                    size="sm"
                                    disabled={isGeneratingCaptions}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleGenerateAICaptions(clip)
                                    }}
                                    className={`h-7 text-[11px] flex-1 gap-1.5 font-bold transition-all ${captionSource === "local_ai"
                                      ? "bg-violet-900/40 border border-violet-800 text-violet-300 hover:bg-violet-900/60"
                                      : "bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700"
                                      }`}
                                  >
                                    {isGeneratingCaptions ? (
                                      <><Loader2 className="w-3 h-3 animate-spin" /> Generating...</>
                                    ) : (
                                      <><Wand2 className="w-3 h-3" /> {captionSource === "local_ai" ? "✓ AI Captions" : "✨ AI Captions"}</>
                                    )}
                                  </Button>
                                  {captionSource && (
                                    <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${captionSource === "local_ai"
                                      ? "text-violet-400 bg-violet-950/30 border-violet-900"
                                      : "text-zinc-500 bg-zinc-900 border-zinc-800"
                                      }`}>
                                      {captionSource === "local_ai" ? "Local AI" : "Mock"}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>



              {/* Pipeline uploader and process status box */}
              <Card className="border-zinc-800/80 bg-zinc-950/30 overflow-hidden">
                <div
                  onClick={() => setPipelineCollapse(!pipelineCollapse)}
                  className="flex items-center justify-between p-3.5 border-b border-zinc-900 cursor-pointer select-none hover:bg-zinc-900/30"
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-zinc-200">
                    <Sparkles className="w-4 h-4 text-zinc-400" />
                    Automation Pipeline
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform ${pipelineCollapse ? "rotate-180" : ""
                      }`}
                  />
                </div>
                {!pipelineCollapse && (
                  <CardContent className="p-4 flex flex-col gap-4">
                    <div className="flex items-center justify-between bg-zinc-900/30 p-2.5 rounded-lg border border-zinc-900">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-zinc-250">Auto-Upload to YouTube</span>
                        <span className="text-[10px] text-zinc-500 font-medium">Uploads as Unlisted · No metadata</span>
                      </div>
                      <Switch checked={autoUpload} onCheckedChange={(val) => setAutoUpload(val)} />
                    </div>

                    <Button
                      onClick={executeRenderPipeline}
                      disabled={isProcessing || !projectName}
                      className="w-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-extrabold text-xs h-10 tracking-tight shadow flex items-center justify-center gap-1.5"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        "Execute"
                      )}
                    </Button>

                    {/* Rendering progress metrics */}
                    {pipelineStatus.status !== "idle" && (
                      <div className="flex flex-col gap-2 p-3 bg-zinc-900/40 border border-zinc-850 rounded-xl mt-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-zinc-300 flex items-center gap-1">
                            {pipelineStatus.status === "failed" && (
                              <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                            )}
                            {(pipelineStatus.status === "published" || pipelineStatus.status === "render_completed") && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            )}
                            {pipelineStatus.status !== "failed" &&
                              pipelineStatus.status !== "published" &&
                              pipelineStatus.status !== "render_completed" && (
                                <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin" />
                              )}
                            {pipelineStatus.status === "starting" && "Initializing Pipeline"}
                            {pipelineStatus.status === "rendering" && "Cropping & Rendering Video"}
                            {pipelineStatus.status === "uploading" && "Uploading to YouTube"}
                            {pipelineStatus.status === "published" && "Published!"}
                            {pipelineStatus.status === "render_completed" && "Render Complete"}
                            {pipelineStatus.status === "failed" && "Render Failed"}
                          </span>
                          <span className="text-zinc-400">{pipelineStatus.progress}%</span>
                        </div>

                        <Progress value={pipelineStatus.progress} className="h-1.5 bg-zinc-800" />

                        <p className="text-[10px] text-zinc-500 font-medium leading-relaxed">
                          {pipelineStatus.status === "starting" && "Spinning up local video processor..."}
                          {pipelineStatus.status === "rendering" &&
                            "Downloading stream segment and running FFmpeg render filters..."}
                          {pipelineStatus.status === "uploading" &&
                            "Uploading video file dynamically via YouTube Data API..."}
                          {pipelineStatus.status === "published" &&
                            "Short is now live on your YouTube channel!"}
                          {pipelineStatus.status === "render_completed" &&
                            "Short saved locally. YouTube auto-upload completed/skipped."}
                          {pipelineStatus.status === "failed" &&
                            `Error: ${pipelineStatus.error || "Unknown server rendering error"}`}
                        </p>

                        {pipelineStatus.status === "published" && pipelineStatus.video_id && (
                          <a
                            href={`https://www.youtube.com/shorts/${pipelineStatus.video_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 flex items-center gap-2 w-full px-3 py-2 rounded-lg bg-emerald-950/40 border border-emerald-800 text-emerald-300 hover:bg-emerald-950/70 hover:text-emerald-200 transition-all font-bold text-[11px]"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            View Public Short on YouTube
                          </a>
                        )}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
