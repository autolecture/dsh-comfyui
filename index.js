// DSH tools for ComfyUI: the user's own one, or one installed by this plugin that runs without a window. See README.md.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { dshPath } from '@deepseek-ai/dsh-home-paths'
import { defineTool, ToolArgsError } from '@deepseek-ai/dsh-tools'
import z from '@deepseek-ai/schemastery'
import { Comfy, ComfyError, fill, kindOf } from './comfy.js'
import { read, save } from './files.js'
import { dataFolder, engineFolder, gb, install, installed, missing, supported } from './install.js'
import { Own } from './own.js'
import starter from './starter.json' with { type: 'json' }

export const name = 'autolecture-comfyui'
export const inject = ['tools', 'fs', 'workingDirectory', 'subprocess', 'jobs']
export const Config = z.object({
  address: z.string().default('http://127.0.0.1:8188').volatile().description('Address of your own ComfyUI. It is used whenever it answers. 你自己的 ComfyUI 的地址，只要连得上就用它。'),
  folder: z.string().default('').volatile().description('Where comfyui_setup puts a ComfyUI for a user who has none, up to 15 GB. Empty: inside the DSH folder. 没有 ComfyUI、让插件装一个时放在哪，最多约 15 GB；不填就放在 DSH 自己的文件夹里。'),
  mirrors: z.dict(z.string().pattern(/^https?:\/\//)).default({}).description('Other places to download from: { "<start of an address in downloads.json>": "<what to put there instead>" }. Every file is still checked against its sha256. 换下载地址：左边是 downloads.json 里地址的开头，右边是换成什么；文件照样核对 sha256。'),
})

/** The "Test connection" button of the settings page asks here. */
export const TEST_PATH = '/api/autolecture-comfyui/test'

const text = (_args, value) => [{ type: 'text', text: JSON.stringify(value) }]
const wait = { type: 'number', description: 'How long to wait for the end before reporting progress: 0 to 600 seconds, 60 by default.' }

export function apply(ctx, config) {
  const folder = () => config.folder.get().trim() || dshPath('data', 'comfyui')
  const open = new Set() // jobs whose files were not brought over yet
  const own = new Own(port => ctx.subprocess.spawn({
    argv: [join(engineFolder(folder()), 'python_embeded', 'python.exe'), '-s', join(engineFolder(folder()), 'ComfyUI', 'main.py'),
      '--listen', '127.0.0.1', '--port', String(port), '--disable-auto-launch', '--base-directory', dataFolder(folder())],
    cwd: engineFolder(folder()),
    stdio: { stdin: 'ignore', stdout: { maxBytes: 16384 }, stderr: { maxBytes: 16384 } },
    graceMs: 5000,
  }), () => open.size > 0)
  const theirs = new Comfy(() => config.address.get()), comfy = new Comfy(() => own.base ?? config.address.get())
  ctx.effect(() => async () => { comfy.close(); await own.stop() }, 'autolecture-comfyui: progress socket and own ComfyUI')
  const kept = new Map() // finished job -> its saved files, so asking twice does not save twice
  let download // the running download: { id, progress }

  const answers = signal => theirs.status(AbortSignal.any([signal, AbortSignal.timeout(10_000)])).then(() => true, () => { signal.throwIfAborted(); return false })

  /** The user's own ComfyUI comes first. Only when it does not answer, the one this plugin installed is started. */
  async function reach(signal) {
    if (own.base || (installed(folder()) && !await answers(signal))) await own.up(signal)
  }

  /** Wait for a job and bring its files into the working folder. */
  async function finish(exec, id, seconds = 60) {
    if (!(seconds >= 0 && seconds <= 600)) throw new ToolArgsError(['wait_seconds must be from 0 to 600'])
    if (kept.has(id)) return kept.get(id)
    await reach(exec.signal)
    const { files, ...state } = await comfy.wait(id, seconds, exec.signal).catch((error) => { if (error instanceof ComfyError) open.delete(id); throw error })
    if (state.status === 'cancelled') open.delete(id)
    if (state.status !== 'done') return { id, ...state }
    const saved = []
    for (const f of files) saved.push({ path: await save(ctx, exec, f.filename, await comfy.download(f, exec.signal)), kind: kindOf(f.filename) })
    const result = { id, status: 'done', files: saved, ...saved.length ? {} : { note: 'The workflow finished without an output file. ComfyUI skips everything when nothing changed since the last run: change the seed, or check that the workflow has a save node.' } }
    kept.set(id, result); open.delete(id)
    return result
  }

  const withFiles = { schema: { type: 'json' }, render: text, presentationMeta: (_args, value) => ({ from: name, files: value.files ?? [] }) }
  const plain = { schema: { type: 'json' }, render: text }

  ctx.tools.register(defineTool({
    name: 'comfyui_info',
    description: 'Look at ComfyUI: version, graphics memory, queue, and which model files are installed. `search` narrows the models and also finds node types; `nodes` returns the inputs and outputs of the node types you name. Look here before writing or changing a workflow: use only models and nodes that are installed.',
    parameters: {
      search: { type: 'string', description: 'Part of a model file or node name.' },
      nodes: { type: 'array', items: { type: 'string' }, description: 'Exact node types, such as ["KSampler"].' },
    },
    output: plain,
    async execute({ search, nodes }, { signal }) {
      await reach(signal)
      if (nodes?.length) return { nodes: await comfy.nodes(nodes, signal) }
      const [status, models, found] = await Promise.all([comfy.status(signal), comfy.models(search, signal), search ? comfy.findNodes(search, signal) : undefined])
      return { ...status, models, ...found ? { nodes: found } : {}, ...own.base ? { installed_by: 'this plugin', folder: dataFolder(folder()), note: 'New model files go into its models folder, custom nodes into custom_nodes. comfyui_setup returns a workflow that is ready to run.' } : {} }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'comfyui_upload',
    description: 'Copy a picture, video or sound from the working folder into ComfyUI\'s input folder. Returns the name to put into the input of a loading node, such as `image` of LoadImage.',
    parameters: { path: { type: 'string', required: true, description: 'File path, relative to the working folder or absolute.' } },
    output: plain,
    async execute({ path }, exec) {
      const file = await read(ctx, exec, path)
      await reach(exec.signal)
      return { name: await comfy.upload(file.name, file.bytes, exec.signal) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'comfyui_submit',
    description: 'Run a workflow in ComfyUI. Pass it in ComfyUI\'s API format, as `workflow` or as a JSON file the user exported with Workflow > Export (API). Set prompts, seeds, sizes and uploaded files with `inputs` instead of rewriting the workflow. Finished pictures and videos are saved into the working folder and shown to the user. A job that takes longer than `wait_seconds` goes on in ComfyUI: follow it with comfyui_result.',
    parameters: {
      workflow: { type: 'json', description: 'The workflow object: {"<node id>": {"class_type": "...", "inputs": {...}}}.' },
      workflow_file: { type: 'string', description: 'Path of a workflow JSON file, instead of `workflow`.' },
      inputs: { type: 'object', additionalProperties: true, description: 'Values to set, by "<node id>.<input name>", such as {"6.text": "a red bicycle", "3.seed": 7}.' },
      wait_seconds: wait,
    },
    output: withFiles,
    async execute({ workflow, workflow_file, inputs, wait_seconds }, exec) {
      if ((workflow === undefined) === (workflow_file === undefined)) throw new ToolArgsError(['give either workflow or workflow_file'])
      if (workflow_file !== undefined) {
        const { bytes } = await read(ctx, exec, workflow_file)
        try { workflow = JSON.parse(new TextDecoder().decode(bytes)) } catch (error) { throw new ComfyError(`${workflow_file} is not a JSON file.`, 'COMFYUI_BAD_WORKFLOW', { cause: error }) }
      }
      const ready = fill(workflow, inputs)
      await reach(exec.signal)
      const id = await comfy.submit(ready, exec.signal)
      open.add(id)
      try { return await finish(exec, id, wait_seconds) } catch (error) {
        // The user pressed stop: their graphics card should stop too. The call is over, so a failure here has nobody to go to.
        if (exec.signal.aborted) { open.delete(id); await comfy.cancel(id, AbortSignal.timeout(5000)).catch(() => {}) }
        throw error
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'comfyui_result',
    description: 'Follow a job started with comfyui_submit: its progress while it runs, its files once it is finished. The files are saved into the working folder and shown to the user.',
    parameters: { id: { type: 'string', required: true, description: 'The id comfyui_submit returned.' }, wait_seconds: wait },
    output: withFiles,
    execute: ({ id, wait_seconds }, exec) => finish(exec, id, wait_seconds),
  }))

  ctx.tools.register(defineTool({
    name: 'comfyui_cancel',
    description: 'Stop a job started with comfyui_submit, whether it is waiting or running.',
    parameters: { id: { type: 'string', required: true, description: 'The id comfyui_submit returned.' } },
    output: plain,
    async execute({ id }, { signal }) {
      await reach(signal)
      const cancelled = await comfy.cancel(id, signal)
      open.delete(id)
      return { id, cancelled }
    },
  }))

  const source = (url) => {
    const [from, to] = Object.entries(config.mirrors).find(([start]) => url.startsWith(start)) ?? ['', '']
    return to + url.slice(from.length)
  }

  const unpack = async (file, to) => {
    // tar on Windows 10+ is bsdtar, which reads 7z files. Without the package's own top folder the paths stay short enough for Windows.
    const child = ctx.subprocess.spawn({ argv: [join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), '-xf', file, '-C', to, '--strip-components', '1'], cwd: to, stdio: { stdin: 'ignore', stdout: { maxBytes: 4096 }, stderr: { maxBytes: 4096 } }, graceMs: 2000 })
    const { exitCode } = await child.done
    if (exitCode !== 0) throw new ComfyError(`Could not unpack ${file}: ${child.collected.stderr.readFrom(0).text.trim()}`, 'COMFYUI_DOWNLOAD_FAILED')
  }

  /** Whether DSH shows the user a card for our question. With full access it refuses such questions unseen, and the assistant has to ask. */
  const cards = (agent) => {
    const approval = ctx.get('approval')
    return !!approval && !!agent && (approval.overrideOf(agent.session) ?? approval.config.policy ?? 'ask') !== 'never'
  }

  ctx.tools.register(defineTool({
    name: 'comfyui_setup',
    description: 'For a user who has no ComfyUI: install one on this computer. It has no window; the other comfyui tools start it when they need it. When the user has ComfyUI, do not install another: they open it and set its address in Plugins > ComfyUI by AutoLecture. Without `agreed` this only reports download size, licences and folder. The download is several gigabytes and needs the user\'s consent; the answer says how to ask. It then runs in the background and you are told when it ends. Once installed, it returns a workflow that makes pictures.',
    parameters: {
      agreed: { type: 'boolean', description: 'Start the download that a call without it reported.' },
      starter_model: { type: 'boolean', description: 'Also download a model for pictures (FLUX.2 klein 4B). True by default; false when the user brings their own model files.' },
    },
    output: plain,
    async execute({ agreed, starter_model = true }, exec) {
      const where = folder(), parts = (await missing(where, starter_model)).map(p => ({ ...p, url: source(p.url) }))
      if (!parts.length) {
        return { ready: true, folder: dataFolder(where), ...starter_model ? { workflow: starter, use: 'Give this workflow to comfyui_submit with inputs such as {"prompt.text": "…", "width.value": 1024, "height.value": 1024, "seed.noise_seed": 7}. Write the prompt in full English sentences: subject, setting, light, style. Sides are multiples of 16.' } : {} }
      }
      if (!installed(where) && await answers(exec.signal)) return { ready: true, address: theirs.base, note: 'The user\'s own ComfyUI answers at this address, so nothing is installed. comfyui_info shows its models.' }
      if (download) return { ready: false, downloading: true, job: download.id, progress: download.progress }
      supported()
      const bytes = parts.reduce((n, p) => n + p.bytes, 0)
      if (!agreed) {
        return { ready: false, download_gb: gb(bytes), folder: where, needs: parts.map(p => ({ what: p.name, gb: gb(p.bytes), license: p.license, from: new URL(p.url).host })),
          next: cards(exec.agent) ? 'If you do not know whether the user already has ComfyUI, ask them first. Otherwise tell them the size and the folder in one sentence and call again with agreed: true; DSH then asks them to allow it.' : 'Ask the user whether they already have ComfyUI and, if not, whether to download this. Call again with agreed: true only after they said yes.' }
      }
      const stop = new AbortController(), mine = download = { progress: 'starting' }
      try {
        mine.id = ctx.jobs.start({
          kind: 'comfyui-setup', label: `Install ComfyUI (${gb(bytes)} GB)`, owner: exec.agent?.id, toolCall: { callId: exec.callId, rootCallId: exec.rootCallId },
          run: job => ({
            cancel: () => stop.abort(),
            // ComfyUI does not start without this folder.
            done: mkdir(join(dataFolder(where), 'custom_nodes'), { recursive: true }).then(() => install({ folder: where, parts, signal: stop.signal, unpack, say: (line) => { mine.progress = line; job.updateProgress(line) } }))
              .then(() => ({ status: 'completed', detail: 'ready', result: 'ComfyUI is installed. Call comfyui_setup again for a workflow that is ready to run.' }),
                error => stop.signal.aborted ? { status: 'killed', detail: 'stopped; what has arrived is kept' } : { status: 'failed', detail: error.message, result: error.message })
              .finally(() => { download = undefined }),
          }),
        })
      } catch (error) { download = undefined; throw error }
      return { ready: false, downloading: true, job: mine.id, download_gb: gb(bytes), note: 'You are told when it is finished. Do not wait for it in this turn.' }
    },
  }))
  ctx.on('tools/pre-execute', async (exec, next) => {
    const { agreed, starter_model = true } = exec.arguments ?? {}
    if (exec.name !== 'comfyui_setup' || !agreed || !cards(exec.agent)) return next()
    const parts = await missing(folder(), starter_model), size = gb(parts.reduce((n, p) => n + p.bytes, 0))
    if (!parts.length || download) return next()
    return { kind: 'ask', reason: `download ${size} GB to ${folder()} and install ComfyUI`, displayReason: { en: `Download ${size} GB and install ComfyUI in ${folder()}`, zh: `下载 ${size} GB，把 ComfyUI 装到 ${folder()}` } }
  })

  ctx.inject(['connection'], (page) => {
    page.effect(() => page.connection.fetch.register({
      path: TEST_PATH, methods: ['POST'], requestBody: 'buffered',
      fetch: async (request) => {
        try {
          const { address, version, devices } = await theirs.status(AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]))
          return Response.json({ ok: true, address, version, device: devices[0]?.name ?? '' })
        } catch (error) {
          return Response.json({ ok: false, address: config.address.get(), code: error.code ?? 'COMFYUI_UNREACHABLE', installed: installed(folder()) })
        }
      },
    }), 'autolecture-comfyui: connection test')
  })
}
