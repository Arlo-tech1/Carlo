# Carlo: feature audit and location map

This is the pre-design inventory and proposed map. See the [implemented locations, screenshots and verification results](verification.md) for the final review.

Baseline: `main` at `7b622f0` (25 December 2026), fetched and fast-forwarded from `origin/main` before completing this audit. Includes the existing uncommitted auth work. Audience: general creators making videos, designs and photo edits. Scope: Project Home and editor, including conditional browser/local-render tools.

Method: source inventory of the rendered React controls, menu options, conditional states, keyboard handlers and CSS. This is not a browser-tested usability report. Frequencies are design estimates for this audience, not analytics. Overlap risks below are supported by positioning rules; actual geometry, contrast and behavior still require browser verification after approval.

The tables double as the old-to-new map. Each ID is a preservation requirement. A row may group controls only where they share a location, frequency and destination; every grouped control is named. Runtime lists such as projects, fonts, media and cues are inventories of controls rather than fixed lists of user content. Availability restrictions, disabled states, defaults, units, formats, limits and error handling must carry over.

Inventory: 233 existing-control/feature rows and 7 separately identified additions. This is a grouped inventory, not a claim that the app has exactly 233 individual buttons.

Frequency: **C** constant context/status; **F** frequent within the relevant task; **O** occasional; **R** rare. Findings: **D** duplicate entry point; **M** mixed responsibilities; **H** hard to discover; **V** overlay risk; **T** small target/dense control; **—** no specific structural issue identified. These flags are not permission to remove a control.

Destination terms: **Top** = persistent editor header; **More** = labeled top More menu; **Add** = collapsible left panel; **Context** = reserved toolbar above the canvas; **Edit** = docked detail panel; **Bottom** = timeline/layers/pages and viewport controls. Only one expanded task panel at a time. See [layout proposal](layout-proposal.md) for the complete rules.

## Project Home and project management

Source: [ProjectHome.tsx](../../extensions/render-kit/ui/ProjectHome.tsx), [StudioWeb.tsx](../../extensions/render-kit/ui/StudioWeb.tsx), [design.ts](../../extensions/render-kit/ui/design.ts).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| H01 | Video; Motion Graphics; Design; Photo; Custom size | Home, Start a project | F | — | Home, same five creation choices |
| H02 | Project name; Create project; Close creation dialog | Home creation dialog | F | — | Home creation flow, same controls |
| H03 | Landscape 1920×1080; Vertical 1080×1920; Square 1080×1080 | Video, motion and photo creation | O | — | Same creation flow, Canvas size |
| H04 | Editorial post; Story poster; Video cover; Quote card | Home Design template picker; Projects dialog | O | D | Home Design picker; Add → Templates opens the same new-project operation |
| H05 | Width (px); Height (px); Editor: Video / Design / Motion Graphics | Custom size dialog | O | — | Custom size dialog |
| H06 | Frame rate: 24 / 25 / 30 / 60 fps | Video, motion and custom creation | O | D | Creation flow, Frame rate; preserve choices |
| H07 | Start with: Animated title / Blank timeline; Duration (seconds) | Motion Graphics creation | O | — | Motion Graphics creation |
| H08 | Recent drafts: thumbnail, name, dimensions, updated date; open draft; last project first | Home | F | — | Home, Recent drafts, with requested search added |
| H09 | Open sample | Home, Recent drafts heading | O | — | Home, same labeled action; retain resume-sample behavior |
| H10 | Restore backup (.arlo), opens separate copy | Home header; Projects dialog | R | D | Home header; Projects remains a shortcut to the same restore control |
| H11 | Opening project status; load/restore/create errors; empty drafts message | Home / creation flow | C | — | Inline in the originating Home region |
| H12 | Sign out when an account is present | Home and editor headers | R | — | Home account area; editor More → Sign out |
| H13 | Home, saves thumbnail and returns to draft list | Editor header | O | — | More → Home; retain save-in-progress disabling |
| H14 | Projects; project list/open project; Close projects | Editor header → Projects dialog | O | M | More → Projects; project list in a docked project task panel |
| H15 | Back up project; portable copy including media | Projects dialog | R | D | Projects → Back up project; same backup operation as other named shortcuts |
| H16 | Browser storage usage/quota; local-media and backup explanation | Projects dialog | O | H | Projects panel, storage footer |
| H17 | Recover an earlier edit; dated recovery copies open separate projects | Projects disclosure | R | H | More → Projects → Recover an earlier edit |
| H18 | Copy dimensions: 1920×1080 / 1080×1920 / 1080×1350 / 1080×1080; Create resized copy | Projects → Duplicate in another size | O | H | More → Projects → Duplicate in another size |
| H19 | Start from a design template | Projects disclosure | O | D | Existing named shortcut opens Add → Templates, still creates a separate project |
| H20 | Project name; Canvas shape: Landscape / Portrait / Social post / Square; Frame rate; Create project | Projects dialog, separate creation form | O | D | Projects → Create project; retain this starter-title flow separately until explicitly consolidated |
| H21 | Open a fresh copy of Afterglow | Bottom of Projects dialog | R | H | Projects → same labeled action; do not merge with Open sample |

## Editor shell, saving and navigation

