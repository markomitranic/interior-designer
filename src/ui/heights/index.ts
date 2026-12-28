import corgi from './corgi.svg'
import goat from './goat.svg'
import man from './man.svg'
import person from './person.svg'
import robot from './robot.svg'

const CLOSE = 10

const creatures = [
  { name: 'Robot vacuum', tall: 15, picture: robot },
  { name: 'Corgi', tall: 30, picture: corgi },
  { name: 'Goat', tall: 100, picture: goat },
  { name: 'Person', tall: 176, picture: person },
  { name: 'Man', tall: 200, picture: man },
]

const nearest = (height: number) => creatures.toSorted((a, b) => Math.abs(a.tall - height) - Math.abs(b.tall - height))[0]

export function creatureAt(height: number) {
  const creature = nearest(height)
  return Math.abs(creature.tall - height) <= CLOSE ? creature : undefined
}

export const bodyAt = (height: number) => nearest(height).picture
