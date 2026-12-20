# Interior Designer project

This folder is a 3D model of a space. A browser tab with Interior Designer has it open and renders `scene.js` live. Every time a file in this folder changes, the tab reloads the model within a second.

You are the editor. The person only looks: they orbit the camera, click objects and pin notes. They talk to you, not to the app.

## The contract

- `scene.js` is an ES module. Its default export is a `THREE.Object3D` (usually a `THREE.Group`), or a function, sync or async, that returns one.
- Import three.js as `import * as THREE from 'three'`. Add-ons come from `three/addons/...`, for example `import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'`. Both are the viewer's own copy, three.js r187.
- Split the model into as many files as you like and import them with relative paths, such as `import { sofa } from './furniture/sofa.js'`. Any `.js` or `.mjs` file in the folder can be imported.
- Load assets relative to the module: `new URL('./assets/oak.jpg', import.meta.url)`. Textures, `.glb` models and anything else in the folder are served this way.
- Nothing loads from the internet: the app blocks it. To use a package, texture or model from the web, download it into the folder and import it from there.
- Don't create a renderer, camera, controls, ground, sky or the main lights. The viewer owns those. Every mesh casts and receives shadows unless you set `userData.shadow = false` on it.
- You may add small lights, such as a `THREE.PointLight` inside a lamp. Leave `castShadow` off on them.

## Units and axes

- 1 unit is 1 metre. Y is up and the floor is at y = 0.
- −Z is north, the top of the plan. +X is east.
- The grid squares are 1 m.

## Names

Give every object the person might talk about a `name` that says what it is and its size in centimetres, like `Sofa 220×95` or `Kitchen – wall N`. The viewer shows the name when they click it, and lists every named object in `.studio/status.json`. Group the parts of one thing in a `THREE.Group` and name the group, not the parts.

## Conventions the viewer understands

Set these in `userData`. They switch on features in the viewer, and nothing else depends on them.

- `userData.level = 0` on everything of the ground floor, `1` for the first floor, and so on. Set it on a group and its children follow. With more than one level the person gets a floor switcher, and choosing a floor hides the ones above it. Put a roof on the level above the top floor. Name a level for the switcher with `userData.levelName`, such as `'Roof'`, on the object that sets its `level`.
- `userData.wall = true` on walls, and on anything that should hide with them: windows, doors, frames, skirting, pictures on the wall. The person can then cut the walls down like in The Sims: all of them, or only the ones facing the camera. Build each wall from its floor upwards as a closed mesh.

## The loop

After each edit, wait until `.studio/status.json` is newer than your edit, then read it. It is written last, after the pictures.

- `.studio/status.json`: `ok`, the `error` with its `file`, `line` and `column` when the model failed, anything the model logged with `console.log`, and the centre and size of every named object in metres. The size is measured along the object's own axes, so a sofa turned 90° still reads 2.2 × 0.95.
- `.studio/view.png`: what the person sees right now. It also updates when they move the camera.
- `.studio/overview.png`: the whole model from above at an angle, the same every time.
- `.studio/top.png`: the plan, straight from above, with north at the top and the walls cut at 1.2 m.
- `.studio/selection.json`: the object the person last clicked, and the exact point on it.

Look at the pictures after every change. Fix what looks wrong before you report back.

When the model fails, the viewer keeps showing the last version that worked and shows the error to the person too.

## Notes from the person

`notes.json` holds the notes the person pinned in the model, as an array. Each has its `text`, the point `at` (x, y, z) it is pinned to, and the `object` it was pinned on. When the person asks you to work through their notes, do what each one says, then remove it from the array. The pin disappears from their screen.

## History

Every version that renders is saved in `.studio/history/`, so the person can look back and restore one. Don't edit that folder.

## Making it look good

- Model real sizes. A sofa seat is about 42 cm high, a dining table 74 cm, a kitchen counter 90 cm, a door 90 × 210 cm, and walls are usually 10 to 30 cm thick.
- Prefer `THREE.MeshStandardMaterial` with a real `roughness`. Use soft, natural colours: warm whites, oak, linen, stone.
- Round edges on soft things with `RoundedBoxGeometry`.
- Reuse materials and geometries instead of making new ones per mesh.
- Name the important things, and keep the hierarchy shallow.
