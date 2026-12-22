import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const human = text => ({ id: 'u', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] })
const context = { ...human('Timeline'), source: { kind: 'timeline-priority' } }
const child = { header: { origin: 'subagent', delegationDepth: 1 } }
const call = { type: 'tool-call', name: 'read', arguments: '{}' }

// Only replace the host boundary. Feed the plugin the same event sequence as DSH.
function setup(config, locale) {
  const hooks = new Map()
  const sections = []
  const cleanup = []
  const session = { header: { delegationDepth: 0 } }
  const ctx = {
    get(key) {
      assert.equal(key, 'configEditor')
      return locale && { entries: () => [{ options: { id: 'locale', config: locale } }] }
    },
    effect(fn) { cleanup.push(fn()) },
    on(key, fn) { hooks.set(key, fn); return () => hooks.delete(key) },
    systemPrompt: {
      section(value) { sections.push(value); return () => sections.pop() },
    },
  }
  apply(ctx, config)
  function emit(type, data, s = session, time = Date.now()) {
    hooks.get('session/event')?.(s, { type, data, time })
  }
  const begin = (s, turn = 1) => emit('turn/start', { turn }, s)
  function batch(step, { text = '', calls = 1, error = false, s, turn = 1, time = Date.now() } = {}) {
    const content = [{ type: 'text', text }, ...Array(calls).fill(call)]
    emit('assistant/message', { turn, step, message: { role: 'assistant', content } }, s, time)
    if (calls) emit('tool/result', { turn, step, message: { isError: error } }, s, time)
  }
  async function before(step, { s = session, turn = 1, messages = [], decision, signal } = {}) {
    const original = decision ?? { kind: 'enter', messages, startsRequestSeries: true }
    const hook = hooks.get('agent/pre-step')
    if (!hook) return original
    return hook({ agent: { session: s }, messages, turn, step, signal }, async () => original)
  }
  begin()
  return { before, begin, batch, emit, session, sections, cleanup }
}

function notes(d) {
  return d.messages.filter(m => m.source.kind === 'deskmate')
}

const configured = interval => setup({ interval: { get: () => interval } })
const intro = d => d.sections[0].text({ session: d.session })

test('custom respects elapsed silence only, then waits a full interval before the next reminder', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 10000 })
  const d = setup({ interval: { get: () => 'custom' }, customSeconds: { get: () => 90 } })
  for (let step = 1; step <= 15; step++) {
    d.batch(step)
    t.mock.timers.tick(5000)
    assert.equal(notes(await d.before(step + 1)).length, 0)
  }
  d.batch(16)
  t.mock.timers.tick(15000)
  assert.deepEqual(notes(await d.before(17)).map(n => n.source.reason), ['progress'])
  d.batch(17)
  t.mock.timers.tick(89999)
  assert.equal(notes(await d.before(18)).length, 0)
  d.batch(18)
  t.mock.timers.tick(1)
  assert.equal(notes(await d.before(19))[0]?.source.reason, 'progress')
})

test('custom follows saved edits live and resets its clock on visible text', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 10000 })
  let seconds = 60
  const d = setup({ interval: 'custom', customSeconds: { get: () => seconds } })
  t.mock.timers.tick(55000)
  d.batch(1, { text: '发现两处不同。' })
  t.mock.timers.tick(5000)
  assert.equal(notes(await d.before(2)).length, 0)
  d.batch(2)
  seconds = 5
  assert.equal(notes(await d.before(3))[0]?.source.reason, 'progress')
})

test('standard is the default and invalid preferences fall back to it', () => {
  const standard = intro(setup())
  assert.equal(intro(configured('standard')), standard)
  assert.equal(intro(configured('unknown')), standard)
  assert.equal(intro(configured('constructor')), standard)
  assert.notEqual(intro(configured('short')), standard)
  assert.notEqual(intro(configured('long')), standard)
})

test('short prompts after every working batch, even when the model just spoke', async () => {
  const d = configured('short')
  d.batch(1, { text: '我先看一眼。', calls: 5 })
  assert.deepEqual(notes(await d.before(2)).map(n => n.source.reason), ['progress'])
  assert.equal(notes(await d.before(2)).length, 0)
  d.batch(2)
  assert.equal(notes(await d.before(3)).length, 1)
  d.batch(3, { calls: 0, text: '查完了。' })
  assert.equal(notes(await d.before(4)).length, 0)
})