Source: [Panel.tsx](../../extensions/render-kit/ui/Panel.tsx), [BackupNotice.tsx](../../extensions/render-kit/ui/BackupNotice.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| S01 | Arlo Studio editor identity; Carlo Home identity | Editor/Home headers | C | M | Retain current names pending explicit branding approval |
| S02 | Project name / Rename project; Enter commits, Escape cancels | Editor header | F | — | Top, editable project name |
| S03 | Save status, last saved time; autosave; saving/failure/invalid states | Editor header | C | — | Top status, always visible; preserve browser vs local meanings |
| S04 | Undo; Redo | Timeline toolbar or design rail; keyboard | F | H | Top, direct buttons; same history and shortcuts |
| S05 | Media / Show media panel / Hide media panel; Media library; Close media | Header, inspector navigation, library | F | D | Add rail Media toggle and panel close; existing named shortcuts route there |
| S06 | Edit / Show editing panel / Hide editing panel | Header | O | M | Context → More → Edit panel toggle; one detail panel replaces the open add panel |
| S07 | Carlo editing assistant | Header | O | M | More → Carlo; feature search also routes there |
| S08 | Design mode / Timeline mode | Header | O | M | Bottom mode control, same toggle and export-format effects |
| S09 | Keyboard shortcuts; Close shortcuts | Header icon → dialog | R | H | More → Keyboard shortcuts; docked help view |
| S10 | Backup / Download full project backup | Header | R | D | More → Backup, retain media-inclusive behavior |
| S11 | Save plan; download .render.json settings only | Header; Ctrl/Cmd+S | O | M | More → Save plan; keep label, shortcut and settings-only behavior |
| S12 | Download backup; estimated backup size; Remind me tomorrow | Inspector backup notice | O | D | Save-status notice area with same two labeled actions; never cover canvas |
| S13 | Inspector resize; double-click reset | Grip between canvas and inspector | O | T | Dock divider; preserve resizing/reset, add keyboard-operable divider |
| S14 | Error notice; Dismiss | Inspector footer | C | H | Reserved status region beside originating task, visible with panels collapsed |
| S15 | Layers / Captions / Output navigation | Right inspector tabs | F | M | Layers at Bottom; Captions in timeline tools; Output via More; each opens its named task panel |

## Adding and finding assets

Source: [Library.tsx](../../extensions/render-kit/ui/Library.tsx), [ImportMedia.tsx](../../extensions/render-kit/ui/ImportMedia.tsx), [Design.tsx](../../extensions/render-kit/ui/Design.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| A01 | Media; Audio library tabs | Left library | F | — | Add rail Media and Audio |
| A02 | Import media; multi-file chooser; global file drop; import progress/partial failures | Media/Audio library; editor drop target | F | — | Add panel Import media; persistent direct import shortcut on rail; retain insertion rules |
| A03 | Search media toggle; Filter media / Search by name | Library toolbar, hidden until opened | F | H | Visible search field at top of Media/Audio; retain labels and matching behavior |
| A04 | Grid view / List view | Library toolbar | O | T | Media/Audio panel view switch |
| A05 | Locate asset / Show on timeline; thumbnails, source dimensions/duration, waveforms | Library asset card | F | — | Same asset card behavior |
| A06 | Insert asset at playhead; drag asset to timeline | Asset plus button; drag/drop | F | T | Same direct insertion and drag actions, 44px insertion targets |
| A07 | Text tab; Plain text; Rise up; Typewriter; Wide tracking; Pop in; Soft fade; Slide in | Library → Text | F | D | Add → Text; all seven presets, same names and behavior |
| A08 | Add text; Text | Inspector footer; Design rail | F | D | Direct Text creation shortcut plus Add → Text catalog; shortcut labels retained |
| A09 | Rectangle; Ellipse; Triangle; Add shape | Design rail; motion inspector footer | F | M | Add → Elements, with direct Add shape control in applicable modes |
| A10 | Transitions / Clip entrance: Cut, Dissolve, Wipe, Slide, Iris, Zoom, Tear | Library → Transitions | O | M,D | Selected image/video Context → More → Transitions; same visual preset chooser |
| A11 | Asset count; no media/no audio/no matches states | Library | C | — | Media/Audio results region |

## Canvas, selection and preview

Source: [Monitor.tsx](../../extensions/render-kit/ui/Monitor.tsx), [TitleMove.tsx](../../extensions/render-kit/ui/TitleMove.tsx), [CanvasToolbar.tsx](../../extensions/render-kit/ui/CanvasToolbar.tsx), [CanvasActionMenu.tsx](../../extensions/render-kit/ui/CanvasActionMenu.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| V01 | Canvas / Motion / Player heading; dimensions, fps, pending changes | Above canvas | C | M | Canvas metadata strip, visually quiet |
| V02 | Canvas background color / Background | Monitor bar; Design rail | O | D | No-item Context → Background; same color-setting behavior |
| V03 | Transparent PNG | Design rail | O | M | No-item Context → Transparent PNG; retain current availability |
| V04 | Draft preview | Monitor bar, browser mode | O | M | Bottom → View → Draft preview |
| V05 | Build preview / Update preview / Refresh | Monitor bar, local-render mode | F | — | Direct preview control for local-render mode |
| V06 | Compare original colours | Monitor bar, browser mode | O | H | Image/video Context → Adjust, visible Compare original colours control |
| V07 | Transform on canvas | Monitor bar | F | H | Context, when relevant; preserve toggled behavior |
| V08 | Safe areas | Monitor bar | O | H | Bottom → View → Safe areas |
| V09 | Click to select; multi-select; drag to move; snap guides; Alt bypass | Canvas interaction | F | — | Canvas, same gestures; do not silently change snapping or selection semantics |
| V10 | Move, Rotate, Drag to resize handles; locked indicator | Selected object on canvas | F | T | Canvas handles retained, hit areas enlarged; numeric alternatives in Position |
| V11 | Edit selected text / Edit text on canvas; Enter commit, Shift+Enter newline, Escape cancel | Floating toolbar and on-canvas textarea | F | V | Context → Edit; inline text editor remains tied to selected text |
| V12 | Fonts / Browse and import fonts | Floating toolbar | F | D,V | Text Context → Fonts; docked font editor |
| V13 | Canvas text size | Floating toolbar | F | D,V | Text Context, Size input |
| V14 | Canvas fill color | Floating toolbar, text/shape | F | D,V | Text/shape Context, Fill input |
| V15 | Replace media / replacement file chooser | Floating toolbar, image/video | O | V | Image/video Context → Replace; preserve timing, edits and replacement validation |
| V16 | Crop / Crop source | Floating toolbar | F | V | Image/video Context → Crop; docked crop controls |
| V17 | Canvas volume percentage | Floating toolbar, audio | F | D,V | Audio Context, percentage input; preserve distinction from raw Gain |
| V18 | Timing | Floating toolbar, video/audio | O | V | Video/audio Context → Timing |
| V19 | Position / Edit layer controls | Floating toolbar | F | V | Visual Context → Position |
| V20 | Animate / Open keyframes | Floating toolbar, motion mode | F | V | Bottom animation strip → Animate; Keyframes section |
| V21 | Overlap / Pick overlapping layer; layer selection list; close picker | Floating toolbar and canvas picker | O | V | Context → Overlap; picker in reserved detail region |
| V22 | More layer actions; right-click / touch context action menu; close; Escape; arrow/Home/End navigation | Canvas overlay | O | V | Context → More; right-click opens same reserved actions region |
| V23 | Copy; Paste | Canvas action menu; Ctrl/Cmd+C,V | O | H | Context → More, direct entries; same internal layer clipboard |
| V24 | Duplicate; Delete | Canvas action menu | F | D | Bottom selected-item action row, one click; existing context menu shortcuts retained pending approval |
| V25 | Lock; Unlock | Canvas action menu | O | D | Layers row lock control; action-menu aliases preserved |
| V26 | Layer order: Bring forward; Bring to front; Send backward; Send to back | Canvas menu → Layer order | O | D | Context → Position, visible ordering group; keep exact labels |
| V27 | Align to page: Center horizontally; Center vertically | Canvas menu → Align to page | O | D | Context → Position, visible alignment group |
| V28 | Current time / total time | Transport below canvas | C | — | Bottom transport, same timecode units |
| V29 | Previous frame; Play/Pause; Next frame | Below canvas | F | — | Bottom transport, direct actions |
| V30 | Mute preview / Unmute preview | Transport | O | H | Bottom transport; keep separate from source mute and export audio |
| V31 | Fullscreen; fallback expanded view; Close expanded view; playback errors | Transport / canvas | O | — | Bottom → Fullscreen; explicit Close; errors in status strip |
| V32 | Click preview to play/pause where applicable; double-click selected text to edit | Canvas / preview video | F | — | Preserve playback and text-edit gestures; new no-item state must not silently replace them |

## Layers and arrangement

Source: [Layers.tsx](../../extensions/render-kit/ui/Layers.tsx), [Design.tsx](../../extensions/render-kit/ui/Design.tsx), [Panel.tsx](../../extensions/render-kit/ui/Panel.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| L01 | Selected layer dropdown | Layers inspector | F | D | Bottom Layers navigator; retain dropdown as compact navigator |
| L02 | Layer stack; select layer; selected/hidden/locked/group indicators | Inspector disclosure; design bottom rail | F | D | Bottom Layers view, one consistent location across modes |
| L03 | Layer name; uniqueness validation; Enter/blur commit; Escape cancel | Layers inspector | O | H | Layers selected row → Layer name |
| L04 | Filter layers / Find layer; no matches | Design rail only | O | H | Layers search; preserve filter and extend access to all modes |
| L05 | Select multiple layers / Select multiple; Shift/Ctrl/Cmd click | Design rail, timeline | F | D | Bottom Layers/timeline selection control and existing gestures |
| L06 | Group layers / Ungroup layers; Group clips / Ungroup clips | Design rail, timeline | O | D | Bottom selected-item group; preserve mode-specific wording |
| L07 | Lock position / Unlock position; Lock clips / Unlock clips | Design rail, timeline | O | D | Layers/timeline row controls; preserve lock semantics and aliases |
| L08 | Move up; Move down; Bring forward; Send backward | Design rail and Timing & layer order | O | D | Context → Position ordering group, preserve existing labels where used |
| L09 | Duplicate layer / Remove layer; Duplicate clip / Delete clip | Design rail / timeline | F | D | Bottom selected-item actions, same mode-specific names |
| L10 | Visibility per layer; Show layer | Design rail; Timing & layer order | O | D | Layers row visibility action; Show layer field remains an alias |
| L11 | Center horizontally; Center vertically | Design rail | O | D | Context → Position → alignment group |
| L12 | Space across; Space down (3+ selected layers) | Design rail | O | H | Context → Position, visible only for valid selection |
| L13 | Create composition; Open composition; Duplicate composition; Back to main timeline | Layers inspector, selection-dependent | O | H | Bottom composition controls/breadcrumb; preserve nested editing rules |

## Text, shapes and image controls

Source: [Layers.tsx](../../extensions/render-kit/ui/Layers.tsx), [Design.tsx](../../extensions/render-kit/ui/Design.tsx), [TypeTools.tsx](../../extensions/render-kit/ui/TypeTools.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| E01 | Title text textarea | Layers inspector | F | D | Text Context → Edit, same text editor plus on-canvas editing |
| E02 | Text alignment: left / center / right | Layers inspector | F | H | Text Context, direct alignment selector |
| E03 | Line height | Layers inspector | O | H | Text Context → More → Line height |
| E04 | Size · px; Fill | Layers inspector | F | D | Text Context; same values as canvas shortcuts |
| E05 | Typeface: Inter, serif, monospace, system-ui, Georgia, Arial, current custom font | Layers inspector | F | D | Text Context Fonts selector, same built-in options |
| E06 | Browse and import fonts | Layers inspector | F | D | Context → Fonts, same named shortcut |
| E07 | Entrance: none / fade / rise / pop / typewriter / tracking / slide; Frames | Text inspector | O | H | Text Context → More → Entrance, grouped with motion tools |
| E08 | Motion presets disclosure; Motion preset name; Save motion preset | Text inspector | O | H | Text Context → More → Motion presets |
| E09 | Apply saved motion preset; Remove preset | Motion presets | O | — | Same preset list in Motion presets |
| E10 | Import presets (.json); Export presets | Motion presets | R | H | Same Motion presets panel; no additional nested menu |
| E11 | Shape: rectangle / ellipse / triangle; Shape fill; Width; Height | Shape inspector | F | H | Shape Context, with dimensions in Position |
| E12 | Scale; Scale percentage; Opacity; Opacity percentage; double-click reset | Transform section | F | H | Context → Position, visible numeric and slider controls |
| E13 | Position X; Position Y; Rotation ° | Transform section | F | H | Context → Position, same units, bounds and keyframe behavior |
| E14 | Reset transform and motion keys | Transform heading icon | R | H | Position → labeled reset action; preserve removal of non-volume keys |
| E15 | Fit: contain / cover | Image/video Transform | O | H | Image/video Context → Crop, Fit control |
| E16 | Crop left %; right %; top %; bottom %; Reset crop | Crop source disclosure | F | H | Context → Crop, same nondestructive source-edge cropping |
| E17 | Blend mode: Normal, Multiply, Screen, Overlay, Soft light, Darken, Lighten, Difference | Layers → DesignTools | O | M | Context → More → Blend mode |
| E18 | Mask: none / circle / rounded / diamond / oval | Image/video DesignTools | O | M | Context → More → Mask; retain separate static-mask behavior |
| E19 | Portrait cutout; Remove background; progress/Cancel; preview; Apply cutout; Discard | Image inspector disclosure, browser only | O | H | Image Context → More → Portrait cutout; same review/apply workflow |

## Fonts

Source: [FontLibrary.tsx](../../extensions/render-kit/ui/FontLibrary.tsx), [FontName.tsx](../../extensions/render-kit/ui/FontName.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| F01 | Fonts panel; Close font library; Escape; restore trigger focus | Left dock; overlay at medium/small sizes | F | V | Edit dock on desktop; reserved bottom sheet on phone |
| F02 | Catalog; Saved; Device (supported browsers only) | Font panel | O | — | Same source tabs; preserve device-permission flow |
| F03 | Search font catalog / saved fonts / device fonts | Font panel | F | — | Same visible search field |
| F04 | All; Sans serif; Serif; Display; Handwriting; Monospace; Slab serif; Icons; Other | Font category chips | O | M | One category selector showing all nine options on demand |
| F05 | Project fonts; Saved fonts; installed font rows; font-name previews; apply font row | Font results | F | — | Same results and previews in Fonts |
| F06 | Catalog font row: apply/default style or save without selection | Font results | F | — | Same one-click behavior |
| F07 | Styles and character sets; Style; Character set; Apply font / Save font; Close font options | Expanded family details | O | H | In-panel details; preserve variants and subsets |
| F08 | More [category]; Show more fonts | Font results | O | — | Same pagination/category actions |
| F09 | Retry catalog; busy/error/no-match/unlocked-selection messages | Font panel | O | — | Same inline states |
| F10 | Import font files; multi-file .ttf/.otf/.woff/.woff2 chooser | Font panel footer | O | — | Fonts footer, same local import |

## Colour adjustment

Source: [Grade.tsx](../../extensions/render-kit/ui/Grade.tsx), [Layers.tsx](../../extensions/render-kit/ui/Layers.tsx), [color.ts](../../extensions/render-kit/src/color.ts).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| G01 | Brightness; Contrast; Saturation, slider and percentage field; double-click reset | Transform → Adjust | F | M | Image/video Context → Adjust, primary fields |
| G02 | Reset color | Adjust heading icon | O | H | Adjust, labeled reset for basic adjustments only |
| G03 | Colour grade disclosure | Layers inspector | O | H | Context → Adjust, Colour grade section |
| G04 | Cinema; Amber; Blue hour; Mono; Matte | Colour grade presets | O | — | Same preset chooser |
| G05 | Reset grade | Grade preset area | O | H | Colour grade, labeled reset distinct from Reset color |
| G06 | Import LUT (.cube); remove current LUT | Colour grade | R | — | Colour grade → LUT controls, no extra nesting |
| G07 | Exposure; Temperature; Tint; Shadows; Highlights; Hue; Saturation; Lightness; Intensity; per-slider reset | Colour grade | O | M | Colour grade, related rows in the scrollable dock |
| G08 | Curves: master / red / green / blue; five value sliders per channel | Colour grade | R | H | Colour grade → Curves, visible controls after section expansion |
| G09 | Transition: cut / dissolve / wipe / slide / iris / zoom / tear; Frames | Adjust section | O | M,D | Context → More → Transitions, preserve Frames and overlap semantics |

## Audio and timing

Source: [Tempo.tsx](../../extensions/render-kit/ui/Tempo.tsx), [Layers.tsx](../../extensions/render-kit/ui/Layers.tsx), [Tracks.tsx](../../extensions/render-kit/ui/Tracks.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| U01 | Extract audio / Extract audio from selected video; extraction state | Video inspector and timeline toolbar | O | D | Video Context → More → Extract audio; preserve both handlers' functional result |
| U02 | Speed & curves; Playback speed; Apply [speed]×; current speed/frame count | Video/audio inspector | O | H | Context → Timing → Speed & curves |
| U03 | Seven Speed point sliders; Rush; Slow focus; Ramp up; Apply speed curve | Speed & curves | R | H | Same panel; keep seven grouped-cut behavior |
| U04 | Source audio → Mute | Inspector | F | H | Audio/video Context, direct Mute action |
| U05 | Gain | Source audio | F | D | Audio/video Context, Gain field; percentage shortcut must remain consistent |
| U06 | Pan | Source audio | O | H | Context → More → Source audio |
| U07 | Fade in · fr; Fade out · fr | Source audio | O | H | Context → More → Source audio |
| U08 | Timing & layer order disclosure; frame count | Inspector | O | M | Context → Timing; ordering remains in Position |
| U09 | Start · frame | Timing & layer order | O | H | Context → Timing, same move operation |
| U10 | Restore edges | Timing & layer order | O | H | Context → Timing, direct action |
| U11 | Trim to in; Trim to out | Timing & layer order | O | H | Context → Timing, direct actions |

## Timeline and direct editing

Source: [Tracks.tsx](../../extensions/render-kit/ui/Tracks.tsx), [TimelineKeyframes.tsx](../../extensions/render-kit/ui/TimelineKeyframes.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| T01 | Resize timeline; double-click reset | Timeline top divider | O | T | Bottom divider; add keyboard resizing |
| T02 | Split clip / Split selected caption | Timeline toolbar | F | — | Bottom selected-item actions, direct control |
| T03 | Previous edit; Next edit | Timeline toolbar, hidden at some small widths | O | H | Bottom transport → More; retain both on every screen size |
| T04 | Snap to edges; Alt-drag bypass; snapping to playhead/beat targets | Timeline toolbar and drag behavior | F | — | Bottom timeline toolbar, direct toggle |
| T05 | Zoom out; Timeline zoom slider; Zoom in; Fit timeline | Timeline toolbar | F | M | Bottom, explicitly labeled Timeline zoom; preserve meaning |
| T06 | Pinch timeline zoom; Pan timeline slider; horizontal timeline scroll | Timeline, touch-specific pan control | F | T | Same timeline viewport and explicit pan/zoom controls |
| T07 | Playhead ruler, scrubbing, keyboard seek; timecode | Timeline ruler | F | — | Same bottom ruler |
| T08 | Clip select; Enter/double-click locate; drag move; trim start/end | Timeline clips | F | T | Same timeline interaction with accessible alternatives in Timing |
| T09 | Enable/Disable individual clip, source-dependent visibility or mute | Hover control on clip | O | H,T | Timeline row/selection action always reachable by keyboard/touch |
| T10 | Enable/Disable Visual, Overlay, Text, Audio, Captions tracks, including repeated lanes | Track headers | O | T | Bottom track headers, same per-kind behavior |
| T11 | Close gap before [clip] | Inline gap button | O | H,T | Same gap action with accessible labeled selection fallback; audio/captions remain in place |
| T12 | Drag/drop asset insertion at timeline position | Timeline lanes | F | — | Same gesture and insertion rules |
| T13 | Caption selection; move cue; trim cue start/end | Caption timeline lane | F | T | Same lane; opens Captions task panel |
| T14 | Keyframe property; Add keyframe / Keyframe set | Timeline keyframe strip | F | D | Bottom animation strip while animating; same channel and add rules |
| T15 | Keyframe diamonds: select/seek; drag to retime; arrow ±1 / Shift ±10; snapping | On timeline clips | F | T | Same timeline; keep grouped-property retiming and lock rules |
| T16 | Beat marker ticks; snap line; export-range shading; needle | Timeline | C | — | Same information in bottom timeline |

## Keyframes, motion and masks

Source: [Layers.tsx](../../extensions/render-kit/ui/Layers.tsx), [KeyGraph.tsx](../../extensions/render-kit/ui/KeyGraph.tsx), [MotionPath.tsx](../../extensions/render-kit/ui/MotionPath.tsx), [AnimationExtras.tsx](../../extensions/render-kit/ui/AnimationExtras.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| K01 | Keyframes; Property selector; Add key | Layers inspector, position depends on project mode | F | D,H | Animate task panel, fixed first section |
| K02 | x, y, scale, opacity, volume, rotation; maskX, maskY, maskWidth, maskHeight, maskFeather properties, filtered by kind | Keyframe selectors | O | — | Same property set and filtering in animation controls |
| K03 | Previous key; Next key | Keyframes inspector | F | H | Bottom animation navigation, direct controls |
| K04 | Key frame-time button / seek; Value; Easing: linear / hold / in / out / smooth; Delete key | Keyframe list | F | T | Animate selected-key detail, same fields |
| K05 | Value graph; drag point to change frame/value; click to seek | Keyframes inspector | O | T | Animate → graph; add keyboard equivalent without changing interpolation |
| K06 | Copy animation; Paste at playhead | Keyframes inspector | O | H | Animate panel, same compatibility and collision handling |
| K07 | Custom easing and speed graph; Segment starts at | Keyframes inspector disclosure | R | H | Animate → Custom easing and speed graph |
| K08 | X1; Y1; X2; Y2; Apply curve; Reset curve | Custom easing | R | T | Same selected-segment fields, distinct from media speed curves |
| K09 | Staggered text; Animate by: off / letter / word / line | Text inspector | O | H | Text Context → More → Staggered text |
| K10 | Delay · frames; Duration · frames; Rise · text heights | Staggered text | O | — | Same Staggered text controls |
| K11 | Animated mask; Mask shape: none / rectangle / ellipse | Visual inspector | O | H | Context → More → Animated mask; separate from static Mask |
| K12 | Mask X/Y/Width/Height/Feather percentage fields; keyed current values | Animated mask | O | — | Same mask detail controls and keyframe coupling |
| K13 | Motion paths toggle; selected path and other path traces | Monitor toolbar and canvas | F | H | Bottom animation strip → Motion paths; paths remain on canvas as editing guides |
| K14 | Add point / Add motion point at playhead | Transport | F | M | Bottom animation strip, direct action |
| K15 | Motion point seek, drag position, arrow nudge, Shift larger nudge, Escape cancel; off-canvas indicator | Canvas path points | F | T | Same path editing; larger hit areas and numeric alternatives |
| K16 | Incoming curve handle; Outgoing curve handle; drag/arrows adjust; Delete resets handle; Escape cancels | Selected path point | O | T | Same canvas handles with reserved numeric detail controls |

## Object tracking, beat markers and brand kit

Source: [ProjectTools.tsx](../../extensions/render-kit/ui/ProjectTools.tsx). These are included from the new Git commit, not proposed additions.

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| P01 | Object tracking disclosure; Tracking video | Bottom of Layers inspector | O | H,M | Relevant visual Context → More → Object tracking |
| P02 | Capture start frame; Mark tracking point (pointer/arrows) | Object tracking | O | — | Same task panel, preview above fields |
| P03 | Track and attach; Tracking progress; Cancel tracking; result/error status | Object tracking | O | — | Same review/action flow; editing canvas remains visible |
| P04 | Beat markers; Beat source; Detect beats; detection/count messages | Bottom of Layers inspector | O | M,H | Bottom timeline → Beat markers task panel |
| P05 | Add marker at playhead / Remove marker; Clear markers | Beat markers | O | — | Same panel; add/remove also direct while beat task is active |
| P06 | Brand kit disclosure | Bottom of Layers inspector | O | M,H | More → Brand kit management; insertable logos also available as asset references |
| P07 | Brand color; Save color | Brand kit | O | — | Brand kit → colors |
| P08 | Saved color → Background; Layer fill; Remove [color] | Brand kit | O | M | Same labeled controls in Brand kit; do not merge background and fill |
| P09 | Add brand logo; import progress; logo preview; Use [logo]; Remove [logo] | Brand kit | O | M | Brand kit management; Add → Media can reference the same saved logos for insertion |
| P10 | Save selected font; apply saved brand font; Remove [font] | Brand kit | O | M | Same Brand kit controls, without duplicating stored font data |

## Captions

Source: [Captions.tsx](../../extensions/render-kit/ui/Captions.tsx), [Transcribe.tsx](../../extensions/render-kit/ui/Transcribe.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| C01 | Captions tab / task | Right inspector | F | M | Bottom timeline → Captions; docked caption editor |
| C02 | Auto captions; Spoken audio; Transcribe clip; progress/Cancel | Captions disclosure, browser only | O | H | Captions panel, Auto captions section |
| C03 | Transcript summary; Replace captions in clip | Auto captions result | O | — | Same review/apply controls; no automatic replacement |
| C04 | Burn in captions | Captions and Output | O | D | Captions owns setting; Output keeps same synchronized export shortcut |
| C05 | Highlight spoken words; Word colour | Captions | O | — | Captions → style controls |
| C06 | Style: cinema / boxed / gold / bold; Size · px | Captions | O | — | Same style controls, distinct from text-layer formatting |
| C07 | Offset · frames; Apply offset | Captions | R | H | Captions → More → offset controls |
| C08 | Import SRT or VTT; Append imports after last caption | Captions toolbar | O | T | Captions import group; keep replace/append semantics |
| C09 | Add caption at playhead | Captions toolbar | F | T | Captions toolbar, direct action |
| C10 | Find captions; cue count | Captions | F | — | Same visible search/count |
| C11 | Save SRT; Save VTT; export-range explanation | Captions | O | — | Captions export group, preserve range-bound downloads |
| C12 | Cue time / seek; cue text textarea; current-cue highlight | Cue rows | F | — | Same cue list |
| C13 | Split at playhead; Merge with next; Delete caption | Cue rows and timeline | F | D,T | Selected cue action row; timeline shortcuts remain available |
| C14 | First frame; End excl. | Each cue row | F | T | Selected cue timing row, preserve exclusive-end meaning |
| C15 | Speech timing/even spacing status; Use even spacing | Highlighted cue detail | O | H | Cue More → Use even spacing; timing status remains visible |
| C16 | Caption-shrinks-to-fit warning | Cue row | C | — | Same cue-specific warning |

## Editing assistant

Source: [Assistant.tsx](../../extensions/render-kit/ui/Assistant.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| Q01 | Carlo; Close Carlo; Editing request | Modal over editor | O | V | More → Carlo, docked task panel |
| Q02 | Spoken word; Travel film; Film noir example prompts | Assistant | O | — | Same prompt choices |
| Q03 | Apply layer edits to: Whole project / Selection | Assistant | O | — | Same scope selector |
| Q04 | Voice for auto captions | Assistant | O | — | Same imported recording selector |
| Q05 | Flexible phrasing · on-device AI | Assistant | R | — | Same labeled option and model-download explanation |
| Q06 | Plan edit; progress; Cancel; errors | Assistant | O | — | Same staged planning workflow |
| Q07 | Review your edit; per-change checkboxes/counts; Transcript preview | Assistant review | O | — | Same review step in task panel |
| Q08 | Back; Apply edits; one-step undo | Assistant review | O | — | Same actions and explicit application behavior |

## Output and export

Source: [Panel.tsx](../../extensions/render-kit/ui/Panel.tsx).

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| O01 | Export / Export frame; Ctrl/Cmd+E; starts immediately with current settings | Header | F | — | Top, same immediate action; do not silently turn it into a settings opener |
| O02 | Output / Export settings | Inspector tab | O | M | More → Output, docked settings panel |
| O03 | File name, extension display | Output | O | — | Output, first field |
| O04 | Format: browser-supported MP4/WebM/PNG still; local-render MOV also | Output | O | — | Same capability-dependent options |
| O05 | Resolution: 25% / 50% / Original; local-render 200% | Output | O | — | Same choices and upscaling warning |
| O06 | Size, codec, fps, lossless information; browser format-support message | Output | C | — | Same output summary |
| O07 | Check export; checking state; media/font errors and warnings | Output, browser only | O | — | Output, preflight section |
| O08 | Encode every frame | Output, browser video only | O | — | Output, encoding controls |
| O09 | Quality: Draft · fast / Balanced · recommended / Master · high quality | Output, non-PNG | O | — | Output, encoding controls |
| O10 | Batch export: Landscape / Portrait / Square; Export selected sizes | Output, browser only | O | H | Output → Batch export; preserve selected-size behavior |
| O11 | Per-size batch status; Download landscape/portrait/square | Batch export results | O | — | Same batch results list |
| O12 | Export range; Reset; First frame; Last frame (included) | Output, non-PNG | O | H | Output → Export range, preserve inclusive last-frame label |
| O13 | Set in; Set out | Export range | O | — | Same range controls |
| O14 | Include source audio | Output, non-PNG | O | — | Output → Audio, distinct from preview/source mute |
| O15 | Master gain; codec/mix information; audio enabled / silent range status | Output → Audio | O | M | Same Output → Audio controls; not merged with clip gain |
| O16 | Burn in captions export shortcut | Output | O | D | Same shortcut to the shared captions setting |
| O17 | Preview/export phase, progress, frames, elapsed time; Cancel | Inspector footer; recording overlay | C | V,D | Reserved bottom status strip, Cancel always reachable; preserve export interaction lock |
| O18 | Export ready / verified; summary; Earlier edit state; Download output; Dismiss export | Inspector footer | O | H | Output result strip, visible independently of open editing panel |
| O19 | Frame / time range / frame count / format summary | Inspector footer | C | — | Output summary and bottom range metadata |

## Keyboard and interaction preservation

Source: Panel, Monitor, TitleMove, Tracks, CanvasActionMenu, MotionPath, TimelineKeyframes, FontLibrary and ProjectTools handlers.

| ID | Existing feature / controls | Current location | Use | Flag | Proposed location |
|---|---|---|---|---|---|
| I01 | Space play/pause; S split; Delete selected clip/caption; left/right step; Shift step ten | Editor keyboard | F | — | Preserve, including text-input guards and contextual routing |
| I02 | Ctrl/Cmd+Z undo; Y or Shift+Z redo; S Save plan; E Export | Editor keyboard | F | — | Preserve; show in Keyboard shortcuts |
| I03 | Ctrl/Cmd+C/V/D layer copy/paste/duplicate | Browser editor keyboard | F | H | Preserve internal clipboard behavior; document alongside menu commands |
| I04 | Design Ctrl/Cmd+A select layers; G group; Shift+G ungroup; arrow nudge/Shift 10px | Design keyboard | F | — | Preserve mode restrictions and lock checks |
| I05 | Escape cancels applicable operation, closes menus/fonts, clears multi-selection; dialog cancellation | Contextual handlers | F | — | Preserve operation semantics; predictable close order and focus return |
| I06 | Action-menu ArrowUp/Down, Home/End, Escape; focus entry/return | Canvas action menu | O | — | Preserve in docked action menus |
| I07 | Graph/transform pointer actions, frame/value alternatives | Canvas/graph/timeline | F | T | Preserve gestures; supply keyboard alternatives for pointer-only parts |

## Requested additions, not existing features

These do not count as preserved features. Their design is separate from the existing feature map.

| ID | Addition | Decision / scope | Proposed location |
|---|---|---|---|
| N01 | Feature search | Requested by user. Search labels, aliases and descriptions; opens/focuses actual controls; does not execute destructive commands from text entry. | Top Search; same entry on phone |
| N02 | Asset search expansion | Requested by user. Keep existing media/font/caption/layer search; extend discovery to template, shape and brand-asset sources. | Each Add panel, plus scoped search results |
| N03 | Pages | User selected multiple canvases in design/photo projects. Preserve video/motion timelines and compositions. Plan navigation, add, duplicate, rename, reorder and delete with undo; never silently reinterpret existing clips as pages. | Bottom Pages in design/photo projects |
| N04 | Share | User selected portable project file with media. Reuse the validated portable-backup path; native file sharing where supported, file download fallback. No link hosting or live collaboration implied. | Top Share; phone top or immediate top overflow |
| N05 | Canvas zoom / Fit canvas | Canvas currently fits its region; existing zoom controls change timeline scale. New viewport zoom must be distinct and must not change project pixels. | Bottom, separately labeled from Timeline zoom |
| N06 | No-item selection state | Current Panel defaults/falls back to a clip and does not expose a consistent true deselected state. Proposed explicit canvas/no-item state is a behavior addition requiring layout approval. | Canvas background selection / Context canvas settings |
| N07 | Home draft search | Use the requested search capability to filter on-device drafts by name. No cloud project listing or new storage model. | Above Recent drafts |

## Findings and preservation decisions

| Finding | Evidence / effect | Proposed response |
|---|---|---|
| Header carries navigation, panel visibility, assistant, mode, help, backup, saving and export at once | Panel header controls are individually mounted; smaller CSS hides labels/actions | Keep identity/history/status/output up top; move infrequent tools into labeled More; retain keyboard access |
| Add and edit are mixed | Library Transitions edits a selected clip; DesignRail adds shapes beside layer ordering; ProjectTools lives below selected-layer settings | Left rail adds; contextual/edit controls modify; project tools get explicit destinations |
| Duplicated entrances | Add text, fonts, extract audio, layer order, lock, duplicate/delete, backups and burn captions appear in multiple places | Share one command implementation and one canonical home. Retain labeled shortcut aliases until approval explicitly permits visible consolidation |
| Some apparent duplicates are different operations | Open sample vs fresh Afterglow copy; Save plan vs backup; preview mute vs clip mute vs export audio; basic Saturation vs Grade saturation; static vs animated masks; retiming speed vs keyframe easing | Keep each distinct; do not merge names, values or behavior |
| Canvas toolbar and menus can occupy project pixels | studio.css `.canvas-selection-bar` is absolute at the top of `.ar-screen`; canvas-actions.css positions menus absolutely; menu clamping checks screen bounds, not selected-item bounds | Reserved contextual row and docked action region; clamp small popovers to available chrome, not canvas |
| Font panel overlays medium/phone layouts | font-library.css uses absolute positioning at 761–1000px and fixed positioning at ≤760px | One task dock that participates in layout; phone sheet consumes layout height |
| Target sizes fall below requested 44px | Canvas buttons 34px; menu buttons 33px; font controls 27–39px; close-gap 25px; some mobile header/track controls smaller | Minimum 44×44 hit area; increase spacing or use detail controls where adjacent handles would collide |
| Rare tools become long inspector scrolls | Tracking, brand kit and beats follow all layer controls; keyframe section changes position by mode | Stable task entry points, direct deep links from feature search |
| Project creation exists in two nonidentical flows | Home creates blank canvases/motion starters; Projects form creates a starter title and includes Social post | Preserve both behaviors until a separate consolidation decision; do not silently replace one |
| Layer navigation shifts by mode | Bottom design layer list vs timeline plus inspector stack/dropdown | One bottom Layers navigator; retain timeline view for time-based work |
| True no-selection view is missing | Panel initializes selected to the first valid clip and restores a fallback when absent | Explicit new selection state, covered by approval and later state tests |
| Keyboard coverage is uneven | KeyGraph circles and transform handles use pointer handlers; numeric fields and some timeline/path controls provide partial alternatives | Complete keyboard paths, visible focus and focus return; browser testing required |
| Naming is inconsistent | Home says Carlo; editor header says Arlo Studio; other labels vary by mode | Preserve names now; visual branding or label standardization requires explicit approval |
| Search is fragmented | Media search is toggled; fonts/captions/design layers have their own search; no command search | Visible source search plus feature search with exact-label aliases |
| Small-screen feature reachability is incomplete | CSS hides `.wide-tools`; compact controls are smaller and some labels disappear | Put rare actions in labeled More, never CSS-hide the only access path |

The inventory records the original controls. Use the [verification table](verification.md) alongside these rows for the final routes and the extent of browser testing.
