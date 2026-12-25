import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Search, Upload, X } from 'lucide-react'
import { savedFonts, storeFont } from './browserStorage.ts'
import type { SavedFont } from './browserStorage.ts'
import { browseFonts, defaultCatalogFace, fontFaces, importCatalogFace } from './fontCatalog.ts'
import type { CatalogFace, CatalogFamily } from './fontCatalog.ts'
import { FontName } from './FontName.tsx'
import type { DeviceFont, Typeface } from './FontName.tsx'
import './font-library.css'

const pageSize = 24
const categories = [
  ['sans-serif', 'Sans serif'],
  ['serif', 'Serif'],
  ['display', 'Display'],
  ['handwriting', 'Handwriting'],
  ['monospace', 'Monospace'],
  ['slab-serif', 'Slab serif'],
  ['icons', 'Icons'],
  ['other', 'Other'],
] as const
const categoryNames = new Map<string, string>(categories)
const categoryOf = (font: CatalogFamily) => (categoryNames.has(font.category) ? font.category : 'other')
const variant = (face: CatalogFace) => face.weight + ' ' + face.style
const fontName = (font: Typeface) => (font.fontLabel ?? font.font).replace(/\.(ttf|otf|woff2?)$/i, '')

type Props = {
  activeFont?: Typeface
  target?: string
  projectFonts: Typeface[]
  useFont: (font: Typeface) => void
  close: () => void
}

