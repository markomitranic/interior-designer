import type { ReactNode } from 'react'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT, PHOTO_PROMPT } from './prompts'
import greenSofa from './story/green-sofa.webp'
import house from './story/house.webp'
import photo from './story/photo.webp'
import render from './story/render.webp'
import whiteSofa from './story/white-sofa.webp'
import { StoryWalk } from './StoryWalk'
import './steps.css'

export type Step = { title: string, text: string, picture: ReactNode, more?: ReactNode }

export const setup: Step[] = [
  {
    title: 'Start a project in a folder',
    text: 'Choose an empty folder on your computer. Interior Designer places a starter room and an AGENTS.md guide inside, and refuses folders with other files. Open that same folder in Claude Cowork, Claude Code, Codex, Cursor or any AI that edits files, then send this message:',
    picture: <img src={house} alt="The starter house from above, with its front walls cut away" />,
    more: <Prompt text={LISTEN_PROMPT} label="Copy starter prompt" />,
  },
  {
    title: 'Tell it what you want',
    text: 'Ask for custom architecture, bespoke furniture or real products by name or photo, or pin a note straight onto the model. Every change renders live in this tab.',
    picture: (
      <div className="before-after">
        <img src={whiteSofa} alt="" />
        <img src={greenSofa} alt="The sofa in the house, now a dark green IKEA Söderhamn with a crocheted cushion modelled from a photo" />
      </div>
    ),
  },
]

export const story: Step[] = [
  ...setup,
  {
    title: 'Walk, measure and arrange',
    text: 'Switch to 2D plan to measure clearances and drag furniture, or step inside at eye height to check proportions and daylight. Save a path-traced render from any angle.',
    picture: <StoryWalk />,
  },
  {
    title: 'Turn a 3D render into a photo',
    text: 'Drop a saved render into any image AI to explore season, light or finish while keeping the exact room geometry and camera angle.',
    picture: (
      <div className="before-after">
        <img src={render} alt="" loading="lazy" />
        <img src={photo} alt="A photorealistic living room generated from a saved 3D render" loading="lazy" />
      </div>
    ),
    more: <Prompt text={PHOTO_PROMPT} label="Copy this prompt" />,
  },
]
