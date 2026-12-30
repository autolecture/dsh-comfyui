// Installing a ComfyUI for a user who has none: pinned versions, resumable downloads, sha256 before use.
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { ComfyError } from './comfy.js'
import downloads from './downloads.json' with { type: 'json' }

export const gb = bytes => Math.max(0.1, +(bytes / 1e9).toFixed(1))
const size = path => stat(path).then(s => s.size, () => 0)

/** ComfyUI publishes a package that needs nothing else for Windows; elsewhere the user installs ComfyUI and gives its address. */
export function supported({ platform, arch, env } = process) {
  if (platform !== 'win32' || arch !== 'x64' || !existsSync(join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvidia-smi.exe'))) {
    throw new ComfyError('This plugin can install ComfyUI only on Windows with an NVIDIA card. On this computer the user can install ComfyUI themselves from https://www.comfy.org/download and open it; then set its address in Plugins > ComfyUI by AutoLecture.', 'COMFYUI_UNSUPPORTED')
  }
}

export const engineFolder = (folder, list = downloads) => join(folder, `engine-${list.engine.version}`)
/** Models, custom nodes and results live beside the engine, so a newer engine finds them. */
export const dataFolder = folder => join(folder, 'ComfyUI')
export const installed = folder => existsSync(engineFolder(folder))

/** What is still to be downloaded. A finished file has its full size: it is renamed into place only after its sha256 was right. */
export async function missing(folder, starter, list = downloads) {
  const { version, ...engine } = list.engine
  const models = (starter ? list.starter : []).map(m => ({ ...m, to: join(dataFolder(folder), 'models', m.folder, m.file) }))
  const need = await Promise.all(models.map(async m => await size(m.to) !== m.bytes))
  return [...installed(folder) ? [] : [{ ...engine, name: `ComfyUI ${version}, with Python and PyTorch`, to: join(folder, 'downloads', engine.file) }], ...models.filter((_, i) => need[i])]
}

/** `part.backup` is the same file at another address, for the day the first one is gone. They take turns, and the second goes on where the first stopped. */
async function get(part, signal, got) {
  await mkdir(join(part.to, '..'), { recursive: true })
  if (await size(part.to) === part.bytes) return
  const tmp = `${part.to}.part`
  for (let failed = 0, have; (have = await size(tmp)) < part.bytes;) {
    got(have)
    let now = have
    const url = failed % 2 && part.backup ? part.backup : part.url
    try {
      const res = await fetch(url, { headers: have ? { range: `bytes=${have}-` } : {}, signal })
      if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`)
      if (res.status !== 206) now = 0 // it sends the whole file again
      await pipeline(Readable.fromWeb(res.body), new Transform({ transform(chunk, _e, done) { got(now += chunk.length); done(null, chunk) } }), createWriteStream(tmp, { flags: res.status === 206 ? 'a' : 'w' }), { signal })
    } catch (error) {
      signal.throwIfAborted()
      failed = now > have ? 1 : failed + 1 // a dropped line that got further is not a reason to give up
      if (failed > 5) throw new ComfyError(`Could not download ${part.file} from ${new URL(part.url).host}. What has arrived is kept. Tell the user to check that this site opens on their network, then run comfyui_setup again to continue.`, 'COMFYUI_DOWNLOAD_FAILED', { cause: error })
      await sleep(1000 * failed, undefined, { signal })
    }
  }
  const hash = createHash('sha256')
  await pipeline(createReadStream(tmp), hash, { signal })
  if (hash.digest('hex') !== part.sha256) {
    await rm(tmp)
    throw new ComfyError(`${part.file} arrived damaged or changed (its sha256 is wrong), so it was deleted. Run comfyui_setup again.`, 'COMFYUI_DOWNLOAD_FAILED')
  }
  await rename(tmp, part.to)
}

/** Download `parts` side by side and unpack the engine. @param unpack - (package, folder) => Promise */
export async function install({ folder, parts, signal, unpack, say, list = downloads }) {
  const total = parts.reduce((n, p) => n + p.bytes, 0), have = parts.map(() => 0), stop = new AbortController()
  await mkdir(folder, { recursive: true })
  const { bavail, bsize } = await statfs(folder), engine = parts.find(p => p.unpacked), space = engine?.unpacked ?? 0
  if (bavail * bsize < total + space) throw new ComfyError(`Not enough room in ${folder}: ${gb(total + space)} GB needed, ${gb(bavail * bsize)} GB free. Tell the user to free some, or to choose another folder in Plugins > ComfyUI by AutoLecture.`, 'COMFYUI_NO_SPACE')
  const all = AbortSignal.any([signal, stop.signal]), report = () => say(`${gb(have.reduce((a, b) => a + b, 0))} of ${gb(total)} GB`)
  const running = parts.map((p, i) => get(p, all, (n) => { have[i] = n; report() }))
  try { await Promise.all(running) } catch (error) { stop.abort(); await Promise.allSettled(running); throw error }
  if (engine) {
    say('unpacking')
    const to = engineFolder(folder, list), fresh = `${to}.new`
    await rm(fresh, { recursive: true, force: true }); await mkdir(fresh, { recursive: true })
    await unpack(engine.to, fresh)
    for (let n = 0; ; n++) { // Windows refuses for a moment while the virus scanner reads the new programs
      try { await rename(fresh, to); break } catch (error) { if (n === 20) throw error; await sleep(500, undefined, { signal }) }
    }
    await rm(engine.to)
  }
}
