# Arlo Studio • Carlo development preview

## Edit in the browser

Choose **Projects** and **Create project** for an empty timeline or play the included Afterglow example. Import a video, image or soundtrack from your device. Click a clip and press **S** to split or drag its edges to trim. The Layers panel controls motion, opacity, transitions, titles and sound. The Captions panel can import, edit and export SRT and VTT.

### Work on the timeline

- Choose **Media** to find a shot. Use **+** on a thumbnail to place a copy at the playhead or drag it to a time on the timeline. On smaller screens, **Media** opens below the player.
- Drag the ruler to scrub. Use the zoom buttons for short edits and **Fit timeline** to see the full film. On a phone, use the slider below the zoomed tracks to pan.
- Drag a clip or move either edge. **Snap** aligns to nearby cuts, captions and the playhead. Hold **Alt** for a precise adjustment. The button in a wide visual gap shifts the following shots left while keeping separate audio, text, overlays and captions in place. Zoom in to reveal the button in a short gap.
- Click a caption to edit its words. Drag the sides to change its timing. **Split** and **Delete** act on the selected caption. Click a clip to resume cutting footage.
- Select **Text** to add a title preset. Select a title on the timeline and drag it in the paused browser preview to position it. Choose **Transitions** to apply an entrance to the selected visual clip. Overlap the shots for a transition between them.
- Use the eye and speaker icons beside a track to control visibility or audio. A video's own sound is controlled separately under **Layers**. Choose **Output** for export settings.

The browser app stores your imported media and drafts in IndexedDB for the current browser profile and exact site address. It does not upload footage or sync projects to a server. Opening another deployment URL, clearing site data or using private browsing can hide or remove drafts. Choose **Projects → Back up project** to save a portable .arlo file with all imported media. Choose **Restore backup** to open a separate copy, even in another browser. Keep your backup private. **Save plan** downloads JSON metadata only.

Use **Export** to record a video in real time. Leave the tab visible and use **Download** when it finishes. Browser codecs and device performance determine which formats work and whether any frames drop. For frame-accurate renders use the local FFmpeg workflow below.

## Develop and test

From the repository root with Node 24 and npm installed, run

```sh
cd extensions/render-kit
npm ci
npm run dev:web
```

For a static build use `npm run build:web`. Vercel reads the root vercel.json and serves only extensions/render-kit/dist-web. It needs neither FFmpeg nor an API key. Use a development branch for preview deployments and keep main for releases.

For browser tests set ARLO_BROWSER to a Chromium executable, install FFmpeg and FFprobe, then run `npm run demo:make` and `npm run test:web` after the web build. Run `node scripts/timeline-test.ts` for timeline and touch controls. Run `npm test` for the local engine. Run `npm run demo:make`, `npm run build`, `npm run test:ui` and `node scripts/studio-test.ts` for the local workflow with FFmpeg and FFprobe.

## Start the local editor on Windows

1. Clone this repository or extract its ZIP into a writable folder on your computer, for example under Documents.
2. Install Node.js 24 with npm and FFmpeg with FFprobe. Check that `node -v`, `npm.cmd -v`, `ffmpeg -version` and `ffprobe -version` work in a new command window. Use an FFmpeg build with H.264 and AAC support.
3. Double-click **Start-Arlo.cmd**. Keep the internet connected for the first package install. After setup, the bundled editor and rendering tools can run offline.
4. Type **D** to explore Afterglow or **N** to start your project. For a landscape poem, choose **1** and enter the frame rate of your main video. Press Enter for 30 fps. Keep the command window open. If a browser does not open, copy the local address into Chrome or Edge.
5. When finished, wait for **Autosaved** or **Version saved**, download your exports and press Ctrl+C in the command window.

## Make a first edit

- Choose **Import media**. The first import replaces the placeholder title. Videos append in sequence. Images and audio start at the playhead, initially frame zero. Each imported asset is copied into the project folder. Keep enough free space for copies and temporary renders.
- Drag a clip to move it or drag its edges to trim. Click inside a clip and press **S** to split. **Delete** removes the selected layer. Use **Ctrl+Z** to undo. Trimming leaves a gap until you move the next clip. Scroll inside the timeline to find lower tracks.
- For spoken word, keep one continuous performance underneath the cutaways. Place silent cutaways above it using the Layers controls, and mute their original sound. Leave gaps in those upper layers where you want the poet visible. Import timed SRT captions in Captions and check the delivery against the voice.
- Click **Update preview** after editing to see a fresh render. The last preview stays visible during edits. Use **Output** to check the export range, choose MP4, then click **Export** and download the finished file.

## Recover and move projects

New project folders live in **%USERPROFILE%\\Arlo Studio**. A session writes a Draft file beside the source plan. **Save plan** creates a separate Edit version there and downloads a JSON copy. The JSON depends on its media. Back up the whole project folder. Imported copies may remain after undoing or removing a clip.

To resume, launch again and choose a recent number or **O** for a specific .render.json path. Browser refresh reopens the session's starting plan. For demo edits, use **O** and browse to the saved file under extensions/render-kit/demo. External projects also save alongside the opened file.

## Scope and checks

This is a local browser editor with a Windows command launcher. Windows execution and installation remain unverified. Preview generation takes time. Automatic transcription, face selection, lip matching, full photo retouching and a native installer are outside this build.

For a terminal, enter extensions/render-kit and run `npm ci`, then `npm run demo:make`, `npm run build` and `node src/studio.ts`. After source changes run `npm run build`. The local UI is built on first launch. The engine retains its own 0.1.0 package number.

