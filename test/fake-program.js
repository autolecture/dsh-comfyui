// Stands in for the installed ComfyUI: takes its port from the real command line and answers like test/fake.js.
import { fakeComfy } from './fake.js'

const port = Number(process.argv[process.argv.indexOf('--port') + 1])
if (process.env.FAKE_COMFY === 'broken') { console.error('CUDA driver is too old'); process.exit(1) }
await fakeComfy({ auto: process.env.FAKE_COMFY !== 'slow', port })
