import { Copy } from 'lucide-react'
import { toast } from './toast'
import './Prompt.css'

export function Prompt({ text, label }: { text: string, label: string }) {
  async function copy() {
    await navigator.clipboard.writeText(text)
    toast('Copied. Paste it in your AI')
  }

  return (
    <div className="prompt">
      <p>{text}</p>
      <button className="button secondary small" onClick={copy}>
        <Copy size={14} />
        {label}
      </button>
    </div>
  )
}
