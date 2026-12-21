// DSH renders this in Plugins → Deskmate → Configure. The host owns the setting.
window.__ModuleLoader__.load({
  id: 'dsh-deskmate',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const options = [
      ['short', '短模式', '想跟着看每一步。每批操作都提醒模型说一句。'],
      ['standard', '标准模式', '有发现就说。连续 3 批操作或约 1 分钟没说话时提醒。'],
      ['long', '长模式', '只听重点。连续 8 批操作或约 3 分钟没说话时提醒。'],
      ['custom', '自定义', '按时间提醒，间隔从上一次进展算起。'],
    ]
    const muted = { color: 'var(--dsw-alias-label-secondary, inherit)', fontSize: 13, lineHeight: 1.6 }
    const border = '1px solid var(--dsw-alias-border-l2, #8885)'
    const fill = 'var(--dsw-alias-button-primary-fill, #202124)'

    function Settings({ view, form }) {
      const [draft, setDraft] = React.useState(null)
      const [status, setStatus] = React.useState('')
      const id = React.useId()
      if (view === 'summary') return '选择两次进展之间的间隔。'
      const state = form?.state
      if (!state?.value) return h('p', { style: muted }, '请确认「邻座」已启用，等配置加载后再选择间隔。')
      const current = state.value.interval ?? 'standard'
      const selected = draft?.value ?? current
      const stored = state.value.customSeconds ?? 60
      const unit = draft?.unit ?? (stored > 60 && stored % 60 === 0 ? 'minutes' : 'seconds')
      const factor = unit === 'minutes' ? 60 : 1
      const amount = draft?.amount ?? String(stored / factor)
      const seconds = Number(amount) * factor
      const invalid = selected === 'custom' && (!/^\d+$/.test(amount) || seconds < 1 || seconds > 86400)
      const changed = selected !== current || (selected === 'custom' && stored !== seconds)
      const busy = status === 'saving'
      const disabled = busy || !state.writable
      const canSave = !disabled && !invalid && changed
      function edit(fields) {
        setDraft({ value: selected, amount, unit, revision: draft?.revision ?? state.revision, ...fields })
        setStatus('')
      }
      async function save() {
        if (!canSave || !draft) return
        setStatus('saving')
        const ops = []
        function update(field, value) {
          ops.push(value === state.base?.[field]
            ? { op: 'unset', path: [field] }
            : { op: 'set', path: [field], value })
        }
        if (selected !== current) update('interval', selected)
        if (selected === 'custom' && seconds !== stored) update('customSeconds', seconds)
        try {
          const saved = await form.mutate(ops, draft.revision)
          setDraft(null)
          setStatus(saved ? 'saved' : 'conflict')
        } catch {
          setStatus('failed')
        }
      }
      const feedback = {
        saved: '已保存', conflict: '配置有变化，请重新选择。', failed: '保存失败，请重试。',
      }
      const control = { background: 'var(--dsw-alias-bg-base, transparent)', color: 'inherit',
        border, borderRadius: 7, font: 'inherit', height: 34, padding: '0 10px', boxSizing: 'border-box' }
      const duration = selected === 'custom' && h('div', { style: { padding: '12px 0 0' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14 } },
          h('label', { htmlFor: id + '-amount' }, '没说话超过'),
          h('input', {
            id: id + '-amount', type: 'number', min: 1, max: 86400 / factor, step: 1,
            value: amount, disabled, 'aria-label': '自定义间隔', 'aria-invalid': invalid,
            'aria-describedby': id + '-hint', style: { ...control, width: 98, fontVariantNumeric: 'tabular-nums' },
            onChange: e => edit({ amount: e.target.value }),
          }),
          h('select', { value: unit, disabled, 'aria-label': '时间单位', style: { ...control, appearance: 'auto' },
            onChange: e => edit({ unit: e.target.value }) },
          h('option', { value: 'seconds' }, '秒'), h('option', { value: 'minutes' }, '分钟')),
          h('span', null, '提醒一次')),
        h('div', { id: id + '-hint', role: invalid ? 'alert' : undefined,
          style: { ...muted, marginTop: 6, ...(invalid ? { color: 'var(--dsw-alias-label-danger, #c34f36)' } : {}) } },
        invalid ? '请输入 1 到 ' + (86400 / factor) + ' 之间的整数。' : '工具运行时不会打断它，等下一步开始时再提醒。'))
      return h('div', { style: { width: '100%', maxWidth: 620, margin: '12px 0', color: 'inherit' } },
        h('div', { id, style: { fontSize: 15, fontWeight: 600, marginBottom: 12 } }, '进展间隔'),
        h('div', { role: 'radiogroup', 'aria-labelledby': id, style: { border, borderRadius: 12, overflow: 'hidden' } },
          options.map(([value, title, hint], i) => h('label', {
            key: value,
            style: {
              display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px',
              borderTop: i ? border : undefined, cursor: disabled ? 'default' : 'pointer',
              background: selected === value ? 'var(--dsw-alias-bg-layer-2, #8881)' : 'transparent',
            },
          },
          h('input', {
            type: 'radio', name: id, value, checked: selected === value, disabled,
            'aria-label': title, style: { appearance: 'auto', accentColor: fill, width: 16, height: 16, margin: 0, flexShrink: 0 },
            onChange() { edit({ value }) },
          }),
          h('span', null,
            h('span', { style: { fontWeight: 550, fontSize: 14 } }, title,
              value === 'standard' ? h('span', { style: { ...muted, fontWeight: 400, marginLeft: 8 } }, '默认') : null),
            h('span', { style: { ...muted, display: 'block', marginTop: 3 } }, hint))))),
        duration,
        h('p', { style: { ...muted, margin: '12px 0' } }, '任何模式下都能插话。遇到阻碍或需要你做决定时，邻座会及时提醒模型。'),
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12 } },
          h('span', { role: 'status', style: muted }, state.writable ? feedback[status] : '当前配置只读'),
          h('button', {
            type: 'button', onClick: save, disabled: !canSave,
            style: { border: 0, borderRadius: 8, padding: '7px 18px', fontWeight: 500,
              cursor: canSave ? 'pointer' : 'default',
              opacity: canSave ? 1 : 0.5,
              background: fill, color: 'var(--dsw-alias-label-primary-foreground, white)' },
          }, busy ? '保存中…' : '保存')))
    }
    return {
      name: 'deskmate',
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config', key: 'dsh-deskmate#deskmate',
        }, Settings))
      },
    }
  },
})
