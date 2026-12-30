<div align="center">

<img src="docs/banner.webp" alt="Your ComfyUI, from a conversation" width="100%">

# ComfyUI for DSH

Say what you want; the DSH assistant fills in a ComfyUI workflow, runs it, tells you how far it is, and puts the result into your working folder and into the conversation.

**English** · [中文](README.zh.md) · [More plugins](https://github.com/autolecture/dsh-plugins)

</div>

| You have ComfyUI | You have none |
|---|---|
| The plugin **connects to yours**: your models, your nodes, your workflows. Nothing is installed or changed. | The assistant **installs one for you**. It runs in the background, without a window. No Python to set up. |
| [How to connect](#you-have-comfyui) | [How to install](#you-have-none) |

As long as your own ComfyUI answers, it is always the one that is used.

## Install the plugin

In DSH open **Plugins > Add plugin**, paste this address and press **Install**, then **Enable now**:

```
github:autolecture/dsh-comfyui#v0.2.0
```

<details>
<summary>On the command line (not for the desktop app)</summary>

Then restart DSH:

```sh
dsh plugin --profile web add "github:autolecture/dsh-comfyui#v0.2.0"
```

</details>

## You have ComfyUI

1. Open it.
2. If its address is not `http://127.0.0.1:8188`, set it in **Plugins > ComfyUI by AutoLecture** and press **Test connection**. ComfyUI shows the address when it starts. It can also be on another computer in your network.
3. In ComfyUI choose **Workflow > Export (API)** and put the file into your working folder. Then ask, for example: “Run portrait.json with the prompt ‘a red bicycle in the rain’, three different seeds.”

It needs no custom node, and it changes nothing in ComfyUI's settings.

## You have none

Say: “Install ComfyUI for me”. The assistant tells you the size, DSH asks you to allow it, and the download runs in the background. An interrupted download goes on where it stopped, and every file is checked against a fixed SHA-256. Then ask for a picture.

> **New in 0.2.0:** we have run ComfyUI without a window through this plugin and made pictures with it, but have not yet done the whole download and installation on a real computer. If it gets stuck, please [open an issue](https://github.com/autolecture/dsh-comfyui/issues/new) with the message you see and the name of your graphics card.

| It downloads | Size | Licence |
|---|---|---|
| ComfyUI v0.50.0, the official package for Windows, with its own Python | 2.0 GB, 4.5 GB unpacked | GPL-3.0; the parts inside keep their own |
| A model for pictures: FLUX.2 klein 4B with its text encoder and VAE. You can leave it out and bring your own | 8.3 GB | Apache-2.0 |

- It starts by itself when the assistant needs it, answers only to your own computer, and ends itself after 10 idle minutes.
- Everything is in one folder inside the DSH folder; you can choose another in **Plugins > ComfyUI by AutoLecture**. Your own model files go into `ComfyUI/models` there, custom nodes into `ComfyUI/custom_nodes`.
- This works on **Windows with an NVIDIA card**. On a Mac, on Linux or with another card, install [ComfyUI](https://www.comfy.org/download) yourself and connect to it.

If you only want pictures and short videos and no workflows, [Stable Diffusion for DSH](https://github.com/autolecture/dsh-stable-diffusion) is the lighter choice; it installs itself too.

## Tools

| Tool | |
|---|---|
| `comfyui_info` | version, graphics memory, queue, models, what a node needs |
| `comfyui_upload` | send a picture from the working folder |
| `comfyui_submit` | fill in values and run a workflow |
| `comfyui_result` | wait for it, or see how far it is |
| `comfyui_cancel` | stop it |
| `comfyui_setup` | install ComfyUI for someone who has none |

Files with the same name are never overwritten.

## Preset from outside

`$DSH_HOME/cordis.patch.yml` or the patch of another bundle can set the address, the folder and other download addresses. On the left of `mirrors` is the start of an address in [downloads.json](downloads.json), or a whole one; on the right what to use instead. The SHA-256 check stays.

```yaml
- id: autolecture-comfyui
  config:
    address: http://127.0.0.1:8000
    folder: D:/comfyui
    mirrors:
      https://huggingface.co/: https://hf-mirror.com/
```

## What it does not do

It has no panel, no workflow library and no node editor. If you want those, look at [dsh-comfyui](https://github.com/fandc520/dsh-comfyui). It only reads the API format, not the editor's own workflow format.

Tested on Windows with ComfyUI 0.13.0. Something wrong? [Open an issue](https://github.com/autolecture/dsh-comfyui/issues). Made by [AutoLecture](https://autolecture.ai), [MIT licence](LICENSE); what it uses is listed in [THIRD_PARTY.md](THIRD_PARTY.md). Not an official ComfyUI or DeepSeek product.

The characters, the logo and the banners are © 2026 AutoLecture, all rights reserved, and not under the MIT licence; [what you may do with them](https://github.com/autolecture/dsh-hand-drawn-theme/blob/main/art/LICENSE.md).
