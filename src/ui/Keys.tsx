import './Keys.css'

export const lookingAround = [
  ['Drag', 'Look around. In the floor plan, sideways turns it and up stands you in it'],
  ['Scroll', 'Zoom the floor plan'],
  ['Right-drag', 'Pan'],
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
