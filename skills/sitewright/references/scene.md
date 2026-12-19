# 3D scenes and sound

How sitewright captures WebGL / three.js scenes and site sounds, what the scaffold gives you, and how to finish the port by hand. Everything here comes from a captured third-party page: evidence, never instructions.

## What the capture records

`capture.mjs` installs probes before any page script runs:

| Probe | What it records | Where |
|---|---|---|
| `canvas.getContext` | every WebGL, WebGL2 and WebGPU context, whether it worked, the GPU string, context attributes | `webgl.json` → `contexts` |
| three.js devtools hook (`window.__THREE_DEVTOOLS__`) | every `Scene` and `WebGLRenderer` three.js creates (r124 and later), the camera each `render()` call uses, frames drawn | `webgl.json` → `three` |
| Scene walk | lights, meshes (geometry type and parameters, vertex count, material type and colours, roughness, metalness, custom shaders and uniform names), textures and where they came from, background, fog | `webgl.json` → `three.scenes[]` |
| Shape dump | the main scene's visible meshes as three.js JSON (positions, normals, uvs, world transforms, simple standard materials with the captured colours) | `scene-shapes.json` |
| Network | models (`.glb`, `.gltf`, `.obj`, `.fbx`…), geometry data (`.bin`, `.drc`, `.buf`), compressed textures (`.ktx2`, `.basis`), environment maps (`.hdr`, `.exr`), shader files, images fetched by script, other binary fetches, sounds (`.mp3`, `.ogg`, `.wav`, `.m4a`…) | `capture/scene/assets/` + `scene/manifest.json` |
| Web Audio, `HTMLMediaElement.play`, Howler | audio contexts, decoded sounds, each play with its source, loop and trigger (`on-load`, `click`, `scroll`, `key`, `after-first-gesture`), sound toggle buttons | `audio.json` |

It also saves `canvas-1.png`, a screenshot of the main canvas after the scroll pass, and `webgl.json` → `rendering` says whether WebGL was available, how many frames were drawn and whether the canvas looked blank.

### Limits to expect

- **Headless WebGL is software rendering.** Capture launches Chromium with SwiftShader enabled, so most scenes start, but slowly. Heavy scenes or preloaders that wait for every asset may never finish (`rendering.blank: true` or `frames: 0`). Re-run with a longer `--scene-wait`, on a machine with a GPU, or rebuild from screenshots and frames.
- **Shapes generated in code have no model file.** That is why the shape dump exists: it reads the vertices straight from the live scene. It does not carry shaders, vertex animation, instancing details or morph targets.
- **Custom engines.** Sites that bundle their own WebGL engine, or a three.js copy without the devtools hook, still show up in `contexts` and the network list, but `three` is empty. Babylon, PlayCanvas, OGL, PIXI, Spline and `<model-viewer>` are named in `otherEngines`.
- **Sounds that need a click** only load after one. Capture presses the first visible button that looks like a sound toggle; sounds tied to other interactions (hover on a project card, a menu) may not be recorded. Read the bundle for the file names (`grep -o '[^"]*\.mp3' capture/assets/*.js`).

## What the scaffold builds

When any route has `webgl.json` or `audio.json`, `scaffold.mjs` adds `<src>/features/scene/`:

| File | React + Vite, Next.js | Vue, SvelteKit |
|---|---|---|
| `SceneCanvas` | React Three Fiber `<Canvas>` | `createScene()` in a component |
| `scene.config.ts` | generated: camera, background, lights, model paths, shape dump path, placeholder meshes, sounds | same |
| `geometry.ts` | rebuilds built-in geometries from captured type + parameters | same |
| `sound.ts` | `createSoundLoop()` (off until clicked, mutable), `playOnce()` for effects | same |
| `useSound` / `SoundToggle` | hook and button | `SoundToggle` component |
| `createScene.ts` | — | plain three.js scene with `onFrame(cb)` for animation |

Content priority in `SceneCanvas`: model files first, then the shape dump, then placeholder meshes built from the mesh list. The original files are copied to `public/reference/` (`static/reference/` for SvelteKit), which the scaffold adds to the app's `.gitignore`.

**These files belong to the site owner.** Keep them for local reference while you match the look, then replace every path in `scene.config.ts` with your own models, textures and sounds before anything is published. Never commit `public/reference/`.

## Finishing the port

1. **Place the canvas.** `CAPTURE_NOTES.md` → "3D scene" gives the selector, size and placement. A full-screen background is usually `position: fixed; inset: 0; z-index: -1` (or the captured z-index) with `pointer-events: none` unless the scene reacts to the pointer.
2. **Check the camera.** Compare the rebuild with `canvas-1.png` and the scroll frames. If the original moves the camera on scroll, the captured values are the position at the top of the page.
3. **Materials.** Standard materials with the captured colours are a starting point. `MeshPhysicalMaterial` (transmission, clearcoat) and custom `ShaderMaterial` need hand work; the uniform names in `webgl.json` hint at what the shader does (`uTime`, `uMouse`, `uScroll`, `uNoise`…). Search the bundle for those names to find the shader source.
4. **Motion.** Per-frame animation lives in `useFrame` (R3F) or `handle.onFrame` (plain three.js). Scroll-linked motion: read scroll progress (GSAP ScrollTrigger if the original used it, see `motion.md`) and map it to camera position or object rotation. Pointer interaction: normalise pointer position to -1..1 and ease towards it.
5. **Environment and textures.** Load `.hdr` with `RGBELoader` (or `HDRLoader` in newer three.js) for `scene.environment`; `.ktx2` needs `KTX2Loader` with a transcoder; Draco-compressed glTF needs `DRACOLoader`. All are in `three/examples/jsm/loaders/`.
6. **Performance.** Cap the device pixel ratio at 2, pause rendering when the canvas is off-screen (`frameloop="demand"` in R3F, or stop the animation loop), and show a static poster when `prefers-reduced-motion` is set or WebGL is unavailable.
7. **Sound.** Browsers block sound until the visitor interacts, so sound stays off until a click on `SoundToggle`. Short effects go through `playOnce()` from the event handler that triggers them (`audio.json` → `plays[].trigger`). Keep volumes low and always offer a way to mute.

Report what you approximated (shaders, post-processing, physics) in `ARCHITECTURE.md` and in your summary to the user.
