# Carlo: proposed layout

This proposal follows the [feature audit and old-to-new map](feature-audit.md) at `7b622f0`. The [interactive wireframes](wireframes.html) show six states. The [implementation review](verification.md) records the final decisions and test results.

## Decisions

- Audience: general creators working on video, motion graphics, designs and photos.
- Scope: Project Home and editor; large, medium and small screens.
- Finished deliverable: implementation in this repository, following approved wireframes.
- Share: portable project file including media. Reuse the backup/export packaging path; no collaboration service or hosted links.
- Pages: multiple canvases for design/photo projects. Video and motion timelines, their clips and their compositions retain their existing meaning.
- Remaining design details are selected here using the user's delegated judgment. Existing behavior remains the baseline. Explicit additions and interaction changes are listed separately below.
- Keep existing names, including Media, Audio, Layers, Captions, Output, Save plan, Backup and Carlo. Do not silently rename the Arlo Studio editor identity during this work.

## Architecture map

This shows ownership and navigation, not a screen wireframe.

```mermaid
flowchart TD
  Home[Project Home] --> Create[Video / Motion Graphics / Design / Photo / Custom size]
  Home --> Drafts[Recent drafts + draft search]
  Home --> Restore[Restore backup]
  Create --> Editor[Editor]
  Drafts --> Editor
  Restore --> Editor
  Editor --> Top[Project name / Undo / Redo / Save status / Search / Share / Export / More]
  Editor --> Add[Add rail: Templates / Elements / Text / Media / Audio]
  Editor --> Context[Selected-item toolbar]
  Editor --> Canvas[Canvas: largest available region]
  Editor --> Bottom[Pages or Timeline / Layers / View controls]
  Add --> AddPanel[One collapsible Add panel]
  Context --> EditPanel[One docked Edit task]
  Top --> Tasks[Projects / Output / Brand kit / Carlo / Help]
  Tasks --> EditPanel
  Bottom --> Detail[Captions / Animation / Beat markers]
  Detail --> EditPanel
  AddPanel -. mutually exclusive .-> EditPanel
```

## Project Home

Keep **Start a project** and the five existing choices: Video, Motion Graphics, Design, Photo and Custom size. They form one compact creation area. Keep **Recent drafts** below it with thumbnails, names, dimensions and dates; add an always-visible name search above the list. Opening a draft remains one click.

Restore backup stays in the Home header. Open sample stays beside Recent drafts. Sign out remains account-dependent. Keep loading, restore errors and empty states near the action that produced them.

The Home creation flow keeps its current labels and options. Preserve the distinct Projects starter-title flow, Social post size, recovery copies and fresh-sample operation. They must not disappear merely because the Home flow is more prominent. The design template chooser continues to create a separate project; it must never overwrite the active canvas.

## Editor regions

| Region | Contents and order | Visibility and interaction |
|---|---|---|
| Top | Editable project name, Undo, Redo, save status, Search, Share, Export/Export frame, More | Seven primary actions; save status is passive. Home moves to More. Undo/Redo and export stay direct. |
| Add rail | Templates, Elements, Text, Media, Audio | Five labeled choices. One Add panel open at a time; selecting the active category collapses it. Preserve explicit Import media / Add text shortcuts without turning category navigation into creation. |
| Add panel | Source search, relevant creation/import controls, asset results | Left dock in document flow. Existing asset insertion, locate and drag behaviors remain distinct. |
| Context toolbar | Relevant selected-item editing controls only | Reserved row above the canvas. Never absolutely positioned over project pixels. No more than seven primary controls per selection state. |
| Canvas | Project pixels, selection boundaries, manipulation handles and editing guides | Gets remaining space. Selection guides may mark the selected item; menus, sheets and notices may not obscure it. |
| Edit task panel | One relevant editor: Position, Fonts, Crop, Adjust, Timing, animation detail, captions, project tool or Output | Right dock in document flow. Opening it closes the Add panel and preserves that panel's search/scroll state. |
| Bottom work area | Timeline for video/motion; Pages for design/photo; Layers navigator in either mode | Keep timeline editing intact. Page thumbnails are not substitutes for layers. Expanded detail work area can be resized/collapsed. |
| Bottom controls | Selected-item commands; playback where relevant; canvas and timeline viewport controls | Separate related groups, each with at most seven primary controls. No mixed meaning for zoom. |
| Status region | Import/export progress, Cancel, error dismissal, backup reminder, download ready | Reserved layout space. Progress remains accessible when the task panel is closed; retains current export interaction lock. |

