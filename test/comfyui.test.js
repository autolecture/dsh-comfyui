import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import pinned from '../downloads.json' with { type: 'json' }
import * as plugin from '../index.js'
import { dataFolder, engineFolder, supported } from '../install.js'
import { Own } from '../own.js'
import starter from '../starter.json' with { type: 'json' }
import { fakeComfy, PNG, WORKFLOW } from './fake.js'

const PROGRAM = fileURLToPath(new URL('./fake-program.js', import.meta.url)), real = structuredClone(pinned)
const installs = (() => { try { supported(); return {} } catch { return { skip: 'the plugin does not install ComfyUI on this computer' } } })()

/** Swap the pinned gigabytes for a few bytes each, served from here. The plugin reads the same object. */
async function fakeDownloads(t, { spoil = '' } = {}) {
  const files = {}, asked = [], parts = [pinned.engine, ...pinned.starter]
  const server = createServer((req, res) => { const name = req.url.split('/').pop(); asked.push(req.url); if (req.url.startsWith('/gone/')) { res.writeHead(404); return res.end() } res.end(files[name]) })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  const at = `http://127.0.0.1:${server.address().port}`
  for (const part of parts) {
    const data = files[part.file] = Buffer.from(`the bytes of ${part.file}`)
    Object.assign(part, { bytes: data.length, sha256: part.file === spoil ? 'x' : createHash('sha256').update(data).digest('hex'), url: `${at}/${part.file}` })
  }
  pinned.engine.unpacked = 100
  t.after(() => { Object.assign(pinned, structuredClone(real)); server.closeAllConnections(); server.close() })
  return { files, asked, at }
}
/** An address where nothing answers. */
const closed = async () => { const c = await fakeComfy(); await c.close(); return c.url }

/** The plugin with the DSH services it asks for, over a real temporary folder. */
async function start(t, comfy, address = comfy?.url, { policy = 'ask', mirrors = {}, fake = '' } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-comfyui-')), folder = join(root, 'work'), home = join(root, 'my comfy'), tools = {}, routes = [], offs = [], jobs = [], children = []
  await mkdir(folder)
  let guard
  const ctx = {
    tools: { register: tool => { tools[tool.name] = tool } },
    effect: (run) => { const off = run(); if (typeof off === 'function') offs.push(off) },
    inject: (_names, run) => run({ effect: run => run(), connection: { fetch: { register: route => { routes.push(route) } } } }),
    get: name => name === 'approval' ? { overrideOf: () => undefined, config: { policy } } : undefined,
    on: (_name, run) => { guard = run },
    jobs: { start: (spec) => { const job = { spec }; jobs.push(job); job.hooks = spec.run({ updateProgress: () => {} }); return `setup-${jobs.length}` } },
    subprocess: {
      spawn: ({ argv: [program, ...args], cwd }) => {
        const unpacks = program.endsWith('tar.exe'), said = { stdout: '', stderr: '' }
        const child = unpacks ? spawn(process.execPath, ['-e', 'require("fs").copyFileSync(process.argv[1], require("path").join(process.argv[2], "unpacked"))', args[1], args[3]])
          : spawn(process.execPath, [PROGRAM, ...args.slice(2)], { cwd, env: { ...process.env, FAKE_COMFY: fake } })
        for (const s of ['stdout', 'stderr']) child[s].on('data', (d) => { said[s] += d })
        const done = new Promise((ok, no) => child.on('error', no).on('close', exitCode => ok({ exitCode })))
        const handle = { program, args, done, terminate: () => child.kill(), collected: { stdout: { readFrom: () => ({ text: said.stdout }) }, stderr: { readFrom: () => ({ text: said.stderr }) } } }
        if (!unpacks) children.push(handle)
        return handle
      },
    },
    workingDirectory: { ensure: async () => folder },
    fs: {
      resolve: async (path, { cwd }) => isAbsolute(path) ? path : join(cwd, path),
      stat: path => stat(path).catch(() => undefined),
      readBytes: path => readFile(path),
      writeBytes: (path, data) => writeFile(path, data, { flag: 'wx' }),
      processPath: path => path,
    },
  }
  plugin.apply(ctx, { address: { get: () => address }, folder: { get: () => home }, mirrors })
  t.after(async () => { for (const off of offs) await off(); await comfy?.close(); await rm(root, { recursive: true, maxRetries: 5 }) })
  const run = (name, args, signal = new AbortController().signal) => tools[name].execute(args, { name, signal, agent: { id: 'a' } })
  return { tools, routes, folder, home, run, jobs, children, guard: args => guard({ name: 'comfyui_setup', arguments: args, agent: { id: 'a' } }, () => 'next') }
}

