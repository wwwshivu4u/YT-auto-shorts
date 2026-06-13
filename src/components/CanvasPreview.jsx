import React, { useEffect, useRef, useState } from "react"

export default function CanvasPreview({
  currentLayout,
  fontFamily,
  fontColor,
  fontSize,
  activeTranscript = [],
  clipStart = 0,
  clipEnd = 30,
}) {
  const canvasRef = useRef(null)
  const [currentPreviewTime, setCurrentPreviewTime] = useState(clipStart)
  const [activeWordText, setActiveWordText] = useState("")
  const [shouldBounce, setShouldBounce] = useState(false)

  // Manage playback loop
  useEffect(() => {
    setCurrentPreviewTime(clipStart)
  }, [clipStart])

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPreviewTime((prev) => {
        let nextTime = prev + 0.067 // approx 15fps frame increment
        if (nextTime > clipEnd) {
          return clipStart
        }
        return nextTime
      })
    }, 67)

    return () => clearInterval(interval)
  }, [clipStart, clipEnd])

  // Track active word for subtitles overlay
  useEffect(() => {
    if (activeTranscript.length === 0) {
      setActiveWordText("")
      return
    }

    const activeWord = activeTranscript.find(
      (item) => currentPreviewTime >= item.start && currentPreviewTime <= item.end
    )

    if (activeWord) {
      if (activeWord.text !== activeWordText) {
        setActiveWordText(activeWord.text)
        setShouldBounce(true)
      }
    } else {
      setActiveWordText("")
    }
  }, [currentPreviewTime, activeTranscript, activeWordText])

  // Reset bounce animation trigger
  useEffect(() => {
    if (shouldBounce) {
      const timer = setTimeout(() => setShouldBounce(false), 150)
      return () => clearTimeout(timer)
    }
  }, [shouldBounce])

  // Draw Canvas content
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    const w = canvas.width
    const h = canvas.height

    // Clear canvas
    ctx.fillStyle = "#000000"
    ctx.fillRect(0, 0, w, h)

    const drawMockGameplay = (ctx, x, y, w, h) => {
      // Simple glowing rectangles mimicking shooter gameplay
      ctx.fillStyle = "#ff5555"
      ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.2)

      ctx.fillStyle = "#55ff55"
      ctx.fillRect(x + w * 0.4, y + h * 0.6, w * 0.2, h * 0.1)

      ctx.fillStyle = "#ffffff"
      ctx.font = "bold 40px 'Inter'"
      ctx.fillText("SCORE: 4800", x + w * 0.1, y + h * 0.1)

      // Pulsing crosshair
      ctx.strokeStyle = fontColor || "#FFFF00"
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(x + w / 2, y + h / 2, 20, 0, Math.PI * 2)
      ctx.stroke()
    }

    const drawMockStreamer = (ctx, cx, cy) => {
      // Draws a generic round streamer avatar on split-screen webcam preview
      ctx.fillStyle = "#ffe0bd"
      ctx.beginPath()
      ctx.arc(cx, cy, 120, 0, Math.PI * 2)
      ctx.fill()

      // Gamer glasses
      ctx.fillStyle = "#222"
      ctx.fillRect(cx - 90, cy - 40, 70, 40)
      ctx.fillRect(cx + 20, cy - 40, 70, 40)
      ctx.strokeStyle = "#fff"
      ctx.lineWidth = 4
      ctx.strokeRect(cx - 90, cy - 40, 70, 40)
      ctx.strokeRect(cx + 20, cy - 40, 70, 40)

      // Headphone band
      ctx.strokeStyle = "#444"
      ctx.lineWidth = 20;
      ctx.beginPath()
      ctx.arc(cx, cy, 140, Math.PI, 0)
      ctx.stroke()
    }

    if (currentLayout === "portrait_crop") {
      ctx.fillStyle = "#161b22"
      ctx.fillRect(0, 0, w, h)
      drawMockGameplay(ctx, 0, 0, w, h)
    } else if (currentLayout === "split_screen") {
      // Top webcam (Webcam box)
      ctx.fillStyle = "#1e222b"
      ctx.fillRect(0, 0, w, h * 0.4)
      drawMockStreamer(ctx, w / 2, h * 0.2)

      // Bottom gameplay
      ctx.fillStyle = "#11141a"
      ctx.fillRect(0, h * 0.4, w, h * 0.6)
      drawMockGameplay(ctx, 0, h * 0.4, w, h * 0.6)

      // White split line
      ctx.strokeStyle = "#ffffff"
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.moveTo(0, h * 0.4)
      ctx.lineTo(w, h * 0.4)
      ctx.stroke()
    } else if (currentLayout === "background_blur") {
      // Simulated blurred background
      let grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, "#4a148c")
      grad.addColorStop(1, "#1a237e")
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)

      // Center horizontal video
      ctx.fillStyle = "#000"
      ctx.fillRect(0, h * 0.35, w, h * 0.3)
      drawMockGameplay(ctx, 0, h * 0.35, w, h * 0.3)
    }
  }, [currentLayout, currentPreviewTime, fontColor])

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center bg-black rounded-lg overflow-hidden border border-zinc-800 shadow-inner">
      <canvas
        ref={canvasRef}
        width="1080"
        height="1920"
        className="w-full h-full max-h-[500px] object-contain"
      />
      {/* Absolute Subtitle Overlay */}
      <div
        className={`absolute bottom-[10%] left-1/2 -translate-x-1/2 text-center pointer-events-none drop-shadow-md select-none transition-transform duration-75 ${
          shouldBounce ? "scale-[1.25]" : "scale-100"
        }`}
        style={{
          fontFamily: fontFamily || "Arial",
          color: fontColor || "#FFFF00",
          fontSize: `${Math.max(12, (parseInt(fontSize) || 32) * 0.65)}px`,
          fontWeight: "900",
          textShadow: "2px 2px 0px #000, -2px -2px 0px #000, 2px -2px 0px #000, -2px 2px 0px #000, 4px 4px 10px rgba(0,0,0,0.8)",
          textTransform: "uppercase",
        }}
      >
        {activeWordText || (activeTranscript.length === 0 ? "CAPTIONS STUDIO" : "")}
      </div>
    </div>
  )
}