**More** has two flat labeled groups. Document actions: Home, Projects, Save plan, Backup, Output, Brand kit. Tool/account actions: Carlo, Keyboard shortcuts, Sign out when available. These are secondary choices, with no extra submenu before their task panel. File-specific actions such as recovery remain within Projects. Search deep-links to every destination.

**Output behavior stays intact:** clicking Export starts the export with current settings, as it does today. More → Output opens settings. Save plan still means a settings-only `.render.json` download; Backup still includes media. Share is a separate entry into portable-file sharing, with a download fallback.

## Context rules

These are inventories for the later wireframes, not the wireframes themselves.

| Selection | Primary contextual controls | Secondary controls / task access |
|---|---|---|
| No item | Background; Transparent PNG where applicable; canvas information | View and mode controls live at Bottom. No stale layer controls. |
| Text | Edit; Fonts; Size; Fill; Text alignment; Position; More | Line height, Entrance, Motion presets, Staggered text, masks and animation through labeled task entries. |
| Image | Replace; Crop; Adjust; Position; Opacity; More | Mask, Animated mask, Blend mode, Portrait cutout and applicable tracking. |
| Video | Replace; Crop; Adjust; Position; Timing; Mute; More | Source audio, Extract audio, transitions, masks, tracking and other applicable tools. |
| Shape | Shape; Fill; Width; Height; Position; Opacity; More | Blend mode, masks and animation as applicable. |
| Audio | Gain; Mute; Timing; More | Pan, fades and keyframe controls; preview mute remains in playback controls. |
| Multiple items | Position; Group/Ungroup; Lock/Unlock; More | Alignment/distribution and Create composition appear only when valid. Do not apply single-layer-only fields silently to a group. |
| Composition | Open composition; Duplicate composition; Position; More | Back to main timeline remains explicit while editing inside. |
| Caption | Cue text; First frame; End excl.; style access | Split/Merge/Delete in selected cue actions; speech timing remains distinct from even spacing. |

Animate, Motion paths, Add keyframe, Add point, Previous key and Next key belong to a dedicated animation strip while that task is active. This avoids crowding text and image controls. Existing keyboard and canvas paths continue to work. An **Overlap** control appears when needed and opens the same layer picker as the existing shortcut; it occupies a contextual overflow slot rather than creating an eighth primary choice.

Frequent duplicate/delete/split actions belong to the Bottom selected-item row. Context-menu aliases may remain, but they must use the same command and state. Keep current labels where they vary by mode; no undocumented rename to a generic term.

The existing Edit panel visibility toggle remains in Context → More, separate from Edit selected text. Its accessible name continues to say Show editing panel or Hide editing panel. Panels also have an explicit Close control.

## Detailed placement by feature family

The audit contains the control-level map. This table summarizes it for review.

| Current location | Proposed home | Features covered |
|---|---|---|
| Header, design rail, timeline | Top | Rename, history, save status, export; new search and portable Share |
| Header and Projects dialog | More / Projects | Home, project switching, recovery, backups, plan save, resized copies, fresh sample, creation |
| Library and inspector add buttons | Add rail / source panel | Media, audio, text styles, shapes, templates |
| Floating canvas toolbar | Reserved Context toolbar | Edit text, font, size, fill, crop, replace, position, timing, contextual volume |
| Canvas right-click menu | Context More and reserved actions region | Clipboard, duplicate/delete, locking, order, alignment, overlap picker |
| Long Layers inspector | Focused Edit tasks | Text, shapes, transforms, crop, grade, masks, timing, source audio, keyframes |
| Font left overlay | Fonts Edit task | Catalog, saved/device fonts, categories, search, variants, imports |
| Library Transitions and inspector Transition | One Transitions task | Same preset set, duration and overlap semantics; shortcut aliases retained |
| Design bottom rail and inspector stack | Bottom Layers | Selection, names, visibility, locking, grouping, ordering, filter |
| Existing timeline | Bottom Timeline | Editing, clips/captions, transport, snapping, zoom/pan, beat markers, keyframes |
| Layers inspector tail | Dedicated named tasks | Object tracking, Beat markers, Brand kit |
| Right Captions tab | Bottom Captions entry / Edit task | Transcript generation/review, manual cues, style, timing, import/export |
| Assistant modal | Carlo Edit task | Request, scope, review, apply, cancel |
| Right Output tab | More → Output | File/format/quality/range/audio, preflight, batch export, download |
| Overlaid/inspector notices | Reserved status region | Errors, backup reminders, progress and download ready |
| No existing equivalent | Bottom Pages / Top Share / Search | Explicitly requested additions; listed separately from preserved controls |

