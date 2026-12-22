import './Keys.css'

export const lookingAround = [
  ['Click', 'Start walking, in Explore'],
  ['Esc', 'Get the cursor back'],
  ['Drag', 'Look around'],
  ['Right-drag', 'Pan'],
  ['Scroll', 'Zoom out to see the house from above'],
  ['W A S D', 'Move'],
  ['Q E', 'Turn'],
  ['Space Shift', 'Up and down'],
  ['Double-click', 'Fly to an object'],
]

export function Keys({ rows }: { rows: string[][] }) {
  return (
    <dl className="key-list">
      {rows.map(([keys, action]) => <div key={action}><dt>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
    </dl>
  )
}
