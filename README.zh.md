<div align="center">

<img src="docs/banner.zh.webp" alt="说一句话，用你的 ComfyUI" width="100%">

# DSH 的 ComfyUI 插件

你说要什么，DSH 助手替你填好 ComfyUI 工作流、跑起来、告诉你做到哪了，再把结果存进工作文件夹、显示在对话里。

[English](README.md) · **中文** · [更多插件](https://github.com/autolecture/dsh-plugins/blob/main/README.zh.md)

</div>

| 你有 ComfyUI | 你没有 ComfyUI |
|---|---|
| 插件**接上你自己的**：用你的模型、你的节点、你的工作流。什么都不装，也不改你的设置。 | 助手**帮你装一个**。它在后台跑，没有界面，也不用你装 Python。 |
| [怎么接](#你有-comfyui) | [怎么装](#你没有-comfyui) |

只要你自己的 ComfyUI 连得上，用的永远是你自己的。

## 装插件

在 DSH 里打开「插件 > 添加插件」，粘贴这个地址，点「安装」，再点「立即启用」：

```
github:autolecture/dsh-comfyui#v0.2.0
```

<details>
<summary>用命令行装（桌面版只能用上面的办法）</summary>

装完重启 DSH：

```sh
dsh plugin --profile web add "github:autolecture/dsh-comfyui#v0.2.0"
```

</details>

## 你有 ComfyUI

1. 打开它。
2. 如果它的地址不是 `http://127.0.0.1:8188`，在「插件 > ComfyUI（AutoLecture）」里改，再点「测试连接」。ComfyUI 启动时会显示自己的地址。它在局域网里的另一台电脑上也行。
3. 在 ComfyUI 里选「工作流 > 导出 (API)」，把文件放进工作文件夹。然后说，比如：「用 portrait.json 画『雨里的一辆红色自行车』，换三个种子各来一张。」

不用装自定义节点，也不改 ComfyUI 的设置。

## 你没有 ComfyUI

说一句「帮我装 ComfyUI」。助手先告诉你要下载多大，DSH 弹卡片请你点允许，然后在后台下载。下载断了会接着下，每个文件都核对固定的 SHA-256。装好以后，直接说要画什么。

> **0.2.0 新加的：** 用这个插件在后台启动 ComfyUI、出图，我们真跑通过；从下载到装好的整个过程，还没有在真的电脑上走完一遍。卡住了请[提一个 Issue](https://github.com/autolecture/dsh-comfyui/issues/new)，写上看到的提示和显卡型号。

| 会下载 | 大小 | 许可 |
|---|---|---|
| ComfyUI v0.50.0，官方的 Windows 包，自带 Python | 2.0 GB，解开 4.5 GB | GPL-3.0；里面的各部分按自己的许可 |
| 一个出图模型：FLUX.2 klein 4B，连同它的文字编码器和 VAE。也可以不要它，用你自己的 | 8.3 GB | Apache-2.0 |

- 助手要用时它自己启动，只有你这台电脑连得上，闲 10 分钟自己关掉。
- 东西都放在 DSH 文件夹里的一个文件夹，可以在「插件 > ComfyUI（AutoLecture）」里换地方。你自己的模型放进那里的 `ComfyUI/models`，自定义节点放进 `ComfyUI/custom_nodes`。
- 帮你装只支持 **Windows 加英伟达显卡**。Mac、Linux 或者别的显卡，请自己装 [ComfyUI](https://www.comfy.org/download)，再接上。

只想出图和短视频、用不着工作流的话，[Stable Diffusion 插件](https://github.com/autolecture/dsh-stable-diffusion/blob/main/README.zh.md)更轻，它也会自己装好。

## 工具

| 工具 | |
|---|---|
| `comfyui_info` | 版本、显存、队列、模型，某个节点要填什么 |
| `comfyui_upload` | 把工作文件夹里的图片传过去 |
| `comfyui_submit` | 填好数值，跑一个工作流 |
| `comfyui_result` | 等结果，或者看做到哪了 |
| `comfyui_cancel` | 停掉 |
| `comfyui_setup` | 给没有 ComfyUI 的人装一个 |

遇到同名文件不会覆盖。

## 从外面预设

`$DSH_HOME/cordis.patch.yml`，或者别的组合包的 patch，都可以设地址、文件夹和别的下载地址。`mirrors` 左边是 [downloads.json](downloads.json) 里地址的开头，或者整个地址，右边是换成什么；SHA-256 照样核对。

```yaml
- id: autolecture-comfyui
  config:
    address: http://127.0.0.1:8000
    folder: D:/comfyui
    mirrors:
      https://huggingface.co/: https://hf-mirror.com/
```

## 它不做什么

没有面板、工作流库和节点编辑器。想要这些，可以看 [dsh-comfyui](https://github.com/fandc520/dsh-comfyui)。它只认 API 格式，不认编辑器自己保存的工作流格式。

在 Windows、ComfyUI 0.13.0 上测过。有问题请[提 Issue](https://github.com/autolecture/dsh-comfyui/issues)。[AutoLecture](https://autolecture.ai) 出品，[MIT 许可](LICENSE)；用到的东西列在 [THIRD_PARTY.md](THIRD_PARTY.md)。不是 ComfyUI 或 DeepSeek 的官方产品。

形象、标志和横幅 © 2026 AutoLecture，保留所有权利，不在 MIT 许可之内，[可以怎么用看这里](https://github.com/autolecture/dsh-hand-drawn-theme/blob/main/art/LICENSE.md)。
