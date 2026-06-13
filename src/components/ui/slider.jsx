import * as React from "react"
import { Slider as SliderPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  onValueChange,
  ...props
}) {
  const containerRef = React.useRef(null)

  const _values = React.useMemo(() =>
    Array.isArray(value)
      ? value
      : Array.isArray(defaultValue)
        ? defaultValue
        : [min, max], [value, defaultValue, min, max])

  const handleRangePointerDown = (e) => {
    if (_values.length !== 2) return
    e.stopPropagation()
    e.preventDefault()

    const container = containerRef.current
    if (!container) return

    const rect = container.getBoundingClientRect()
    const startX = e.clientX
    const initialStart = _values[0]
    const initialEnd = _values[1]
    const rangeSpan = initialEnd - initialStart
    const totalSpan = max - min

    let currentValues = [..._values]
    const handlePointerMove = (moveEvent) => {
      const currentX = moveEvent.clientX
      const deltaX = currentX - startX
      const percent = deltaX / rect.width
      const deltaValue = percent * totalSpan

      let newStart = initialStart + deltaValue
      let newEnd = initialEnd + deltaValue

      // Clamp selection range within boundaries
      if (newStart < min) {
        newStart = min
        newEnd = min + rangeSpan
      } else if (newEnd > max) {
        newEnd = max
        newStart = max - rangeSpan
      }

      // Step constraint if defined
      const step = props.step || 1
      newStart = Math.round(newStart / step) * step
      newEnd = Math.round(newEnd / step) * step

      currentValues = [newStart, newEnd]
      if (onValueChange) {
        onValueChange(currentValues)
      }
    }

    const handlePointerUp = () => {
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", handlePointerUp)
      if (props.onValueCommit) {
        props.onValueCommit(currentValues)
      }
    }

    window.addEventListener("pointermove", handlePointerMove)
    window.addEventListener("pointerup", handlePointerUp)
  }

  return (
    <SliderPrimitive.Root
      ref={containerRef}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      onValueChange={onValueChange}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col",
        className
      )}
      {...props}>
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-full bg-muted data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1">
        <SliderPrimitive.Range
          data-slot="slider-range"
          onPointerDown={handleRangePointerDown}
          className="absolute bg-primary select-none data-horizontal:h-full data-vertical:w-full cursor-grab active:cursor-grabbing" />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50" />
      ))}
    </SliderPrimitive.Root>
  );
}

export { Slider }
