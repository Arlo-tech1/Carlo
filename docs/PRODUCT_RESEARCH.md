# Carlo product research and gap assessment

Research date: 23 December 2026. Scope: the browser editor in `extensions/render-kit`, its local FFmpeg workflow, and public user discussions about After Effects, Canva, Photoshop, and CapCut. The baseline audit below describes commit `642cc31`, before this improvement batch. This is a product assessment, not a usability study of Carlo users. Individual posts are evidence of a pain point, not a measure of its prevalence. Implementation and verification are recorded separately below.

## Improvements implemented after the audit

Follow-up batch: added source-edge cropping for images/video in the shared renderer, decoded source dimensions/duration in the media library, export preflight for missing assets and failed imported fonts, system-font substitution warnings, and daily-dismissable backup reminders with an estimated archive size. Cropping is adjusted with percentage fields; direct on-canvas crop handles remain future work. Font availability checks are a warning heuristic, not a guarantee of typography parity across devices. The earlier implementation table below records the first batch and its remaining work at that point.

Follow-up validation: web build, TypeScript and lint passed. The unit suite passed 43 tests with one Windows-specific skip, including a pixel-level crop test. Chrome workflow checks passed crop persistence/reset, decoded media information, backup size/reminder dismissal, successful export preflight, unavailable-font warnings and export rejection for a missing source. Existing export/recovery tests and four viewport widths (320–1366 px) also passed without application console errors.

| Area | Implemented behavior | Boundary / remaining work |
| --- | --- | --- |
| Export | Optional **Encode every frame** uses WebCodecs through Mediabunny. Output inspection reports dimensions, packet count, duration, and audio-track presence; the new mode rejects incorrect frame counts or duration. Inclusive range labels and format explanations make output settings clearer. A failed or cancelled attempt preserves the previous download. | Device codec support is required. Audio mixing is limited to 15 minutes and individual sources of 500 MB; retimed audio requires real-time export or the local renderer. Pixel parity across complex projects and browsers still needs a larger reference set. |
| Recovery | Up to eight previous plan checkpoints, at most one per minute, appear in Projects. Recovery opens a separate copy. Save time, a full-backup shortcut, unsaved-close warning, and estimated site storage usage are visible. Save status follows the actual persisted plan, fixing a stale success message during rapid edits. | Checkpoints share the same local media; clearing site storage removes them. These are not cloud backups. Persistent-storage requests and scheduled backup reminders remain open. |
| Preview | A draft-preview toggle lowers canvas width from 1200 to 600 pixels. Playback avoids duplicate draws for the same project frame. | This does not lower the source video's decode resolution. Proxy media, memory profiling, and device benchmarks remain open. |
| Captions | Changing word count discards stale beats; same-count corrections retain them. Timing mode is visible when word highlighting is enabled, with a manual even-spacing action. Very dense cues show a readability warning. Subtitle import can append after the last cue. | Automatic forced realignment, confidence review, and speaker workflows remain open. The renderer already shrank captions to fit; the new warning exposes excessive shrinking. |
| Type and layers | Added layer renaming, layer-stack search, previous/next visible keyframe navigation, text alignment, and line height. Text motion presets can be named and transferred as validated JSON. | Parenting, multi-keyframe operations, arbitrary paths, and richer text boxes remain open. Safe-area guides already existed; platform-specific overlays would extend them. |
| Formats and import | Added a 4:5 project preset and duplicate-to-size workflow that centers/scales text, shapes, and animated positions while refitting images/video. Multi-file import keeps successful files and reports failures. Gap-closing explains which clips move. | Resizing still needs creative review, especially imagery. Editable source crop and shot-attached overlays remain open. |

Verification: production web and local builds, TypeScript, and lint passed. The original unit suite passed 41 tests with one Windows symlink skip; an additional typography regression test verifies alignment and line spacing using rendered pixels. Chrome browser checks covered export (including 48 requested encoded frames with audio), export cancellation retaining the previous download, reload after saving, draft recovery, backup restoration after deleting browser data, partial import failures, caption timing corrections, subtitle append, preset transfer/invalid-file rejection, resized copies, and layouts at 1366, 820, 390, and 320 pixels. Edge timeline checks covered caption edits, presets, snapping, splitting, track mute, touch and pan. Local FFmpeg acceptance checks passed caption round-trips, undo/redo, keyframe edits, refresh, cancellation, PNG and a decoded 24-frame MP4 with AAC audio. These are controlled local checks, not measurements on physical phones or a claim of universal browser support.

