// The ComfyUI this plugin installed. It has no window: it is started when a tool needs it, answers only to this
// computer, and is ended when idle, because it holds several gigabytes of memory.
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { ComfyError } from './comfy.js'

const freePort = () => new Promise((ok, no) => {
  const s = createServer().on('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) })
})

export class Own {
  #start; #busy; #idleMs; #me; #starting; #timer

  /**
   * @param start - port => a DSH subprocess handle of a ComfyUI that is starting up
   * @param busy - whether a job is still waited for; it would be lost with the process
   */
  constructor(start, busy, { idleMs = 10 * 60_000 } = {}) { this.#start = start; this.#busy = busy; this.#idleMs = idleMs }

  /** Its address while it runs. */
  get base() { return this.#me?.ready && !this.#me.ended ? this.#me.base : undefined }

  /** Start it, or keep it going for another while. The start goes on when the call that asked for it is stopped. */
  async up(signal) {
    signal.throwIfAborted()
    this.#later()
    if (this.base) return
    this.#starting ??= this.#launch().finally(() => { this.#starting = undefined })
    await new Promise((ok, no) => { signal.addEventListener('abort', () => no(signal.reason), { once: true }); this.#starting.then(ok, no) })
  }

  async stop() {
    clearTimeout(this.#timer)
    const { child } = this.#me ?? {}
    this.#me = undefined
    child?.terminate()
    await child?.done.catch(() => {}) // it was told to end; how it ended says nothing
  }

  // shortcut: a job nobody asks about again keeps ComfyUI running until DSH ends, save its files at once when that is reported
  #later() {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => { if (this.#busy()) this.#later(); else void this.stop() }, this.#idleMs)
    this.#timer.unref()
  }

  async #launch() {
    await this.stop()
    this.#later()
    const port = await freePort(), child = this.#start(port), me = this.#me = { child, base: `http://127.0.0.1:${port}`, ready: false, ended: false }
    const over = () => { me.ended = true }
    child.done.then(over, over)
    // The first start prepares its files and takes minutes on a slow disk.
    for (const end = Date.now() + 10 * 60_000; !me.ended && Date.now() < end; await sleep(500)) {
      if (await fetch(`${me.base}/system_stats`).then(r => r.ok, () => false)) { me.ready = true; return }
    }
    const log = ['stdout', 'stderr'].map(s => child.collected?.[s]?.readFrom(0).text ?? '').join('\n').trim().slice(-1500)
    if (this.#me === me) void this.stop()
    throw new ComfyError(`The ComfyUI this plugin installed did not start. An old NVIDIA driver is the usual reason: tell the user to update it. Its last words:\n${log || '(none)'}`, 'COMFYUI_START_FAILED')
  }
}
