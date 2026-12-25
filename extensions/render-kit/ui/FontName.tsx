import { useEffect, useRef, useState } from 'react'
import { loadFont, maxFontBytes } from './browserStorage.ts'
import { defaultCatalogFace, fontFaces } from './fontCatalog.ts'
import type { CatalogFamily } from './fontCatalog.ts'

export type Typeface = { font: string; fontFile?: string; fontLabel?: string }
export type DeviceFont = { fullName: string; postscriptName: string; blob: () => Promise<Blob> }

export function FontName({
  name,
  font,
  catalog,
  device,
}: {
  name: string
  font?: Typeface
  catalog?: CatalogFamily
  device?: DeviceFont
}) {
  const element = useRef<HTMLSpanElement>(null)
  const [preview, drawPreview] = useState<string>()
  const family = font?.font
  const file = font?.fontFile
  useEffect(() => {
    if (!catalog && !device && !file) return
    const row = element.current!
    let released = false
    let previewFace: FontFace | undefined
    async function loadPreview() {
      if (file && family) {
        await loadFont({ fontFile: file, font: family })
        if (!released) drawPreview(family)
        return
      }

      const previewName = 'CarloPreview' + crypto.randomUUID().replaceAll('-', '')
      if (catalog) {
        const faces = await fontFaces(catalog)
        const choice = defaultCatalogFace(catalog, faces)
        if (!choice || released) return
        previewFace = new FontFace(previewName, 'url(' + JSON.stringify(choice.url) + ')', {
          weight: '900',
        })
      } else if (device) {
        const blob = await device.blob()
        if (released || blob.size > maxFontBytes) return
        previewFace = new FontFace(previewName, await blob.arrayBuffer(), { weight: '900' })
      }
      if (!previewFace) return
      await previewFace.load()
      if (released) return
      document.fonts.add(previewFace)
      drawPreview(previewName)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void loadPreview().catch(() => {
        // The family name remains readable while its download is unavailable.
      })
    })
    observer.observe(row)
    return () => {
      released = true
      observer.disconnect()
      if (previewFace) document.fonts.delete(previewFace)
    }
  }, [catalog, device, family, file])

  const visibleFamily = preview ?? (!file ? family : undefined)
  const cssFamily =
    visibleFamily &&
    (['serif', 'sans-serif', 'system-ui', 'monospace'].includes(visibleFamily)
      ? visibleFamily
      : '"' + visibleFamily + '"')
  return (
    <span
      ref={element}
      className="font-preview-name"
      style={
        cssFamily
          ? { fontFamily: cssFamily + ', system-ui', fontWeight: preview ? 900 : undefined }
          : undefined
      }
    >
      {name}
    </span>
  )
}
