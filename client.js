// The page half: a card that shows the finished pictures and videos, and the settings button.
// Written by hand in the form DSH loads (window.__ModuleLoader__), so installing needs no build.
window.__ModuleLoader__.load({ id: '@autolecture/dsh-comfyui', factory(require) {
  const { createElement: h, useEffect, useState, useCallback } = require('react')
  const { Button, DisclosureRow, IconCubeOutlineRegular, SettingsForm, SettingsFormModel, SettingsValueField, settingsTextField } = require('@deepseek-ai/dsh-client-ui-primitives/client')
  const PKG = '@autolecture/dsh-comfyui', NS = 'autolecture-comfyui'
  const words = {
    en: { submit: 'ComfyUI', result: 'ComfyUI result', running: 'Working', ok: 'Finished', waiting: 'Still running', error: 'Did not work', stopped: 'Stopped', open: 'Open', noPreview: 'No preview; open the file to see it',
      unavailable: 'The plugin is off, so it cannot be set up now.', readOnly: 'Settings are read-only here.', saveFailed: 'DSH did not accept this value.', save: 'Save', saving: 'Saving…', overridden: 'Changed', reset: 'Back to default',
      address: 'You have ComfyUI: its address', addressHint: 'The address ComfyUI shows when it starts. While yours answers here, it is the one that is used.', folder: 'You have none: folder for the one the assistant installs', folderHint: 'Say in a conversation: “Install ComfyUI for me”. Up to 15 GB. Empty: inside the DSH folder. Files already downloaded are not moved.', installed: 'Yours does not answer. The one installed by this plugin starts by itself when it is needed.', test: 'Test connection', testing: 'Testing…', saveFirst: 'Save the new address first.', connected: 'Connected to ComfyUI', unreachable: 'ComfyUI does not answer. Open ComfyUI, wait until its canvas shows, then compare the address above with the one ComfyUI shows when it starts. If you have none, say in a conversation: “Install ComfyUI for me”.' },
    zh: { submit: 'ComfyUI', result: 'ComfyUI 结果', running: '正在做', ok: '做好了', waiting: '还在跑', error: '没做成', stopped: '已停止', open: '打开', noPreview: '这里放不了，请打开文件看',
      unavailable: '插件没有打开，现在不能设置。', readOnly: '这里的设置只能看，不能改。', saveFailed: 'DSH 没有接受这个值。', save: '保存', saving: '正在保存…', overridden: '已改过', reset: '恢复默认',
      address: '你有 ComfyUI：填它的地址', addressHint: 'ComfyUI 启动时显示的那个地址。只要这里连得上，用的就是你自己的。', folder: '你没有 ComfyUI：让助手装一个，放在哪', folderHint: '在对话里说「帮我装 ComfyUI」就行。最多约 15 GB。不填就放在 DSH 自己的文件夹里。已经下载的文件不会跟着搬。', installed: '你自己的没有开。插件装的那个，用到时会自己启动。', test: '测试连接', testing: '正在测试…', saveFirst: '请先保存新地址。', connected: '已连上 ComfyUI', unreachable: '连不上 ComfyUI。请先打开 ComfyUI，等画布出来，再核对上面的地址和 ComfyUI 启动时显示的是不是同一个。还没有 ComfyUI 的话，在对话里说「帮我装 ComfyUI」。' },
  }

  // ↓ the same in autolecture/dsh-stable-diffusion: change both
  /** One saved file. DSH hands over the bytes, so this also works on a page opened from another computer. */
  function Made({ file, sessionId, readBytes, openFile, t }) {
    const [url, setUrl] = useState('')
    const [failed, setFailed] = useState(file.kind === 'other')
    useEffect(() => {
      if (file.kind === 'other') return
      const stop = new AbortController()
      let made
      readBytes(sessionId, { path: file.path }, {}, stop.signal).then((read) => {
        if (stop.signal.aborted) return
        if (!read.ok) return setFailed(true)
        const type = { webm: 'video/webm', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime' }[file.path.split('.').pop().toLowerCase()]
        setUrl(made = URL.createObjectURL(new Blob([read.value.data], type ? { type } : {})))
      }, () => { if (!stop.signal.aborted) setFailed(true) })
      return () => { stop.abort(); if (made) URL.revokeObjectURL(made) }
    }, [file.path, sessionId])
    const name = file.path.split(/[\\/]/).pop(), box = { display: 'block', maxWidth: '100%', maxHeight: 420, borderRadius: 8 }, broken = () => setFailed(true)
    return h('figure', { style: { margin: '8px 0' } },
      failed ? h('div', null, t('noPreview'))
        : !url ? h('div', { style: { height: 120 } })
          : file.kind === 'image' ? h('img', { src: url, alt: name, style: box, onError: broken })
            : h(file.kind, { src: url, controls: true, preload: 'metadata', 'aria-label': name, style: box, onError: broken }),
      h('figcaption', { style: { display: 'flex', gap: 8, alignItems: 'center', opacity: 0.8, fontSize: 12, marginTop: 4 } }, name,
        openFile && h(Button, { size: 'sm', onClick: () => openFile(file.path) }, t('open'))))
  }

  const card = title => function Card({ phase, block, openFile, sessionId, readBytes, t }) {
    const [open, setOpen] = useState(false)
    const toggle = useCallback(() => setOpen(v => !v), [])
    const settled = phase !== 'preparing' && 'kind' in block, files = settled ? block.meta?.files ?? [] : []
    const said = settled ? block.content.filter(c => c.type === 'text').map(c => c.text).join('\n') : ''
    const state = !settled ? 'running' : block.error?.code === 'interrupted' ? 'stopped' : block.isError ? 'error' : files.length ? 'ok' : 'waiting'
    return h('div', { 'data-tool': title, 'data-state': state },
      h(DisclosureRow, { title: t(title), icon: h(IconCubeOutlineRegular, { size: 14 }), running: !settled, open: open && !!said, expandable: !!said, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: toggle, collapsedContent: h('span', null, t(state)) },
        h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12 } }, said)),
      files.map(file => h(Made, { key: file.path, file, sessionId, readBytes, openFile, t })))
  }

  /** DSH folds the tool cards of a finished turn away, so its files are shown once more under the answer. */
  function results(ctx, readBytes) {
    ctx.uiConversation.events.register({
      kind: NS,
      match: event => event.type === 'turn/start' ? { id: String(event.data.turn), role: 'start' }
        : event.type === 'tool/result' && event.data.meta?.from === NS ? { id: String(event.data.turn), role: 'update' } : null,
      start: (_context, { event }) => ({ turn: event.data.turn, files: [] }),
      update: ({ state }, { event }) => ({ ...state, files: [...state.files, ...event.data.meta.files] }),
      buildLocationData: ({ state }, scope, previous) => scope !== 'turn' || !state ? null
        : previous?.value === state.files ? previous : { kind: 'turn', turn: state.turn, key: NS, value: state.files },
    })
    const Tail = ({ turn, ...rest }) => [...new Map((turn.data.get(NS) ?? []).map(file => [file.path, file])).values()].map(file => h(Made, { key: file.path, file, ...rest }))
    ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({ name: 'conversation.chat.turnTail', id: NS, locale: NS, inject: () => ({ readBytes }) }, Tail))
  }

  /** The settings on the plugin's page: text fields, made of DSH's own form parts. `Below` gets the form's state. */
  function settings(ctx, names, Below = () => null) {
    const form = new SettingsFormModel(ctx.configForms.get(NS), names.map(name => settingsTextField(name))), act = form.actions()
    const state = form.bind(() => ({ ...form.shell(), fields: names.map(name => form.field(name)) }))
    ctx.effect(() => () => form.dispose(), `${NS}: settings form`)
    function Page({ t, useForm }) {
      const now = useForm(s => s)
      const labels = Object.fromEntries(['unavailable', 'readOnly', 'saveFailed', 'save', 'saving'].map(k => [k, t(k)]))
      return h('div', null,
        h(SettingsForm, { flushStart: true, labels, state: now, onSave: act.save, onDiscard: act.discard },
          names.map((name, i) => h(SettingsValueField, { key: name, id: `${NS}-${name}`, label: t(name), hint: t(`${name}Hint`), overriddenLabel: t('overridden'), resetLabel: t('reset'), invalidLabel: '', disabled: !now.writable, ...now.fields[i], onEdit: v => act.edit(name, v), onReset: () => act.resetField(name) }))),
        h(Below, { t, state: now }))
    }
    ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({ name: 'plugins.bundle.config', key: PKG, locale: NS, inject: () => ({ hooks: { form: state } }) }, Page))
  }
  // ↑

  function Test({ t, state }) {
    const [said, setSaid] = useState('')
    const [busy, setBusy] = useState(false)
    const test = async () => {
      setBusy(true); setSaid('')
      try {
        const r = await (await fetch(new URL('api/autolecture-comfyui/test', document.baseURI), { method: 'POST', credentials: 'same-origin' })).json()
        setSaid(r.ok ? `${t('connected')} ${r.version} · ${r.device}` : t(r.installed ? 'installed' : 'unreachable'))
      } catch { setSaid(t('unreachable')) } // DSH itself went away; the page says so too
      setBusy(false)
    }
    return h('div', { style: { display: 'flex', gap: 12, alignItems: 'center', margin: '12px 0' } },
      h(Button, { variant: 'outline', size: 'sm', disabled: busy || state.dirty, onClick: test, style: { flex: 'none' } }, t(busy ? 'testing' : 'test')),
      h('span', { role: 'status', style: { fontSize: 13 } }, state.dirty ? t('saveFirst') : said))
  }

  return {
    inject: ['slots', 'locale', 'configForms', 'uiConversation', 'remote', 'remote:workspaceFiles'],
    apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, words), 'autolecture-comfyui: words')
      const readBytes = (...args) => ctx.remote.workspaceFiles.readBytes(...args)
      for (const [key, title] of [['comfyui_submit', 'submit'], ['comfyui_result', 'result']]) {
        ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({ name: 'tool.call.toolview', key, locale: NS, inject: () => ({ readBytes }) }, card(title)))
      }
      results(ctx, readBytes)
      settings(ctx, ['address', 'folder'], Test)
    },
  }
} })
