import { CircleHelp, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Compare } from './Compare'
import { RenderToPhoto } from './MakePhoto'
import adviceAfter from './story/advice-after.webp'
import adviceBefore from './story/advice-before.webp'
import beigeSofa from './story/beige-sofa.webp'
import paintedRoom from './story/painted-room.webp'
import plasterRoom from './story/plaster-room.webp'
import whiteSofa from './story/white-sofa.webp'
import { useEscape } from './useEscape'
import './Dialog.css'
import './Intro.css'
import './About.css'

type Topic = { ask: string, title: string, picture: ReactNode, points: [title: string, text: string][] }

const topics = {
  ai: {
    ask: 'How this works with your AI',
    title: 'Tell your own AI what you want',
    picture: <Compare before={whiteSofa} after={beigeSofa} alt="The white sofa in the living room turned into a beige one, with a crocheted cushion made from a photo" rest={24} />,
    points: [
      ['Write it here', 'Ask in plain words, and add photos or links. Your AI runs in its own app, so keep that open. It answers here.'],
      ['Or leave a note on the spot', 'Press N, click anything in the model and write what should change there.'],
      ['It can change anything', 'Your AI has full freedom in this project: walls, furniture, colours and light. If you don’t like the result, go back to an earlier version: Help, then History.'],
    ],
  },
  library: {
    ask: 'How the library works',
    title: 'All your furniture in one place',
    picture: <Compare before={adviceBefore} after={adviceAfter} alt="The same living room with the sofa moved against the back wall and the walls painted green" rest={50} />,
    points: [
      ['Drag a piece into the model', 'Greyed pieces are already in it. Click one to find it.'],
      ['Put a piece away', 'Select it in the model and press ⌫. It waits here until you need it.'],
      ['Get something new', 'Press + to ask your AI for it, or type a name to look for it at IKEA.'],
    ],
  },
  finishes: {
    ask: 'How painting works',
    title: 'Try a colour before you buy it',
    picture: <Compare before={plasterRoom} after={paintedRoom} alt="The same living room with plain walls, and with its walls painted green" rest={50} />,
    points: [
      ['Pick one and click', 'Take a paint, a wallpaper or tiles for a wall, or wood, stone or concrete for a floor. You see it before you click.'],
      ['Do the whole room', 'Hold ⇧ and one click paints every wall of the room.'],
      ['Go back', 'Original brings back what was there.'],
      ['Get another one', 'Press + and send your AI a colour code, a link or a photo.'],
    ],
  },
  camera: {
    ask: 'How renders and photos work',
    title: 'From your model to a photo',
    picture: <div className="about-photo"><RenderToPhoto /></div>,
    points: [
      ['Render', 'Draws what you see again, with real light, shadows and reflections. It takes about a minute, and then you can copy or download it.'],
      ['Make it a photo', 'Paste the render in Gemini, ChatGPT or any other AI that makes images. We give you the message to send with it.'],
      ['Snapshot', 'Downloads the view exactly as it is on screen, right away.'],
    ],
  },
} satisfies Record<string, Topic>

export function PanelTitle({ title, topic }: { title: string, topic: keyof typeof topics }) {
  const [open, setOpen] = useState(false)
  const { ask } = topics[topic]

  return (
    <div className="panel-title">
      <h2>{title}</h2>
      <button className="icon-button small" onClick={() => setOpen(true)} aria-label={ask} title={ask}><CircleHelp size={16} /></button>
      {open && createPortal(<About {...topics[topic]} onClose={() => setOpen(false)} />, document.body)}
    </div>
  )
}

function About({ title, picture, points, onClose }: Topic & { onClose: () => void }) {
  useEscape(onClose)

  return (
    <div className="dialog-backdrop" onPointerDown={event => event.target === event.currentTarget && onClose()}>
      <div className="dialog intro about" role="dialog" aria-modal="true" aria-labelledby="about-title">
        <button className="icon-button small intro-close" onClick={onClose} aria-label="Close"><X size={15} /></button>
        {picture}
        <div className="intro-text">
          <h2 id="about-title">{title}</h2>
          <dl>
            {points.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
          </dl>
          <button className="button primary" onClick={onClose} autoFocus>Got it</button>
        </div>
      </div>
    </div>
  )
}
