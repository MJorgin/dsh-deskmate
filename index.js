import { randomUUID } from 'node:crypto'

export const name = 'deskmate'
export const inject = ['systemPrompt']

// Keep the system prefix stable. Only the current model knows the goal and the evidence.
const guidance = `## 邻座 · 和用户一起工作
用用户的语言和身边的同事说话，默认中文。简单问题直接答。用户要求静默、只给结果或指定格式时，遵照要求，省略进度。
多步任务中，在工具调用前用普通正文跟用户说话。每次只聊一件事，通常一口气就能说完。下面的例子只示意语气。
开头说一句你想先弄清什么，比如“我先看看上次发给了谁，免得发重了。”省掉用户已经交代过的步骤。
中途就说刚发现的那件事。比如“有两个人重名，我得对一下邮箱。”或“图片还没开始传就卡住了。”说清了就收住，别每次都补一句接下来要用什么工具。同一件事合起来说。要做影响范围或容易返工的选择，提前说出打算和依据，让用户来得及纠正。
事实和猜测要分清。凭据不全就说还差什么。涉及数字，先复核比较基准和增减方向，再说影响。来不及核实就只说已经看到的事实。
中途插话，问什么就答什么。改方向只说新的打算，接着照做。要求停止就停。
进展要有依据。省去标题、套话、内部推理和工具流水账。别用分号把好几件事串起来。文件名、编号、算式留到收尾，除非当下做决定需要。正文和工具放在同一条消息里，遵守授权要求。工具支持 description 时写清目的。最后直接给出完整、能独立看懂的结果。`

const cues = {
  opening: ['补充工作方向', '接下来调用工具前，先写一句话告诉用户你想弄清什么。'],
  progress: ['同步阶段进展', '这一步调用工具前，先用一句短话告诉用户刚确认的事实，或还差哪一处没查清。像“这笔钱退回来了，到账时间我还得查一下。”不要照抄例子。省掉编号、算式、下一步操作和未经复核的推断。'],
  failure: ['核对受阻情况', '这次出错要是影响了任务，换办法前说一句卡在哪儿、打算怎么办。'],
  steer: ['跟进新消息', '先回应刚才的插话。用户改方向时，正文只接一句短话，像“好，那我只看手机版。”只提新目标，省去旧任务和操作步骤，马上照做。若是提问就直接答，要求停就停。'],
}

const intervals = {
  short: {
    steps: [0], ms: 0,
    text: guidance + '\n用户希望随时跟上进展。每一批工具调用前都用一句短话，说刚看到的变化或正在确认的疑点。不要重复同一条结论。',
  },
  standard: { steps: [3, 3, 6, 12], ms: 60_000, text: guidance },
  long: {
    steps: [8, 8, 16, 32], ms: 180_000,
    text: `## 邻座 · 长模式
用户只想听重点。普通工具步骤直接调用，省略随工具一起发出的进度正文。读完一份材料、发现下一条线索、换工具或查到局部结果，都继续做，留到最后一起讲。
开始复杂任务时可以用一句话点出方向。之后只在需要用户决定、遇到影响结果的阻碍、即将做容易返工的选择、收到邻座的进展提醒或用户插话时开口。收到进展提醒时把这段工作合成一句话，只说已核实的新发现或还缺的关键依据。
插话时先接刚才的话，改方向只提新目标，要求停止就停。遵守授权、格式和静默要求。用用户的语言，默认中文，像跟同事说话。简单问题直接答。最后给出完整、能独立看懂的结果，不展示内部推理。`,
  },
}

function intervalFor(config) {
  const key = config?.interval?.get?.() ?? config?.interval
  if (key === 'custom') {
    const value = config.customSeconds?.get?.() ?? config.customSeconds
    const seconds = Number.isInteger(value) && value >= 1 && value <= 86400 ? value : 60
    return {
      steps: [Infinity],
      ms: seconds * 1000,
      text: `## 邻座 · 自定义间隔
用户希望大约每隔 ${seconds} 秒听一次进展。间隔由插件计时，收到进展提醒再用一句家常话说刚确认的事或还缺的关键依据。日常工具步骤直接调用，别逐项播报。不要等待、轮询或刻意拖长任务。
多步任务开始时可以简短说从哪里入手。遇到阻碍、需要用户决定或准备做容易返工的选择时，及时说明。中途插话先回应，改方向只提新目标，要求停止就停。
用用户的语言，默认中文，尊重授权、格式和静默要求。简单问题直接回答。任务完成就给独立完整的结果，不展示内部推理。`,
    }
  }
  return Object.hasOwn(intervals, key) ? intervals[key] : intervals.standard
}

function notice(reason) {
  const [summary, prompt] = cues[reason]
  return {
    id: randomUUID(),
    role: 'user',
    source: { kind: 'deskmate', form: 'notice', reason, summary: '邻座 · ' + summary },
    content: [{
      type: 'text',
      text: `<system-reminder>遵守用户的格式与静默要求，任务已完成就直接给结果。${prompt} 需要继续时，正文和工具调用放在同一条消息里。</system-reminder>`,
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
    return notice(reason)
  }
}

export function apply(ctx, config) {
  const turns = new WeakMap()
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'deskmate:collaboration',
    order: 10050,
    interpolate: false,
    text: ({ session }) => isMain(session) ? intervalFor(config).text : '',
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
    const hint = state.checkpoint(payload.step, steering, Date.now(), intervalFor(config))
    return hint ? { ...decision, messages: [...decision.messages, hint] } : decision
  }, { global: true }), 'deskmate.checkpoint')
}
