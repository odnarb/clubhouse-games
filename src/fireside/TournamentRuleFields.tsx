import { SettingSwitch } from './SettingSwitch'
import { countsManually, DEFAULT_TOURNAMENT_RULES, sameTournamentRules, type TournamentRules } from '../../shared/table-rules'

const presets: Record<string, TournamentRules> = {
  teaching: { manualCounting: true, manualPegging: false, muggins: false },
  club: DEFAULT_TOURNAMENT_RULES,
  automatic: { manualCounting: false, manualPegging: false, muggins: false },
}

type Props = { rules: TournamentRules | undefined; onChange: (rules: TournamentRules | undefined) => void; bracket?: false }
  | { rules: TournamentRules; onChange: (rules: TournamentRules) => void; bracket: true }

export function TournamentRuleFields(props: Props & { disabled?: boolean }) {
  const { rules } = props
  return (
    <fieldset className="table-rule-fields" disabled={props.disabled}>
      <legend>Play and scoring</legend>
      {!props.bracket && (
        <SettingSwitch title="Tournament mode" detail="Use tournament rules and turn off coaching."
          checked={!!rules} onChange={enabled => props.onChange(enabled ? DEFAULT_TOURNAMENT_RULES : undefined)} />
      )}
      {rules && <label className="table-rule-preset">Scoring preset
        <select className="fs-input" value={!countsManually(rules) ? 'automatic' : Object.keys(presets).find(key => sameTournamentRules(rules, presets[key])) ?? 'custom'}
          onChange={event => { const next = presets[event.target.value]; if (next) props.onChange({ ...next }) }}>
          <option value="teaching">Teaching table</option><option value="club">Club rules</option>
          <option value="automatic">Automatic scoring</option><option value="custom" disabled>Custom rules</option>
        </select>
      </label>}
      {rules && <SettingSwitch title="Count your own points" detail={countsManually(rules) ? "Each player counts their hands and crib." : "The table scores all plays, hands and cribs."}
        checked={countsManually(rules)} onChange={manualCounting => props.onChange({ ...rules, manualCounting })} />}
      {rules && countsManually(rules) && <>
        <SettingSwitch title="Manual pegging" detail="Count each play, go, last card and heels."
          checked={rules.manualPegging} onChange={manualPegging => props.onChange({ ...rules, manualPegging })} />
        <SettingSwitch title="Muggins" detail="After a count, the opponent can claim missed points or pass."
          checked={rules.muggins} onChange={muggins => props.onChange({ ...rules, muggins })} />
      </>}
    </fieldset>
  )
}
