import { Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Session } from '../session/session'
import { toast } from './toast'
import './Drawing.css'

type Point = [x: number, y: number]
type Stroke = Point[]

const WIDTH = 4
const PICTURE_WIDTH = 1600
const GRID = [0.2, 0.4, 0.6, 0.8]
const NAMED = 4

function paint(pen: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, strokes: Stroke[], scale: number) {
  pen.lineCap = 'round'
  pen.lineJoin = 'round'

  for (const [color, width] of [['#ffffff', WIDTH + 3], ['#e8361d', WIDTH]] as const) {
    pen.strokeStyle = color
    pen.lineWidth = width * scale

    for (const [first, ...rest] of strokes) {
      pen.beginPath()
      pen.moveTo(first[0] * scale, first[1] * scale)
      for (const [x, y] of rest.length ? rest : [first]) pen.lineTo(x * scale, y * scale)
      pen.stroke()
    }
  }
}

function objectsUnder({ viewer }: Session, stroke: Stroke) {
  const xs = stroke.map(([x]) => x)
  const ys = stroke.map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const objects = GRID.flatMap(x => GRID.flatMap(y => viewer.pick(left + x * width, top + y * height)?.object ?? []))
  const pieces = objects.filter(viewer.isPiece)

  return (pieces.length ? pieces : objects).map(({ name }) => name)
}

export function Drawing({ session }: { session: Session }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [drawn, setDrawn] = useState<Stroke | null>(null)

  useEffect(() => {
    const { clientWidth, clientHeight } = canvas.current!
    canvas.current!.width = clientWidth * devicePixelRatio
    canvas.current!.height = clientHeight * devicePixelRatio
    paint(canvas.current!.getContext('2d')!, drawn ? [...strokes, drawn] : strokes, devicePixelRatio)
  }, [strokes, drawn])

  const undo = () => setStrokes(strokes.slice(0, -1))

  async function finish() {
    if (!strokes.length) return session.draw(false)

    const view = await createImageBitmap(await session.viewer.photograph('view', PICTURE_WIDTH))
    const picture = new OffscreenCanvas(view.width, view.height)
    const pen = picture.getContext('2d')!
    pen.drawImage(view, 0, 0)
    paint(pen, strokes, view.width / canvas.current!.clientWidth)

    const names = [...new Set(strokes.flatMap(stroke => objectsUnder(session, stroke)))].slice(0, NAMED)
    const blob = await picture.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    session.draw(false)
    session.attach([{ file: new File([blob], 'drawing.jpg', { type: blob.type }), label: names.length ? `Drawing on ${names.join(', ')}` : 'Drawing' }])
  }

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      event.stopImmediatePropagation()
      if (event.key === 'Escape') session.draw(false)
      else if (event.key === 'Enter') save()
      else if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey)) undo()
      else return
      event.preventDefault()
    }

    window.addEventListener('keydown', keys, true)
    return () => window.removeEventListener('keydown', keys, true)
  })

  const save = () => finish().catch(error => {
    console.error(error)
    toast('Couldn’t save the drawing', { failed: true })
  })

  const at = ({ clientX, clientY }: { clientX: number, clientY: number }): Point => [clientX, clientY]

  function press(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrawn([at(event)])
  }

  function move({ nativeEvent }: PointerEvent) {
    if (!drawn) return
    const points = nativeEvent.getCoalescedEvents().map(at)
    setDrawn([...drawn, ...points.length ? points : [at(nativeEvent)]])
  }

  function release() {
    if (drawn) setStrokes([...strokes, drawn])
    setDrawn(null)
  }

  return (
    <div className="drawing-layer">
      <canvas ref={canvas} data-testid="drawing" onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onContextMenu={event => event.preventDefault()} />
      <div className="drawing-bar glass" role="toolbar" aria-label="Drawing">
        <span>Draw on what you see</span>
        <button className="icon-button small" onClick={undo} disabled={!strokes.length} aria-label="Undo the last line"><Undo2 size={15} /></button>
        <button className="button quiet small" onClick={() => session.draw(false)}>Cancel</button>
        <button className="button primary small" onClick={save} disabled={!strokes.length}>Attach</button>
      </div>
    </div>
  )
}