## Executive recommendation

Make Carlo the dependable place to create short motion graphics, captions, and social designs from one project. The most valuable near-term work is dependable export, visible recovery, responsive editing, and reusable motion controls. A larger effects catalog should follow those foundations.

The biggest baseline gap was between the promise of a browser editor and what a creator could safely deliver. Browser projects live in one origin's IndexedDB, and the original browser video path recorded a live canvas stream. The improvements above address both, while broader delivery and recovery validation remains a priority.

## Baseline: what existed before this batch

| Area | Evidence in the repository | Assessment |
| --- | --- | --- |
| Core editing | `ui/Tracks.tsx`, `ui/Monitor.tsx`, `ui/Panel.tsx`, `ui/ImportMedia.tsx` and README describe cuts, trim, snapping, transforms, audio extraction, speed ramps, transitions, and multi-selection. | A useful short-form editor already exists. Discoverability and robustness need observation with real users. |
| Motion graphics | `src/plan.ts` defines keyframes for position, scale, rotation, opacity, and volume, five easing choices, seven transitions, and seven text animation choices. `ui/KeyGraph.tsx` exposes graph editing. | Good basic motion model. Reusable parameterized animations, parenting, paths, and timing tools are absent from the schema. |
| Still design | `ui/Design.tsx` has grouping, layers, ordering, alignment, blend modes, and preset masks. `ui/design.ts` contains four templates. | The base layer workflow is present. This is not yet a full photo or vector editor. |
| Captions and AI | `ui/Captions.tsx`, `ui/Transcribe.tsx`, and `ui/Assistant.tsx` provide caption editing, local English transcription, and planned edits. | Distinctive strength for spoken-word work. Needs outcome quality checks on real footage. |
| Project portability | `ui/browserStorage.ts` stores plans and media in IndexedDB and exports a portable `.arlo` backup. README explains the exact-origin dependency. | Backups exist, but users must initiate them. No account sync or shared projects are documented. |
| Output | `ui/director.ts` uses canvas capture and `MediaRecorder` for browser video. The local workflow uses FFmpeg. README says browser output is real time and may drop frames. | Delivery is the highest-risk part of the browser workflow. The local renderer has stronger timing potential but requires a separate setup. |

## Competitive workflow map

The useful comparison is the creator's job, not a count of menu items. Each row combines public complaints with what the inspected Carlo code currently supports.

| Creator's job | Friction visible in public discussions | Carlo's present answer | Remaining opening |
| --- | --- | --- | --- |
| Animate a short title | After Effects users ask for visual easing and reusable controls. | Numeric transform keys, a small graph editor, text entrances, and local text motion presets. | Faster manipulation of several keys, motion paths, named presets, and layer attachment. |
| Turn a recording into a social clip | Canva video users describe fragmented timing and graphics that lose their relationship to footage. | Continuous timeline, audio tracks, captions, cutaways, grouping, and an assistant plan. | Shot-attached overlays, clearer ripple behavior, and measured end-to-end task speed. |
| Correct generated captions | CapCut users describe text edits disturbing word timing. | Direct cue edits, edge trim, split/merge, word beats, and SRT/VTT. | Detect stale beats and text overflow, then guide correction. |
| Design a cover and adapt it | Canva users describe resizing and typography adjustments that require workarounds. | Design layers, alignment, safe-area guides, four templates, imported fonts, and PNG. | More precise typography, platform-specific safe areas, editable crop, and resize workflows. |
| Finish and reopen the work | Users across Canva and CapCut describe missing or mismatched projects and exports. | Local draft, portable `.arlo` backup, browser export, and local FFmpeg workflow. | Visible recovery, automated backup prompts, output validation, and reliable transfer between environments. |

No competitor forum is a representative survey. These rows describe opportunities to validate, and do not establish that Carlo outperforms any product.

## What users complain about, and what it means for Carlo

### 1. Preview latency and complex projects

