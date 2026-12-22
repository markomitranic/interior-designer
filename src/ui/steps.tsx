import type { ReactNode } from 'react'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT } from './prompts'
import adviceAfter from './story/advice-after.webp'
import adviceBefore from './story/advice-before.webp'
import armchair from './story/armchair.webp'
import bookcase from './story/bookcase.webp'
import cushion from './story/cushion.webp'
import greenSofa from './story/green-sofa.webp'
import house from './story/house.webp'
import lamp from './story/lamp.webp'
import photo from './story/photo.webp'
import render from './story/render.webp'
import wallsAfter from './story/walls-after.webp'
import wallsBefore from './story/walls-before.webp'
import whiteSofa from './story/white-sofa.webp'
import { StoryWalk } from './StoryWalk'
import './steps.css'

export type Scene = { title: string, text: string, picture: ReactNode }

export type Step = { title: string, text: string, picture: ReactNode, scenes?: Scene[], more?: ReactNode }

const PHOTO_PROMPT = 'Please generate a photorealistic image based on this shot. Keep the room, the furniture and the camera angle exactly as they are.'

const scenes: Scene[] = [
  {
    title: 'Show it what you own',
    text: 'Name the product or send a photo. Your AI finds the exact piece with its real size, or models the one nobody else has.',
    picture: (
      <div className="before-after">
        <img src={whiteSofa} alt="" />
        <img src={greenSofa} alt="The sofa in the house, now dark green, with a crocheted cushion on it" />
        <div className="chat">
          <div className="chat-photos" role="img" aria-label="Four photos you sent: an armchair, a bookcase, a lamp and a crocheted cushion">
            <img src={armchair} alt="" />
            <img src={bookcase} alt="" />
            <img src={lamp} alt="" />
            <img src={cushion} alt="" />
          </div>
          <p>My sofa is an IKEA Söderhamn, the green one. The cushion on it was made by my grandmother.</p>
        </div>
      </div>
    ),
  },
  {
    title: 'Try the big changes first',
    text: 'Close a door, take out a wall, add a bar with seating. Ask if an IKEA PAX fits under the sloping ceiling upstairs before you buy it.',
    picture: (
      <div className="before-after">
        <img src={wallsBefore} alt="" />
        <img src={wallsAfter} alt="A flat from above: the hallway now opens straight into the living room, with a clear line to the balcony and a bar between kitchen and dining table" />
        <div className="chat">
          <p>If I close the kitchen door and open the hallway to the living room, do I get a straight line to the balcony? And can we add a bar with seating?</p>
        </div>
      </div>
    ),
  },
  {
    title: 'Ask what it thinks',
    text: 'Feng shui, colour theory, how to mix wood, steel and glass, Neufert on how much room people need. Whatever your AI knows, it can use here. We only give it the playground.',
    picture: (
      <div className="before-after">
        <img src={adviceBefore} alt="" />
        <img src={adviceAfter} alt="The living room with the sofa moved against the wall, facing the room, and the walls painted sage green" />
        <div className="chat">
          <p>Something feels off in here. What would feng shui say? And which wall colour goes with the oak?</p>
          <p className="ai">Your sofa has its back to the door. I turned it around and tried a soft sage on the walls.</p>
        </div>
      </div>
    ),
  },
]

export const setup: Step[] = [
  {
    title: 'Start a project in a folder',
    text: 'Make an empty folder on your computer and start a project in it. Then open the same folder in Claude Cowork, Claude Code, Codex, Cursor or any AI that can edit files. The instructions it needs are already inside. Send it this message, and it waits for you in the app.',
    picture: <img src={house} alt="The demo house from above, with its front walls cut away" />,
    more: <Prompt text={LISTEN_PROMPT} label="Copy this prompt" />,
  },
  {
    title: 'Tell it what you want',
    text: 'Talk to it as you would to a friend, or pin a note to the spot you mean. Every change appears live in the house.',
    picture: scenes[0].picture,
    scenes,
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
