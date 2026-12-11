import { useId } from 'react'

export function SettingSwitch({ title, detail, checked, disabled, onChange }: {
  title: string
  detail?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <button type="button" role="switch" className="table-rule-switch" aria-checked={checked} disabled={disabled}
      aria-labelledby={id} aria-describedby={detail ? id + '-detail' : undefined} onClick={() => onChange(!checked)}>
      <span>
        <strong id={id}>{title}</strong>
        {detail && <small id={id + '-detail'}>{detail}</small>}
      </span>
      <span className="table-rule-track" aria-hidden="true" />
    </button>
  )
}
