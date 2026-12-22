import { Folder, FolderOpen } from 'lucide-react'
import type { ReactNode } from 'react'
import { Prompt } from './Prompt'
import dayWalk from './story/day-walk.webp'
import greenSofa from './story/green-sofa.webp'
import house from './story/house.webp'
import photo from './story/photo.webp'
import render from './story/render.webp'
import whiteSofa from './story/white-sofa.webp'
import './steps.css'

export type Step = { title: string, text: string, picture: ReactNode, more?: ReactNode }

const PHOTO_PROMPT = 'Please generate a photorealistic image based on this shot. Keep the room, the furniture and the camera angle exactly as they are.'

export const setup: Step[] = [
  {
    title: 'Pick a folder',
    text: 'Create an empty folder on your computer and choose it to begin. The app fills it with a furnished demo house, ready to make your own.',
    picture: <img src={house} alt="The demo house from above, with its front walls cut away" />,
  },
  {
    title: 'Open that folder in your AI app',
    text: 'Use Claude Cowork, Claude Code, Codex, Cursor or any AI that can edit files on your computer. The instructions it needs are already inside.',
    picture: (
      <AiApp label="The folder my-home, open in an AI app">
        <div className="ai-app-opened">
          <FolderOpen strokeWidth={1.4} />
          <strong>my-home</strong>
        </div>
      </AiApp>
    ),
  },
  {
    title: 'Tell it what you want',
    text: 'Talk to it as you would a designer. Describe a room, share a floor plan or name the exact sofa you have in mind.',
    picture: (
      <AiApp label="A conversation: you ask for a dark green sofa, and the AI changes it">
        <p className="ai-app-you">The sofa feels a bit cold. Can you make it dark green?</p>
        <p className="ai-app-reply">Done. The sofa is dark green now, and I kept the cushions as they were.</p>
      </AiApp>
    ),
  },
]

export const story: Step[] = [
  ...setup,
  {
    title: 'Watch it happen',
    text: 'Keep this page open next to your AI. Every change appears live in the house, with no need to refresh.',
    picture: (
      <div className="before-after">
        <img src={whiteSofa} alt="" loading="lazy" />
        <img src={greenSofa} alt="The same sofa, now dark green" loading="lazy" />
      </div>
    ),
  },
  {
    title: 'Explore the house',
    text: 'Open Explore and click to start walking. The mouse looks around and the W, A, S, D keys move you. Find a view you like, press Esc and click Save render to download a picture.',
    picture: <img src={dayWalk} alt="The living room by day, seen at eye height" loading="lazy" />,
  },
  {
    title: 'Turn a 3D render into a photo',
    text: 'Drop the saved render into any AI that makes images, and add any style you like: a season, a time of day or a photo you love.',
    picture: (
      <div className="before-after">
        <img src={render} alt="" loading="lazy" />
        <img src={photo} alt="A photorealistic living room, made by an AI from a saved render" loading="lazy" />
      </div>
    ),
    more: <Prompt text={PHOTO_PROMPT} label="Copy this prompt" />,
  },
]

function AiApp({ label, children }: { label: string, children: ReactNode }) {
  return (
    <div className="ai-app" role="img" aria-label={label}>
      <div className="ai-app-files">
        <strong><Folder />my-home</strong>
        <span>AGENTS.md</span>
        <span>scene.js</span>
        <span>room.js</span>
        <span>layout.json</span>
        <span>furniture</span>
      </div>
      <div className="ai-app-chat">
        {children}
        <div className="ai-app-input">Ask for a change</div>
      </div>
    </div>
  )
}
