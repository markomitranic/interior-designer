import { useEffect, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import { Light } from './Light'
import { PictureToPhoto } from './MakePhoto'
import { Curtain, PictureButtons, PictureJob, usePicture } from './SavePicture'
import './TakePicture.css'

export function TakePicture({ session, state, name }: { session: Session, state: SessionState, name: string }) {
  const { job, render, snap, drop } = usePicture(session, name)
  const view = useView(session, state)

  if (job) {
    const leave = () => {
      drop()
      session.closeCamera()
    }
    return <PictureJob job={job} name={name} onClose={leave} onCancel={drop} />
  }

  return (
    <Curtain title="Take a picture" aspect={innerWidth / innerHeight} picture={<Viewfinder view={view} />} side={<PictureToPhoto />} onClose={session.closeCamera} onEscape={session.closeCamera}>
      <div className="take-picture">
        <Light session={session} state={state} />
        <PictureButtons onRender={render} onSnap={snap} autoFocus />
      </div>
    </Curtain>
  )
}

function useView(session: Session, { daylight }: SessionState) {
  const [view, setView] = useState('')

  useEffect(() => {
    let url = ''
    let gone = false
    session.viewer.photograph('view', 1200, 'image/jpeg').then(picture => {
      if (gone) return
      url = URL.createObjectURL(picture)
      setView(url)
    })
    return () => {
      gone = true
      URL.revokeObjectURL(url)
    }
  }, [session, daylight])

  return view
}

function Viewfinder({ view }: { view: string }) {
  const wide = 100 * innerWidth / innerHeight

  return (
    <div className="viewfinder">
      {view && <img src={view} alt="What the picture will show" />}
      <svg viewBox={`0 0 ${wide} 100`} aria-hidden="true">
        <path className="thirds" d={`M${wide / 3} 0V100M${wide * 2 / 3} 0V100M0 33.3H${wide}M0 66.7H${wide}`} />
        <path d={`M6 16V6H16M${wide - 16} 6H${wide - 6}V16M${wide - 6} 84V94H${wide - 16}M16 94H6V84`} />
        <path d={`M${wide / 2 - 4} 50H${wide / 2 + 4}M${wide / 2} 46V54`} />
      </svg>
    </div>
  )
}
