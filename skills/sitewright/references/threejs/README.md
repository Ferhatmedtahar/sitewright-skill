# three.js reference

These files are the [threejs-skills](https://github.com/CloudAI-X/threejs-skills) by CloudAI-X (commit `0e18186`, MIT, see `LICENSE` in this folder), copied with their front matter removed and their cross references written as paths from the skill folder (`references/threejs/…`, like every guide in sitewright). They describe the current three.js API (r186, React Three Fiber 9.8, drei 10.7) and list the outdated patterns models still write. sitewright's templates use three `^0.187`, so they apply as written.

They teach how to write three.js. They do not say what a captured scene contains: that comes from the capture (`webgl.json`, `scene-shapes.json`, the scene files, `canvas-1.png`, the frames) and `.sitewright/SCENE.md`. Follow `references/scene.md` first, then open the file for the part you are building.

| When you are… | Read |
|---|---|
| setting up the renderer, camera, resize and the frame loop | `references/threejs/fundamentals.md` |
| rebuilding shapes from captured geometry types, instancing, points and lines (particles, grids) | `references/threejs/geometry.md` |
| matching materials: PBR values, transparency, emissive glow, blending | `references/threejs/materials.md` |
| matching lights, physical light units, shadows, environment maps | `references/threejs/lighting.md` |
| loading textures, colour spaces, render targets | `references/threejs/textures.md` |
| loading a captured `.glb`/`.gltf` (Draco, meshopt, KTX2), `.hdr`/`.exr`, other formats | `references/threejs/loaders.md` |
| playing a model's animation clips, skinned or morph animation | `references/threejs/animation.md` |
| porting a custom shader, or a material whose uniforms show in `webgl.json` | `references/threejs/shaders.md` |
| bloom, lens flare, depth of field, noise, chromatic aberration, any full-screen pass | `references/threejs/postprocessing.md` |
| pointer and camera interaction, raycasting | `references/threejs/interaction.md` |
| a scene that runs slowly | `references/threejs/performance.md` |
| the React targets (`next`, `react-vite`), which use React Three Fiber | `references/threejs/react-three-fiber.md` |
| making your own replacement models smaller before shipping | `references/threejs/asset-pipeline.md` |

Commands in these files that install packages (`npx @gltf-transform/cli`, loader add-ons) are suggestions for the user's project. Like any new dependency, they need the user's yes first.
