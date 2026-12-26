# Carlo workspace review

The later [color and flexible-elements update](color-and-elements.md) adds the colorful theme, on-canvas resize handles, frames and visual effects. The captures below record the initial workspace redesign.

The [audit](feature-audit.md) identifies 233 existing groups of controls and seven additions. The table below gives the implemented destinations for each group. It supplements the original proposed locations. Frequencies in the audit are estimates for general creators.

## Screens

Open [the six wireframes](wireframes.html) in a browser and select a state. Compare the [visual concept](concepts/editor-reference.png) with the running app below.

| Home and creation | Editing | Other sizes and modes |
| --- | --- | --- |
| [Project Home](screens/home.png) | [Text selected and Position open](screens/position.png) | [Phone sheet](screens/phone.png) |
| [Nothing selected](screens/canvas.png) | [Image selected and Crop open](screens/image-selected.png) | [Video timeline](screens/Video-1440.png) |
| [Elements open](screens/elements.png) | | |

The implementation preserves the original template artwork. Move, rotate and resize handles live in the contextual toolbar so small selections remain readable. Position includes the two existing centering actions and the four ordering commands. Layers opens in the lower work area. Narrow toolbars scroll horizontally. This keeps the project visible while controls stay at a usable size.

## Location check

Each range refers to individual rows in the audit. The last column describes the browser checks for that range. Other entries in the range were reviewed in source. The table does not imply that every combination of settings was exercised.

| IDs | Implemented location | Exercised in Chrome |
| --- | --- | --- |
| H01–H12 | Home contains creation choices, draft search, resume, sample and restore. Device and account actions depend on the runtime. | Created Design, Video, Motion Graphics and Photo projects. Filtered recent drafts. |
| H13–H21 | More → Home or Projects. Projects contains backup, restore, recovery, storage, variants, templates, new projects and sample copies. | Opened and closed Projects, checked focus return and navigated Home. |
| S01–S15 | Header for identity, rename, history, status, Search, Share, Export and More. More contains project actions, Edit, Carlo and shortcuts. Media toggles in the rail. The inspector holds the backup reminder and resize divider. Errors have a separate status row. | Checked history, reload, save status, project menu, docks and assistant. |
| A01–A11 | Rail → Templates, Elements, Text, Media or Audio. Import media and view options are in Media and Audio. File drop remains available. More → Transitions opens the entrance chooser. | Added text, filtered assets, opened Elements and Media, imported a PNG. |
| V01–V10 | Preview controls above the canvas. Background appears when the canvas is selected. Transparent PNG stays in Layers. Drag directly on the canvas or use the toolbar handles. | Selected a layer, dragged with the Move control and checked the changed Y value. |
| V11–V27 | Selection toolbar, More layer actions, Position and bottom selection actions. The overlap picker and layer menu use space above the canvas. | Opened Position, Crop, Fonts and layer actions. Used Escape to dismiss menus. |
| V28–V32 | Playback controls below the preview. Canvas gestures remain available. | Played and paused a video project. |
| L01–L13 | Bottom Layers for stack, filter, lock, visibility and grouping. More → Edit for layer name and selection. Position for alignment and order. Composition commands appear for applicable selections. | Used Layers to select the template headline and checked Position at all four corners. |
| E01–E19 | Selection toolbar and More → Edit. Open Text, Shape, Position, Crop source, Adjust or Mask & blend for specific settings. Portrait cutout is in Mask & blend for browser images. | Added text, changed coordinates, opened crop controls on an imported image. |
| F01–F10 | Fonts opens the font library with catalog, project, saved, device and import options. | Opened and closed Fonts while the inspector was active. |
| G01–G09 | Adjust contains grading, LUT, curves and transition settings. More → Transitions opens the preset gallery. | Source review. Color grading also has automated renderer coverage. |
| U01–U11 | Timeline extraction, Timing, Source audio and Edit contain speed, mute, gain, pan, fades, trims and ordering. | Source review. Audio timing and export also have renderer coverage. |
| T01–T16 | Timeline tools, ruler, clip lanes, captions, keyframes and beat marks stay below video and motion projects. | Confirmed timeline availability and added a visible beat marker. |
| K01–K16 | Animate, Text, Mask & blend, Motion paths and preview transport. | Opened Keyframes on selected text. |
| P01–P10 | More layer actions → Object tracking, bottom Beat markers and More → Brand kit. Search also opens these tasks. | Found Brand kit through Search and used Beat markers. |
| C01–C16 | Bottom Captions opens the caption editor. The timeline also opens selected cues. | Opened and closed Captions. |
| Q01–Q08 | More → Carlo opens the assistant with its planning, scope, review and apply workflow. | Checked the dock against the canvas and dismissed it with Escape. |
| O01–O19 | Export or Export frame uses the current settings. More → Output contains format, checks, batch sizes, audio, range and download results. Cancel stays available during export. | Exported four ordered PNG files. Renderer tests covered video and image output. |
| I01–I07 | Existing shortcuts, canvas gestures and control-specific keyboard handlers. More → Keyboard shortcuts lists the main commands. | Checked Escape, focus return, entering positions and pointer dragging. |
| N01–N02 | Header Search, per-library searches and Brand kit asset search. | Matched Brand kit and filtered the Text library to Plain text. |
| N03 | Design and Photo → bottom Pages. Add page is direct. Page actions contains rename, reorder, duplicate and delete. Output → Export all pages (PNG) provides numbered downloads. | Added, duplicated, deleted, undid, switched, saved, reloaded and exported. |
| N04 | Share uses native file sharing where supported and downloads a portable `.arlo` file otherwise. Restore backup opens a separate project. | Downloaded, restored and read the image bytes on an inactive page. Simulated a canceled native request. |
| N05–N07 | Bottom Canvas zoom and Fit canvas, explicit Canvas selection and Home draft search. | Checked zoom and Fit, initial deselection and matching and empty searches. |

## Verification

- Chrome measured panel and canvas bounds at 1440×900, 1024×768, 768×1024, 844×390, 390×844 and 320×568 across the tested states. No canvas overlap or document-level horizontal overflow was detected. The selection tests also checked 44 px button targets in the header, rail and selection toolbar.
- The browser run opened all six wireframe states. A separate check moved the headline to 5% and 95% on both axes with Position open. The toolbar and dock remained outside the canvas.
- TypeScript, ESLint and the hosted production build passed. Vite reported a large chunk warning for the video encoder.
- The local Node suite passed 53 tests with one Windows symlink skip using FFmpeg and FFprobe 9.1. This count includes the local hosted-auth tests. The five page tests cover legacy projects, isolation, ordering, deletion, schema validation and timeline compatibility.
- For a repeat browser check, start Vite from `extensions/render-kit` with `node node_modules/vite/bin/vite.js ui --mode hosted --host 127.0.0.1 --port 4290 --strictPort`. Run `node scripts/workspace-test.ts` in a second terminal. Set `ARLO_BROWSER` for a different Chromium executable. The test uses a fresh browser context and writes captures to the system temporary folder.

## Limits

The browser measurements cover the states and sizes above. Physical phone keyboards, OS share destinations, device font permissions, external model downloads, live transcription, signed-in accounts and the local preview service were not exercised end to end. The test does not certify every touch target, every browser zoom level or every combination of overlapping user-created layers.
