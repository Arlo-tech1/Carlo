# Arlo Studio • Carlo development preview

## Local sign-in

The web editor uses a single-account email and password. For local use, run `npm run dev:web` from `extensions/render-kit` and open the localhost URL.

Local credentials are configured in the git-ignored `extensions/render-kit/ui/.env.local`. Set `CARLO_LOGIN_EMAIL` and `CARLO_LOGIN_PASSWORD` in your terminal, run `npm run configure:login`, clear the password from your terminal environment, and restart the server. The file contains the email, salt and password hash.

For hosted sign-in, set these server-side variables in the Carlo Vercel project's Production environment, then deploy. Use the same email, salt and hash as your local account to keep the same password.

| Variable | Value |
| --- | --- |
| `CARLO_LOGIN_EMAIL` | Account email |
| `CARLO_PASSWORD_SALT` | Salt from `ui/.env.local` |
| `CARLO_PASSWORD_HASH` | Hash from `ui/.env.local` |
| `CARLO_SESSION_SECRET` | Separate 32-byte random key in hexadecimal, generated with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` |

Keep these settings server-side. Use separate credentials and a separate session key if enabling sign-in on Preview deployments. The hosted endpoint returns a configuration error until all four variables are set.

Sessions use HTTP-only cookies and expire after eight hours. Hosted cookies survive function restarts. Sign-out clears the browser's cookie, and changing the hosted session key or account credentials invalidates outstanding cookies after redeployment. Local sign-out also revokes the session on the running server. The sign-in screen gates the editor UI, while project files live in browser storage.

For browser checks, set `ARLO_LOGIN_EMAIL`, `ARLO_LOGIN_PASSWORD`, and `ARLO_BROWSER`, then run `npm run test:auth`. Existing web workflow tests use the same local sign-in helper. Keep test credentials out of source control.

## Edit in the browser

Choose **Projects** and **Create project** for an empty timeline or play the included Afterglow example. Import a video, image or soundtrack from your device. Click a clip and press **S** to split or drag its edges to trim. The Layers panel controls motion, opacity, transitions, titles and sound. The Captions panel can import, edit and export SRT and VTT.

### Make a spoken-word edit with Carlo

1. Start a landscape project, import the performance and select the recording that carries the voice. Add cutaways above it and mute any competing sound.
2. Choose **Carlo** (the sparkle icon on small screens), then **Spoken word**. Select the recording under **Voice for auto captions**. Layer changes can target the selection or the whole project. Caption timing comes from one recording and word highlighting applies to the whole caption track.
3. Choose **Plan edit**. Check the transcript and uncheck changes you do not want. **Apply edits** makes a single undoable change. **Back** lets you revise the request. Review the words and timings in **Captions** before exporting.
4. Transcription replaces overlapping captions with new English text. To keep an existing script, leave that suggestion unchecked and adjust the caption edges manually. For just transcription, use **Captions → Auto captions**.

Carlo supports five colour looks, dissolve, wipe and zoom entrances, slow push-ins, rising titles, sound fades, English captions and word highlights. It preserves clip positions and skips locked or hidden layers. Full-project shot effects skip overlays below half scale. For full control, select specific shots. Entrances require an untrimmed start and reveal whatever is underneath the clip. Carlo does not analyse faces, change lip movements, choose cutaways or identify the dramatic moments of a performance.

**Flexible phrasing** uses a local language model to suggest a similar edit when standard commands miss. Speech replacement requires an explicit caption request. First use downloads the necessary model files from Hugging Face and the inference runtime from this site. Models can be cached by your browser. Expect about 43 MB for English speech, 24 MB for phrase matching and 7 MB for portrait cutout, plus the shared runtime. Downloads need a connection. Processing runs on the device without an API key. Short clips are best on phones. Extracting or transcribing sound needs a browser-decodable file under 500 MB.

### Work on the timeline

- Choose **Media** to find a shot. Use **+** on a thumbnail to place a copy at the playhead or drag it to a time on the timeline. On smaller screens, **Media** opens below the player.
- Drag the ruler to scrub. Use the zoom buttons for short edits and **Fit timeline** to see the full film. On a phone, use the slider below the zoomed tracks to pan.
- Drag a clip or move either edge. **Snap** aligns to nearby cuts, captions and the playhead. Hold **Alt** for a precise adjustment. The button in a wide visual gap shifts the following shots left while keeping separate audio, text, overlays and captions in place. Zoom in to reveal the button in a short gap.
- Click a caption to edit its words. Drag the sides to change its timing. **Split** and **Delete** act on the selected caption. Click a clip to resume cutting footage.
- Select **Text** to add a title preset. Select a title on the timeline and drag it in the paused browser preview to position it. Choose **Transitions** to apply an entrance to the selected visual clip. Overlap the shots for a transition between them.
- Use the eye and speaker icons beside a track to control visibility or audio. A video's own sound is controlled separately under **Layers**. Choose **Output** for export settings.
- **Select multiple** lets you group clips and lock them against accidental edits. Pinch the timeline to zoom. In a paused preview, **Transform on canvas** gives the selected shot move, scale and rotate handles.
- Select a video on the timeline and choose **Extract audio** in the timeline toolbar or **Layers**. Carlo mutes the source, selects the editable audio track and brings it into view. **Speed & curves** applies a fixed speed or a ramp of seven grouped cuts. Review the new duration and adjust adjacent clips as needed. Drag points in the **Keyframes** graph to tune motion.
- Under **Colour grade**, choose a look or edit exposure, hue, saturation, lightness and five-point RGB curves. Use **Import LUT** for a 3D .cube file in the 0–1 range. The player has a **Compare original colours** toggle. Heavier grades can slow playback and real-time export.
- On a text layer, use **Import font** or save a reusable motion preset. Transcribed words use measured times. Ordinary captions use even spacing. Browser backups include embedded fonts and grades. Motion presets belong to the browser profile.

### Create a still design

Choose **Projects → Start from a design template** for an editorial post, story poster, video cover or square quote card. **Design** switches an existing project to a layer stack at the current frame. Add shapes, move layers, choose a blend mode and mask a picture. For a portrait image, choose **Portrait cutout → Remove background**, inspect the edges and apply the cutout. Use **Transparent PNG** for a transparent canvas. Opaque layers such as rectangles still appear. **Timeline** switches back to video editing.

Shift-click layers on the canvas or in the layer stack to select them together, or turn on **Select multiple layers**. Use **Group layers** to move them together and **Lock position** to protect them. The canvas toolbar centers layers and spaces a selection of three or more evenly. The layer stack has ordering, duplicate, visibility and deletion controls. Ctrl+A selects visible design layers, Ctrl+G groups, Ctrl+Shift+G ungroups, Ctrl+D duplicates one selected layer, and the arrow keys move the selection by one pixel. Hold Shift to move it by ten pixels. Double-click text on the canvas to edit it directly.

Click a visible element in the preview to select it and open its editing controls. Start dragging an unselected layer to select and move it in one gesture. Movement snaps to the canvas center and the centers of other visible layers; hold Alt while dragging for precise placement, or press Escape to cancel a drag. Alt-click to cycle through overlapping layers; Shift-click to select several. Grouped or selected layers move together in the live preview. A dashed outline marks a locked layer. The actions above the canvas let you edit selected text, duplicate, lock or delete a layer on touch screens too. Drag the lower-right handle of a selected picture or video to resize it, or enter an exact Scale percentage in the editing panel. Right-click a design element for layer actions. Portrait background removal currently applies to still images; moving video cutouts need frame-by-frame masking and are not yet supported.

### Keep your work

The browser app stores your imported media and drafts in IndexedDB for the current browser profile and exact site address. It does not upload footage or sync projects to a server. Opening another deployment URL, clearing site data or using private browsing can hide or remove drafts. Choose **Projects → Back up project** to save a portable .arlo file with all imported media. Choose **Restore backup** to open a separate copy, even in another browser. Keep your backup private. **Save plan** downloads JSON metadata only.

Choose **Backup** in the editor to download the project with its media. **Projects → Recover an earlier edit** opens a separate copy from one of the last eight recovery points. Carlo keeps a point before a changed draft is saved, at most once a minute. These copies share media in the same browser storage. Download a backup to keep a copy elsewhere.

Use **Output → Encode every frame** for precise motion on supported browsers. Choose your format, first frame and last included frame. Keep the tab visible until the download is ready. The result shows the encoded video frame count, duration and whether it contains an audio track. The most recent successful download remains available if a new export fails. For retimed audio, use real-time recording or the local FFmpeg workflow. Frame-by-frame audio mixing supports ranges up to 15 minutes and source files up to 500 MB.

**Draft preview** lowers playback resolution while editing. **Projects → Duplicate in another size** creates a separate composition with shared source media. Review the framing and text wrap after resizing. Title layers support paragraph alignment and line height. Named motion presets can be transferred using **Export presets** and **Import presets**.

Select an image or video and open **Layers → Crop source** to trim its edges by percentage. The remaining picture follows the existing Contain/Cover setting; **Reset crop** restores the full source. Crop settings travel in project backups and use the shared preview/export renderer.

The media library shows decoded source dimensions and duration when available. **Output → Check export** checks assets and fonts for the selected range; export repeats these checks and blocks missing assets or failed embedded fonts. An unavailable system font produces a substitution warning. This check does not guarantee visual equivalence across devices.

Projects with imported files show a portable-backup reminder with an approximate download size. Downloading a backup or choosing **Remind me tomorrow** hides the reminder for a day. A download request does not confirm that the browser finished saving the file; keep and verify the downloaded archive.

## Develop and test

From the repository root with Node 24 and npm installed, run

```sh
cd extensions/render-kit
npm ci
npm run dev:web
```

Run `npm run build:web` to build the browser editor. Vercel serves `extensions/render-kit/dist-web` and runs `api/auth.mjs` for sign-in. Use a development branch for preview deployments and keep main for releases.

For browser tests set ARLO_BROWSER to a Chromium executable, install FFmpeg and FFprobe, then run `npm run demo:make` and `npm run test:web` after the web build. Run `node scripts/timeline-test.ts` for timeline and touch controls. Run `npm test` for the local engine. Run `npm run demo:make`, `npm run build`, `npm run test:ui` and `node scripts/studio-test.ts` for the local workflow with FFmpeg and FFprobe.

For advanced browser checks run `node scripts/studio-web-test.ts` and `node scripts/models-test.ts` after the web build. Set ARLO_VOICE to an English speech video with a decodable soundtrack. Optionally set ARLO_PORTRAIT to a portrait photo and ARLO_MODELS to a directory containing the model files under Xenova/model-name. Without ARLO_MODELS the optional model checks use the network.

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

The Windows launcher opens the local FFmpeg editor. Windows installation remains unverified. Preview generation takes time. Carlo, automatic transcription, browser font import and the design workspace are features of the web build. The local FFmpeg workflow uses its own project folders and media paths.

For a terminal, enter extensions/render-kit and run `npm ci`, then `npm run demo:make`, `npm run build` and `node src/studio.ts`. After source changes run `npm run build`. The local UI is built on first launch. The engine retains its own 0.1.0 package number.

