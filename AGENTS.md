# Working on Interior Designer

Read [`README.md`](README.md) for how the app works, and [`public/llms.txt`](public/llms.txt) before you touch the demo. That file is the guide every project gets as its `AGENTS.md`, and its standard is the bar for the demo in [`src/demo/`](src/demo) too: every new project starts as a copy of the demo, so whatever the demo gets away with, every agent after you will copy.

## True to life

**It is crucial, for this project and every other, that dimensions are accurate and true to life.** Every model is 1:1 with the real place: 1 unit is 1 metre, and nothing is scaled to look right.

- Sizes come from a tape measure, a drawing, a maker's page or a photo solved against a known size, never from what looks about right.
- Heights the app shows a person mean what they say. "Your height" is how tall the person is, and their eyes are at 93% of it ([`src/viewer/navigation.ts`](src/viewer/navigation.ts)).

## The demo

- A named product is that exact product. Use the maker's own model (IKEA's rotera endpoint in `llms.txt`, Herman Miller's planning files converted with Blender) and load it through `src/demo/models.ts`. Never swap in a lookalike, and never rename an object to hide a swap. When no model exists, build it from the maker's measured drawings and photos, and say what you couldn't match.
- Work in this order: shape and proportions, then clutter and composition, then light, and textures last.
- Research before you build. Find photos of the real product, the real style or the real kind of place, such as a Danish villa road or a 1970s Danish modernist house, and build to them. The owner's own house is a source only for what they point at.
- The model is the house and its plot. Everything beyond the property line sits in one group with `userData.type = 'backdrop'`, so Show everything frames the plot and not the neighbourhood.
- You own the framework. When a helper in `src/demo/shapes.ts`, the kit in `src/kit/` or the viewer can't do what a product needs, change it; don't settle for a rough likeness.

## Checking your work

- Look at what you built in the running app before you call it done. Open the demo room with "Try the demo room", which replaces its files from the bundle, and write `.studio/look.json` into the browser's private storage (the `Demo room` folder) to get close-ups, as the loop in `llms.txt` describes.
- Put every picture next to a real photo of the thing and list what differs. Assume it isn't good enough until nothing the owner would notice is left on that list. Praise the pictures don't earn costs trust.
- Do the owner's main request first, and work through their notes after. Remove a note only once a picture shows it done.
- The demo is type-checked with the app, and the app's own check has to pass it without a warning (`e2e/checking.spec.ts`).
- After you add or change a piece in the demo, run `bun run thumbnails`, which takes its Library thumbnails again.
- `bun run typecheck` and `bun run test` must pass.

## Changing the guide

An agent in a project never sees this codebase. The guide's third part, Technical documentation, is the only documentation it has, so every function in `src/kit/`, every `userData` flag and every file the app reads has to be explained there, with an example that runs.

When you change something an agent in a project relies on, such as the contract, the viewer's conventions or what the demo shows, update `public/llms.txt` in the same change.