export function FontLibrary({ activeFont, target, projectFonts, useFont, close }: Props) {
  const fontAccess = window as Window & { queryLocalFonts?: () => Promise<DeviceFont[]> }
  const picker = useRef<HTMLInputElement>(null)
  const searchbox = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const detailsPanel = useRef<HTMLDivElement>(null)
  const [view, show] = useState<'catalog' | 'saved' | 'device'>('catalog')
  const [category, filterCategory] = useState('')
  const [query, search] = useState('')
  const [limit, showCount] = useState(pageSize)
  const [catalog, setCatalog] = useState<CatalogFamily[]>([])
  const [saved, setSaved] = useState<SavedFont[]>([])
  const [device, setDevice] = useState<DeviceFont[]>([])
  const [family, chooseFamily] = useState<CatalogFamily>()
  const [faces, setFaces] = useState<CatalogFace[]>([])
  const [face, chooseFace] = useState<CatalogFace>()
  const [loading, load] = useState(false)
  const [faceLoading, loadFace] = useState(false)
  const [busy, work] = useState('')
  const [problem, report] = useState('')
  const [status, announce] = useState('')
  const request = useRef(0)
  const mounted = useRef(true)
  const current = useRef({ target, useFont })
  current.current = { target, useFont }

  async function refreshCatalog() {
    report('')
    load(true)
    try {
      setCatalog(await browseFonts())
    } catch {
      report('The online catalog is unavailable. Retry, or use saved fonts and local files.')
    } finally {
      load(false)
    }
  }
  useEffect(() => {
    mounted.current = true
    if (window.matchMedia('(min-width: 761px) and (pointer: fine)').matches)
      searchbox.current?.focus({ preventScroll: true })
    void refreshCatalog()
    void savedFonts().then(setSaved, () => report('The browser could not open saved fonts.'))
    return () => {
      mounted.current = false
      request.current++
    }
  }, [])

  function clearDetails() {
    request.current++
    chooseFamily(undefined)
    chooseFace(undefined)
    loadFace(false)
    report('')
  }

  function changeView(next: typeof view) {
    show(next)
    search('')
    filterCategory('')
    showCount(pageSize)
    clearDetails()
    scroll.current?.scrollTo(0, 0)
  }

  function changeCategory(next: string) {
    filterCategory(next)
    showCount(pageSize)
    clearDetails()
    scroll.current?.scrollTo(0, 0)
  }

  async function openFamily(next: CatalogFamily) {
    if (family?.id === next.id) return clearDetails()
    const version = ++request.current
    chooseFamily(next)
    chooseFace(undefined)
    setFaces([])
    report('')
    loadFace(true)
    requestAnimationFrame(() => detailsPanel.current?.scrollIntoView({ block: 'nearest' }))
    try {
      const options = await fontFaces(next)
      if (version !== request.current) return
      setFaces(options)
      const initial = defaultCatalogFace(next, options)
      chooseFace(initial)
      if (!initial) report('This family has no downloadable files in the catalog.')
    } catch {
      if (version === request.current) {
        chooseFamily(undefined)
        report('Could not load this family’s files. Select it again to retry.')
      }
    } finally {
      if (version === request.current) loadFace(false)
    }
  }

  function rememberFonts(fonts: SavedFont[]) {
    setSaved((previous) =>
      [...new Map([...previous, ...fonts].map((font) => [font.fontFile, font])).values()].sort((a, b) =>
        a.fontLabel.localeCompare(b.fontLabel),
      ),
    )
  }

  async function importFiles(files: File[]) {
    if (!files.length || busy) return
    changeView('saved')
    announce('')
    const imported: SavedFont[] = []
    const failures: string[] = []
    try {
      for (const [i, file] of files.entries()) {
        work('Importing ' + (i + 1) + ' of ' + files.length + '…')
        try {
          imported.push(await storeFont(file))
        } catch {
          failures.push(file.name)
        }
      }
      if (imported.length) {
        rememberFonts(imported)
        announce('Imported ' + imported.length + (imported.length === 1 ? ' font.' : ' fonts.'))
      }
      if (failures.length)
        report(
          'Could not import ' +
            failures.length +
            (failures.length === 1 ? ' file. ' : ' files. ') +
            'Use browser-compatible TTF, OTF, WOFF, or WOFF2 files up to 8 MB each. ' +
            failures.slice(0, 3).join(', '),
        )
    } finally {
      work('')
    }
  }

  async function showDeviceFonts() {
    changeView('device')
    if (device.length) return
    work('Opening device fonts…')
    try {
      const fonts = await fontAccess.queryLocalFonts!()
      setDevice(fonts.sort((a, b) => a.fullName.localeCompare(b.fullName)))
      if (!fonts.length) announce('No installed fonts were shared with Carlo.')
    } catch {
      report('Device fonts are unavailable. You can still import font files directly.')
    } finally {
      work('')
    }
  }

  async function applyDownload(name: string, download: () => Promise<SavedFont>) {
    if (busy) return
    const layer = target
    report('')
    announce('')
    work('Importing ' + name + '…')
    try {
      const font = await download()
      if (!mounted.current) return
      rememberFonts([font])
      if (layer && current.current.target === layer) {
        current.current.useFont(font)
        announce('Applied ' + fontName(font) + '.')
      } else {
        announce('Saved ' + fontName(font) + '.')
      }
    } catch (error) {
      report(error instanceof Error ? error.message : 'Could not import this font file.')
    } finally {
      work('')
    }
  }

  function applyDevice(font: DeviceFont) {
    return applyDownload(font.fullName, async () => {
      const bytes = await font.blob()
      const signature = await bytes.slice(0, 4).text()
      const ext =
        signature === 'OTTO'
          ? 'otf'
          : signature === 'wOF2'
            ? 'woff2'
            : signature === 'wOFF'
              ? 'woff'
              : 'ttf'
      return storeFont(new File([bytes], 'device-font.' + ext), { label: font.fullName })
    })
  }

  function applyCatalog(item: CatalogFamily, chosen?: CatalogFace) {
    return applyDownload(item.family, async () => {
      const option = chosen ?? defaultCatalogFace(item, await fontFaces(item))
      if (!option) throw Error('This family has no downloadable files in the catalog.')
      return importCatalogFace(item, option)
    })
  }

  const term = query.trim().toLocaleLowerCase()
  const matching = catalog.filter(
    (f) =>
      (!category || categoryOf(f) === category) &&
      (f.family + ' ' + categoryNames.get(categoryOf(f))).toLocaleLowerCase().includes(term),
  )
  const grouped = !term && !category
  const visible = grouped ? matching : matching.slice(0, limit)
  const groups = categories
    .map(([id, name]) => {
      const fonts = visible.filter((item) => categoryOf(item) === id)
      return { id, name, fonts: grouped ? fonts.slice(0, 5) : fonts, total: fonts.length }
    })
    .filter((group) => group.fonts.length)
  const matchesFont = (font: Typeface) => fontName(font).toLocaleLowerCase().includes(term)
  const projectMatches = projectFonts.filter(matchesFont)
  const savedMatches = saved.filter(matchesFont)
  const deviceMatches = device.filter((font) => font.fullName.toLocaleLowerCase().includes(term))
  const styleOptions = [...new Set(faces.map(variant))]
  const subsets = faces.filter((v) => face && variant(v) === variant(face))

  function fontGroup(heading: string, fonts: Typeface[]) {
    return (
      <div className="font-section">
        <h3>{heading}</h3>
        <ul className="font-list" aria-label={heading}>
          {fonts.map((font) => {
            const selected = activeFont?.font === font.font && activeFont?.fontFile === font.fontFile
            return (
              <li key={font.fontFile ?? font.font}>
                <button
                  type="button"
                  disabled={!target || !!busy}
                  aria-pressed={selected}
                  onClick={() => useFont(font)}
                  title={fontName(font)}
                >
                  <FontName name={fontName(font)} font={font} />
                  {selected && <Check size={15} aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <section
      className="font-library"
      aria-label="Fonts"
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') close()
      }}
    >
      <div className="font-panel-heading">
        <h2>Fonts</h2>
        <button type="button" className="font-close" aria-label="Close font library" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div role="group" aria-label="Font sources" className="font-sources">
        <button
          type="button"
          aria-pressed={view === 'catalog'}
          disabled={!!busy}
          onClick={() => changeView('catalog')}
        >
          Catalog
        </button>
        <button
          type="button"
          aria-pressed={view === 'saved'}
          disabled={!!busy}
          onClick={() => changeView('saved')}
        >
          Saved
        </button>
        {typeof fontAccess.queryLocalFonts === 'function' && (
          <button
            type="button"
            aria-pressed={view === 'device'}
            disabled={!!busy}
            onClick={() => void showDeviceFonts()}
          >
            Device
          </button>
        )}
      </div>
      <label className="font-search">
        <Search size={16} aria-hidden="true" />
        <input
          ref={searchbox}
          type="search"
          aria-label={
            view === 'catalog'
              ? 'Search font catalog'
              : view === 'device'
                ? 'Search device fonts'
                : 'Search saved fonts'
          }
          placeholder="Search fonts"
          value={query}
          onChange={(event) => {
            search(event.target.value)
            showCount(pageSize)
            clearDetails()
            scroll.current?.scrollTo(0, 0)
          }}
        />
      </label>
      {view === 'catalog' && (
        <div className="font-categories" role="group" aria-label="Font categories">
          <button type="button" aria-pressed={!category} onClick={() => changeCategory('')}>
            All
          </button>
          {categories.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={category === id}
              onClick={() => changeCategory(id)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="font-results" ref={scroll}>
        {!target && <p>Select an unlocked text layer to apply a font.</p>}
        {busy && <p role="status">{busy}</p>}
        {status && !busy && <p role="status">{status}</p>}
        {problem && <p role="alert">{problem}</p>}
        {view === 'catalog' ? (
          <>
            {grouped && !!projectMatches.length && fontGroup('Project fonts', projectMatches)}
            {family && (
              <div className="font-details" ref={detailsPanel}>
                <div className="font-detail-title">
                  <FontName name={family.family} catalog={family} />
                  <button type="button" aria-label="Close font options" onClick={clearDetails}>
                    <X size={16} />
                  </button>
                </div>
                {faceLoading && <small role="status">Loading font files…</small>}
                {face && (
                  <>
                    <label>
                      Style
                      <select
                        aria-label="Style"
                        value={variant(face)}
                        onChange={(event) => {
                          const options = faces.filter((v) => variant(v) === event.target.value)
                          chooseFace(
                            options.find((v) => v.subset === face.subset) ??
                              defaultCatalogFace(family, options),
                          )
                        }}
                      >
                        {styleOptions.map((style) => (
                          <option key={style}>{style}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Character set
                      <select
                        aria-label="Character set"
                        value={face.subset}
                        onChange={(event) =>
                          chooseFace(subsets.find((v) => v.subset === event.target.value))
                        }
                      >
                        {subsets.map((v) => (
                          <option key={v.subset} value={v.subset}>
                            {/^[0-9]+$/.test(v.subset) ? 'Subset ' : ''}
                            {v.subset}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="font-primary"
                      disabled={!!busy}
                      type="button"
                      onClick={() => void applyCatalog(family, face)}
                    >
                      {target ? 'Apply font' : 'Save font'}
                    </button>
                  </>
                )}
              </div>
            )}
            {loading && <p role="status">Loading font catalog…</p>}
            {!loading && !catalog.length && (
              <button type="button" onClick={() => void refreshCatalog()}>
                Retry catalog
              </button>
            )}
            {!loading && !!catalog.length && !matching.length && <p>No matching font families.</p>}
            {groups.map((group) => (
              <div className="font-section" key={group.id}>
                <h3>{group.name}</h3>
                <ul className="font-list" aria-label={group.name}>
                  {group.fonts.map((item) => (
                    <li className="font-catalog-row" key={item.id}>
                      <button
                        type="button"
                        disabled={!!busy}
                        aria-pressed={activeFont?.fontLabel?.startsWith(item.family + ' · ') ?? false}
                        aria-label={item.family}
                        title={item.family}
                        onClick={() => void applyCatalog(item)}
                      >
                        <FontName name={item.family} catalog={item} />
                      </button>
                      <button
                        type="button"
                        className="font-variants"
                        aria-label={'Styles and character sets for ' + item.family}
                        aria-expanded={family?.id === item.id}
                        disabled={!!busy}
                        onClick={() => void openFamily(item)}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
                {grouped && group.total > group.fonts.length && (
                  <button type="button" className="font-more" onClick={() => changeCategory(group.id)}>
                    More {group.name.toLowerCase()}
                  </button>
                )}
              </div>
            ))}
            {!grouped && matching.length > limit && (
              <button className="font-more" type="button" onClick={() => showCount(limit + pageSize)}>
                Show more fonts
              </button>
            )}
          </>
        ) : view === 'device' ? (
          <>
            {!busy && device.length > 0 && !deviceMatches.length && <p>No matching installed fonts.</p>}
            <ul className="font-list" aria-label="Device fonts">
              {deviceMatches.slice(0, limit).map((font) => (
                <li key={font.postscriptName}>
                  <button type="button" disabled={!!busy} onClick={() => void applyDevice(font)}>
                    <FontName name={font.fullName} device={font} />
                  </button>
                </li>
              ))}
            </ul>
            {deviceMatches.length > limit && (
              <button className="font-more" type="button" onClick={() => showCount(limit + pageSize)}>
                Show more fonts
              </button>
            )}
          </>
        ) : (
          <>
            {!!projectMatches.length && fontGroup('Project fonts', projectMatches)}
            {!savedMatches.length && (
              <p>{saved.length ? 'No matching saved fonts.' : 'Imported fonts will appear here.'}</p>
            )}
            {!!savedMatches.length && fontGroup('Saved fonts', savedMatches.slice(0, limit))}
            {savedMatches.length > limit && (
              <button className="font-more" type="button" onClick={() => showCount(limit + pageSize)}>
                Show more fonts
              </button>
            )}
          </>
        )}
      </div>
      <div className="font-footer">
        <button type="button" disabled={!!busy} onClick={() => picker.current?.click()}>
          <Upload size={16} /> Import font files
        </button>
        <input
          ref={picker}
          hidden
          multiple
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          aria-label="Choose font files"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            void importFiles(files)
          }}
        />
      </div>
    </section>
  )
}
