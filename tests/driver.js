// Installed only in a temporary test profile. Replace inference, not the DSH loop.
import { appendFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const name = 'deskmate-offline-driver'
export const inject = ['llm']
const log = row => appendFileSync(process.env.TEST_TRACE, JSON.stringify(row) + '\n')

function* block(index, part) {
  yield { type: 'block-start', index, blockType: part.type }
  if (part.type === 'text') {
    yield { type: 'text-delta', index, text: part.text }
  } else {
    yield { type: 'tool-call-delta', index, id: part.id, name: part.name, argumentsDelta: part.arguments }
  }
  yield { type: 'block-end', index, block: part }
}

const prose = text => ({ type: 'text', text })
const read = file => ({
  type: 'tool-call', name: 'read', id: randomUUID(), arguments: JSON.stringify({ file_path: file }),
})

export function apply(ctx) {
  let step = 0
  const mode = process.env.TEST_CASE
  ctx.on('session/event', (_, { type, data }) => {
    if (type === 'tool/result') log({ result: data.message.isError ? 'failure' : 'success' })
    if (type === 'assistant/message') log({ blocks: data.message.content.map(block => block.type) })
  })
  ctx.on('tools/result', exec => {
    if (mode === 'steer' && step === 1 && exec.name === 'read') {
      exec.agent.steer({
        id: randomUUID(), source: { kind: 'user' }, role: 'user',
        content: [prose('换个方向，只查蓝色样本。')],
      })
    }
  }, { global: true })
  ctx.on('llm/stream', async function* (request) {
    if (request.purpose) {
      yield* block(0, prose('临时会话'))
      yield { type: 'finish', reason: { kind: 'stop' } }
      return
    }
    step++
    const messages = request.messages
    const hints = messages.filter(m => m.source?.kind === 'deskmate')
    const changed = messages.some(m => m.source?.kind === 'user' &&
      m.content.some(c => c.type === 'text' && c.text.includes('只查蓝色样本')))
    const guide = messages.some(m => m.source?.sections?.some(section =>
      section.name === 'deskmate:collaboration' && m.content[section.contentIndex]?.text?.trim()))
    if (mode === 'locale') {
      const copy = messages.flatMap(m => m.source?.sections?.filter(s => s.name === 'deskmate:collaboration')
        .map(s => m.content[s.contentIndex].text) ?? [])
      log({ localized: { guide: copy[0], notice: hints[0]?.source.summary } })
    }
    log({ step, guide, changed, hints: hints.map(m => m.source.reason) })
    const parts = []
    if (step === 1 && mode !== 'direct') {
      if (mode !== 'quiet' && mode !== 'locale') parts.push(prose('我先核对样本的颜色。'))
      parts.push(read(mode === 'failure' ? 'absent.txt' : 'red.txt'))
    } else if (mode === 'interval' && step <= 4) {
      parts.push(read(step % 2 ? 'red.txt' : 'blue.txt'))
    } else if (step === 2 && mode === 'steer' && changed) {
      parts.push(prose('收到，接下来只查蓝色样本。'), read('blue.txt'))
    } else {
      parts.push(prose('检查结束。'))
    }
    for (const [i, part] of parts.entries()) yield* block(i, part)
    const more = parts.some(part => part.type === 'tool-call')
    yield { type: 'finish', reason: { kind: more ? 'tool-calls' : 'stop' } }
  })
}