## Click budget

Count navigation clicks/taps from the relevant project/selection to expose a control. Typing a value, choosing an operating-system file, adjusting a graph and reviewing/applying a generated change are workflow steps, not navigation. Existing multi-step review flows remain intact; an entire tracking or transcription workflow cannot truthfully be promised in three clicks.

| Task | Navigation path | Budget |
|---|---|---|
| Undo, Redo, Export, Share | Visible Top action | 1 |
| Open a recent draft | Home draft thumbnail | 1 |
| Import media / Add text | Explicit direct creation shortcut | 1 to invoke |
| Browse assets | Media / Audio / Text / Elements / Templates | 1 |
| Change size, fill, text alignment, gain or mute | Selected-item control | Direct control |
| Reach crop, position, fonts or adjust | Selected-item toolbar → task | 1 |
| Split, duplicate, delete | Selected-item Bottom action | 1 |
| Brand kit / Output / Carlo | More → named task | 2 |
| Recover previous edit | More → Projects → Recover an earlier edit | 3 |
| Portrait cutout / Object tracking | Context More → named task | 2 |
| Caption offset | Captions → More → offset | 3 |
| Imported fonts or LUTs | Fonts / Adjust → import action or grade section | At most 3 to reach/invoke chooser |
| Any feature by search | Search → result | 2 plus typing |

All secondary controls must be reachable within three navigation activations. If a tool would require a fourth nested expansion, its first panel shows the relevant section directly or search opens it expanded. Phone layouts retain these routes; CSS must not hide an action's only entry point.

## Responsive layout and overlap rules

Initial layout thresholds: large **≥1280px**, medium **768–1279px**, small **<768px**. These are starting design constraints to validate in the wireframes, not proven breakpoints.

| Screen | Layout behavior |
|---|---|
| Large | 72px Add rail; task panel approximately 320px; 64px Top; 56px contextual row. At most one expanded side panel. Canvas remains the dominant region. Timeline height defaults near 224px and stays resizable. |
| Medium | 64px Add rail; task panel 280–304px when a usable stage remains. If opening the dock would leave under 400px stage width, move the task panel below the stage. No floating drawer. |
| Small | Add navigation becomes a labeled bottom toolbar. Task panels become slide-up sheets that consume layout height. The stage resizes above the sheet. Header/context may use two deliberate rows; controls never overlap or shrink below 44px. |

Use an 8px spacing rhythm: 8 / 16 / 24 / 32px gaps and padding. A 44px target is the minimum; use 48px control rows where possible. Start with 14px chrome labels, 16px editable text fields and a restrained Inter-based type system. Keep the existing light workspace and teal action accent as the starting palette; final colors and type will be approved through visual concepts and contrast checks.

Each open panel, context row, transport and status region reserves real grid space. Resize the viewport around the canvas, preserve document dimensions and selected-item coordinates, and preserve user zoom/pan where possible. If reflow would hide the selection, fit the selection into the available viewport without changing content.

On phones, cap sheet height to leave a visible editing viewport; start with a 160px minimum usable preview height. Account for safe-area insets and the software keyboard using the available viewport. When height is constrained, compact/collapse the timeline and use scrollable fields inside the sheet. Do not place a full-height sheet over the item. If a tiny landscape/keyboard viewport cannot satisfy both a usable preview and fields, treat that as a wireframe problem to resolve, not a passed requirement.

Popovers use one shared open state. Opening another closes the previous one. Escape, a close button and outside click dismiss them, then restore trigger focus. Anchor inside available interface space, flip/shift within the viewport and cap the scroll height. If there is no collision-free position outside the selected item's bounds and other controls, show the options in the reserved task area. Native OS dialogs/keyboard are outside app positioning control; the app must still resize to their reported viewport effects.

## Accessibility requirements

