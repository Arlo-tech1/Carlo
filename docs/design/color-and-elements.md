# Color and flexible elements

The workspace now uses a violet-to-rose header, lavender controls, colored tool icons and an amber export action. Project Home has colored creation cards. These colors affect the interface; existing project artwork retains its original colors.

## Controls

| Addition | Location and behavior |
| --- | --- |
| Shape library | Elements offers rectangle, triangle, ellipse, rounded rectangle, diamond, pentagon, hexagon, star, heart, arrow, chevron, cross and arch. Existing rectangle, triangle and ellipse geometry is preserved. |
| Outline frames | Elements offers six frame presets. Shape & effects can turn any shape into an outline and change its border color and width. These are editable outlines, not media drop zones. |
| Photo/video frames | Select an image or video, then Shape & effects → Photo frame. Choose any of the 13 shapes to clip the media without altering its source. |
| Flexible sizing | Purple corner handles resize proportionally. Side handles stretch width or height independently. Shape & effects also provides numeric stretch values and horizontal/vertical flipping for every visual layer type. |
| Selection actions | A dark pill in the contextual toolbar provides lock/unlock, duplicate and delete. Move, rotate, resize and More remain in the toolbar so they do not obscure the canvas. |
| Appearance | Shape & effects provides shadow, glow, blur, grayscale and sepia. Shape fills can use two-color gradients. Rounded shapes and frames have adjustable corner rounding. Only applicable effect settings appear. |
| Small screens | The existing dock becomes a lower sheet that reserves canvas space. Resize targets are 44 px; closely spaced handles are hidden on tiny selections, with numeric controls and toolbar resizing still available. |

All changes use the existing undo, save, project sharing and renderer paths. Effects and shape geometry are shared between preview and export. The new plan fields are optional, preserving compatibility with existing projects in this version of the editor.

## Review captures

- [Project Home](screens/color-home.png)
- [Shape, gradient and glow](screens/color-editor.png)
- [Phone inspector](screens/color-phone.png)
- [Elements and frames](screens/color-frames.png)

## Verification

- TypeScript and ESLint passed.
- Hosted production build passed, with the existing large encoder bundle warning.
- Node suite: 57 passed, one Windows symlink test skipped. Four new tests verify filled/outline geometry, gradient/stretch pixels, image frame clipping/flips, effect pixels and invalid values.
- Chrome: the new element test verified gallery insertion, shape switching, pointer stretching, text effects, flipping, image frames, locking, duplication, save/reload and PNG export. It checked the 390 px phone layout and non-overlapping visible resize targets at 320 px.
- The existing workspace regression also passed, including Pages, portable project sharing with media, search, exports and responsive docks across desktop, tablet and phone viewport sizes.

Run `node scripts/elements-test.ts` from `extensions/render-kit` with the hosted Vite development server on port 4290. Set `ARLO_BROWSER` or `ARLO_TEST_URL` to override the defaults. Screenshots are written to `carlo-elements-qa` in the system temporary directory.

Physical touch devices and every combination of project effects have not been tested. The outline presets do not implement drag-to-fill frame containers.
