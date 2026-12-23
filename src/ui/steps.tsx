import type { ReactNode } from 'react'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT, PHOTO_PROMPT, ROOM_PROMPT } from './prompts'
import beigeSofa from './story/beige-sofa.webp'
import house from './story/house.webp'
import photo from './story/photo.webp'
import render from './story/render.webp'
import whiteSofa from './story/white-sofa.webp'
import { StoryWalk } from './StoryWalk'
import './steps.css'

type Step = { title: string, text: string, picture: ReactNode, more?: ReactNode }

export const story: Step[] = [
  {
    title: 'Start a project in a folder',
    text: 'Pick an empty folder, and we put a starter room in it. Then open the same folder in Claude, Codex, Cursor or any AI that can edit files, and send it this. The dot at the top left turns green once it listens.',
    picture: <img src={house} alt="The starter house from above, with its front walls cut away" />,
    more: <Prompt text={LISTEN_PROMPT} label="Copy this message" />,
  },
  {
    title: 'Tell it what you want',
    text: 'Write to it under Your AI, or pin a note straight onto the model. Every change shows up live. Add a few photos to this one, and it’s a good first message:',
    picture: (
      <div className="before-after">
        <img src={whiteSofa} alt="" />
        <img src={beigeSofa} alt="The sofa in the house, now a beige IKEA Söderhamn with a crocheted cushion modelled from a photo" />
      </div>
    ),
    more: <Prompt text={ROOM_PROMPT} label="Copy this message" />,
  },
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