test('long waits for eight silent batches or three minutes', async () => {
  const d = configured('long')
  d.batch(1, { text: '先看总数。', time: Date.now() - 115000 })
  assert.equal(notes(await d.before(2)).length, 0)
  for (let step = 2; step <= 9; step++) {
    d.batch(step)
    assert.equal(notes(await d.before(step + 1)).length, step === 9 ? 1 : 0)
  }
  d.batch(10, { text: '已经对上两份。', time: Date.now() - 181000 })
  assert.equal(notes(await d.before(11))[0]?.source.reason, 'progress')
})

test('long skips the opening nudge and counts from the first silent batch', async () => {
  const d = configured('long')
  for (let step = 1; step <= 8; step++) {
    d.batch(step, { calls: 4 })
    const hints = notes(await d.before(step + 1))
    assert.deepEqual(hints.map(m => m.source.reason), step === 8 ? ['progress'] : [])
  }
})

test('a changed preference is used on the next step without resetting a turn', async () => {
  let value = 'long'
  const d = setup({ interval: { get: () => value } })
  d.batch(1, { text: '我先看一眼。' })
  assert.equal(notes(await d.before(2)).length, 0)
  d.batch(2)
  value = 'short'
  assert.equal(intro(d), intro(configured('short')))
  assert.equal(notes(await d.before(3))[0]?.source.reason, 'progress')
})

test('steering and errors always take precedence in all modes', async () => {
  for (const mode of ['short', 'standard', 'long', 'custom']) {
    const d = configured(mode)
    d.batch(1, { text: '先看看。', error: true })
    assert.deepEqual(notes(await d.before(2)).map(n => n.source.reason), ['failure'])
    d.batch(2)
    const out = await d.before(3, { messages: [human('只看第二页。')] })
    assert.deepEqual(notes(out).map(n => n.source.reason), ['steer'])
  }
})

test('only main sessions receive initial guidance, including a root fork', () => {
  const { sections, session } = setup()
  assert.equal(sections.length, 1)
  const render = s => sections[0].text({ session: s })
  assert.ok(render(session).trim())
  assert.ok(render({ header: { parentSession: 'original', origin: 'side' } }))
  assert.equal(render(child), '')
  assert.equal(render({ header: { delegationDepth: 2 } }), '')
})

test('first silent batch prompts once. Context stays separate from user text and tools', async () => {
  const d = setup()
  assert.equal(notes(await d.before(1, { messages: [human('检查样本')] })).length, 0)
  d.batch(1, { text: '  ', calls: 10 })
  const result = await d.before(2, { messages: [context] })
  const [note] = notes(result)
  assert.equal(notes(result).length, 1)
  assert.equal(note.role, 'user')
  assert.equal(note.source.form, 'notice')
  assert.ok(note.source.summary && note.id)
  assert.equal(result.startsRequestSeries, true)
  assert.equal(result.messages[0], context)
  assert.equal(notes(await d.before(2)).length, 0)
})

test('visible text resets silence. Parallel reads count once, not per file', async () => {
  const d = setup()
  d.batch(1, { text: '先确认样本。' })
  d.batch(2, { calls: 10 })
  assert.equal(notes(await d.before(3)).length, 0)
  d.batch(3)
  assert.equal(notes(await d.before(4)).length, 0)
  d.batch(4, { text: '发现三条重复项。' })
  d.batch(5)
  d.batch(6)
  assert.equal(notes(await d.before(7)).length, 0)
  d.batch(7)
  assert.equal(notes(await d.before(8)).length, 1)
})

test('an ignored notice backs off, including when repeated tool failures occur', async () => {
  const d = setup()
  const nudged = []
  for (let i = 1; i <= 14; i++) {
    d.batch(i, { error: true })
    if (notes(await d.before(i+1)).length) nudged.push(i)
  }
  assert.deepEqual(nudged, [1, 4, 10])
})

