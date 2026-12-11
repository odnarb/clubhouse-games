import { useState } from 'react'
import { TURN_SECONDS, describeTurnClock, type TurnClockSettings } from '../../../shared/turn-clock'
import type { Player } from '../../game/engine'
import { SettingSwitch } from '../SettingSwitch'

export function TurnClockFields({value, onChange}: {value: TurnClockSettings; onChange: (value: TurnClockSettings) => void}) {
  return <fieldset className="table-rule-fields fs-clock-fields">
    <legend>Turn reminder</legend>
    <label>Remind after
      <select value={value.seconds} onChange={e => {
        const seconds = TURN_SECONDS.find(s => s === Number(e.target.value)) ?? 0
        onChange({ seconds, bell: seconds > 0 && value.bell })
      }}>
        {TURN_SECONDS.map(seconds => <option key={seconds} value={seconds}>{seconds ? `${seconds} seconds` : 'Off'}</option>)}
      </select>
    </label>
    {value.seconds > 0 && <>
      <p>Play continues when time runs out.</p>
      <SettingSwitch title="Reminder bell" detail="Three soft rings when your time runs out."
        checked={value.bell} onChange={bell => onChange({ ...value, bell })} />
    </>}
  </fieldset>
}

type AgreementProps = {
  value: TurnClockSettings; quick: boolean; seat: Player | null; editable: boolean; busy?: boolean
  proposal?: {id: string; by: Player; settings: TurnClockSettings} | null
  name: (seat: Player) => string
  onChange: (settings: TurnClockSettings) => void
  onRespond: (id: string, accept: boolean) => void
}

function ClockEditor({value, quick, busy, onChange}: Pick<AgreementProps,'value'|'quick'|'busy'|'onChange'>) {
  const [draft, setDraft] = useState(value)
  return <details className="fs-clock-editor">
    <summary>{quick ? 'Propose a reminder change' : 'Change turn reminder'}</summary>
    <TurnClockFields value={draft} onChange={setDraft} />
    {quick && <p>Both players must agree before the clock changes.</p>}
    <button type="button" className="fs-btn" disabled={busy || (draft.seconds === value.seconds && draft.bell === value.bell)}
      onClick={() => onChange(draft)}>{quick ? 'Send proposal' : 'Save turn clock'}</button>
  </details>
}

export function ClockAgreement({value, quick, seat, editable, proposal, name, onRespond, onChange, busy = false}: AgreementProps) {
  return <section className="fs-clock-agreement" aria-label="Table turn clock">
    <h3>Turn reminder</h3><p>{describeTurnClock(value)}</p>
    {proposal && seat ? <div className="fs-clock-offer">
      <p role="status">{proposal.by === seat ? 'You proposed' : `${name(proposal.by)} proposed`} · {describeTurnClock(proposal.settings)}</p>
      {proposal.by === seat ? <button type="button" disabled={busy} onClick={() => onRespond(proposal.id, false)}>Cancel proposal</button>
        : <div><button type="button" className="fs-btn" disabled={busy} onClick={() => onRespond(proposal.id, true)}>Accept change</button>
          <button type="button" disabled={busy} onClick={() => onRespond(proposal.id, false)}>Decline</button></div>}
    </div> : editable && seat && <ClockEditor key={`${value.seconds}:${value.bell}`}
      value={value} quick={quick} busy={busy} onChange={onChange} />}
  </section>
}
