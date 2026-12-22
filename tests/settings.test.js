import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function settingsPage(react = {}, stored) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  const bundle = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.equal(pkg.dsh.client?.platform, 'web')
  const script = readFileSync(new URL(pkg.exports['./client'], new URL('../', import.meta.url)), 'utf8')
  let loaded, messages
  const slots = new Map()
  runInNewContext(script, { window: { __ModuleLoader__: { load: mod => { loaded = mod } } } })
  assert.equal(loaded.id, pkg.name)
  const client = loaded.factory(name => {
    assert.equal(name, 'react')
    return react
  })
  client.apply({
    effect(start) { start() },
    locale: { register(ns, copy) {
      assert.equal(ns, pkg.name)
      assert.deepEqual(Object.keys(copy.en).sort(), Object.keys(copy.zh).sort())
      messages = copy
    } },
    configForms: { get(id) { assert.equal(id, 'deskmate'); return stored } },
    slots: {
      inject(name, run) { run() },
      register(spec, component) {
        assert.equal(spec.locale, pkg.name)
        slots.set(spec.name, { ...spec, component })
      },
    },
  })
  const row = slots.get('plugins.row.config')
  const page = slots.get('plugins.bundle.config')
  assert.equal(row.key, pkg.name + '#' + bundle.match(/- id: (\S+)/)[1])
  assert.equal(page.key, pkg.name)
  const translate = lang => (key, params) => messages[lang][key].replace(/\{(\w+)\}/g, (_, k) => params[k])
  return { page: page.component, row: row.component, translate }
}

test('the package page subscribes to the very same form as the component page', async () => {
  const state = { value: { interval: 'custom', customSeconds: 45 }, writable: true, revision: 3 }
  let revision
  const live = {
    getSnapshot() { return state },
    subscribe() { return () => {} },
    mutate(ops, rev) { revision = rev; return true },
  }
  const { page, row, translate } = settingsPage({
    createElement: (type, props) => ({ type, props }),
    useSyncExternalStore(on, read) { assert.equal(typeof on(() => {}), 'function'); return read() },
  }, live)
  const element = page({ t: translate('en') })
  assert.equal(element.type, row)
  assert.equal(element.props.form.state, state)
  await element.props.form.mutate([], 3)
  assert.equal(revision, 3)
})

test('custom saves a valid duration together with the mode and rejects bad input', async () => {
  const hooks = []
  let cursor = 0
  let lang = 'zh'
  const { row: Settings, translate } = settingsPage({
    useId: () => 'interval',
    useState(initial) {
      const slot = cursor++
      return [hooks[slot] ?? initial, value => { hooks[slot] = value }]
    },
    createElement: (type, props, ...children) => ({ type, props, children: children.flat() }),
  })
  let write
  const form = {
    state: { value: { interval: 'standard', customSeconds: 60 }, base: { interval: 'standard', customSeconds: 60 }, writable: true, revision: 7 },
    mutate: async (ops, rev) => { write = JSON.parse(JSON.stringify({ ops, rev })); return true },
  }
  function field(type, value) {
    cursor = 0
    const pending = [Settings({ view: 'page', form, t: translate(lang) })]
    while (pending.length) {
      const node = pending.shift()
      if (!node?.type) continue
      if (node.type === type && (value === undefined || node.props.value === value)) return node.props
      pending.push(...node.children)
    }
    assert.fail('missing ' + type + ' ' + (value ?? ''))
  }
  assert.equal(field('input', 'standard')['aria-label'], '标准模式')
  field('input', 'custom').onChange()
  const edit = (before, after) => field('input', before).onChange({ target: { value: after } })
  let before = '60'
  for (const bad of ['', '0', '-1', '1.5', '86401']) {
    edit(before, bad)
    assert.equal(field('button').disabled, true)
    before = bad
  }
  edit(before, '45')
  lang = 'en'
  assert.equal(field('input', '45')['aria-label'], 'Custom interval')
  assert.equal(field('input', 'standard')['aria-label'], 'Standard')
  assert.equal(field('select')['aria-label'], 'Time unit')
  assert.equal(translate('en')('invalid', { max: 1440 }), 'Enter a whole number from 1 to 1440.')
  assert.equal(write, undefined)
  assert.equal(field('button').disabled, false)
  await field('button').onClick()
  assert.deepEqual(write, { ops: [
    { op: 'set', path: ['interval'], value: 'custom' },
    { op: 'set', path: ['customSeconds'], value: 45 },
  ], rev: 7 })
})

test('both in-app descriptions point at short, packaged guides instead of the full README', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  for (const lang of ['zh', 'en']) {
    const { meta } = JSON.parse(readFileSync(new URL('../locale/' + lang + '.json', import.meta.url)))
    assert.ok(pkg.files.includes(meta.detail.split('/')[0]))
    const detail = readFileSync(new URL('../' + meta.detail, import.meta.url), 'utf8')
    assert.ok(detail.length < 300)
    assert.match(detail, lang === 'zh' ? /保存/ : /Save/)
  }
})
