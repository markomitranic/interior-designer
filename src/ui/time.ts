const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function ago(time: number, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - time) / 1000))

  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds} s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`
  return `${Math.floor(seconds / 86400)} d ago`
}

export function timeOf(time: number) {
  const date = new Date(time)
  return date.toDateString() === new Date().toDateString() ? clock.format(date) : day.format(date)
}
