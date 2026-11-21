import type { CSSProperties } from 'react'
import type { Concept, Swatch } from '../concepts'
import { IconExpand } from './icons'

type ConceptCardProps = {
  concept: Concept
  index: number
  onOpen: () => void
}

export function ConceptCard({ concept, index, onOpen }: ConceptCardProps) {
  const style = {
    '--accent': concept.accent,
    animationDelay: `${200 + index * 140}ms`,
  } as CSSProperties

  const details = [
    ['Mood', concept.moods.join(' · ')],
    ['Type', concept.type],
    ['Best for', concept.bestFor],
  ]

  return (
    <article
      aria-labelledby={`${concept.id}-title`}
      style={style}
      className="grid gap-7 motion-safe:animate-rise md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:grid-rows-[auto_1fr] md:gap-x-10 lg:grid-cols-1 lg:grid-rows-none lg:gap-8"
    >
      <header className="md:col-start-2 md:row-start-1 lg:col-start-1">
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.18em]">
          <span className="text-(--accent)">{concept.number}</span>
          <span aria-hidden className="h-px flex-1 bg-line" />
          <span className="text-muted">{concept.tag}</span>
        </div>
        <h3
          id={`${concept.id}-title`}
          className="mt-5 font-serif text-[2.6rem] leading-[0.95] tracking-[-0.01em]"
        >
          {concept.name}
        </h3>
        <p className="mt-2 font-serif text-[1.35rem] leading-snug text-muted italic">{concept.pitch}</p>
      </header>

      <button
        type="button"
        onClick={onOpen}
        aria-label={`View ${concept.name} full size`}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-[22px] bg-ink-raised ring-1 ring-line transition duration-500 ease-out hover:-translate-y-1 hover:shadow-[0_40px_90px_-45px_var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--accent) md:col-start-1 md:row-span-2 md:row-start-1 lg:row-span-1 lg:row-start-2"
      >
        <img
          src={concept.image}
          alt={concept.alt}
          width={1024}
          height={1536}
          loading={index === 0 ? 'eager' : 'lazy'}
          decoding="async"
          className="aspect-[2/3] h-auto w-full object-cover transition duration-700 ease-out group-hover:scale-[1.025]"
        />
        <span className="pointer-events-none absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 translate-y-2 items-center gap-2 rounded-full bg-black/60 px-3.5 py-2 text-xs font-medium whitespace-nowrap text-white opacity-0 ring-1 ring-white/15 backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100">
          <IconExpand className="size-3.5" />
          View full size
        </span>
      </button>

      <div className="md:col-start-2 md:row-start-2 lg:col-start-1 lg:row-start-3">
        <p className="text-[15px] leading-relaxed text-paper/80">{concept.summary}</p>

        <h4 className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-faint">Immersion</h4>
        <ul className="mt-3.5 space-y-3">
          {concept.immersion.map((idea) => (
            <li key={idea} className="flex gap-3 text-sm leading-relaxed text-paper/75">
              <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-(--accent)" />
              <span>{idea}</span>
            </li>
          ))}
        </ul>

        <h4 className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-faint">Palette</h4>
        <PaletteStrip palette={concept.palette} />

        <dl className="mt-6 border-t border-line text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-4 border-b border-line py-3">
              <dt className="pt-0.5 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">{label}</dt>
              <dd className="text-paper/85">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  )
}

function PaletteStrip({ palette }: { palette: Swatch[] }) {
  return (
    <ul className="mt-3.5 flex h-9 overflow-hidden rounded-lg ring-1 ring-line">
      {palette.map((swatch) => (
        <li
          key={swatch.hex}
          title={`${swatch.name} ${swatch.hex}`}
          style={{ backgroundColor: swatch.hex }}
          className="group/swatch relative flex-1 transition-[flex-grow] duration-500 ease-out hover:flex-[2.4]"
        >
          <span
            className={`absolute inset-0 flex items-center justify-center font-mono text-[10px] tracking-wide opacity-0 transition-opacity duration-300 group-hover/swatch:opacity-100 ${
              isLight(swatch.hex) ? 'text-black/70' : 'text-white/85'
            }`}
          >
            {swatch.hex}
          </span>
          <span className="sr-only">{swatch.name}</span>
        </li>
      ))}
    </ul>
  )
}

function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 150
}
