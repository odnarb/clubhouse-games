import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react'
import type { Concept } from '../concepts'
import { syncDialogScroll } from './dialog-scroll'
import { IconArrowLeft, IconArrowRight, IconClose, IconDownload } from './icons'

type LightboxProps = {
  concepts: Concept[]
  index: number | null
  onChange: (index: number | null) => void
}

const roundButton =
  'grid size-10 place-items-center rounded-full text-paper ring-1 ring-white/15 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)'

export function Lightbox({ concepts, index, onChange }: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const open = index !== null
  const concept = index === null ? null : concepts[index]

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    syncDialogScroll()
    return syncDialogScroll
  }, [open])

  const close = () => dialogRef.current?.close()

  const step = (direction: 1 | -1) => {
    if (index === null) return
    onChange((index + direction + concepts.length) % concepts.length)
  }

  // The dialog fills the viewport, so treat clicks on empty space as backdrop clicks.
  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (!(event.target as Element).closest('img, button, a, p')) close()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={concept ? `${concept.name} concept, full size` : 'Concept, full size'}
      onClose={() => onChange(null)}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') step(1)
        if (event.key === 'ArrowLeft') step(-1)
      }}
      style={{ '--accent': concept?.accent } as CSSProperties}
      className="m-0 h-(--app-height) max-h-none w-screen max-w-none bg-transparent p-0 text-paper backdrop:bg-[#080706]/90 backdrop:backdrop-blur-md"
    >
      {concept && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em]">
                <span className="text-(--accent)">{concept.number}</span>
                <span className="text-faint"> / {String(concepts.length).padStart(2, '0')}</span>
              </p>
              <p className="mt-1 truncate font-serif text-2xl leading-tight">
                {concept.name}
                <span className="hidden text-muted italic sm:inline"> — {concept.pitch}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={concept.image}
                download={`cribbage-concept-${concept.number}-${concept.id}.png`}
                className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm text-paper ring-1 ring-white/15 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)"
              >
                <IconDownload className="size-4" />
                <span className="hidden sm:inline">Download</span>
                <span className="sr-only sm:hidden">Download image</span>
              </a>
              <button type="button" onClick={close} aria-label="Close" className={roundButton}>
                <IconClose className="size-4" />
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center px-4">
            <img
              key={concept.id}
              src={concept.image}
              alt={concept.alt}
              width={1024}
              height={1536}
              className="max-h-[calc(var(--app-height)-10rem)] w-auto max-w-full rounded-2xl object-contain shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] motion-safe:animate-fade-in"
            />
          </div>

          <div className="relative flex items-center justify-center gap-5 px-5 py-4">
            <button type="button" onClick={() => step(-1)} aria-label="Previous concept" className={roundButton}>
              <IconArrowLeft className="size-4" />
            </button>
            <div className="flex items-center gap-2">
              {concepts.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChange(i)}
                  aria-label={`Show ${item.name}`}
                  aria-current={i === index}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === index ? 'w-7 bg-(--accent)' : 'w-2 bg-white/25 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>
            <button type="button" onClick={() => step(1)} aria-label="Next concept" className={roundButton}>
              <IconArrowRight className="size-4" />
            </button>
            <p className="absolute right-8 hidden font-mono text-[11px] tracking-wide text-faint md:block">
              ← → browse · esc close
            </p>
          </div>
        </div>
      )}
    </dialog>
  )
}
