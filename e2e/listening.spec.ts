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
  copyFileSync('src/folder/check.sh', join(root, '.studio/check'))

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
    check(limit = 10) {
      const script = spawn('sh', ['.studio/check', String(limit)], { cwd: root })
      let said = ''
      script.stdout.on('data', chunk => { said += chunk })
      return new Promise<{ said: string, code: number | null }>(resolve => script.on('close', code => resolve({ said, code })))
    },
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

test('the agent gets the person’s view right before the message it belongs to, also for one sent while it works', async () => {
  const { listen, say, write } = project({ 'notes/1/1-you.md': 'Make this green\n', 'notes/1/1.0-view.json': '{"selected":["Sofa"]}\n' })

  expect(await listen()).toMatch(/--- 1\.0-view\.json\n\{"selected":\["Sofa"\]\}\n--- 1-you\.md\nMake this green[^]*open the newest picture/)

  write('notes/1/2-you.md', 'And this')
  write('notes/1/2.0-view.json', '{"selected":["Chair"]}\n')
  expect(say()).toMatch(/--- 2\.0-view\.json\n\{"selected":\["Chair"\]\}\n--- 2-you\.md\nAnd this/)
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

const status = (ok: boolean) => JSON.stringify({ renderedAt: 'now', ok, errors: ok ? [] : [{ message: 'Too wide' }], alwaysRemade: [], objects: ['Sofa'] }, null, 2)

test('a check waits until the app has read the agent’s last save, and hands over what it found', async () => {
  const { check, has, remove, write } = project({ '.studio/status.json': status(true) })
  const checked = check()
  await expect.poll(() => has('.studio/check.request')).toBe(true)
  write('.studio/status.json', status(false))
  remove('.studio/check.request')

  const { said, code } = await checked
  expect(code).toBe(1)
  expect(said).toContain('Too wide')
  expect(said).not.toContain('Sofa')
})

test('a check of a model without errors succeeds', async () => {
  const { check, has, remove } = project({ '.studio/status.json': status(true) })
  const checked = check()
  await expect.poll(() => has('.studio/check.request')).toBe(true)
  remove('.studio/check.request')
  expect((await checked).code).toBe(0)
})

test('a check that gives up doesn’t end another one', async () => {
  const { check, has } = project({ '.studio/status.json': status(true) })
  const other = check(4)
  expect((await check(1)).code).toBe(2)
  expect(has('.studio/check.request')).toBe(true)
  expect((await other).code).toBe(2)
})

test('a check gives up when no tab has the project open', async () => {
  const { check } = project({ 'scene.ts': 'export default 1' })
  const { said, code } = await check(1)
  expect(code).toBe(2)
  expect(said).toContain('Without a tab')
})
