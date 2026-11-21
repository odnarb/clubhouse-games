import { useState } from 'react'
import { ConceptCard } from './components/ConceptCard'
import { PegGlyph } from './components/icons'
import { Lightbox } from './components/Lightbox'
import { concepts } from './concepts'

const brief = [
  ['Brief', 'Immersive online cribbage'],
  ['Frame', 'Live table, mid-hand'],
  ['Format', 'Smartphone, portrait'],
]

const nextSteps = [
  {
    title: 'Develop',
    body: 'Build one direction into a rules-accurate, playable prototype of the table.',
  },
  {
    title: 'Remix',
    body: 'Blend traits across directions, like Fireside’s materials on the Trail map.',
  },
  {
    title: 'Pivot',
    body: 'Explore new ground: a submarine-tradition theme, paper-and-ink minimal, or a landscape 3D table.',
  },
]

/** Round-one concept board, kept at #concepts. */
export function ConceptBoard() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] bg-[radial-gradient(55%_60%_at_78%_0%,rgba(212,165,90,0.13),transparent_72%)]"
      />

      <div className="relative mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between gap-6 border-b border-line py-5">
          <div className="flex items-center gap-2.5">
            <PegGlyph className="h-5 w-auto text-[#D4A55A]" />
            <span className="font-serif text-[1.45rem] leading-none">Cribbage</span>
            <span className="ml-2 hidden text-sm text-faint sm:inline">Mobile app concept review</span>
          </div>
          <a href="#" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted transition-colors hover:text-paper">
            Table 121 screens <span className="text-faint">→</span>
          </a>
        </header>

        <main>
          <section className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16 lg:py-24">
            <h1 className="font-serif text-[clamp(3.25rem,9vw,7rem)] leading-[0.9] tracking-[-0.02em] motion-safe:animate-rise">
              Three tables.
              <br />
              <em className="text-muted">One classic game.</em>
            </h1>
            <div className="motion-safe:animate-rise [animation-delay:120ms]">
              <p className="max-w-md text-base leading-relaxed text-paper/75">
                Round-one art direction for an immersive online cribbage app. Every frame drops you at the live table
                mid-hand, so the three worlds compare like for like.
              </p>
              <PegTrack />
              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-5 min-[420px]:grid-cols-3">
                {brief.map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-faint">{label}</dt>
                    <dd className="mt-1.5 text-[13px] leading-snug text-paper/85">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section aria-labelledby="directions">
            <div className="mb-10 flex items-end justify-between gap-6 border-b border-line pb-4">
              <h2 id="directions" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                Directions
              </h2>
              <p className="text-xs text-faint">Select a frame to view it full size</p>
            </div>
            <div className="grid gap-20 lg:grid-cols-3 lg:gap-10 xl:gap-14">
              {concepts.map((concept, index) => (
                <ConceptCard
                  key={concept.id}
                  concept={concept}
                  index={index}
                  onOpen={() => setActiveIndex(index)}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="next-round" className="mt-28 border-t border-line pt-14 pb-16">
            <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-faint">Next round</p>
                <h2 id="next-round" className="mt-4 font-serif text-5xl leading-[0.95] tracking-[-0.01em]">
                  Develop, remix
                  <br />
                  or <em className="text-muted">pivot.</em>
                </h2>
              </div>
              <ol className="grid gap-8 sm:grid-cols-3 sm:gap-6">
                {nextSteps.map((step) => (
                  <li key={step.title} className="border-t border-line pt-5">
                    <h3 className="text-[15px] font-medium text-paper">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-16 max-w-2xl text-xs leading-relaxed text-faint">
              Concept art for direction-setting. Card values, rules details and copy are illustrative and become exact
              in the build.
            </p>
          </section>
        </main>
      </div>

      <Lightbox concepts={concepts} index={activeIndex} onChange={setActiveIndex} />
    </div>
  )
}

/** One 30-hole "street" of a cribbage board, with a peg for each direction. */
function PegTrack() {
  const pegs = new Map([
    [6, concepts[0].accent],
    [15, concepts[1].accent],
    [23, concepts[2].accent],
  ])

  return (
    <div aria-hidden className="mt-8 flex flex-wrap items-center gap-x-[10px] gap-y-2">
      {Array.from({ length: 6 }, (_, group) => (
        <div key={group} className="flex gap-[5px]">
          {Array.from({ length: 5 }, (_, i) => {
            const peg = pegs.get(group * 5 + i)
            return (
              <span
                key={i}
                className="size-[7px] rounded-full"
                style={
                  peg
                    ? { backgroundColor: peg, boxShadow: `0 0 10px ${peg}99` }
                    : { backgroundColor: 'rgb(255 255 255 / 0.06)', boxShadow: 'inset 0 1px 1.5px rgb(0 0 0 / 0.7)' }
                }
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}
