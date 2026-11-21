import { useEffect, useMemo, useState, type ReactNode } from 'react'
import cabin from '../assets/fireside/cabin.webp'
import { getWorld, updateSettings, useWorld, WorldOverride, type FeltTheme } from '../online/world'
import { AppShell } from './AppShell'
import { buildFrames, type Frame, type FrameSet } from './gallery'
import { PegGlyph } from './icons'
import { ScreenPresetContext } from './preview'
import { FeltPicker, FELTS } from './ui'
import './fireside.css'

const SCALE = 0.6

function PhoneFrame({ frame, felt, caption }: { frame: Frame; felt: FeltTheme; caption?: string }) {
  const world = useMemo(() => ({ ...frame.world, settings: { ...frame.world.settings, felt } }), [frame.world, felt])
  return (
    <figure className="flex flex-col items-center gap-4">
      <div inert className="fs-still relative shrink-0" style={{ width: 414 * SCALE, height: 868 * SCALE }}>
        <div className="fs-phone" style={{ transform: `scale(${SCALE})` }}>
          <div className="fs-phone-screen">
            <WorldOverride.Provider value={world}>
              <ScreenPresetContext.Provider value={frame.preset ?? null}>
                <AppShell framed />
              </ScreenPresetContext.Provider>
            </WorldOverride.Provider>
          </div>
          <div className="fs-island" />
          <div className="fs-home-indicator" />
        </div>
      </div>
      <figcaption className="max-w-[250px] text-center">
        <p className="fs-caps text-[10px] text-brass-hi">{caption ?? frame.title}</p>
        <p className="mt-1.5 text-[16px] italic leading-snug text-ivory/60">{frame.note}</p>
      </figcaption>
    </figure>
  )
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="mx-auto mt-16 max-w-[1440px] px-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[rgb(241_211_139/0.2)] pb-3">
        <h2 className="font-garamond text-[30px] font-semibold leading-none">{title}</h2>
        <p className="text-[17px] italic text-ivory/55">{note}</p>
      </div>
      <div className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] justify-items-center gap-x-8 gap-y-14">{children}</div>
    </section>
  )
}

/** Every key screen at once, held in representative states, for design review. */
export function ScreensPage() {
  const live = useWorld()
  const felt = live.settings.felt
  const [frames, setFrames] = useState<FrameSet | null>(null)

  // Building the example games takes a moment; let the page paint first.
  useEffect(() => {
    const timer = window.setTimeout(() => setFrames(buildFrames(getWorld())), 40)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div className="fs-stage pb-24" data-felt={felt}>
      <img src={cabin} alt="" className="fixed inset-0 h-full w-full scale-105 object-cover blur-[4px] brightness-[0.3] saturate-[1.1]" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgb(255_140_60/0.12),transparent_60%)]" />

      <header className="relative mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-8 px-8 pt-12">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2.5">
            <PegGlyph className="h-6 w-auto text-brass-hi" />
            <p className="fs-caps text-[10px] text-brass-hi/90">Direction 01 · Fireside Lodge</p>
          </div>
          <h1 className="mt-3 font-garamond text-[60px] font-semibold leading-[0.95]">
            Table <span className="fs-gilt">121</span> <em className="font-medium text-brass-hi">screens</em>
          </h1>
          <p className="mt-4 text-[20px] leading-snug text-ivory/75">
            The app’s key screens, held in representative moments. Pick a felt to see the whole set in green, red or blue.
          </p>
        </div>
        <div className="flex w-[320px] flex-col gap-5">
          <div>
            <p className="fs-caps mb-3 text-[9.5px] text-ivory/55">Table felt</p>
            <FeltPicker value={felt} onChange={(value) => updateSettings({ felt: value })} />
          </div>
          <a href="#prototype" className="fs-btn w-full">
            Play the prototype
          </a>
          <a href="#concepts" className="fs-caps -mt-1 text-center text-[10px] text-brass-hi/80 transition-colors hover:text-brass-hi">
            Round one concepts
          </a>
        </div>
      </header>

      {!frames ? (
        <p className="relative mt-24 text-center text-[20px] italic text-ivory/60">Dealing the example hands…</p>
      ) : (
        <div className="relative">
          <Section title="Core flow" note="From the lodge to the last peg">
            {frames.flow.map((frame) => (
              <PhoneFrame key={frame.id} frame={frame} felt={felt} />
            ))}
          </Section>
          <Section title="Social & competition" note="Friends, spectators and tournaments">
            {frames.social.map((frame) => (
              <PhoneFrame key={frame.id} frame={frame} felt={felt} />
            ))}
          </Section>
          <Section title="Felt themes" note="Walnut and brass stay constant; the cloth and card backs change">
            {FELTS.map((option) => (
              <PhoneFrame
                key={option.id}
                frame={{ ...frames.play, note: `${option.name} felt with ${option.id === 'red' ? 'navy' : 'oxblood'} card backs.` }}
                felt={option.id}
                caption={`${option.color} · ${option.name}`}
              />
            ))}
          </Section>
        </div>
      )}
    </div>
  )
}
