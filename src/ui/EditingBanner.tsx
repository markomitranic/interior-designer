import './EditingBanner.css'

export function EditingBanner({ isEditing }: { isEditing: boolean }) {
  return (
    <div className={`editing-banner glass ${isEditing ? 'on' : ''}`} role="status">
      <i />
      <div>
        <strong>Your AI is making edits to the scene</strong>
        <span>They’ll show up as soon as they fit together.</span>
      </div>
    </div>
  )
}
