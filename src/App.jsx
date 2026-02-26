import { useState, useRef, useEffect, useCallback } from 'react'
import './App.css'
import frameSrc from './assets/Student Profile.png'

export default function App() {
  const canvasRef = useRef(null)
  const imgRef = useRef(null)
  const frameRef = useRef(null)

  const [photoSrc, setPhotoSrc] = useState(null)
  const [imageUrl, setImageUrl] = useState('')
  const [name, setName] = useState(() => localStorage.getItem('pf_name') || '')
  const [institution, setInstitution] = useState(() => localStorage.getItem('pf_inst') || '')

  const [frameLoaded, setFrameLoaded] = useState(false)
  const [dragging, setDragging] = useState(false)

  // Image positioning state
  const [scale, setScale] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const isPanning = useRef(false)
  const lastMouse = useRef({ x: 0, y: 0 })

  const updateName = (v) => { setName(v); localStorage.setItem('pf_name', v) }
  const updateInst = (v) => { setInstitution(v); localStorage.setItem('pf_inst', v) }


  // Preload frame & fonts
  useEffect(() => {
    const frame = new window.Image()
    frame.onload = () => {
      frameRef.current = frame
      // Force font loading because canvas doesn't trigger auto-download
      Promise.all([
        document.fonts.load('800 16px Saira'),
        document.fonts.load('600 16px "Libre Franklin"')
      ]).then(() => {
        setFrameLoaded(true)
      })
    }
    frame.src = frameSrc
  }, [])

  // Photo area coordinates (relative to frame)
  const getPhotoArea = useCallback(() => {
    const frame = frameRef.current
    if (!frame) return { PX: 0, PY: 0, PW: 600, PH: 400 }
    const W = frame.naturalWidth, H = frame.naturalHeight
    return {
      PX: Math.round(W * 0.06),
      PY: Math.round(H * 0.025),
      PW: Math.round(W * 0.88),
      PH: Math.round(H * 0.65),
      W, H
    }
  }, [frameLoaded])

  // Reset positioning when new photo is loaded
  useEffect(() => {
    setScale(1)
    setPanX(0)
    setPanY(0)
  }, [photoSrc])

  // Draw on canvas
  useEffect(() => {
    const canvas = canvasRef.current
    const frame = frameRef.current
    if (!canvas || !frame) return
    const ctx = canvas.getContext('2d')
    const W = frame.naturalWidth, H = frame.naturalHeight
    canvas.width = W
    canvas.height = H

    function redraw(img) {
      ctx.clearRect(0, 0, W, H)

      const { PX, PY, PW, PH } = getPhotoArea()

      // 1. Draw photo clipped to the white area
      if (img) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(PX, PY, PW, PH)
        ctx.clip()

        // Cover-fit: image always fills the entire area (no white gaps)
        const iAR = img.naturalWidth / img.naturalHeight
        const bAR = PW / PH
        let baseW, baseH
        if (iAR > bAR) {
          // Image is wider — fit by height so full height is covered
          baseH = PH
          baseW = PH * iAR
        } else {
          // Image is taller — fit by width so full width is covered
          baseW = PW
          baseH = PW / iAR
        }

        const drawW = baseW * scale
        const drawH = baseH * scale

        // Center in photo area + pan offset
        const drawX = PX + (PW - drawW) / 2 + panX
        const drawY = PY + (PH - drawH) / 2 + panY

        ctx.drawImage(img, drawX, drawY, drawW, drawH)
        ctx.restore()
      }

      // 2. Draw frame on top
      ctx.drawImage(frame, 0, 0, W, H)

      // 3. Draw photo again on top of white area (covers the frame's white)
      if (img) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(PX, PY, PW, PH)
        ctx.clip()

        const iAR2 = img.naturalWidth / img.naturalHeight
        const bAR2 = PW / PH
        let bW, bH
        if (iAR2 > bAR2) {
          bH = PH; bW = PH * iAR2
        } else {
          bW = PW; bH = PW / iAR2
        }
        const dW = bW * scale, dH = bH * scale
        const dX = PX + (PW - dW) / 2 + panX
        const dY = PY + (PH - dH) / 2 + panY

        ctx.drawImage(img, dX, dY, dW, dH)
        ctx.restore()
      }

      // 4. Re-draw frame borders on top so they cover any photo overflow at edges
      // We only need the frame drawn again to ensure borders remain crisp
      ctx.drawImage(frame, 0, 0, W, H)

      // 5. Text in bottom white box
      const TY = Math.round(H * 0.655) // Exact start of the white box (approx)
      const TH = Math.round(H * 0.28) // Exact height of the white box

      // Shifted slightly right to visually center considering the frame's left overlap
      const tcx = Math.round(W * 0.515)
      const maxTextWidth = Math.round(W * 0.70) // Max width before wrapping

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      // Helper function to wrap text
      const wrapText = (context, text, x, y, maxWidth, lineHeight) => {
        const words = text.split(' ')
        let line = ''
        const lines = []

        for (let n = 0; n < words.length; n++) {
          const testLine = line + words[n] + ' '
          const metrics = context.measureText(testLine)
          if (metrics.width > maxWidth && n > 0) {
            lines.push(line)
            line = words[n] + ' '
          } else {
            line = testLine
          }
        }
        lines.push(line)

        let currentY = y - ((lines.length - 1) * lineHeight) / 2
        for (let i = 0; i < lines.length; i++) {
          context.fillText(lines[i].trim(), x, currentY)
          currentY += lineHeight
        }
      }

      // Draw Name (Centered in the upper half of the white box)
      ctx.save()
      const nameFontSize = Math.round(W * 0.065)
      ctx.font = `800 ${nameFontSize}px Saira, sans-serif`
      ctx.fillStyle = '#1a1a1a'
      wrapText(ctx, name || 'Student Name', tcx, TY + TH * 0.42, maxTextWidth, nameFontSize * 1.1)
      ctx.restore()

      ctx.save()
      const instFontSize = Math.round(W * 0.052)
      ctx.font = `600 ${instFontSize}px "Libre Franklin", sans-serif`
      ctx.fillStyle = '#0d9488'
      wrapText(ctx, institution || 'Institute Name', tcx, TY + TH * 0.61, maxTextWidth, instFontSize * 1.2)
      ctx.restore()
    }

    if (imgRef.current && imgRef.current._src === photoSrc) {
      redraw(imgRef.current)
      return
    }

    if (photoSrc) {
      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => { img._src = photoSrc; imgRef.current = img; redraw(img) }
      img.onerror = () => redraw(null)
      img.src = photoSrc
    } else {
      imgRef.current = null
      redraw(null)
    }
  }, [photoSrc, name, institution, frameLoaded, scale, panX, panY, getPhotoArea])

  // ─── Mouse / touch handlers for dragging the photo ─────────────────────
  const getCanvasScale = () => {
    const canvas = canvasRef.current
    if (!canvas) return 1
    const rect = canvas.getBoundingClientRect()
    return canvas.width / rect.width
  }

  const onPointerDown = (e) => {
    if (!imgRef.current) return
    isPanning.current = true
    const rect = canvasRef.current.getBoundingClientRect()
    lastMouse.current = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    canvasRef.current.style.cursor = 'grabbing'
  }

  const onPointerMove = (e) => {
    if (!isPanning.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const s = getCanvasScale()
    const dx = (x - lastMouse.current.x) * s
    const dy = (y - lastMouse.current.y) * s
    lastMouse.current = { x, y }
    setPanX(prev => prev + dx)
    setPanY(prev => prev + dy)
  }

  const onPointerUp = () => {
    isPanning.current = false
    if (canvasRef.current) canvasRef.current.style.cursor = imgRef.current ? 'grab' : 'default'
  }

  // Mouse wheel zoom
  const onWheel = (e) => {
    if (!imgRef.current) return
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.05 : 0.05
    setScale(prev => Math.max(0.3, Math.min(5, prev + delta)))
  }

  // Load from URL
  const loadFromUrl = () => {
    const url = imageUrl.trim()
    if (!url) return
    imgRef.current = null
    setPhotoSrc(url)
  }

  // Load from file
  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return
    if (photoSrc && photoSrc.startsWith('blob:')) URL.revokeObjectURL(photoSrc)
    const url = URL.createObjectURL(file)
    imgRef.current = null
    setPhotoSrc(url)
  }

  // Download
  const onDownload = () => {
    const a = document.createElement('a')
    a.download = 'student-profile.png'
    a.href = canvasRef.current.toDataURL('image/png')
    a.click()
  }

  return (
    <div className="min-h-screen bg-gray-950 font-sans text-white flex flex-col">
      <header className="text-center py-6 px-4 border-b border-gray-800 bg-gradient-to-b from-slate-900 to-gray-950">
        <h1 className="text-3xl font-extrabold bg-gradient-to-r from-teal-400 to-teal-600 bg-clip-text text-transparent">
          🎓 Student Profile
        </h1>
        <p className="mt-1 text-xs text-gray-400 tracking-widest uppercase">
          Upload · Position · Download
        </p>
      </header>

      <main className="flex flex-col lg:flex-row gap-8 p-6 max-w-5xl mx-auto w-full">

        <section className="flex flex-col gap-5 lg:w-80 shrink-0">
          <h2 className="text-xs font-bold uppercase tracking-widest text-teal-400">Customize</h2>

          {/* Image URL */}
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-widest text-gray-400">Image URL</span>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste image link here..."
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') loadFromUrl() }}
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600
                           outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25 transition"
              />
              <button onClick={loadFromUrl}
                className="bg-teal-700 hover:bg-teal-600 text-white font-bold rounded-xl px-4 py-2.5 text-sm transition-colors">
                Load
              </button>
            </div>
          </div>

          {/* OR */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-700"></div>
            <span className="text-xs text-gray-500 font-semibold">OR UPLOAD FILE</span>
            <div className="flex-1 h-px bg-gray-700"></div>
          </div>

          {/* File upload */}
          <label
            className={`flex flex-col items-center justify-center cursor-pointer rounded-2xl border-2 transition-all duration-200 overflow-hidden min-h-28
              ${dragging
                ? 'border-teal-400 bg-teal-900/20 shadow-lg shadow-teal-500/20'
                : photoSrc
                  ? 'border-teal-700 bg-gray-900'
                  : 'border-dashed border-gray-700 bg-gray-900 hover:border-teal-500 hover:bg-teal-950/20'
              }`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]) }}
          >
            <input type="file" accept="image/*" className="hidden"
              onChange={(e) => loadFile(e.target.files[0])} />
            {photoSrc ? (
              <div className="relative w-full">
                <img src={photoSrc} alt="Uploaded" className="w-full max-h-32 object-cover block" />
                <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-teal-300 text-xs text-center py-1">
                  Click or drop to change
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1 py-5 px-4">
                <span className="text-2xl">📸</span>
                <p className="font-semibold text-white text-sm">Drop photo or click</p>
              </div>
            )}
          </label>

          {/* Zoom slider — only show when photo loaded */}
          {photoSrc && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold uppercase tracking-widest text-gray-400">Zoom</span>
                <span className="text-xs text-gray-500">{Math.round(scale * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.3"
                max="5"
                step="0.01"
                value={scale}
                onChange={(e) => setScale(parseFloat(e.target.value))}
                className="w-full accent-teal-500 h-2 bg-gray-700 rounded-full appearance-none cursor-pointer"
              />
              <p className="text-xs text-gray-600 mt-0.5">Drag on preview to move • Scroll to zoom</p>
            </div>
          )}

          {/* Text inputs */}
          <div className="flex flex-col gap-4">
            {[
              { label: 'Student Name', val: name, set: updateName, ph: 'Mst. Sharmin Islam' },
              { label: 'Institute Name', val: institution, set: updateInst, ph: 'Khulna Polytechnic Institute' },
            ].map(({ label, val, set, ph }) => (
              <div key={label} className="flex flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-widest text-gray-400">{label}</span>
                <input
                  type="text" placeholder={ph} value={val}
                  onChange={(e) => set(e.target.value)}
                  className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600
                             outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25 transition"
                />
              </div>
            ))}
          </div>

          {/* Download */}
          <button onClick={onDownload}
            className="mt-1 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600
                       text-white font-bold rounded-xl py-3 text-sm tracking-wide shadow-lg shadow-teal-500/30
                       transition-all duration-200 hover:-translate-y-0.5 hover:shadow-teal-500/50 active:translate-y-0">
            ⬇ Download Student Profile
          </button>
        </section>

        {/* Preview */}
        <section className="flex flex-col gap-3 flex-1">
          <h2 className="text-xs font-bold uppercase tracking-widest text-teal-400">Preview</h2>
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              width={600}
              height={820}
              style={{ cursor: photoSrc ? 'grab' : 'default' }}
              className="max-w-full h-auto rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/5"
              onMouseDown={onPointerDown}
              onMouseMove={onPointerMove}
              onMouseUp={onPointerUp}
              onMouseLeave={onPointerUp}
              onWheel={onWheel}
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  const t = e.touches[0]
                  onPointerDown({ clientX: t.clientX, clientY: t.clientY })
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 1) {
                  const t = e.touches[0]
                  onPointerMove({ clientX: t.clientX, clientY: t.clientY })
                }
              }}
              onTouchEnd={onPointerUp}
            />
          </div>
        </section>
      </main>
    </div>
  )
}
