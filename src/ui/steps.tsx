import type { ReactNode } from 'react'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT } from './prompts'
import arcLamp from './story/arc-lamp.webp'
import armchair from './story/armchair.webp'
import bookcase from './story/bookcase.webp'
import greenSofa from './story/green-sofa.webp'
import house from './story/house.webp'
import lamp from './story/lamp.webp'
import photo from './story/photo.webp'
import render from './story/render.webp'
import whiteSofa from './story/white-sofa.webp'
import { StoryWalk } from './StoryWalk'
import './steps.css'

export type Step = { title: string, text: string, picture: ReactNode, more?: ReactNode }

const PHOTO_PROMPT = 'Please generate a photorealistic image based on this shot. Keep the room, the furniture and the camera angle exactly as they are.'

export const setup: Step[] = [
  {
    title: 'Start a project in a folder',
    text: 'Start a new project in an empty folder on your computer. Then open the same folder in Claude Cowork, Claude Code, Codex, Cursor or any AI that can edit files. The instructions it needs are already inside, and your project stays on your computer. Send it this message, and it waits for you in the app.',
    picture: <img src={house} alt="The demo house from above, with its front walls cut away" />,
    more: <Prompt text={LISTEN_PROMPT} label="Copy this prompt" />,
  },
  {
    title: 'Tell it what you want',
    text: 'Talk to it as you would to a friend, and send photos of the things you own. It finds the exact products, looks up their sizes and builds them. Every change appears live in the house. Once your AI listens, you can stay here: write to it in To-dos, drop in photos, or pin a note to the spot you mean.',
    picture: (
      <div className="before-after">
        <img src={whiteSofa} alt="" />
        <img src={greenSofa} alt="The sofa in the house, now dark green" />
        <div className="chat">
          <div className="chat-photos" role="img" aria-label="Four photos you sent: an armchair, a bookcase and two lamps">
            <img src={armchair} alt="" />
            <img src={bookcase} alt="" />
            <img src={lamp} alt="" />
            <img src={arcLamp} alt="" />
          </div>
          <p>My sofa is an IKEA Söderhamn, the green one with the chaise on the side.</p>
        </div>
      </div>
    ),
  },
]

export const story: Step[] = [
  ...setup,
  {
    title: 'Explore the house',
    text: 'Step inside and walk around at eye height, as you would in a game. When you find a view you like, save a render of it.',
    picture: <StoryWalk />,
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
