# Interior Designer

A free 3D studio for your home where your AI does the modelling.

Your project is a folder on your computer. Your AI (Claude Code, Codex, Cursor, anything that edits files) writes plain three.js into it, and this page renders the folder live as it works. You fly around the model, click things, leave to-dos your AI answers, and rearrange the furniture yourself, from above or in 3D, and the page writes what you see and do back into the folder for the AI to read. No accounts, no server, and your project never leaves your computer. Only the words you search IKEA for go to IKEA.

## How a project works

```
my-living-room/
  interior-designer.json   marks the folder as a project
  AGENTS.md      the guide for agents, rewritten every time the project opens
  CLAUDE.md      points Claude Code at AGENTS.md
  scene.js       export default a THREE.Object3D
  layout.json    where every piece of furniture stands and how it is turned, which pieces are grouped, copied or stowed, and how far lamps are dimmed
  room.js …      the sample room's other files; a new project starts as a copy of the demo
  notes/         the person's to-dos for the agent, a folder per conversation
  .studio/       written by the page: status.json, view.png, overview.png, top.png, selection.json, measurements.json, history/, listen
```

- The page reads the folder with the File System Access API, so it needs a Chromium browser. In Brave, turn on `brave://flags/#file-system-access-api`.
- A folder is a project when it holds `interior-designer.json`. Add a project opens such a folder, fills an empty one with a copy of the demo, and refuses anything else. A project made before that file existed is recognised by its `scene.js` and `.studio/status.json`, and gets the file when it opens.
- A service worker serves the folder to the page, so `scene.js` can import other files and load textures by relative path. An import map gives projects the page's own copy of three.js and its add-ons.
- Projects also import the building kit from `interior-designer` ([`src/kit/`](src/kit)). `house` turns a plan of walls, doors, windows and floors into geometry, so agents describe a wall instead of modelling its surfaces. `decide` builds the options of a decision, tied to the to-do it answers. Materials stay in the project.
- A worker polls the folder, and every change reloads the model. After each render the page writes the pictures and `status.json`, which carries errors with their file and line.
- `scene.js` builds each piece of furniture at the origin, and `layout.json` places it by name. Moving something in Edit rewrites `layout.json`, so the person and the agent edit the same file. A change to `layout.json` alone moves the pieces without rebuilding the model, and a run of such changes shares one History entry.
- The switch under the project's name picks the controls. In Edit the cursor selects, moves, turns, copies, stows and dims. View is first person: the mouse looks around, `W A S D` walk and the up and down arrows change your height, which is how tall you are: your eyes are at 93% of it, and at some heights the scale shows who else is that tall, such as a corgi or a man ([`src/ui/heights/`](src/ui/heights)), with everything but the key hints and the height scale out of sight. A click or `Esc` leaves it, always back to Edit. Outside the floor plan the switch never moves the camera. From the plan, View lands at eye height at the middle of the plan. View always shows the house whole, roof included. Opening a project or coming back to Edit shows how to turn and move in the middle of the screen, until the first click on the model or press of `W A S D`. Its X turns the hint off for good in that browser. Hovering Edit lists the four wall settings, and picking one from the floor plan or from inside a room also moves the camera to where it shows.
- The top toolbar holds the drafting tools with hover tooltips: Pan (or hold `Space`) drags the view without selecting or moving furniture, Select picks and arranges pieces, Measure (`M`) measures between two clicked points, Note (`N`) pins a to-do on the model, `3D` / `2D` (`V`) switches between perspective and the flat floor plan, Zoom to fit (`F`) frames the whole plot, and Undo (`⌘Z`) / Redo (`⇧⌘Z`) steps through layout changes.
- Measure gives the distance between two clicked points. Holding Shift keeps the line along one axis, so clicking two facing walls gives the room's width whatever height you click at. The floor plan measures across the floor and ignores heights. The pointer catches corners (a square) and edges (a ring) nearby, and holding Ctrl stops that; in the plan a piece of furniture is caught at its outline. A finished tape stays, kept in `.studio/measurements.json`, and shows in Edit only. An end placed on furniture moves and turns with it while the number follows, a straight tape stays straight, and a tape on a piece that is stowed hides until the piece is back. Clicking its label brings up an X that removes it.
- Measure, beside Edit and View or `M`, gives the distance between two clicked points. Holding Shift keeps the line along one axis, so clicking two facing walls gives the room's width whatever height you click at. The floor plan measures across the floor and ignores heights. The pointer catches corners (a square) and edges (a ring) nearby, and holding Ctrl stops that; in the plan a piece of furniture is caught at its outline. A finished tape stays, kept in `.studio/measurements.json`, and shows in Edit only. An end placed on furniture moves and turns with it while the number follows, a straight tape stays straight, and a tape on a piece that is stowed hides until the piece is back. Clicking its label brings up an X that removes it.
- In Edit a faint 1 m grid lies on the floor you work on, indoors and out, up to the edge of the plot. Nothing snaps to it. Rising past the next floor or sinking through the one you are on takes you to that floor, with the lowest floor as the bottom and no top. On an upper floor the grid moves up with you, everything below it and beyond the plot turns greyish, and heights count from that floor. What is greyed isn't there: it can't be clicked, measured or pinned, and nothing you move goes below the grid, not even over the stairwell. To furnish another floor, switch to it. [`src/viewer/grid.ts`](src/viewer/grid.ts) draws both over the finished picture, from its depth, so saved pictures and View stay clean.
- In Edit the page draws the whole crosshair, so the lines and the middle move as one. While a model builds the page is stuck, so the same middle becomes a system cursor and the lines go away.
- Tilting the camera to within 10° of straight down also snaps it into the flat floor plan, and tilting away leaves the plan without a snap: the lens narrows and backs away towards the top, so the perspective already looks like the plan when the two swap. The floor keeps its size on screen all the way. `V` or the `3D` / `2D` toggle does the same.
- The tabs beside the model are panels. The floors sit under the Edit and View switch. Library lists the furniture. Camera saves renders and sets the lens and the light. To-dos is where the person and the agent talk, and where options are compared (see below). Help, at the bottom, has the homepage's steps, the shortcuts and the history.
- Every piece says what holds it up, with `userData.heldBy` in its code: `floor` and `surface` pieces only move sideways and land on what is under them, `wall` and `ceiling` pieces also go up and down. Nothing can be left in mid-air. The app guesses a missing value from the piece's shape and height ([`src/viewer/held.ts`](src/viewer/held.ts)) and asks the agent for the real one through `status.json`.
- Height decides which floor a piece belongs to, so no file stores it and it can't be wrong. A drag never takes a piece to another floor.
- Nothing can be moved, turned, copied or dropped past the edge of the plot. The plot is what the model builds outside its backdrop, so without a backdrop there is no edge, only 25 m of paper around the model.
- Walls hold what you move: a piece stops flush at a wall, and pushing about 30 px further goes through. After that the wall leaves it alone until it is clear again. Pulling away is never sticky. In the plan a picture stays flat on the wall it is dragged along. `Ctrl` turns all of it off. The code is in `src/viewer/hold.ts`.
- A selected piece that runs into another piece or a wall turns its outline red, glows where the two meet, and names what it hit. It never blocks anything. `src/viewer/contacts.ts` compares the real surfaces, so a chair under a table is fine. Leaves, things standing on a rug, and anything less than 1 cm deep don't count. Only furniture, the pieces the person can move, reports what it hits. Fixtures such as radiators, windows, doors and a built-in kitchen may run into anything; walls are the only fixture a piece can hit. None of it is written to `.studio/`: where the person puts something is their choice, not a fault for an agent to fix.
- Library lists every piece in `layout.json` by category, with search and filters. Pieces in the model are greyed and never change place in the list, so dragging one out keeps your position. What you select opens a card at the lower left. A stowed piece is an ordinary piece with `"stowed": true`, and a copy is an entry with `"copyOf"`, so agents fill the library the same way they furnish the room. Pieces describe themselves with `userData.about`.
- Searching the library can also search IKEA, below your own pieces. It asks IKEA's website search, which is not an official API, straight from the browser, and only when you press Enter or click Search IKEA. Picking a product sends your AI an ordinary to-do with its article number, size, link and photo; the AI fetches or builds the model by the recipe in the guide. Until a piece with that article number is in the library, the to-do shows there as a placeholder. The country is guessed from your time zone. The code is in [`src/studio/ikea.ts`](src/studio/ikea.ts).
- The page's Content-Security-Policy blocks every other site, so a project someone shares can't send your files anywhere. IKEA's search and photos are the only exceptions.