- Minimum 44×44px actionable hit areas, including close buttons, toggles and mobile controls. Small graph/path handles get larger nonoverlapping targets or equivalent numeric/list controls; do not enlarge targets so they intercept neighbors unpredictably.
- Visible focus; logical Tab order; Escape close/cancel; return focus to the origin. Panels are labeled regions, not focus-trapping modals unless the interaction genuinely needs a modal.
- Keyboard alternatives for canvas transforms, timeline resizing, graph edits, page reordering and selecting overlapping layers. Preserve all existing shortcuts and input-field guards.
- Use icons consistently from the existing Lucide set. Label unfamiliar actions; icon-only controls need accessible names and discoverable tooltips. Do not rely on hover on touch devices.
- Design targets: 4.5:1 ordinary text contrast and 3:1 large text/control boundaries/focus indicators as appropriate. Measure final colors; no claim of current compliance.
- Announce saving, long-running progress, failures and completion without forcing focus. Keep Cancel available. Respect reduced-motion preferences for sheets and transitions.
- Test keyboard-only operation, browser zoom, long labels, long file names and small screens as part of the final verification.

## New feature plans

### Pages: design/photo only

One existing design/photo project becomes one page without altering its content, positions, fonts or appearance. Additional pages have their own canvas/layers; project-level assets and backup packaging can be shared. Define the data model and compatibility before implementation so legacy projects still open and a portable backup preserves all pages.

The bottom Pages strip shows thumbnails and an active page. Proposed controls: Add page, Duplicate page, Rename page, Delete page and reorder. Keep at least one page; deletion and reorder are undoable. Supply accessible move-left/move-right alternatives to dragging. Selecting a page changes the editing context; it does not insert a video clip or change a composition.

Keep Export frame operating on the active page. Plan an explicit Current page / All pages choice within Output for still-image output; do not reinterpret the existing size-based Batch export as page export. A page set should package images with stable page names/order. Share and Backup must include every page and its required media/fonts. These are requirements for the new feature, not claims about existing support.

### Share: portable project file

Share prepares the same kind of portable project artifact as Backup. Where the browser supports sharing that file, show its native destination picker; otherwise download the file with a clear completion message. Cancellation and packaging failures stay visible. Existing Backup remains available with its current label and semantics.

This introduces no public URL, account invitation, background upload or cloud storage dependency. Never imply that exporting a media file and sharing an editable project are the same operation. For the new Pages model, the portable artifact must preserve the complete project, not only the active page.

### Search and canvas zoom

Feature search uses the audit labels and current aliases. Results show location, availability and a short purpose; selecting a result opens the real panel/section. Disabled actions explain their selection requirement rather than failing silently. Asset search filters each existing source; it does not imply a new stock-media service.

Canvas zoom and Fit canvas are new viewport controls; keep Timeline zoom explicitly separate. Neither changes export resolution or project dimensions. Test focus/selection visibility when zoom, panels and sheets change.

## Implementation decisions

The editor keeps the project name and save state visible. It puts the Add tools on the left, selection controls above the canvas and detailed editing in a dock. On phones the rail moves to the bottom. A sheet takes space from the preview. The user can scroll longer rows horizontally.

Projects opens a separate screen. The editor stays mounted so closing Projects returns to the same work. The project menu, assistant and help use the same reserved area as other tasks.

Page sets use ordered PNG downloads in Output. Share packages every canvas and imported asset together in one editable project file. The existing size presets continue to export variants of the active canvas.

## Verification plan

1. Produce readable wireframes/concepts for no item, text, image, side panel open and phone, plus Home. Include video/motion and the requested Pages/Share states where they affect the shell.
2. Verify every audit ID has a visible or discoverable destination; preserve exact labels, distinct operations, conditional availability and shortcuts. Carry IDs into the implementation checklist.
3. Check representative 1440×900, 1024×768, 768×1024, 390×844 and 320×568 viewports, plus short landscape, keyboard-open and browser-zoom cases.
4. Test selected items near every canvas edge; open fonts, crop, More, overlap picker, tracking, Output and caption tools; confirm canvas/panel/controls do not collide.
5. Exercise creation, import, editing, undo/redo, save/reload, backup/restore, captions, animation, compositions and export. Use user-provided media for audio/video checks. Include browser capability differences and local-render-only controls where that runtime is available.
6. Separately verify Pages migration, switching, reorder/delete undo, multi-page backup/restore and Share fallback/cancellation. Verify no cross-page edits or lost assets.
7. Report actual passes, failures and unavailable checks. Do not claim “everything works” or “nothing overlaps” based only on source review or a successful build.

See [verification](verification.md) for the checks performed and the remaining coverage limits.