test('runs a workflow with changed inputs, saves the picture and never overwrites', async (t) => {
  const comfy = await fakeComfy({ auto: true }), { run, folder, tools } = await start(t, comfy)
  await writeFile(join(folder, 'flow.json'), JSON.stringify(WORKFLOW))
  const first = await run('comfyui_submit', { workflow_file: 'flow.json', inputs: { '1.width': 32 } })
  assert.equal(first.status, 'done')
  assert.deepEqual(await readFile(first.files[0].path), PNG)
  assert.deepEqual(tools.comfyui_submit.output.presentationMeta({}, first), { from: 'autolecture-comfyui', files: first.files })
  await run('comfyui_submit', { workflow: WORKFLOW })
  assert.deepEqual((await readdir(folder)).sort(), ['flow.json', 'test_00001_-2.png', 'test_00001_.png'])
  await run('comfyui_result', { id: first.id })
  assert.equal((await readdir(folder)).length, 3, 'asking again saves nothing new')
})

test('a file name from the server cannot leave the working folder', async (t) => {
  const comfy = await fakeComfy({ auto: true, files: [{ filename: '..\\..\\evil:x.png', subfolder: '', type: 'output' }] }), { run, folder } = await start(t, comfy)
  const { files } = await run('comfyui_submit', { workflow: WORKFLOW })
  assert.equal(files[0].path, join(folder, 'evil_x.png'))
})

test('follows a long job: queue place, step, then cancelling', async (t) => {
  const comfy = await fakeComfy(), { run } = await start(t, comfy)
  const a = await run('comfyui_submit', { workflow: WORKFLOW, wait_seconds: 0 }), b = await run('comfyui_submit', { workflow: WORKFLOW, wait_seconds: 0 })
  assert.equal(a.status, 'running')
  assert.deepEqual([b.status, b.progress], ['queued', '1 ahead of it'])
  comfy.tell('executing', { node: '1', prompt_id: a.id }); comfy.tell('progress', { value: 3, max: 20, node: '1', prompt_id: a.id })
  let said
  for (let i = 0; i < 100 && !/step/.test(said); i++) said = (await run('comfyui_result', { id: a.id, wait_seconds: 0 })).progress
  assert.equal(said, 'node 1 (EmptyImage), step 3 of 20, 0 of 2 nodes finished')
  assert.equal((await run('comfyui_cancel', { id: b.id })).cancelled, true)
  assert.equal((await run('comfyui_cancel', { id: a.id })).cancelled, true)
  assert.equal(comfy.queue.length, 0)
  assert.equal((await run('comfyui_result', { id: a.id })).status, 'cancelled')
  await assert.rejects(run('comfyui_result', { id: b.id }), { code: 'COMFYUI_NOT_FOUND' })
})

test('stopping the call stops the job in ComfyUI', async (t) => {
  const comfy = await fakeComfy(), { run } = await start(t, comfy), stop = new AbortController()
  const call = run('comfyui_submit', { workflow: WORKFLOW }, stop.signal)
  while (!comfy.queue.length) await new Promise(ok => setTimeout(ok, 5))
  setTimeout(() => stop.abort(), 50)
  await assert.rejects(call, { name: 'AbortError' })
  assert.equal(comfy.queue.length, 0)
})

test('says what is wrong with a workflow', async (t) => {
  const comfy = await fakeComfy(), { run } = await start(t, comfy), bad = { code: 'COMFYUI_BAD_WORKFLOW' }
  await assert.rejects(run('comfyui_submit', { workflow: { nodes: [], links: [] } }), { ...bad, message: /Export \(API\)/ })
  await assert.rejects(run('comfyui_submit', { workflow: WORKFLOW, inputs: { '9.text': 'x' } }), { ...bad, message: /1 \(EmptyImage\), 2 \(SaveImage\)/ })
  await assert.rejects(run('comfyui_submit', { workflow: WORKFLOW, inputs: { '1.widht': 1 } }), { ...bad, message: /width, height/ })
  await assert.rejects(run('comfyui_submit', { workflow: { 5: { class_type: 'Missing', inputs: {} } } }), { ...bad, message: /node 5 \(Missing\): Value not in list/ })
  await assert.rejects(run('comfyui_submit', {}), { code: 'INVALID_ARGS' })
  const { id } = await run('comfyui_submit', { workflow: WORKFLOW, wait_seconds: 0 })
  comfy.end(id, [['execution_error', { node_id: '1', node_type: 'EmptyImage', exception_message: 'out of memory\n' }]], 'error')
  await assert.rejects(run('comfyui_result', { id }), { code: 'COMFYUI_FAILED', message: /node 1 \(EmptyImage\): out of memory$/ })
})

