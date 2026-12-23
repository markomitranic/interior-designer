import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import poster from './story/walk.webp'
import walk from './story/walk.mp4'
import { WalkingKeys } from './Walking'
import './StoryWalk.css'

const NOTHING: string[] = []

const presses = [
  { from: 0.2, to: 1.5, held: ['KeyW'] },
  { from: 3.1, to: 3.7, held: ['KeyD'] },
  { from: 7.2, to: 8.5, held: ['KeyW'] },
  { from: 10.1, to: 10.7, held: ['KeyD'] },
]

const heldAt = (time: number) => presses.find(({ from, to }) => time >= from && time < to)?.held ?? NOTHING

export function StoryWalk() {
  const video = useRef<HTMLVideoElement>(null)
  const [held, setHeld] = useState(NOTHING)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const player = video.current
    if (!player) return

    const followKeys = (_: number, { mediaTime }: VideoFrameCallbackMetadata) => {
      setHeld(heldAt(mediaTime))
      frame = player.requestVideoFrameCallback(followKeys)
    }
    let frame = player.requestVideoFrameCallback(followKeys)

    const onScreen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !paused) player.play().catch(() => {})
      else player.pause()
    })
    onScreen.observe(player)

    return () => {
      onScreen.disconnect()
      player.cancelVideoFrameCallback(frame)
    }
  }, [paused])

  function toggle() {
    const player = video.current
    if (!player) return
    if (paused) {
      setPaused(false)
      player.play().catch(() => {})
    } else {
      setPaused(true)
      player.pause()
    }
  }

  return (
    <div className="story-walk">
      <video ref={video} src={walk} poster={poster} preload="none" muted loop playsInline aria-label="A walk through the living room at eye height, past the green sofa, the dining table and the bookcase" />
      <div className="walk-controls">
        <WalkingKeys held={held} />
      </div>
      <button type="button" className="walk-toggle" onClick={toggle} aria-label={paused ? 'Play walkthrough' : 'Pause walkthrough'}>
        {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
      </button>
    </div>
  )
}
