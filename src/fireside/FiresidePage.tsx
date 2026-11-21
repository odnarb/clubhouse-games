import { useEffect, useState } from 'react'
import cabin from '../assets/fireside/cabin.webp'
import { updateSettings, useWorld } from '../online/world'
import { AppShell } from './AppShell'
import { PegGlyph } from './icons'
import { FeltPicker } from './ui'
import './fireside.css'

const FRAME = { width: 414, height: 868 }

function useViewport() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

function SidePanel() {
  const world = useWorld()
  return (
    <aside className="relative hidden w-[300px] shrink-0 min-[960px]:block">
      <a href="#screens" className="fs-caps text-[10px] text-brass-hi/80 transition-colors hover:text-brass-hi">
        ← All screens
      </a>
      <div className="mt-10 flex items-center gap-2.5">
        <PegGlyph className="h-7 w-auto text-brass-hi" />
        <p className="fs-caps text-[10px] text-brass-hi/90">Online cribbage · Prototype</p>
      </div>
      <h1 className="mt-3 font-garamond text-[66px] font-semibold leading-[0.9] text-ivory">
        Table
        <br />
        <span className="fs-gilt">121</span>
      </h1>
      <p className="mt-5 text-[19px] leading-snug text-ivory/80">
        Online cribbage by firelight: live tables, friends, spectators and tournaments, on a walnut board with brass pegs.
      </p>
      <div className="mt-8">
        <p className="fs-caps mb-3 text-[9.5px] text-ivory/55">Table felt</p>
        <FeltPicker value={world.settings.felt} onChange={(felt) => updateSettings({ felt })} />
      </div>
      <ul className="mt-8 space-y-2 text-[16.5px] leading-snug text-ivory/75">
        <li>Quick match, or open a table and invite friends.</li>
        <li>Watch live games from the rail, or turn spectators off.</li>
        <li>Join Fireside Friday or host your own bracket.</li>
      </ul>
      <p className="mt-8 text-[14px] italic leading-snug text-ivory/45">Opponents and online activity are simulated in this prototype.</p>
    </aside>
  )
}

export function FiresidePage() {
  const world = useWorld()
  const { width, height } = useViewport()
  const phone = width < 520
  const scale = Math.min(1, (height - 40) / FRAME.height, (width - 32) / FRAME.width)

  return (
    <div
      className={phone ? 'fs-stage h-dvh' : 'fs-stage flex items-center justify-center gap-16 px-8 py-5'}
      data-felt={world.settings.felt}
    >
      {!phone && (
        <>
          <img
            src={cabin}
            alt=""
            className="absolute inset-0 h-full w-full scale-105 object-cover blur-[3px] brightness-[0.42] saturate-[1.1]"
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_62%_50%,transparent_15%,rgb(8_5_3/0.78)_80%)]" />
        </>
      )}
      {!phone && <SidePanel />}
      <div className={phone ? 'h-full w-full' : 'relative shrink-0'} style={phone ? undefined : { width: FRAME.width * scale, height: FRAME.height * scale }}>
        <div className={phone ? 'h-full w-full' : 'fs-phone'} style={phone ? undefined : { transform: `scale(${scale})` }}>
          <div className={phone ? 'h-full w-full' : 'fs-phone-screen'}>
            <AppShell framed={!phone} />
          </div>
          {!phone && <div className="fs-island" />}
          {!phone && <div className="fs-home-indicator" />}
        </div>
      </div>
    </div>
  )
}
