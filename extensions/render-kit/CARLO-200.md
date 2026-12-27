# Carlo · 200 improvements

Start in **Projects** to organize drafts and check local media. In the workspace, choose **More → Editing tools** or press **Ctrl/⌘ + /**. Use **Find tools** to jump directly to a section. Changing a project from the toolbox uses Carlo’s existing undo and autosave system.

Stars, pinned tools, guides and viewing preferences stay on this device. Saved edits, including audio levels and beat markers, travel with the project. A portable backup includes the original media. Storage checks only verify whether file keys exist locally.

## Design references

- [Final Cut Pro project search](https://support.apple.com/en-az/guide/final-cut-pro/ver65764b45/mac) informed combined search terms and filters. [Premiere shortcuts](https://helpx.adobe.com/premiere/desktop/get-started/keyboard-shortcuts/default-keyboard-shortcuts.html) informed the in, out and marker controls. Carlo’s J and L commands step through time.

- [Adobe Express safe zones](https://helpx.adobe.com/uk/express/mobile/publish-and-share/set-safe-zones.html) informed the non-exporting canvas overlays. The social guide is an approximation. Check the destination app before publishing.

- [After Effects interpolation](https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/animation-keyframes/keyframe-interpolation.html) and [keyframe editing](https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/animation-keyframes/editing-moving-copying-keyframes.html) informed timing and curve tools.

- [Premiere transcript editing](https://helpx.adobe.com/in/premiere/desktop/add-text-images/insert-captions/find-and-replace-text-in-transcription.html) and the [English timed text guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-USA-Timed-Text-Style-Guide) informed caption cleanup. The review flags are editorial suggestions, specific to this release. They do not certify a deliverable.

- [W3C dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [reduced motion](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html) and [contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) informed focus, motion and color checks. Carlo compares flat colors without sampling imagery under the text.

- [Browser storage estimates](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate) and [persistence requests](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) informed the device panel. Available space is approximate and the browser decides whether to grant protection.

## Verification

Run `npm run build:hosted`, `npm run lint` and `npm test` in this package. Run `ARLO_BROWSER=/path/to/chromium node scripts/workspace-test.ts` for the cross-device smoke test. Its in-memory backend isolates all projects from production. Browser checks cover representative workflows and responsive layouts. The numbered entries describe changes. Several can share a single workflow test.

## Sign-in and registration

[Auth.tsx](ui/Auth.tsx)

1. Detect a lost connection and explain it before submitting.
2. Enable sign-in automatically on reconnection without losing entries.
3. Remove whitespace pasted around an email address.
4. Request Next and Go actions on mobile keyboards.
5. Report Caps Lock in the password field.
6. Count down the characters needed for registration.
7. Conceal a revealed password when the app moves into the background.
8. Hide the password on submission, including failed attempts.
9. Clear stale sign-in errors when editing a field.
10. Focus the appropriate field when switching account modes.

## Finding drafts

[ProjectHome.tsx](ui/ProjectHome.tsx)

11. Search layer names and text inside drafts.
12. Search caption content from Home.
13. Match page names in multipage designs.
14. Find canvases by dimensions using x or ×.
15. Match multiple terms in any order and ignore accents.
16. Focus and select the project query with /.
17. Open a single matching result with Enter.
18. Announce matching and total counts.
19. Clear active filters without waiting for an empty result.
20. Remember grid or list layout on this device.

## Organizing projects

[ProjectHome.tsx](ui/ProjectHome.tsx)

21. Star projects on this device and filter for favorites.
22. Filter synced, local and pending projects.
23. Filter by canvas orientation.
24. Find timelines with a separate soundtrack.
25. Find captioned timelines.
26. Sort by oldest edit, duration or layer count.
27. Sort titles in natural numeric and reverse order.
28. Inspect exact edit times, frame rate or page count from a project card.
29. Duplicate a project from Home under a unique name after retrieving its files.
30. Download a complete draft backup directly from Home.

## Device storage and sync

[DeviceStorage.tsx](ui/DeviceStorage.tsx)

31. Show offline status on the project hub.
32. Summarize synced, waiting and local projects.
33. Inspect browser storage usage.
34. Estimate remaining browser capacity.
35. Warn when usage exceeds 85% of the browser quota.
36. Check whether browser storage is persistent.
37. Request persistence on demand if supported.
38. Audit local media, fonts and brand assets without downloading them.
39. List missing file counts per draft with the relevant recovery action.
40. Check cached assets by IndexedDB key without copying large files into memory.

## Starting a canvas

[ProjectHome.tsx](ui/ProjectHome.tsx)

41. Offer landscape UHD and widescreen cinema presets.
42. Offer thumbnail and classic 4:3 presets.
43. Swap custom width and height.
44. Lock the custom aspect ratio and round the other axis to even pixels.
45. Start blank videos at a chosen duration.
46. Add low, cinema and high frame-rate choices.
47. Pick the canvas color before creation.
48. Start a design with a transparent background.
49. Choose fit or edge-cropped fill for the initial photo or video.
50. Review the selected file size before importing.

## Canvas guides

[Guides.tsx](ui/Guides.tsx)

51. Toggle a central crosshair.
52. Show thirds for composition.
53. Display a fine ten-division grid.
54. Set an independent action-safe margin from 1% to 40%.
55. Adjust title-safe margins independently of action margins.
56. Show an approximate safe area for vertical social overlays.
57. Preview a centered square crop.
58. Preview a 4:5 crop.
59. Preview a 16:9 crop.
60. Overlay diagonal alignment guides.

## Editor keyboard controls

[Panel.tsx](ui/Panel.tsx)

61. Open the editing toolbox with Ctrl or Command and /.
62. Open shortcut help with ?.
63. Toggle guide visibility with G.
64. Fit the canvas or change zoom from the keyboard.
65. Jump to the first or last frame with Home or End.
66. Step by one or five seconds with J or L and optional Shift.
67. Pause without toggling playback with K.
68. Set in and out points from I and O, keeping a valid range.
69. Toggle a marker with M without key-repeat duplicates.
70. Jump between beat markers with the bracket keys.

## Tool discovery

[Workspace.tsx](ui/Workspace.tsx)

71. Add a categorized editing toolbox to More.
72. Find tool sections directly through the existing command search.
73. Keep the four most recent tool choices on this device.
74. Clear recent tool choices.
75. Pin and unpin commands in Quick access.
76. Match accented tool names in search.
77. Prioritize exact names over longer prefix matches.
78. Navigate search results six at a time with Page Up and Page Down.
79. Reset a tool search without closing it.
80. Protect composition input and Alt-modified shortcuts from editor key handlers.

## Layer navigator

[Toolbox.tsx](ui/Toolbox.tsx)

81. Search layers by typeface.
82. Read the text of a layer through search.
83. Filter to visible layers at the playhead.
84. Find hidden content.
85. Find locked layers.
86. Isolate layers with animation.
87. Locate grouped layers and compositions.
88. Filter by media or graphic type.
89. Review start times and frame counts side by side.
90. Jump to a matching layer and select it from the same result.

## Time and markers

[editTools.ts](ui/editTools.ts)

91. Jump to an absolute frame.
92. Seek to a timestamp or decimal seconds.
93. Jump by a signed relative time.
94. Create a tempo grid inside the export range.
95. Build markers from layer starts.
96. Convert caption starts to markers.
97. Mark visible keyframes on the selection.
98. Clear markers in the current range while keeping the others.
99. Visit or remove individual markers in a timecode list.
100. Export marker frames and timestamps as CSV.

## Export range and delivery

[Toolbox.tsx](ui/Toolbox.tsx)

101. Span the selected clips with one range.
102. Select the region surrounding the playhead between markers.
103. Select the spoken span from the first to last caption.
104. Isolate a two-second window around the playhead.
105. Review the first or last five seconds.
106. Move the range forward or back by its length.
107. Play just the selected range.
108. Jump precisely to its first or last included frame.
109. Set half-scale proof or full-size master quality in one action.
110. Verify output dimensions, frame count and duration together.

## Text cleanup

[editTools.ts](ui/editTools.ts)

111. Limit changes to selected text or include all text on the canvas.
112. Preview a literal replacement before applying.
113. Apply case-sensitive or insensitive changes.
114. Replace matches in the first matching layer or all matching layers.
115. Convert to sentence case.
116. Capitalize word starts.
117. Collapse redundant spacing while keeping line breaks.
118. Strip empty lines.
119. Create a vertical stack with one word per line.
120. Repair missing spaces after punctuation.

## Caption editing

[Toolbox.tsx](ui/Toolbox.tsx)

121. Limit cleanup to captions intersecting the delivery range.
122. Preview replacements in the first matching caption.
123. Apply literal replacements across matching cues.
124. Preserve word timings when word counts stay the same and clear invalid ones.
125. Balance text over two lines.
126. Join broken transcript lines.
127. Fill short gaps up to 150 ms.
128. Merge repeated adjacent captions up to 250 ms apart.
129. Download a plain-text transcript.
130. Download a transcript with absolute timestamps.

## Caption review

[editTools.ts](ui/editTools.ts)

131. Flag very short caption durations.
132. Flag unusually long durations.
133. Find high reading speeds.
134. Find long lines.
135. Review captions with three or more lines.
136. Detect repeated adjacent text.
137. Find distracting single-frame gaps.
138. Identify extra whitespace.
139. Jump from any issue to its cue.
140. Download an editorial report with cue numbers and suggested checks.

## Selection layout

[editTools.ts](ui/editTools.ts)

141. Align layer centers to the leftmost or rightmost center.
142. Align to the topmost or bottommost center.
143. Center a row or column within the selection.
144. Distribute centers evenly across a row.
145. Distribute centers evenly down a column.
146. Mirror selected positions horizontally or vertically at the playhead.
147. Match opacity to a reference layer.
148. Match scale to a reference layer.
149. Match rotation to a reference layer.
150. Reject batch matching when it would conflict with a target animation.

## Keyframe editing

[editTools.ts](ui/editTools.ts)

151. Shift selected keyframe sets by an exact frame count.
152. Anchor the first key at the playhead.
153. Compress or stretch key timings by a factor of two.
154. Fit keys to the visible span of a clip.
155. Reverse each animated property with reflected curve handles.
156. Straighten motion paths without removing position keys.
157. Apply linear or smooth timing across a key set.
158. Block key collisions and out-of-source operations before editing.
159. Navigate a combined list of visible key positions.
160. Save key positions and timecodes as text.

## Color workflow

[Toolbox.tsx](ui/Toolbox.tsx)

161. Collect a palette from text, shapes, the canvas and saved brand colors.
162. Count layers affected by fill, stroke, gradient or effect color replacement.
163. Lighten or darken the current color proportionally.
164. Compare a foreground swatch with the canvas base using a live contrast ratio.
165. Choose black or white text for higher base contrast.
166. Recolor selected text and shapes together.
167. Replace a color across the active canvas without changing other pages.
168. Apply a palette color as an opaque background.
169. Add a palette color directly to the brand kit.
170. Download the project palette as hex values.

## Audio mixer

[Toolbox.tsx](ui/Toolbox.tsx)

171. Inspect audio and video levels together with an enabled-source count.
172. Reset the master level independently.
173. Mute camera sound across video clips.
174. Re-enable standalone soundtracks without touching videos.
175. Keep only selected sources audible as an undoable mix edit.
176. Adjust selected levels by 3 dB including volume keys.
177. Center or mirror pan across multiple clips.
178. Add short fades respecting existing trim handles.
179. Clear selected fades in one operation.
180. Jump to each source or toggle it directly from the mixer.

## Project review

[editTools.ts](ui/editTools.ts)

181. Flag a fully silent mix.
182. Check for gain above unity before listening for clipping.
183. Identify speed changes that need real-time audio export.
184. Report when captions will be separate.
185. Warn about flattening a transparent video background.
186. Locate markers beyond the current timeline.
187. Find hidden and zero-opacity layers.
188. Flag layer centers beyond the canvas.
189. Check for placeholder text and poor base contrast.
190. Locate trimmed-out keys and save a project review report.

## Viewing and accessibility

[toolbox.css](ui/toolbox.css)

191. Choose larger control targets.
192. Increase contrast for workspace text and outlines.
193. Reduce interface motion and honor the system preference.
194. Use a dark background behind the canvas.
195. Read frame numbers instead of elapsed time.
196. Hide canvas interaction hints.
197. Start in lightweight preview quality.
198. Open videos on frame zero.
199. Adjust guide visibility or line color without losing a configured grid.
200. Restore editor display defaults without changing the project.
