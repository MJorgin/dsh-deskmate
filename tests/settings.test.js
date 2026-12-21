import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function settingsPage(react = {}) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  const bundle = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.equal(pkg.dsh.client?.platform, 'web')
  const script = readFileSync(new URL(pkg.exports['./client'], new URL('../', import.meta.url)), 'utf8')
  let loaded, slot
  runInNewContext(script, { window: { __ModuleLoader__: { load: mod => { loaded = mod } } } })
  assert.equal(loaded.id, pkg.name)
  const client = loaded.factory(name => {
    assert.equal(name, 'react')
    return react
  })
  client.apply({ slots: {
    inject(name, run) { assert.equal(name, 'plugins.row.config'); run() },
    register(spec, component) { slot = { ...spec, component } },
  } })
  assert.equal(slot.name, 'plugins.row.config')
  assert.equal(slot.key, pkg.name + '#' + bundle.match(/- id: (\S+)/)[1])
  return slot.component
}

test('the desktop client attaches a configuration page to the installed host row', () => {
  assert.equal(typeof settingsPage(), 'function')
})

test('custom saves a valid duration together with the mode and rejects bad input', async () => {
  const hooks = []
  let cursor = 0
  const Settings = settingsPage({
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
    const pending = [Settings({ view: 'page', form })]
    while (pending.length) {
      const node = pending.shift()
      if (!node?.type) continue
      if (node.type === type && (value === undefined || node.props.value === value)) return node.props
      pending.push(...node.children)
    }
    assert.fail('missing ' + type + ' ' + (value ?? ''))
  }
  field('input', 'custom').onChange()
  const edit = (before, after) => field('input', before).onChange({ target: { value: after } })
  let before = '60'
  for (const bad of ['', '0', '-1', '1.5', '86401']) {
    edit(before, bad)
    assert.equal(field('button').disabled, true)
    before = bad
  }
  edit(before, '45')
  assert.equal(field('button').disabled, false)
  await field('button').onClick()
  assert.deepEqual(write, { ops: [
    { op: 'set', path: ['interval'], value: 'custom' },
    { op: 'set', path: ['customSeconds'], value: 45 },
  ], rev: 7 })
})
