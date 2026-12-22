import type { ReactNode } from 'react'
import type { WallMode } from '../viewer/viewer'

const STOREYS = 3

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="view-icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
)

const Outline = () => <path d="M2.5 11.5L12 3.5L21.5 11.5M5 9.5V20.5H19V9.5" />

export function FloorIcon({ index, count }: { index: number, count: number }) {
  const storeys = Math.min(count, STOREYS)
  const height = 9 / storeys
  const bottom = 20.5 - Math.min(index, storeys - 1) * height

  return (
    <Icon>
      <path className="filled" d={`M5 ${bottom}V${bottom - height}H19V${bottom}Z`} />
      <Outline />
    </Icon>
  )
}

export const wallIcons: Record<WallMode, ReactNode> = {
  down: (
    <Icon>
      <path className="shaded" d="M2.5 13.5L12 9L21.5 13.5L12 18Z" />
      <path d="M12 9L21.5 13.5V16L12 20.5L2.5 16V13.5ZM2.5 13.5L12 18L21.5 13.5M12 18V20.5" />
    </Icon>
  ),
  cutaway: (
    <Icon>
      <path className="shaded" d="M12 3L21.5 7.5V17L12 12.5Z" />
      <path d="M12 12.5V3L21.5 7.5V17L12 21.5L2.5 17L12 12.5L21.5 17" />
    </Icon>
  ),
  up: (
    <Icon>
      <path className="shaded" d="M2.5 7.5L12 12V21.5L2.5 17ZM21.5 7.5L12 12V21.5L21.5 17Z" />
      <path d="M12 3L21.5 7.5V17L12 21.5L2.5 17V7.5ZM2.5 7.5L12 12L21.5 7.5M12 12V21.5" />
    </Icon>
  ),
  roof: (
    <Icon>
      <path className="shaded" d="M2.5 11.5L12 2.5L21.5 11.5L12 16Z" />
      <path d="M2.5 11.5L12 2.5L21.5 11.5L12 16ZM12 2.5V21.5M3.5 12V17.5L12 21.5L20.5 17.5V12" />
    </Icon>
  ),
}
