import './Keys.css'

export const lookingAround = [
  ['Drag', 'Look around. From straight above it becomes a floor plan'],
  ['Right-drag', 'Pan'],
  ['Scroll', 'Zoom out to see the house from above'],
  ['W A S D', 'Move'],
  ['Q E', 'Turn'],
  ['↑ ↓', 'Higher and lower, outside the floor plan'],
  ['Right-click', 'Walk around in View'],
  ['Click Esc', 'Leave View. Either mouse button works'],
]

export function Keys({ rows }: { rows: string[][] }) {
  return (
    <dl className="key-list">
      {rows.map(([keys, action]) => <div key={action}><dt>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
    </dl>
  )
}
