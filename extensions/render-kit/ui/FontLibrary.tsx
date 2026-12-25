import { useEffect, useRef, useState } from 'react'
import { Download, Search, Upload, X } from 'lucide-react'
import { savedFonts, storeFont } from './browserStorage.ts'
import type { SavedFont } from './browserStorage.ts'
import { browseFonts, fontFaces, importCatalogFace } from './fontCatalog.ts'
import type { CatalogFace, CatalogFamily } from './fontCatalog.ts'
import './font-library.css'

const pageSize = 48
const variant = (face: CatalogFace) => face.weight + ' ' + face.style
type DeviceFont = { fullName: string; postscriptName: string; blob: () => Promise<Blob> }

export function FontLibrary({
  useFont,
  close,
}: {
  useFont: (font: SavedFont) => void
  close: () => void
}) {
  const fontAccess = window as Window & { queryLocalFonts?: () => Promise<DeviceFont[]> }
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const detailsPanel = useRef<HTMLDivElement>(null)
  const [view, show] = useState<'catalog' | 'saved' | 'device'>('catalog')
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
    dialog.current?.showModal()
    void refreshCatalog()
    void savedFonts().then(setSaved, () => report('The browser could not open saved fonts.'))
    return () => {
      request.current++
    }
  }, [])

  function changeView(next: typeof view) {
    request.current++
    show(next)
    search('')
    showCount(pageSize)
    chooseFamily(undefined)
    chooseFace(undefined)
    loadFace(false)
    report('')
  }

  async function openFamily(next: CatalogFamily) {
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
      const initial =
        options.find((v) => v.subset === next.defSubset && v.style === 'normal' && v.weight === 700) ??
        options.find((v) => v.subset === next.defSubset && v.style === 'normal' && v.weight === 400) ??
        options.find((v) => v.subset === next.defSubset) ??
        options[0]
      chooseFace(initial)
      if (!initial) report('This family has no downloadable files in the catalog.')
    } catch {
      if (version === request.current)
        report('Could not load this family’s files. Select it again to retry.')
    } finally {
      if (version === request.current) loadFace(false)
    }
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
        setSaved((previous) =>
          [...previous, ...imported].sort((a, b) => a.fontLabel.localeCompare(b.fontLabel)),
        )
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
  async function applyDevice(font: DeviceFont) {
    if (busy) return
    report('')
    work('Importing ' + font.fullName + '…')
    try {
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
      useFont(await storeFont(new File([bytes], 'device-font.' + ext), { label: font.fullName }))
    } catch {
      report('The browser could not import this installed font. Try a different face or import the file.')
    } finally {
      work('')
    }
  }
  async function applyCatalog() {
    if (!family || !face || busy) return
    report('')
    work('Importing ' + family.family + '…')
    try {
      useFont(await importCatalogFace(family, face))
    } catch {
      report('Could not import this font file. Try again or select another style or character set.')
    } finally {
      work('')
    }
  }

  const term = query.trim().toLocaleLowerCase()
  const matches = catalog.filter((f) => (f.family + ' ' + f.category).toLocaleLowerCase().includes(term))
  const savedMatches = saved.filter((font) => font.fontLabel.toLocaleLowerCase().includes(term))
  const deviceMatches = device.filter((font) => font.fullName.toLocaleLowerCase().includes(term))
  const styleOptions = [...new Set(faces.map(variant))]
  const subsets = faces.filter((v) => face && variant(v) === variant(face))

  return (
    <dialog
      ref={dialog}
      className="font-library"
      aria-labelledby="font-library-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <h2 id="font-library-title">Fonts</h2>
        <button
          type="button"
          className="font-close"
          aria-label="Close font library"
          disabled={!!busy}
          onClick={close}
        >
          <X size={19} />
        </button>
      </header>
      <div className="font-library-tools">
        <div role="group" aria-label="Font sources">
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
            Saved fonts
          </button>
          {typeof fontAccess.queryLocalFonts === 'function' && (
            <button
              type="button"
              aria-pressed={view === 'device'}
              disabled={!!busy}
              onClick={() => void showDeviceFonts()}
            >
              Device fonts
            </button>
          )}
        </div>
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
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void importFiles(files)
          }}
        />
      </div>
      {busy && <p role="status">{busy}</p>}
      {status && !busy && <p role="status">{status}</p>}
      {problem && <p role="alert">{problem}</p>}
      <label className="font-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label={
            'Search ' +
            (view === 'catalog' ? 'font catalog' : view === 'device' ? 'device fonts' : 'saved fonts')
          }
          placeholder={
            view === 'catalog'
              ? 'Search font families'
              : view === 'device'
                ? 'Search device fonts'
                : 'Search saved fonts'
          }
          value={query}
          onChange={(event) => {
            search(event.target.value)
            showCount(pageSize)
          }}
        />
      </label>
      {view === 'catalog' ? (
        <>
          {family && (
            <div className="font-details" ref={detailsPanel}>
              <strong>{family.family}</strong>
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
                            options.find((v) => v.subset === family.defSubset) ??
                            options[0],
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
                    onClick={() => void applyCatalog()}
                  >
                    <Download size={16} /> Import and apply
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
          {!loading && !!catalog.length && !matches.length && <p>No matching font families.</p>}
          <ul className="font-list" aria-label="Available font families">
            {matches.slice(0, limit).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={family?.id === item.id}
                  disabled={!!busy}
                  onClick={() => void openFamily(item)}
                >
                  <strong>{item.family}</strong>
                  <small>{item.category}</small>
                </button>
              </li>
            ))}
          </ul>
          {matches.length > limit && (
            <button type="button" onClick={() => showCount(limit + pageSize)}>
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
                  <strong>{font.fullName}</strong>
                </button>
              </li>
            ))}
          </ul>
          {deviceMatches.length > limit && (
            <button type="button" onClick={() => showCount(limit + pageSize)}>
              Show more fonts
            </button>
          )}
        </>
      ) : (
        <>
          {!savedMatches.length && (
            <p>{saved.length ? 'No matching saved fonts.' : 'Imported fonts will appear here.'}</p>
          )}
          <ul className="font-list" aria-label="Saved fonts">
            {savedMatches.slice(0, limit).map((font) => (
              <li key={font.fontFile}>
                <button type="button" disabled={!!busy} onClick={() => useFont(font)}>
                  <strong>{font.fontLabel}</strong>
                </button>
              </li>
            ))}
          </ul>
          {savedMatches.length > limit && (
            <button type="button" onClick={() => showCount(limit + pageSize)}>
              Show more fonts
            </button>
          )}
        </>
      )}
    </dialog>
  )
}