test('lists models and nodes, uploads a picture', async (t) => {
  const comfy = await fakeComfy(), { run, folder } = await start(t, comfy)
  const all = await run('comfyui_info', {})
  assert.deepEqual(all.models, { checkpoints: ['flux.safetensors', 'sdxl.safetensors'], vae: ['ae.safetensors'] })
  assert.equal(all.devices[0].vram_free_gb, 6)
  const found = await run('comfyui_info', { search: 'SAVE' })
  assert.deepEqual([found.models, found.nodes], [{}, ['SaveImage (Save Image)']])
  const { nodes } = await run('comfyui_info', { nodes: ['SaveImage', 'Nope'] })
  assert.deepEqual([nodes.SaveImage.inputs.required.filename_prefix, nodes.Nope], [['STRING', { default: 'ComfyUI' }], 'not installed'])
  await writeFile(join(folder, 'photo.png'), PNG)
  assert.equal((await run('comfyui_upload', { path: 'photo.png' })).name, 'photo (1).png')
  assert.ok(comfy.uploads[0].includes(PNG))
})

test('says in plain words that ComfyUI is not there, to the model and to the settings page', async (t) => {
  const gone = await fakeComfy(); await gone.close()
  const { run, routes } = await start(t, undefined, gone.url)
  await assert.rejects(run('comfyui_info', {}), { code: 'COMFYUI_UNREACHABLE', message: /open ComfyUI/ })
  const ask = async r => (await r.fetch(new Request('http://x', { method: 'POST' }))).json()
  assert.deepEqual(await ask(routes[0]), { ok: false, address: gone.url, code: 'COMFYUI_UNREACHABLE', installed: false })
  const { run: other } = await start(t, undefined, 'my computer')
  await assert.rejects(other('comfyui_info', {}), { code: 'COMFYUI_UNREACHABLE', message: /not a web address/ })
  const comfy = await fakeComfy(), up = await start(t, comfy)
  assert.deepEqual(await ask(up.routes[0]), { ok: true, address: comfy.url, version: '0.50.0', device: 'fake card' })
})


