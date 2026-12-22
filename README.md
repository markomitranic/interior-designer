# Interior Designer

A free 3D studio for your home where your AI does the modelling.

Your project is a folder on your computer. Your AI (Claude Code, Codex, Cursor, anything that edits files) writes plain three.js into it, and this page renders the folder live as it works. You fly around the model, click things, pin to-dos and rearrange the furniture yourself, from above or in 3D, and the page writes what you see and do back into the folder for the AI to read. No accounts, no server, nothing leaves your computer.

## How a project works

```
my-living-room/
  AGENTS.md      the guide for agents, rewritten every time the project opens
  CLAUDE.md      points Claude Code at AGENTS.md
  scene.js       export default a THREE.Object3D
  layout.json    where every piece of furniture stands and how it is turned, which pieces are grouped, copied or in storage, and how far lamps are dimmed
  room.js …      the sample room's other files; a new project starts as a copy of the demo
  notes.json     the person's to-dos for the agent, pinned in the model
  .studio/       written by the page: status.json, view.png, overview.png, top.png, selection.json, history/
```

- The page reads the folder with the File System Access API, so it needs a Chromium browser. In Brave, turn on `brave://flags/#file-system-access-api`.
- A service worker serves the folder to the page, so `scene.js` can import other files and load textures by relative path. An import map gives projects the page's own copy of three.js and its add-ons.
- Projects also import the building kit from `interior-designer` ([`src/kit/`](src/kit)). `house` turns a plan of walls, doors, windows and floors into geometry, so agents describe a wall instead of modelling its surfaces. `decide` builds open decisions. Materials stay in the project.
- A worker polls the folder, and every change reloads the model. After each render the page writes the pictures and `status.json`, which carries errors with their file and line.
- `scene.js` builds each piece of furniture at the origin, and `layout.json` places it by name. Moving something while planning rewrites `layout.json`, so the person and the agent edit the same file. A change to `layout.json` alone moves the pieces without rebuilding the model, and a run of such changes shares one History entry.
- The tabs beside the model hold two modes. Explore puts the person inside the house at eye height, for walking around and saving renders: a click hands the mouse to the view, and `Esc` gives the cursor back. Every other tab is for planning, with the same cursor: select, move, turn, copy, stow and dim. Storage lists the furniture. To-dos lists what the person pinned for the agent, and clicking one flies there. Decisions compares the options that are still open. Help, at the bottom, has the homepage's steps, the shortcuts and the history.
- Storage lists every piece in `layout.json`. A stowed piece is an ordinary piece with `"stowed": true`, and a copy is an entry with `"copyOf"`, so agents fill the library the same way they furnish the room. Pieces describe themselves with `userData.about`.

[`public/llms.txt`](public/llms.txt) is the contract with the agent. The app writes it into every project as `AGENTS.md` each time the project opens, replacing whatever was there, so a downloaded project can't swap in its own AGENTS.md or CLAUDE.md.

## Development

```sh
bun install
bun run dev          # http://localhost:5317
bun run typecheck
bun run test         # Playwright, reusing the dev server if it runs
```

To test the production build, run `bun run build && bunx vite preview --port 5318`, then `PORT=5318 bun run test`.

The tests can't click the browser's folder picker, so they hand the app a folder from the browser's private storage instead. Everything after the picker runs the same code as with a folder on disk, and the tests play the agent by writing files into that folder.

## Deploying

It is a static site. On Vercel, import the repository and keep the defaults: `vercel.json` sets the build. It also keeps the service worker uncached, caches the hashed bundles for a year, and forbids embedding the app in other sites, since it can edit folders on the person's disk.

## Credits

The demo's trees are grown with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, and their leaves are made from its textures (MIT; the licence travels inside each `tree-*.glb`). Their bark comes from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0).
