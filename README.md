# Pyro Empire

A browser-native 3D pyromusical simulator, firework choreography DAW, and waterfront shop tycoon built with **Three.js WebGPU (`three/webgpu` + `three/tsl`)**, **React**, **TypeScript**, and **Zustand**.

## Highlights
- **WebGPU + TSL Pyrotechnics Engine**: Selective HDR emissive bloom (`THREE.RenderPipeline`), blackbody cooling trails, velocity-stretched ribbons, volumetric burst-lit smoke, dynamic Manila Bay water reflections, and automatic WebGL 2 fallback.
- **Authentic SM Mall of Asia (MOA) Seaside Boulevard Venue**: Curved SM by the BAY waterfront seawall, PIPC VIP seated grandstand, animated SM MOA Eye Ferris wheel, SM Mall of Asia wings & glowing MOA Globe, SMX Convention Center, MOA Arena, and curved offshore PIPC barge arc — plus Montreal Old Port, Dubai Waterfront, Tokyo Sumidagawa, and Sydney Harbour.
- **FWsim-Style Horizontal Sequencer & Music Sync**: Multi-barge cue lanes, prefire lift-delay compensation (`launchTime = targetBreakTime - shell.riseTime`), W/V/Z comet slice emitters, single-layer 3D Philippine drone icons (Sampaguita, Salakot, Haribon Eagle, 8-Ray Sun, Three Stars, `PILIPINAS`), and hardware-clock audio sync (`audioContext.currentTime - trackStartTime`).
- **Offline Performance Video Exporter (Export MP4)**: Client-side, frame-accurate 30/60 FPS MP4 rendering (720p, 1080p, and Vertical 9:16) powered by WebCodecs + `mediabunny` with offline music + SFX mixing via `OfflineAudioContext` and automatic `MediaRecorder` WebM fallback.
- **Progressive Shop & Empire Loop**: Run your waterfront firework boutique with physical shelf stocking, customer checkout, custom combo crafting, staff upgrades, and international PIPC-style competitions.

## Key Controls
| Shortcut | Action |
| :--- | :--- |
| `1` – `5` | Switch camera angles (Promenade, Water Level, Aerial, Barges, Inside Shop) |
| `H` / `Esc` | Toggle Clean Capture Mode (hide all UI overlays) |
| `F3` | Toggle live FPS, spark/smoke pool & audio-drift diagnostics |
| `Space` | Play / Pause active firework show |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo cue edits inside the Timeline Sequencer |
| `W A S D` + Mouse | Walk / Free-Fly around Seaside Boulevard and inside your shop |

## Local Development
```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## Pairing Local MP3 Tracks
No copyrighted audio files are bundled in this repository. Open **Shows → Pyromusical / Presets** and click **Pair MP3** on any show (such as *Piliin Mo Ang Pilipinas — Kasaysayan at Liwanag*) to load your own local `.mp3` / `.wav` file client-side for beat-locked playback and offline MP4 export.

## Offline MP4 Video Export
Open **View/Settings → Export MP4 Video (Offline)** or click **Export MP4** in the Timeline Sequencer toolbar. Exports run 100% locally in your browser with zero server cost using WebCodecs H.264/AAC via `mediabunny` (automatically falling back to `MediaRecorder` WebM on browsers without WebCodecs).

## Deploying to Vercel
Push this repository directly to GitHub and import it in Vercel with default Vite settings (`npm run build`, output directory `dist`). `vercel.json` is pre-configured with SPA rewrites, immutable `/assets/*` caching, and WebGPU/blob-compatible security headers.