test('the pinned downloads are complete, and the starter workflow uses exactly these files', () => {
  for (const part of [real.engine, ...real.starter]) { assert.match(part.sha256, /^[0-9a-f]{64}$/); assert.ok(part.bytes > 1e8 && part.url.endsWith(part.file)); assert.doesNotMatch(part.url, /\/(main|master|latest)\//) }
  const used = Object.values(starter).flatMap(n => Object.values(n.inputs)).filter(v => /\.safetensors$/.test(v))
  assert.deepEqual(used.sort(), real.starter.map(m => m.file).sort())
  for (const n of Object.values(starter)) for (const v of Object.values(n.inputs)) if (Array.isArray(v)) assert.ok(starter[v[0]], v[0])
  assert.throws(() => supported({ platform: 'darwin', arch: 'arm64', env: {} }), { code: 'COMFYUI_UNSUPPORTED', message: /set its address/ })
})

test('a user who has ComfyUI is connected to it; nothing is offered for download', async (t) => {
  const { asked } = await fakeDownloads(t), comfy = await fakeComfy({ auto: true }), { run, jobs, children } = await start(t, comfy)
  const said = await run('comfyui_setup', { agreed: true })
  assert.deepEqual([said.ready, said.address, jobs.length, children.length, asked.length], [true, comfy.url, 0, 0, 0])
})

test('a user who has none gets one: size first, yes, download, then it starts by itself without a window', installs, async (t) => {
  const { files } = await fakeDownloads(t), { run, guard, jobs, home, children } = await start(t, undefined, await closed())
  await assert.rejects(run('comfyui_info', {}), { code: 'COMFYUI_UNREACHABLE', message: /comfyui_setup can install one/ })
  const quote = await run('comfyui_setup', {})
  assert.deepEqual([quote.ready, quote.needs.length, quote.folder, jobs.length], [false, 4, home, 0])
  assert.equal(await guard({}), 'next'); assert.equal((await guard({ agreed: true })).kind, 'ask')
  assert.equal((await run('comfyui_setup', { agreed: true })).job, 'setup-1')
  assert.equal((await jobs[0].hooks.done).status, 'completed')
  assert.deepEqual(await readFile(join(engineFolder(home), 'unpacked')), files[pinned.engine.file])
  for (const m of pinned.starter) assert.ok(existsSync(join(dataFolder(home), 'models', m.folder, m.file)))
  assert.ok(existsSync(join(dataFolder(home), 'custom_nodes')), 'ComfyUI does not start without it')
  assert.equal(children.length, 0, 'nothing runs before it is needed')
  const ready = await run('comfyui_setup', {})
  assert.deepEqual([ready.ready, ready.workflow], [true, starter])
  const [info, made] = await Promise.all([run('comfyui_info', {}), run('comfyui_submit', { workflow: ready.workflow, inputs: { 'prompt.text': 'a cat' } })])
  assert.deepEqual([children.length, info.installed_by, made.status, made.files.length], [1, 'this plugin', 'done', 1])
  const { program, args } = children[0], flag = name => args[args.indexOf(name) + 1]
  assert.equal(program, join(engineFolder(home), 'python_embeded', 'python.exe'))
  assert.deepEqual([flag('--listen'), args.includes('--disable-auto-launch'), flag('--base-directory')], ['127.0.0.1', true, dataFolder(home)])
})

test('the user\'s own ComfyUI is used although the plugin installed one', async (t) => {
  await fakeDownloads(t); const comfy = await fakeComfy({ auto: true }), { run, home, children } = await start(t, comfy)
  await mkdir(engineFolder(home), { recursive: true })
  assert.equal((await run('comfyui_info', {})).address, comfy.url)
  assert.equal(children.length, 0)
})

test('without the starter model only the engine is downloaded; with full access the assistant asks by itself', installs, async (t) => {
  await fakeDownloads(t); const { run, guard } = await start(t, undefined, await closed(), { policy: 'never' })
  const quote = await run('comfyui_setup', { starter_model: false })
  assert.equal(quote.needs.length, 1); assert.match(quote.next, /only after they said yes/)
  assert.equal(await guard({ agreed: true }), 'next')
})

test('a file that is gone is taken from its backup address', installs, async (t) => {
  const { asked, at } = await fakeDownloads(t), { run, jobs } = await start(t, undefined, await closed()), { file } = pinned.engine
  Object.assign(pinned.engine, { url: `${at}/gone/${file}`, backup: `${at}/kept/${file}` })
  await run('comfyui_setup', { agreed: true, starter_model: false })
  assert.equal((await jobs[0].hooks.done).status, 'completed'); assert.deepEqual(asked, [`/gone/${file}`, `/kept/${file}`])
  delete pinned.engine.backup
})

test('says why the installed ComfyUI does not start', async (t) => {
  await fakeDownloads(t); const { run, home, routes } = await start(t, undefined, await closed(), { fake: 'broken' })
  await mkdir(engineFolder(home), { recursive: true })
  await assert.rejects(run('comfyui_info', {}), { code: 'COMFYUI_START_FAILED', message: /driver is too old/ })
  assert.equal((await (await routes[0].fetch(new Request('http://x', { method: 'POST' }))).json()).installed, true)
})

test('it ends when idle, but not while a job is waited for', async () => {
  let busy = true, ended = 0
  const comfy = await fakeComfy(), over = Promise.withResolvers()
  const own = new Own((port) => { void fakeComfy({ port }).then((c) => { over.promise.then(() => c.close()) }); return { done: over.promise, terminate: () => { ended++; over.resolve({ exitCode: 0 }) }, collected: {} } }, () => busy, { idleMs: 60 })
  await comfy.close(); await own.up(new AbortController().signal)
  assert.ok(own.base)
  await new Promise(ok => setTimeout(ok, 300)); assert.equal(ended, 0)
  busy = false
  for (let i = 0; i < 100 && !ended; i++) await new Promise(ok => setTimeout(ok, 20))
  assert.deepEqual([ended, own.base], [1, undefined])
})
