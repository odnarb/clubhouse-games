import { useState } from 'react'
import type { TournamentRulesInput } from '../../../shared/protocol'
import { DEFAULT_TOURNAMENT_RULES, sameTournamentRules, type TournamentRules } from '../../../shared/table-rules'
import { ErrorNotice } from '../../mvp/ui'
import { useRetryableAction } from '../../mvp/useRetryableAction'
import { IconSliders } from '../icons'
import { TournamentRuleFields } from '../TournamentRuleFields'
import { Sheet } from '../ui'

export function TournamentSettingsEditor({ rules, revision = 0, onSave }: {
  rules?: TournamentRules
  revision?: number
  onSave: (settings: TournamentRulesInput) => Promise<void> | void
}) {
  const [draft, setDraft] = useState<TournamentRulesInput | null>(null)
  const action = useRetryableAction()
  const load = () => {
    action.clear()
    setDraft({ rules: rules ?? DEFAULT_TOURNAMENT_RULES, revision })
  }
  const close = () => {
    if (action.busy) return
    action.clear()
    setDraft(null)
  }
  const stale = draft !== null && revision !== draft.revision
  const edited = draft !== null && !sameTournamentRules(rules ?? DEFAULT_TOURNAMENT_RULES, draft.rules)
  return <>
    <button type="button" className="tour-rules-edit" aria-haspopup="dialog" onClick={load}>
      <IconSliders />Tournament settings
    </button>
    {draft && <Sheet title="Tournament settings" icon={IconSliders} onClose={close} footer={
      <button type="button" className="fs-btn w-full" disabled={action.busy || stale || !edited}
        onClick={() => { void action.run(async () => { await onSave(draft) }, () => setDraft(null)) }}>
        {action.busy ? 'Saving…' : 'Save settings'}
      </button>
    }>
      <ErrorNotice message={action.error} />
      {stale && <div role="status" className="mb-3">
        <p>The tournament changed while you were editing.</p>
        <button type="button" className="tour-rules-edit" onClick={load}>Load latest settings</button>
      </div>}
      <fieldset disabled={action.busy || stale}>
        <TournamentRuleFields bracket rules={draft.rules} onChange={rules => setDraft({ ...draft, rules })} />
      </fieldset>
    </Sheet>}
  </>
}
