import { useEffect, useRef, useState, type CSSProperties } from 'react'
import './Compare.css'

type Props = { before: string, after: string, alt: string, rest: number }

export function Compare({ before, after, alt, rest }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [split, setSplit] = useState(rest)
  const [seen, setSeen] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    const element = root.current
    if (!element) return

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setSeen(true)
      observer.disconnect()
    }, { threshold: 0.25 })

    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const stopReveal = () => setTouched(true)

  return (
    <div
      ref={root}
      className={`compare${seen && !touched ? ' revealing' : ''}`}
      style={{ '--split': split } as CSSProperties}
    >
      <img src={before} alt="" />
      <img src={after} alt={alt} />
      <span className="compare-tag before" aria-hidden="true">Before</span>
      <span className="compare-tag after" aria-hidden="true">After</span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        aria-label="Compare before and after"
        onPointerDown={stopReveal}
        onKeyDown={stopReveal}
        onChange={event => {
          stopReveal()
          setSplit(Number(event.currentTarget.value))
        }}
      />
      <span className="compare-handle" aria-hidden="true" />
    </div>
  )
}
