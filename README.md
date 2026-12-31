# SPYDR VIDEO ENGINE V0.2

Mobile-first procedural 3D animation editor for Android + Termux, with a true vertical Instagram Reel export path.

## V0.2 features
- Three.js 3D viewport with touch orbit and zoom.
- Procedural block-style Noob character with corrected leg/ground alignment.
- Editable shirt and pants colors.
- Idle, walk, run and jump animation.
- Character X/Z position and scale controls.
- 3/4 cinematic, front and side preview camera presets.
- Roblox town and studio environments.
- 6, 10, 15 or 30 second shot duration.
- Timeline scrubbing and playback controls.
- Dedicated export renderer and camera at **720×1280 (9:16), 24 FPS**. Export framing is independent of the phone's preview viewport.
- Browser recording to WebM.
- Real physics (cannon-es): gravity, collisions, and friction/bounce for spawned props and story-JSON objects. Boxes spawned from the hierarchy panel drop and land; floors/walls are static and catch things; dragging a physics object with the gizmo hands it back to gravity on release. A story prop opts in with `"physics": { "dynamic": true, "mass": 1 }`.

## Install on Android (Termux)

```bash
pkg update -y && pkg upgrade -y
pkg install -y python nodejs-lts ffmpeg unzip
cd ~/SPYDR-VIDEO-ENGINE
npm install
python -m http.server 8000 --bind 127.0.0.1
```

Open Chrome and visit `http://127.0.0.1:8000`. Keep the Termux server running while using the editor.

## Export to MP4

Tap **Export Reel**. The browser downloads `spydr-reel-9x16.webm`.

Convert it to an Instagram-compatible MP4 in Termux (run from the folder containing the WebM file):

```bash
ffmpeg -i spydr-reel-9x16.webm -vf "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1" -c:v libx264 -preset ultrafast -crf 23 -pix_fmt yuv420p -r 24 -movflags +faststart spydr-reel-9x16.mp4
```

The WebM export itself is rendered at 720×1280. The scale/pad step ensures the MP4 has even dimensions and the correct vertical frame.

## Current limitations
- This is a procedural 3D animation editor, not yet an AI story-to-video generator.
- One character and one continuous shot per export.
- No project save/load, multiple scene sequencing, voice or music yet.
- WebGL and browser MediaRecorder support are required. Long/high-quality exports depend on browser and device performance.
