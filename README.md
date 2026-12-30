<div align="center">

<img src="docs/banner.webp" alt="Your ComfyUI, from a conversation" width="100%">

# ComfyUI for DSH

Lets the DSH assistant use your own ComfyUI: it looks up your models and nodes, fills in a workflow, runs it, tells you how far it is, and puts the result into your working folder and into the conversation.

**English** · [中文](README.zh.md) · [More plugins](https://github.com/autolecture/dsh-plugins)

</div>

## Install

In DSH open **Plugins > Add plugin**, paste this address and press **Install**, then **Enable now**:

```
github:autolecture/dsh-comfyui#v0.1.0
```

<details>
<summary>On the command line (not for the desktop app)</summary>

Then restart DSH:

```sh
dsh plugin --profile web add "github:autolecture/dsh-comfyui#v0.1.0"
```

</details>

Open ComfyUI. If its address is not `http://127.0.0.1:8188`, set it in **Plugins > ComfyUI by AutoLecture** and press **Test connection**.

## Use

In ComfyUI choose **Workflow > Export (API)** and put the file into your working folder. Then ask, for example: “Run portrait.json with the prompt ‘a red bicycle in the rain’, three different seeds.”

| Tool | |
|---|---|
| `comfyui_info` | version, graphics memory, queue, models, what a node needs |
| `comfyui_upload` | send a picture from the working folder |
| `comfyui_submit` | fill in values and run a workflow |
| `comfyui_result` | wait for it, or see how far it is |
| `comfyui_cancel` | stop it |

It needs no Python and no custom node, and it changes nothing in ComfyUI's settings. Files with the same name are never overwritten.

## Preset from outside

`$DSH_HOME/cordis.patch.yml` or the patch of another bundle can set the address:

```yaml
- id: autolecture-comfyui
  config:
    address: http://127.0.0.1:8000
```

## What it does not do

It has no panel, no workflow library and no node editor. If you want those, look at [dsh-comfyui](https://github.com/fandc520/dsh-comfyui). It only reads the API format, not the editor's own workflow format.

Tested on Windows with ComfyUI 0.13.0. Made by [AutoLecture](https://autolecture.ai), [MIT licence](LICENSE); what it uses is listed in [THIRD_PARTY.md](THIRD_PARTY.md). Not an official ComfyUI or DeepSeek product.

The characters, the logo and the banners are © 2026 AutoLecture, all rights reserved, and not under the MIT licence; [what you may do with them](https://github.com/autolecture/dsh-hand-drawn-theme/blob/main/art/LICENSE.md).