After Effects users report slow previews and UI response even on comparatively simple projects. An [Adobe community report](https://community.adobe.com/questions-529/performance-issues-with-after-effects-25-1-very-slow-feedback-from-ae-preview-window-59206) and [a discussion of slow 2D projects](https://www.reddit.com/r/AfterEffects/comments/1pknyii) show why immediate feedback matters more than the number of effects in a menu. Users also ask for more understandable preview controls and reusable easing in [an After Effects feature discussion](https://www.reddit.com/r/AfterEffects/comments/1gywkig).

Carlo implication: define performance budgets for a representative 30-second project, including 1080p footage, captions, grades, and moving titles. Show when a preview is loading, which layer is expensive, and whether playback is at full quality. Offer a lower-resolution preview while preserving full-resolution output. Measure scrub-to-frame latency and dropped preview frames on modest laptops and phones. Do not claim a speed advantage without comparative measurements.

### 2. Exports that differ from the design

Canva users describe shifted text and misplaced elements after download in [this export discussion](https://www.reddit.com/r/canva/comments/1hfqymn/elements_moving_after_download/) and [another report about font positioning](https://www.reddit.com/r/canva/comments/14pmbmd). A [CapCut user report](https://www.reddit.com/r/CapCut/comments/1peyogh) describes a corrupted export after days of work. These are anecdotal reports, but the harm is clear: creators cannot trust the final artifact.

Carlo implication: preview and export should use the same composition rules and font loading path. Add an export preflight that reports unsupported codec, missing media or fonts, estimated size, browser constraints, and expected duration. After export, check the output file's duration, dimensions, first and last frames, and presence of audio where requested. Keep the project open and recoverable if export fails. `ui/director.ts` currently records a live `captureStream()` with `MediaRecorder`. [MDN describes captureStream as real-time canvas capture](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream/), so frame-accurate output requires a different path or a reliable handoff to the local FFmpeg renderer.

### 3. Lost or inaccessible work

Canva users report projects missing from the project list in [one account](https://www.reddit.com/r/canva/comments/1p33c9j/anyone_elses_projects_disappearing/) and [another](https://www.reddit.com/r/canva/comments/1p47ai3/i_keep_losing_my_projects_in_canva_what_is_happening/). Some commenters found the project elsewhere, which illustrates that recovery and clear status matter even when data still exists. Carlo's drafts and imported media live in IndexedDB under the exact site origin. [MDN notes that browser storage is subject to quotas and eviction rules](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

Carlo implication: the editor already shows `Saving`, `Saved on device`, and `Save failed` in `ui/Panel.tsx`. Extend that status with the time of the last successful write and a recovery action when a write fails. Add recoverable version history and a backup reminder based on project age or imported-media size. Request persistent storage where supported, show an approximate storage meter, and make the `.arlo` backup easy to test and restore. These steps should precede cloud collaboration. A cloud copy could follow if target users need editing across devices.

### 4. Layer selection and typography friction

Canva users request easier access to layers and less repetitive panel navigation in [a frustration thread](https://www.reddit.com/r/canva/comments/1ll39mz/what_are_the_most_frustrating_problems_you_have_faced_with_canva/) and request better kerning, layered export, and image erasing in [a feature thread](https://www.reddit.com/r/canva/comments/1iwd7ym/what_do_you_wish_canva_had/). A [Photoshop user discussion](https://www.reddit.com/r/graphic_design/comments/1kjax8k/does_anyone_else_hate_photoshop_in_2025/) mentions unpredictable layer selection and slow interactions.

Carlo recently gained direct canvas selection, overlap cycling, multi-selection, grouping, snapping, and resize handles. Keep that advantage. Next, make layer naming, search, hide/lock, and selected-layer identity obvious across the canvas and list. For text, add line height, paragraph alignment, text box dimensions, baseline and kerning controls where the renderer can reproduce them exactly. Test imported font rendering in both preview and output before adding more typographic controls.

### 5. Powerful animation that is hard to learn

After Effects users request visual easing, copying ease between keyframes, layer groups, and reusable controls in [this feature discussion](https://www.reddit.com/r/AfterEffects/comments/1gywkig/what_features_do_you_wish_after_effects_had_simple_or_complex/). A [beginner discussion about expressions](https://www.reddit.com/r/AfterEffects/comments/1kort1k/how_do_yall_actually_use_expressions_in_ae_without_going_insane/) shows the appeal and learning cost of procedural motion. Carlo has a small, understandable keyframe model and saved text motion presets.

Carlo implication: expand approachable motion before pursuing a general expression language. Prioritize copy/paste easing, multi-keyframe selection and offset, reusable motion presets for any visual layer, visible motion paths, anchor points, and parent-child movement. Then evaluate repeaters and data-driven text with target creators. A full expression engine would raise complexity, compatibility, and security costs.

### 6. Price and capability surprises

CapCut users complain that features or templates become paid at export in [this discussion](https://www.reddit.com/r/CapCut/comments/1ko1nit/beware_the_bait_switch/) and [this account](https://www.reddit.com/r/CapCut/comments/1pnphor/please_help_watermark_visible_and_im_paying_for_standard/). The complaint is about uncertainty as much as price.

Carlo implication: if pricing is introduced, identify paid assets and export restrictions before a user invests time. A project should remain editable and exportable under the terms shown when work began. This is a product policy recommendation, not a current Carlo defect.

### 7. AI results that need repeated cleanup

Photoshop users report inconsistent Generative Fill quality and slow results in [an Adobe community discussion](https://community.adobe.com/questions-712/is-photoshop-generative-ai-getting-worse-or-am-i-just-noticing-it-1642195). Carlo's AI work is different, but the underlying lesson applies. An automated edit saves time only when its suggestions are understandable, reversible, and easy to correct.

Carlo implication: keep the existing plan-and-review interaction for AI edits. Measure caption word error, timing corrections, and the share of proposed edits users reject. Show the selected source and the exact layers an action will change. Keep transcription, cutout, and phrase matching usable without requiring users to accept an opaque whole-project transformation. Avoid promising creative judgment that the README explicitly says Carlo does not perform.

### 8. Broken relationships between footage, graphics, and sound

Canva video users report that text and images do not follow the footage when it moves or changes duration in [one detailed thread](https://www.reddit.com/r/canva/comments/1o7supz/canva_has_changed_and_it_isnt_good/) and [another account](https://www.reddit.com/r/canva/comments/1oehwj2/update_to_video_creationediting/). Others describe losing a continuous audio timeline during an editor change in [this discussion](https://www.reddit.com/r/canva/comments/1od8a1i/the_new_canva_video_editor_changes_just_destroyed_weeks_of_work/). A [Resolve/Fusion discussion](https://www.reddit.com/r/davinciresolve/comments/1k64vpd/is_davinci_resolve_right_for_my_workflow_should_i/) makes a related point: capable tools can still demand too many steps for motion graphics.

Carlo implication: preserve the continuous timeline. Its current clip grouping is useful, but investigate whether creators need a title or sticker *attached* to a specific shot, so moving, trimming, duplicating, or replacing the shot produces predictable behavior. Define what happens to an attached element during a speed change. Make the relationship visible in the timeline and reversible in one undo step. This is a workflow opportunity, not a verified Carlo bug.

### 9. Captions that become harder to correct after generation

A [CapCut caption report](https://www.reddit.com/r/CapCut/comments/1ji7qvr/frustrated_with_captions/) says editing words disrupted their timing. [Canva users](https://www.reddit.com/r/canva/comments/1ljkpl6/need_help_with_captions/) report captions cut off in exports. Carlo allows direct cue text and edge editing, plus SRT/VTT import and export. It also warns that ordinary captions distribute word highlighting evenly, while transcribed words use measured timing.

Carlo implication: make the consequence of text edits visible. `ui/Captions.tsx` changes cue text while retaining its `beats` array. `src/graphics.ts` uses those beats when the edited text has the same number of words, so corrected words may inherit timings from different words. If the word count changes, measured highlighting falls back to even timing. Flag either case and offer a simple realignment action. Show a warning for text that overflows the safe caption area. Offer a focused review queue for low-confidence words, very short cues, overlaps, and captions outside the export range. Keep cue timing independent from style changes.

### 10. Workflow changes and hidden controls

Canva users describe a familiar video workflow becoming difficult after a large UI change in [this discussion](https://www.reddit.com/r/canva/comments/1ocnn8i/new_video_editor_rant/) and [this report](https://www.reddit.com/r/canva/comments/1o65i9k/my_main_video_editing_ability_changed_what_did_i/). Another [complaint about repetitive panel opening](https://www.reddit.com/r/canva/comments/1ll39mz/what_are_the_most_frustrating_problems_you_have_faced_with_canva/) shows how small navigation costs accumulate.

Carlo implication: protect common workflows when the UI changes. Keep visible access to import, split, captions, layer order, and export. Measure how many clicks and seconds it takes to perform routine tasks. Add a short, contextual explanation for actions with less obvious effects, especially transition overlap, export range, and `Save plan` versus full backup.

### 11. Resizing and moving work between devices

A [Canva resize discussion](https://www.reddit.com/r/canva/comments/1n7l4sz/how_do_i_resize_a_design_while_keeping_all_the/) describes a layout changing proportions during adaptation. [CapCut users](https://www.reddit.com/r/CapCut/comments/1qdjs98/problem_with_syncing_capcut_phone_project_and_pc/) describe cuts becoming misaligned when continuing on another device. Carlo's `.arlo` archive is a strong portability primitive, but the web and local editor paths have different export capabilities, and browser-only motion presets are not in the archive.

Carlo implication: provide a `duplicate as another size` workflow with clear rules for positions, text wrapping, and safe areas. Preserve the original design and show the changed layout before committing. Include all assets and reusable settings needed for transfer, then test the restored project against a visual reference. Do not promise seamless device sync while projects remain local to a browser origin.

## Prioritized opportunities

Priority reflects user harm, fit with the current editor, and implementation dependency. It is a hypothesis until validated with Carlo users.

| Priority | Work | Why now | Done when |
| --- | --- | --- | --- |
| P0 | Export reliability and preflight | Output is the creator's deliverable, and browser recording is sensitive to device and tab performance. | Export reports capability before starting, detects failures, checks duration/dimensions/audio, and produces matching text and layers on a small reference-project set. |
| P0 | Recovery and storage health | Browser-local media creates a real loss and portability risk. | Save status is unambiguous, failed writes are visible, a recent version can be restored, and backup/restore works for a media-heavy project in another supported browser. |
| P1 | Performance instrumentation and preview quality | Lag is a repeated competitor complaint and affects every edit. | Scrub latency, playback frame drops, memory, and export time are measured on target devices. Users can deliberately choose a lighter preview. |
| P1 | Shared preview/output typography | Export mismatch damages trust. | Imported fonts, alignment, wrapping, and animation look the same in preview, PNG, browser video, and local video where those paths support the feature. |
| P1 | Motion workflow improvements | Fits Carlo's motion-graphics goal and existing keyframe model. | Users can copy easing, edit multiple keys, save a visual-layer preset, and move a parent with children without recreating animation. |
| P2 | Broader design tools | Layered design is currently narrow, and Canva users ask for precision. | Text controls, editable crop, freeform paths or vector import, and masking are implemented only after preview/output parity is demonstrated. |
| P2 | Template system and repeatable brand work | Four built-in still templates are a start. | Users can create and reuse a template with replaceable media, fonts, colors, and aspect ratio without breaking layout. |
| Later | Collaboration, cloud sync, advanced compositing, 3D | High development and operating cost. | Pursue after interviews or usage data show repeated demand from the intended creator segment. |

### Specific gaps visible in the baseline model

| Gap | Current boundary | Practical first increment |
| --- | --- | --- |
| Frame-accurate browser video | `ui/director.ts` records `canvas.captureStream(fps)` through `MediaRecorder`; README warns about dropped frames. | Detect recording capability and validate the file after export. Prototype an offline frame-by-frame encoder or a clean handoff to the FFmpeg workflow before promising exact frames. |
| Project recovery | `ui/browserStorage.ts` has one `plan/<id>` draft per project and a manual archive. | Keep a bounded set of timestamped plan revisions, then make restore available from the project picker. Treat media references carefully so revisions stay usable. |
| Storage visibility | Imported files and plans are in one IndexedDB store; no storage estimate or persistence request appears in that module. | Surface `navigator.storage.estimate()` and request persistence after the user has meaningful work saved. Clearly explain that browser cleanup can still remove projects. |
| Advanced motion | `src/plan.ts` keyframes six numeric properties and offers linear, hold, in, out, and smooth easing. `ui/KeyGraph.tsx` edits one point at a time. | Add multi-point selection, timing offset, copied easing, and motion paths. Add parenting only with a clear group transform model and undo behavior. |
| Design precision | `src/plan.ts` supports three primitive shapes and five preset masks; `ui/design.ts` has four hard-coded layouts. | Add editable crop and richer text box layout first. Then choose between vector import and a path editor based on user tasks. |
| Workflow portability | `.arlo` backup carries media, while motion presets in `ui/TypeTools.tsx` are kept in browser `localStorage`. | Include reusable presets in a portable project or a separate preset library export so a creator can move their workflow between machines. |

### Suggested first development sequence

1. Build the reference projects below and document actual preview, export, and restore behavior on two desktop browsers and one lower-powered device. Record failures before deciding on the export architecture.
2. Add export preflight and output validation. Use the reference projects to resolve any preview-to-output differences.
3. Add recovery snapshots, last-saved time, storage visibility, and a restore flow. Verify `.arlo` archives on a second browser profile.
4. Add performance measurements and adaptive preview quality. Set targets from observed devices rather than an arbitrary frame budget.
5. Improve motion and type controls once export and recovery are dependable.

## Small improvements worth making

These proposals came from baseline code inspection and the user complaints above. Several are now implemented in the table at the top of this report. `S` means a contained UI or data change, `M` means behavior that needs careful interaction or rendering work. Effort is a rough relative estimate, not a schedule. A proposal is not a claim that Carlo users have requested it.

### Project start, saving, and media

| Improvement | Current observation | User benefit | Effort |
| --- | --- | --- | --- |
| Show last successful save time | `ui/Panel.tsx` shows save state but no time. | Users know whether the latest edit is safe. | S |
| Put full backup beside `Save plan` | `Save plan` downloads metadata, while full backup lives in the Projects dialog. | Reduces the chance of mistaking metadata for a portable project. | S |
| Explain backup size before download | `ui/browserStorage.ts` packages imported media into `.arlo`. | Large backups no longer seem stalled or surprising. | S |
| Warn before closing with a failed save | The editor can show `Save failed`. | Gives a clear chance to recover the current work. | S |
| Show available browser storage | The browser store has no visible usage estimate. | Helps users understand import failures and plan backups. | S |
| Show import outcome per file | `ui/ImportMedia.tsx` accepts multiple media formats, with decoding dependent on the browser. | A failed file does not obscure successful imports. | M |
| Add recent import or duplicate detection | Media are ingested by file and shown as clip-derived library items. | Avoids repeated assets with similar names. | M |
| Add duration and dimensions in media list | `ui/Library.tsx` shows name and duration; dimensions are not displayed there. | Easier choice among similar source clips. | S |
| Add a visible create-project preset for 4:5 | Project creation offers 16:9, 9:16, and 1:1, while a built-in design template uses 1080 × 1350. | Speeds a common portrait design workflow already represented in Carlo. | S |

### Timeline and motion

| Improvement | Current observation | User benefit | Effort |
| --- | --- | --- | --- |
| Offer a named `attach to shot` action | The timeline can group clips, but the plan schema has no parent or attachment field. | Overlays follow a shot through routine edits. | M |
| Preview the result of closing a gap | The timeline has a close-gap button that shifts later visual clips. | Makes its effect on audio, text, and captions clear before clicking. | S |
| Show seconds alongside frames in timing fields | Several controls use frame numbers, including the `Out · excl.` export field. | New users can set durations without mental conversion. | S |
| Rename `Out · excl.` | `ui/Panel.tsx` exposes a technical range convention. | Export range becomes easier to understand. | S |
| Make transition overlap visible on the timeline | Transitions depend on clip overlap and that requirement is explained in text. | Users see why an entrance does or does not appear. | M |
| Add previous/next keyframe navigation | `ui/KeyGraph.tsx` lets users drag individual points. | Faster adjustment of dense animations. | S |
| Copy a keyframe's easing | The schema stores easing per keyframe. | Repeated motions feel consistent with fewer clicks. | S |
| Add motion preset names and a preview | `ui/TypeTools.tsx` lists presets by animation, size, and frame count. | Easier to distinguish saved title treatments. | S |
| Include presets in backup or a separate export | Text motion presets are in `localStorage`, separate from `.arlo`. | Prevents a surprise when moving to another browser. | M |

### Design and typography

| Improvement | Current observation | User benefit | Effort |
| --- | --- | --- | --- |
| Rename layers from the layer stack | `ui/Design.tsx` shows layer IDs; there is no rename control in the inspected stack. | Easier management of overlapping elements. | S |
| Search or filter the layer stack | The media library can search; the design stack is a plain list. | Faster selection in dense designs. | S |
| Show X/Y values on canvas during a drag | Exact position fields exist in `ui/Layers.tsx`, while direct manipulation happens in the monitor. | More precise placement without switching attention to the inspector. | S |
| Add a visible crop control | `src/plan.ts` offers `contain` and `cover`, plus preset masks. | Makes framing a source image less indirect. | M |
| Add line height and text alignment | The clip schema has font, size, tracking, and color, but no line height or paragraph alignment. | More useful posters and title cards. | M |
| Add font fallback warning | Imported fonts load from browser storage. | Avoids silent substitution before output. | S |
| Extend safe-area guides for vertical platforms | `ui/Monitor.tsx` already offers safe-area guides and canvas alignment snapping. | Platform-specific overlays could help keep titles and captions away from app controls. | S |

### Captions, audio, and output

| Improvement | Current observation | User benefit | Effort |
| --- | --- | --- | --- |
| Warn about dense caption text | The renderer shrinks long cues to fit, without a visible readability warning in the baseline caption panel. | Fewer unreadably small captions in output. | M |
| Flag word timing after a text correction | Measured word beats are stored with captions, while text remains freely editable. | Prevents apparently correct words from highlighting at the wrong time. | M |
| Provide `replace` and `append` on subtitle import | Current SRT/VTT import replaces the cue list. | Saves work when adding a second section or language. | M |
| Seek to the next caption needing review | Search exists, but no review queue is visible in `ui/Captions.tsx`. | Shortens caption cleanup after transcription. | M |
| Show whether output contains audio before export | Output has an `Include source audio` switch. | Prevents accidental silent files. | S |
| Explain why a video format is unavailable | `ui/Panel.tsx` already filters formats with `MediaRecorder.isTypeSupported()`, but the filtered choice simply disappears. | Users understand browser limitations and can choose a supported path. | S |
| Verify the downloaded file's duration | The browser output is labeled `Export ready` while the local output is labeled `Export verified`. | Detects incomplete video before delivery. | M |
| Preserve the last successful export link after another attempt fails | Export result is held in panel state. | Lets a user deliver a known good version. | S |

The best first small changes are the full-backup shortcut, last-saved time, clearer export range labels, browser format preflight, and layer renaming. They address repeated confusion with limited changes to the rendering model. Caption timing and attached overlays are more valuable but need more careful design.

## Product direction and validation

**Likely best initial audience:** solo creators and small teams making short spoken-word videos, social promos, lyric visuals, and matching cover art. This follows the existing captions, local AI, design mode, and timeline strengths. It is an inference from the product, not a validated market segment.

**Core promise to test:** create a short video and matching still design in one project, with accurate captions and predictable export. Recruit users who currently switch between Canva or Photoshop for graphics and CapCut or After Effects for motion. Ask them to complete the same real project in Carlo and their usual tools. Observe time to first usable preview, edit interruptions, caption correction time, export success, recovery confidence, and whether they would use Carlo for the next job. Capture the device and source media format for every session.

**First reference project set:** a 30-second 1080p spoken-word edit with voice, music, captions, two color-graded cutaways and moving title; a 9:16 version; and a still cover using an imported font and overlapping layers. Compare screenshots at fixed frames with exported frames. Keep the media and expected results versioned so regressions are visible. Include a low-memory laptop and a phone. This is proposed validation work, not a claim that these checks currently pass.

**Avoid premature breadth:** a Photoshop-grade raster editor, After Effects-grade expression system, and broad 3D toolkit are expensive extensions of Carlo's current model. Each should have an identified workflow and evidence of demand before implementation. Basic compositing, reliable type, and reusable motion will serve the proposed audience sooner.

## Evidence limits

Public forum posts are self-selected and sometimes describe problems that were later fixed. They establish plausible frustrations, not market size or the current state of each competitor. The initial audit did not run Carlo; subsequent implementation checks are described at the top. No creator interviews, comparative device benchmarks, or production analytics were available. Code absence is strongest evidence for missing schema capabilities; UI discoverability and perceived quality require direct observation. Priorities should be revised after the reference projects and user sessions above.
