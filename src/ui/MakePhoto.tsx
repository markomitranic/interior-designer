import { ArrowUpRight } from 'lucide-react'
import { Prompt } from './Prompt'
import { PHOTO_PROMPT } from './prompts'
import photo from './story/photo.webp'
import render from './story/render.webp'
import './MakePhoto.css'

export function MakePhoto() {
  return (
    <section className="make-photo" aria-labelledby="make-photo-title">
      <h3 id="make-photo-title">Turn it into a photo</h3>
      <RenderToPhoto />
      <p>Put the picture in Gemini, ChatGPT or any other AI that makes images. Then send this message with it:</p>
      <Prompt text={PHOTO_PROMPT} label="Copy this message" />
      <nav aria-label="Image AIs">
        <a className="button secondary small" href="https://gemini.google.com/app" target="_blank" rel="noreferrer">Open Gemini<ArrowUpRight size={13} /></a>
        <a className="button secondary small" href="https://chatgpt.com/" target="_blank" rel="noreferrer">Open ChatGPT<ArrowUpRight size={13} /></a>
      </nav>
    </section>
  )
}

export function PictureToPhoto() {
  return (
    <section className="make-photo" aria-labelledby="picture-to-photo-title">
      <h3 id="picture-to-photo-title">From your room to a photo</h3>
      <RenderToPhoto />
      <p><strong>High Quality</strong> draws what you see again, with real light, shadows and reflections. It takes up to a minute. Then Gemini, ChatGPT or any other AI can turn it into a photo.</p>
      <p><strong>Normal Quality</strong> downloads the view exactly as it is, right away.</p>
    </section>
  )
}

export function RenderToPhoto() {
  return (
    <svg className="render-to-photo" viewBox="0 0 360 122" role="img" aria-label="A picture goes into Gemini or ChatGPT, and comes out as a photo">
      <g transform="translate(6 14) rotate(-3 60 39)">
        <rect className="print" width="120" height="78" rx="5" />
        <image href={render} x="4" y="4" width="112" height="70" preserveAspectRatio="xMidYMid slice" />
      </g>
      <text x="66" y="117">A picture</text>

      <path className="way" d="M131 53h21M208 53h15" />
      <path className="way-end" d="M218 47l7 6-7 6" />

      <rect className="ai" x="156" y="29" width="48" height="48" rx="11" />
      <rect className="ai-rim" x="158.5" y="31.5" width="43" height="43" rx="8.5" />
      <path className="spark" d="M180 38c1.6 9.5 5.5 13.4 15 15-9.5 1.6-13.4 5.5-15 15-1.6-9.5-5.5-13.4-15-15 9.5-1.6 13.4-5.5 15-15z" />
      <text x="180" y="100">Gemini</text>
      <text x="180" y="117">or ChatGPT</text>

      <g transform="translate(234 14) rotate(3 60 39)">
        <rect className="print" width="120" height="78" rx="5" />
        <image href={photo} x="4" y="4" width="112" height="70" preserveAspectRatio="xMidYMid slice" />
      </g>
      <text x="294" y="117">A photo</text>
    </svg>
  )
}