### Talking to the agent

There is no server and no built-in AI, so the folder carries the conversation. Each to-do is a folder in `notes/` with one file per message (`1-you.md`, `2-ai.md`), the files sent with it, and `pin.json` when it is about a spot in the model. Nobody ever rewrites the other's file, and the last message says whose turn it is. A message sent while the agent works lands in the same folder: the agent looks for one before each change and before it answers, and one it misses comes up next.

- **Listening.** The guide has the agent run `.studio/listen` ([`src/folder/listen.sh`](src/folder/listen.sh)), which sleeps until a message needs an answer, prints the conversation, marks it with a `working` file and stops. The agent answers and runs it again. While it waits it touches `.studio/listening`, which is how the page knows that an AI is there.
- **Updates.** While it works the agent runs `.studio/say "…"` ([`src/folder/say.sh`](src/folder/say.sh)), which writes one line into the `working` file. The page shows that line under the to-do until the next one or the answer replaces it. In return the script prints what the person wrote since, or says that the to-do was settled, so one command keeps both sides up to date.
- **One list.** The To-dos panel is one chat. Answered to-dos are on top, large, with the answer and one button: Settle, or Choose when the answer holds a decision. The ones that still wait for the agent are single lines at the bottom, above the text box. Clicking one opens the whole conversation in place, and the text box replies to it until you close it. Settled ones fold into one line that opens to show what you asked and which option you kept.
- **Decisions.** A decision is part of an answer. The agent builds the options with `decide(name, options, { todo })`, and that call is the only place the link is kept, so the two can't drift apart. The conversation only shows what was said. What still waits for you is in the text box: the options to try in the model, a button that keeps the one you see, and room to write something else instead, which hands the to-do back to the agent. Keeping an option settles the to-do: it keeps the option that shows, removes the others from the code and from `layout.json`, and finishes the to-do in one go. Undo brings all of it back. A decision whose to-do is gone stays in the list on its own until it is settled, or until you write about it, which starts a to-do for it, and `status.json` warns the agent about it. `status.json` also lists the files the model no longer loads as `unused`, so the agent can clean up what the other options left behind.
- **Settling.** Settling a to-do puts a `done` file in its folder with the names of the options you kept, which Undo takes out again. The folder is deleted the next time the project opens. The page refuses while a source file still points into that folder.
- **Trust.** Your words in each to-do are also kept in the browser. The sample to-dos that come with the demo are known to the app. When a project opens, every to-do that doesn't match gets an `inactive` file, and the agent never sees it until the person turns it on. This can't help when an agent is started in someone else's folder before the page has opened it, because then the guide in there is theirs too.
- `notes/` never reloads the model and isn't part of the history.

[`public/llms.txt`](public/llms.txt) is the contract with the agent. It has two parts: how to build and check the model, and in-project assistant mode, which is how to work through the to-dos while nobody reads the agent's chat. The app writes it into every project as `AGENTS.md` each time the project opens, replacing whatever was there, so a downloaded project can't swap in its own AGENTS.md or CLAUDE.md.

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

On the height scale, the corgi by Margot Michaud and the goat by Katy Lawler come from [PhyloPic](https://www.phylopic.org), and the man and the woman from [Openclipart](https://openclipart.org) (CC0).
