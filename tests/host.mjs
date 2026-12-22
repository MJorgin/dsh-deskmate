// Usage: npm run test:dsh [-- path/to/dsh-deskmate.tgz]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const app = '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh'
const cli = process.env.DSH_CLI || (existsSync(app) ? app : 'dsh')
const profile = 'deskmate-smoke'

test('DSH installs the tarball and admits progress and steering in the original turn', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'deskmate-smoke-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const home = join(dir, 'home')
  const root = join(home, '.dsh')
  const work = join(dir, 'work')
  for (const path of [root, work]) mkdirSync(path, { recursive: true })
  const env = {
    HOME: home, DSH_HOME: root, TMPDIR: dir, PATH: process.env.PATH, LANG: 'en_US.UTF-8',
    npm_config_offline: 'true', npm_config_ignore_scripts: 'true', npm_config_cache: join(dir, 'npm'),
    MOCK_TEST_KEY: 'offline-test-only',
  }
  function run(cmd, args, cwd = work, extra = {}) {
    return execFileSync(cmd, args, {
      env: { ...env, ...extra }, cwd, encoding: 'utf8', timeout: 35000,
      stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024,
    })
  }
  const dsh = (args, extra) => run(cli, args, work, extra)
  t.diagnostic('DSH ' + dsh(['--version']).trim())
  const pkg = process.argv[2] ? resolve(process.argv[2]) : join(dir, run('npm',
    ['pack', '--offline', '--ignore-scripts', '--silent', '--pack-destination', dir],
    resolve(here, '..')).trim())
  dsh(['--profile', profile, '--from-default-profile', 'headless', '--dump-config'])
  const patch = join(dir, 'mock.yml')
  writeFileSync(patch, `- id: llm-pi-ai
  config:
    providers:
      offline:
        api: openai-completions
        apiKeyEnv: MOCK_TEST_KEY
        baseURL: http://127.0.0.1:1/v1
        models:
          - id: fixture
- id: agent-default-model
  config:
    provider: offline
    model: fixture
- insert:
    - id: deskmate-offline-driver
      name: deskmate-offline-driver
`)
  writeFileSync(join(work, 'red.txt'), 'red 3')
  writeFileSync(join(work, 'blue.txt'), 'blue 5')
  const driver = join(root, 'profiles', profile, 'node_modules', 'deskmate-offline-driver')
  function installFixture() {
    mkdirSync(driver, { recursive: true })
    writeFileSync(join(driver, 'package.json'), JSON.stringify({
      name: 'deskmate-offline-driver', type: 'module', main: './index.js', version: '0.0.1',
    }))
    copyFileSync(join(here, 'driver.js'), join(driver, 'index.js'))
  }
  function check(mode) {
    const trace = join(dir, mode + '.ndjson')
    writeFileSync(trace, '')
    const output = dsh(['--profile', profile, '--patch', patch, '核对样本，只读。'], {
      TEST_TRACE: trace, TEST_CASE: mode,
    })
    assert.match(output, /检查结束/)
    const rows = readFileSync(trace, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    return {
      localized: rows.filter(r => r.localized).map(r => r.localized),
      requests: rows.filter(r => r.step),
      blocks: rows.flatMap(r => r.blocks ? [r.blocks] : []),
      results: rows.flatMap(r => r.result ? [r.result] : []),
    }
  }
  installFixture()
  const control = check('quiet')
  assert.equal(control.requests[0].guide, false)
  assert.deepEqual(control.requests[1].hints, [])
  dsh(['plugin', '--profile', profile, 'add', '--offline', '--ignore-scripts', pkg])
  installFixture()
  await t.test('a direct answer ends in a single step', () => {
    const { requests } = check('direct')
    assert.deepEqual(requests, [{ step: 1, guide: true, changed: false, hints: [] }])
  })
  await t.test('silent read succeeds and its next request receives one notice', () => {
    const { results, requests } = check('quiet')
    assert.deepEqual(results, ['success'])
    assert.deepEqual(requests.map(r => r.hints), [[], ['opening']])
  })
  await t.test('read failure reaches the model with a timely, separate hint', () => {
    const { results, requests } = check('failure')
    assert.deepEqual(results, ['failure'])
    assert.deepEqual(requests.map(r => r.hints), [[], ['failure']])
  })
  await t.test('native steer enters the next request and prose coexists with tool calls', () => {
    const { requests, results, blocks } = check('steer')
    assert.equal(requests[1].changed, true)
    assert.deepEqual(requests[1].hints, ['steer'])
    assert.deepEqual(results, ['success', 'success'])
    assert.deepEqual(blocks, [['text', 'tool-call'], ['text', 'tool-call'], ['text']])
  })
  await t.test('host instructions and visible notices use the DSH language preference', () => {
    const base = readFileSync(patch, 'utf8')
    for (const [lang, expected] of [['zh', /邻座/], ['en', /Deskmate/]]) {
      writeFileSync(patch, base + `- insert:\n    - id: locale\n      name: "@deepseek-ai/dsh-client-locale"\n      config:\n        preference: ${lang}\n`)
      const { localized } = check('locale')
      assert.match(localized[0].guide.split('\n')[0], expected)
      assert.match(localized[1].notice, expected)
    }
    writeFileSync(patch, base)
  })
  await t.test('the installed host uses the selected interval from a DSH profile', () => {
    const base = readFileSync(patch, 'utf8')
    for (const interval of ['short', 'standard', 'long', 'custom']) {
      writeFileSync(patch, base + `- id: deskmate\n  config:\n    interval: ${interval}\n` +
        (interval === 'custom' ? '    customSeconds: 90\n' : ''))
      const { requests } = check('interval')
      assert.equal(requests[0].guide, true, 'active plugin for ' + interval)
      assert.deepEqual(requests.filter(r => r.hints.length).map(r => r.step),
        { short: [2, 3, 4, 5], standard: [5], long: [], custom: [] }[interval], interval)
      if (interval === 'long' || interval === 'custom') {
        assert.deepEqual(check('quiet').requests.map(r => r.hints), [[], []])
      }
    }
  })
})
