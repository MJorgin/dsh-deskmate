import Schema from '@deepseek-ai/schemastery'

export { name, inject, apply } from './index.js'

// DSH owns persistence and provides a live reference for each volatile field.
export const Config = Schema.object({
  interval: Schema.union(['short', 'standard', 'long', 'custom']).default('standard').volatile(),
  customSeconds: Schema.number().min(1).max(86400).step(1).default(60).volatile(),
})
