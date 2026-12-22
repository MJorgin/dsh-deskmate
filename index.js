import { randomUUID } from 'node:crypto'
import { en, zh } from './prompts.js'

export const name = 'deskmate'
export const inject = ['systemPrompt']

// The desktop preference is live. In headless sessions the OS locale is a fallback.
// Both sets of instructions give the user's language priority over the UI language.
const systemLanguage = new Intl.DateTimeFormat().resolvedOptions().locale
function prompts(ctx) {
  const locale = ctx.get?.('configEditor')?.entries().find(entry => entry.options.id === 'locale')
  const language = locale?.options.config?.preference ?? systemLanguage
  return /^zh(?:-|$)/i.test(language) ? zh : en
}

const intervals = {
  short: { mode: 'short', steps: [0], ms: 0 },
  standard: { mode: 'standard', steps: [3, 3, 6, 12], ms: 60_000 },
  long: { mode: 'long', steps: [8, 8, 16, 32], ms: 180_000 },
}

function intervalFor(config) {
  const key = config?.interval?.get?.() ?? config?.interval
  if (key === 'custom') {
    const value = config.customSeconds?.get?.() ?? config.customSeconds
    const seconds = Number.isInteger(value) && value >= 1 && value <= 86400 ? value : 60
    return { mode: 'custom', steps: [Infinity], ms: seconds * 1000 }
  }
  return Object.hasOwn(intervals, key) ? intervals[key] : intervals.standard
}

function notice(copy, reason) {
  const [summary, prompt] = copy.cues[reason]
  return {
    id: randomUUID(),
    role: 'user',
    source: { kind: 'deskmate', form: 'notice', reason, summary: copy.name + ' · ' + summary },
    content: [{
      type: 'text',
      text: `<system-reminder>${copy.reminder}${prompt}${copy.continuation}</system-reminder>`,
    }],
  }
}

function isMain(session) {
  return !!session && session.header?.origin !== 'subagent' && !(session.header?.delegationDepth > 0)
}

// Per-turn counters only. Never retain prompts, tool arguments or output.
class Turn {
  constructor(turn, time) {
    this.turn = turn
    this.anchor = time
    this.step = 0
    this.silent = 0
    this.notices = 0
    this.spoke = false
    this.failed = false
    this.previousFailed = false
    this.working = false
    this.remindedAt = 0
  }

  observe({ type, data, time }) {
    if (data.turn !== this.turn) return
    if (type === 'tool/result' && data.step === this.step && data.message.isError) {
      this.failed = true
    }
    if (type !== 'assistant/message' || data.step <= this.step) return
    this.step = data.step
    this.previousFailed = this.failed
    this.failed = false
    const blocks = data.message.content
    this.working = !data.interrupted && blocks.some(b => b.type === 'tool-call')
    if (!this.working) return
    if (blocks.some(b => b.type === 'text' && b.text?.trim())) {
      this.spoke = true
      this.anchor = time
      this.silent = 0
      this.notices = 0
    } else {
      this.silent++
    }
  }

  checkpoint(step, steering, now, interval) {
    if (step <= 1 || step <= this.remindedAt) return
    let reason
    if (steering) {
      reason = 'steer'
    } else {
      if (!this.working || this.step !== step - 1) return
      // A batch of parallel calls is one step. Back off if nudges go unanswered.
      if (this.failed && !this.previousFailed) reason = 'failure'
      else if ((interval === intervals.short || interval === intervals.standard)
        && !this.spoke && !this.notices) reason = 'opening'
      else if (this.silent >= (interval.steps[this.notices] ?? interval.steps.at(-1))
        || now - this.anchor >= interval.ms) reason = 'progress'
    }
    if (!reason) return
    this.remindedAt = step
    this.silent = 0
    this.anchor = now
    this.notices++
    return reason
  }
}

export function apply(ctx, config) {
  const turns = new WeakMap()
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'deskmate:collaboration',
    order: 10050,
    interpolate: false,
    text: ({ session }) => {
      if (!isMain(session)) return ''
      const copy = prompts(ctx)
      const { mode, ms } = intervalFor(config)
      return mode === 'custom' ? copy.custom(ms / 1000) : copy[mode]
    },
  }), 'deskmate.guidance')

  ctx.effect(() => ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/start' && isMain(session)) {
      turns.set(session, new Turn(event.data.turn, event.time))
    } else if (event.type === 'turn/end') {
      turns.delete(session)
    } else if (event.type === 'assistant/message' || event.type === 'tool/result') {
      turns.get(session)?.observe(event)
    }
  }), 'deskmate.progress')

  // Only enrich steps that DSH already admitted. Do not touch its queue or tool pipeline.
  ctx.effect(() => ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()
    if (decision.kind !== 'enter' || payload.signal?.aborted) return decision
    const state = turns.get(payload.agent.session)
    if (!state || state.turn !== payload.turn) return decision
    const steering = decision.messages.some(m => m.source.kind === 'user')
    const reason = state.checkpoint(payload.step, steering, Date.now(), intervalFor(config))
    return reason ? { ...decision, messages: [...decision.messages, notice(prompts(ctx), reason)] } : decision
  }, { global: true }), 'deskmate.checkpoint')
}