test('a slow batch gets one checkpoint on return, without an extra model request', async () => {
  const d = setup()
  d.batch(1, { text: '我先核对数量。', time: Date.now() - 65000 })
  assert.equal(notes(await d.before(2)).length, 1)
  d.batch(2, { time: Date.now() })
  assert.equal(notes(await d.before(3)).length, 0)
})

test('a failed tool triggers a change-of-plan cue even after an opening', async () => {
  const d = setup()
  d.batch(1, { text: '先验证这条路径。', error: true })
  assert.equal(notes(await d.before(2))[0]?.source.reason, 'failure')
})

test('a new failure breaks through silence backoff, repeated retries do not flood the chat', async () => {
  const d = setup()
  d.batch(1)
  await d.before(2)
  d.batch(2, { error: true })
  assert.equal(notes(await d.before(3))[0]?.source.reason, 'failure')
  d.batch(3, { text: '读取失败，换一个文件。', error: true })
  assert.equal(notes(await d.before(4)).length, 0)
  d.batch(4, { text: '第二个文件可用。' })
  await d.before(5)
  d.batch(5, { error: true })
  assert.equal(notes(await d.before(6))[0]?.source.reason, 'failure')
})

test('steering takes priority over errors and quiet batches, with no text echo', async () => {
  const d = setup()
  d.batch(1, { error: true })
  const input = [human('只检查文件 sample-secret.txt'), context]
  const out = await d.before(2, { messages: Object.freeze(input) })
  assert.equal(notes(out).length, 1)
  assert.deepEqual(out.messages.slice(0,2), input)
  assert.equal(notes(out)[0].source.reason, 'steer')
  assert.doesNotMatch(JSON.stringify(notes(out)), /sample-secret/)
})

test('canceled, rejected and finished work do not generate new input', async () => {
  const d = setup()
  d.batch(1)
  const decision = { kind: 'reject' }
  assert.equal(await d.before(2, { decision }), decision)
  assert.equal(notes(await d.before(2, { signal: AbortSignal.abort() })).length, 0)
  d.batch(2, { text: '完成。', calls: 0 })
  assert.equal(notes(await d.before(3)).length, 0)
  d.emit('turn/end', { turn: 1 })
  assert.equal(notes(await d.before(4)).length, 0)
})

test('sessions, delegated workers and subsequent turns never share reminders', async () => {
  const d = setup()
  const other = { header: {} }
  d.begin(other)
  d.begin(child)
  d.batch(1, { s: child })
  d.batch(1)
  assert.equal(notes(await d.before(2, { s: child, messages: [human('继续')] })).length, 0)
  assert.equal(notes(await d.before(2, { s: other })).length, 0)
  assert.equal(notes(await d.before(2)).length, 1)
  d.begin(undefined, 2)
  d.batch(1, { turn: 2 })
  assert.equal(notes(await d.before(2, { turn: 2 })).length, 1)
  for (const dispose of d.cleanup) dispose?.()
  assert.equal(d.sections.length, 0)
  assert.equal(notes(await d.before(3, { turn: 2, messages: [human('改一下')] })).length, 0)
})

test('all modes follow DSH locale changes while prioritizing the language of the user', async () => {
  for (const interval of ['short', 'standard', 'long', 'custom']) {
    const locale = { preference: 'zh-CN' }
    const d = setup({ interval, customSeconds: 45 }, locale)
    assert.match(intro(d), /邻座/)
    if (interval === 'custom') assert.match(intro(d), /45 秒/)
    d.batch(1, { error: true })
    assert.match(notes(await d.before(2))[0].source.summary, /邻座/)
    locale.preference = 'en-US'
    assert.match(intro(d), /Deskmate/)
    assert.match(intro(d), /user’s language/)
    if (interval === 'custom') assert.match(intro(d), /45 seconds/)
    d.batch(2)
    const hint = notes(await d.before(3, { messages: [human('wait')] }))[0]
    assert.match(hint.source.summary, /Deskmate/)
    assert.doesNotMatch(JSON.stringify(hint), /\p{Script=Han}/u)
    locale.preference = 'fr'
    assert.match(intro(d), /Deskmate/)
  }
})
