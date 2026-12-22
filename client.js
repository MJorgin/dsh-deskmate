// Both the package page and the component page edit the same DSH settings.
window.__ModuleLoader__.load({
  id: 'dsh-deskmate',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ns = 'dsh-deskmate'
    const messages = {
      zh: {
        summary: '选择两次进展之间的间隔。',
        unavailable: '请确认「邻座」已启用，等配置加载后再选择间隔。',
        title: '进展间隔', default: '默认',
        short: '短模式', shortHint: '想跟着看每一步。每批操作都提醒模型说一句。',
        standard: '标准模式', standardHint: '有发现就说。连续 3 批操作或约 1 分钟没说话时提醒。',
        long: '长模式', longHint: '只听重点。连续 8 批操作或约 3 分钟没说话时提醒。',
        custom: '自定义', customHint: '按时间提醒，间隔从上一次进展算起。',
        before: '没说话超过', after: '提醒一次', amount: '自定义间隔', unit: '时间单位',
        seconds: '秒', minutes: '分钟', invalid: '请输入 1 到 {max} 之间的整数。',
        timing: '工具运行时不会打断它，等下一步开始时再提醒。',
        steering: '任何模式下都能插话。遇到阻碍或需要你做决定时，邻座会及时提醒模型。',
        readOnly: '当前配置只读', save: '保存', saving: '保存中…', saved: '已保存',
        conflict: '配置有变化，请重新选择。', failed: '保存失败，请重试。',
      },
      en: {
        summary: 'Choose how often you hear about progress.',
        unavailable: 'Make sure Deskmate is enabled and wait for the settings to load.',
        title: 'Update interval', default: 'Default',
        short: 'Short', shortHint: 'Follow each step. Prompt the model after every batch of tool calls.',
        standard: 'Standard', standardHint: 'Hear new findings. Prompt after 3 quiet batches or about 1 minute.',
        long: 'Long', longHint: 'Hear the highlights. Prompt after 8 quiet batches or about 3 minutes.',
        custom: 'Custom', customHint: 'Set how long to wait after the last update.',
        before: 'Prompt after', after: 'of silence', amount: 'Custom interval', unit: 'Time unit',
        seconds: 'seconds', minutes: 'minutes', invalid: 'Enter a whole number from 1 to {max}.',
        timing: 'If a tool is running, the reminder waits until the next step.',
        steering: 'You can steer in any mode. Deskmate prompts the model to flag blockers and decisions that need your input.',
        readOnly: 'These settings are read-only.', save: 'Save', saving: 'Saving…', saved: 'Saved',
        conflict: 'Settings changed elsewhere. Please select again.', failed: 'Couldn’t save. Please try again.',
      },
    }
    const modes = ['short', 'standard', 'long', 'custom']
    const muted = { color: 'var(--dsw-alias-label-secondary, inherit)', fontSize: 13, lineHeight: 1.6 }
    const border = '1px solid var(--dsw-alias-border-l2, #8885)'
    const fill = 'var(--dsw-alias-button-primary-fill, #202124)'

    function Settings({ view, form, t }) {
      const [draft, setDraft] = React.useState(null)
      const [status, setStatus] = React.useState('')
      const id = React.useId()
      if (view === 'summary') return t('summary')
      const state = form?.state
      if (!state?.value) return h('p', { style: muted }, t('unavailable'))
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
      const control = { background: 'var(--dsw-alias-bg-base, transparent)', color: 'inherit',
        border, borderRadius: 7, font: 'inherit', height: 34, padding: '0 10px', boxSizing: 'border-box' }
      const duration = selected === 'custom' && h('div', { style: { padding: '12px 0 0' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14 } },
          h('label', { htmlFor: id + '-amount' }, t('before')),
          h('input', {
            id: id + '-amount', type: 'number', min: 1, max: 86400 / factor, step: 1,
            value: amount, disabled, 'aria-label': t('amount'), 'aria-invalid': invalid,
            'aria-describedby': id + '-hint', style: { ...control, width: 98, fontVariantNumeric: 'tabular-nums' },
            onChange: e => edit({ amount: e.target.value }),
          }),
          h('select', { value: unit, disabled, 'aria-label': t('unit'), style: { ...control, appearance: 'auto' },
            onChange: e => edit({ unit: e.target.value }) },
          h('option', { value: 'seconds' }, t('seconds')), h('option', { value: 'minutes' }, t('minutes'))),
          h('span', null, t('after'))),
        h('div', { id: id + '-hint', role: invalid ? 'alert' : undefined,
          style: { ...muted, marginTop: 6, ...(invalid ? { color: 'var(--dsw-alias-label-danger, #c34f36)' } : {}) } },
        invalid ? t('invalid', { max: 86400 / factor }) : t('timing')))
      return h('div', { style: { width: '100%', maxWidth: 620, margin: '12px 0', color: 'inherit' } },
        h('div', { id, style: { fontSize: 15, fontWeight: 600, marginBottom: 12 } }, t('title')),
        h('div', { role: 'radiogroup', 'aria-labelledby': id, style: { border, borderRadius: 12, overflow: 'hidden' } },
          modes.map((value, i) => h('label', {
            key: value,
            style: {
              display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px',
              borderTop: i ? border : undefined, cursor: disabled ? 'default' : 'pointer',
              background: selected === value ? 'var(--dsw-alias-bg-layer-2, #8881)' : 'transparent',
            },
          },
          h('input', {
            type: 'radio', name: id, value, checked: selected === value, disabled,
            'aria-label': t(value), style: { appearance: 'auto', accentColor: fill, width: 16, height: 16, margin: 0, flexShrink: 0 },
            onChange() { edit({ value }) },
          }),
          h('span', null,
            h('span', { style: { fontWeight: 550, fontSize: 14 } }, t(value),
              value === 'standard' ? h('span', { style: { ...muted, fontWeight: 400, marginLeft: 8 } }, t('default')) : null),
            h('span', { style: { ...muted, display: 'block', marginTop: 3 } }, t(value + 'Hint')))))),
        duration,
        h('p', { style: { ...muted, margin: '12px 0' } }, t('steering')),
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12 } },
          h('span', { role: 'status', style: muted }, !state.writable ? t('readOnly') : status && !busy ? t(status) : null),
          h('button', {
            type: 'button', onClick: save, disabled: !canSave,
            style: { border: 0, borderRadius: 8, padding: '7px 18px', fontWeight: 500,
              cursor: canSave ? 'pointer' : 'default',
              opacity: canSave ? 1 : 0.5,
              background: fill, color: 'var(--dsw-alias-label-primary-foreground, white)' },
          }, t(busy ? 'saving' : 'save'))))
    }
    return {
      name: 'deskmate',
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, messages))
        // DSH passes a form to row pages only. Subscribe to that same form on the bundle page.
        const form = ctx.configForms.get('deskmate')
        const subscribe = notify => form.subscribe(notify)
        const snapshot = () => form.getSnapshot()
        const mutate = (ops, revision) => form.mutate(ops, revision)
        function BundleSettings({ t }) {
          const state = React.useSyncExternalStore(subscribe, snapshot)
          return h(Settings, { view: 'page', form: { state, mutate }, t })
        }
        function mount(name, key, component) {
          ctx.slots.inject(name, () => ctx.slots.register({ name, key, locale: ns }, component))
        }
        mount('plugins.bundle.config', ns, BundleSettings)
        mount('plugins.row.config', ns + '#deskmate', Settings)
      },
    }
  },
})
