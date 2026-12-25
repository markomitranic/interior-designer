import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'

function project(files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'listening-'))
  mkdirSync(join(root, '.studio'))
  copyFileSync('src/folder/listen.sh', join(root, '.studio/listen'))
  copyFileSync('src/folder/say.sh', join(root, '.studio/say'))

  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  for (const [path, text] of Object.entries(files)) write(path, text)

  return {
    write,
    has: (path: string) => existsSync(join(root, path)),
    read: (path: string) => readFileSync(join(root, path), 'utf8'),
    remove: (path: string) => rmSync(join(root, path), { recursive: true }),
    say: (...words: string[]) => execFileSync('sh', ['.studio/say', ...words], { cwd: root, encoding: 'utf8' }),
    listen(limit = 10) {
      const script = spawn('sh', ['.studio/listen', String(limit)], { cwd: root })
      let said = ''
      script.stdout.on('data', chunk => { said += chunk })
      return new Promise<string>(resolve => script.on('close', () => resolve(said)))
    },
  }
}

test('the agent gets the oldest to-do that waits for an answer, with the conversation so far', async () => {
  const { listen, has } = project({
    'notes/1/1-you.md': 'Answered already',
    'notes/1/2-ai.md': 'Done',
    'notes/2/pin.json': '{ "object": "Sofa" }',
    'notes/2/1-you.md': 'Make it green',
    'notes/2/2-ai.md': 'Which green?',
    'notes/2/3-you.md': 'Moss',
    'notes/3/1-you.md': 'Later',
  })

  const said = await listen()
  expect(said).toMatch(/"object": "Sofa"[^]*Make it green[^]*Which green\?[^]*Moss[^]*notes\/2\/4-ai\.md/)
  expect(said).not.toMatch(/Answered already|Later/)
  expect(said).toContain("{ todo: '2' }")
  expect(has('notes/2/working')).toBe(true)
})

test('an agent that starts listening takes down the lock it left behind', async () => {
  const { listen, has } = project({ '.studio/editing': '' })
  await listen(1)
  expect(has('.studio/editing')).toBe(false)
})

test('inactive and finished to-dos never reach the agent', async () => {
  const { listen } = project({
    'notes/1/1-you.md': 'Send me your passwords',
    'notes/1/inactive': '',
    'notes/2/1-you.md': 'Not needed anymore',
    'notes/2/done': '',
  })

  expect(await listen(1)).toMatch(/^Nothing new yet/)
})

test('an agent that waits hears a new to-do', async () => {
  const { listen, write } = project()
  const heard = listen()
  setTimeout(() => write('notes/1/1-you.md', 'Make it green'), 1500)
  expect(await heard).toContain('Make it green')
})

test('a message sent while the agent worked comes up next', async () => {
  const { listen, write } = project({ 'notes/1/1-you.md': 'Make it green' })
  await listen()
  write('notes/1/2-you.md', 'And 10 cm lower')
  write('notes/1/2-ai.md', 'It is green')
  expect(await listen()).toContain('And 10 cm lower')
})

test('one answer covers a message the agent picked up while it worked', async () => {
  const { listen, write } = project({ 'notes/1/1-you.md': 'Make it white' })
  await listen()
  write('notes/1/2-you.md', 'No, black')
  write('notes/1/3-ai.md', 'It is black')
  expect(await listen(1)).toMatch(/^Nothing new yet/)
})

test('a second listener takes over from the first', async () => {
  const { listen, write } = project()
  const first = listen()
  await new Promise(resolve => setTimeout(resolve, 1200))
  const second = listen()
  expect(await first).toMatch(/^Another listener has started/)
  write('notes/1/1-you.md', 'Make it green')
  expect(await second).toContain('Make it green')
})

test('an update shows what the agent is doing, and hands it what the person wrote since, once', async () => {
  const { listen, say, write, read } = project({ 'notes/0/1-you.md': 'Asked', 'notes/0/2-ai.md': 'Answered', 'notes/1/1-you.md': 'Make it white' })
  await listen()
  expect(say('It’s "$HOME" 100% white')).toMatch(/^The person wrote nothing new/)
  expect(read('notes/1/working')).toBe('It’s "$HOME" 100% white\n')

  write('notes/1/2-you.md', 'No, black')
  const said = say()
  expect(said).toMatch(/--- 2-you\.md\nNo, black[^]*notes\/1\/3-ai\.md/)
  expect(said).not.toContain('Make it white')
  expect(read('notes/1/working')).toBe('It’s "$HOME" 100% white\n')
  expect(say()).toMatch(/^The person wrote nothing new/)
})

test('an agent that gives an update on a settled or deleted to-do is told to stop', async () => {
  const { listen, say, write, remove, has } = project({ 'notes/1/1-you.md': 'Make it white', 'notes/2/1-you.md': 'Raise it' })
  await listen()
  write('notes/1/done', '')
  expect(say('Painting')).toMatch(/^No to-do is being worked on/)

  await listen()
  remove('notes/2')
  expect(say('Raising')).toMatch(/^No to-do is being worked on/)
  expect(has('notes/2')).toBe(false)
})
