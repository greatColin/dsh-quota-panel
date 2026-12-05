<p align="right"><img src="icon.svg" width="72" alt="Quota"></p>

# dsh-quota-panel

**English** · [中文](#中文说明)

[![dsh](https://img.shields.io/badge/dsh-0.2.x-4b6bfb)](#compatibility)
![license](https://img.shields.io/badge/license-MIT-3da639)
[![platform](https://img.shields.io/badge/platform-web%20GUI-8b5cf6)](#compatibility)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-orange)](https://github.com/topics/dsh-plugin)

> A floating card in the bottom-right corner of the DSH Web GUI showing how much
> of the selected key's plan is used in each allowance window — OpenCode Go and
> MiniMax Token Plan out of the box, any `GET`-readable plan by template.

<table>
<tr>
<td valign="top" width="50%"><img src="docs/demo-collapsed.png" alt="Collapsed card: only the handle showing the key name and the highest used percentage"></td>
<td valign="top" width="50%"><img src="docs/demo-expanded.png" alt="Expanded card: every allowance window with its percentage and reset time"></td>
</tr>
<tr>
<td align="center"><sub>Collapsed — just the handle, showing the key and its highest used percentage</sub></td>
<td align="center"><sub>Hover or focus — every window, with reset times</sub></td>
</tr>
</table>

![Adding a key: plan, name, API key](docs/demo-dialog.png)

## What it does

Most of the card hides past the right edge; its vertical handle carries the key's
name and the highest used percentage — hover or focus it to reveal the rest, and
drag the handle up or down to move it. The card refreshes every 60 seconds, when
the page becomes visible, and on demand.

Plans it can read:

| Plan | Meters |
|---|---|
| OpenCode Go | 5-hour, weekly, monthly — percent used |
| MiniMax Token Plan (M Plan) | 5-hour, weekly — percent remaining |

Any plan that reports its allowance over a `GET` can be added: open **Add a
display** in the dialog, choose **Custom…** as the plan, and paste the template
JSON — or press **Generate prompt** and let an assistant write it. A template
names the endpoint, the values to read with a dotted path, and which of them to
show — a percentage, a remaining count, or a money balance. The format is in
[`docs/PROVIDER-TEMPLATES.md`](docs/PROVIDER-TEMPLATES.md).

Any number of keys can be saved at once, including several keys of the same
plan. Each key has an optional name (defaults to the plan name); the settings
dialog lists them, switches which one the card shows, and copies, renames, or
removes a saved key. The dialog scrolls as a whole; its title and close button
stay put.

Each row also has a **Subagent default** button. It opens a section below the
list where one of that plan's models can be set as the subagent default; the row
whose plan holds it carries a badge. Only sessions created afterwards use a new
default, and the current session keeps the model it already selected.

## How the data is read

- OpenCode Go usage comes from `https://opencode.ai/zen/go/v1/usage`.
- MiniMax usage comes from the documented `remains` endpoints; the first one
  that answers for the key is remembered (see [`docs/DETAIL.md`](docs/DETAIL.md)).
- Custom templates are stored in
  `$DSH_HOME/storages/quota-panel/templates.json`; keys stay in the profile's
  credential store.
- Keys are kept in the profile's credential store as named entries under
  `quota-panel/keys`, never in `cordis.patch.yml`.
- The subagent default writes `agentOptions` on the default preset's
  `tool-subagent` row; only that value changes.
- Until a key is saved, the profile's `OPENCODE_GO_API_KEY` or `MINIMAX_API_KEY`
  credential is used as a read-only entry.

Requests go out from the Host process, never from the browser page, so a key
never travels to the client.

## Install

```sh
# from a clone
dsh plugin --profile web add /absolute/path/to/dsh-quota-panel

# or straight from GitHub
dsh plugin --profile web add github:greatColin/dsh-quota-panel
```

Or in the Web GUI: **Plugins → Add plugin** and pick the directory, then reload
the page. No configuration file edit is required; keys are entered in the
card's own dialog.

## Limitations

- A plan must answer over a plain `GET`; POST-based or browser-session-only
  consoles cannot be read.
- The card shows the plan's own numbers — if a provider stops reporting a meter,
  that meter disappears instead of being estimated.
- Percentages are shown as reported; the plugin does not recompute allowance
  from a reset time.
- One card shows one key at a time; other saved keys are one click away in the
  dialog.

## Compatibility

- DeepSeek Harness **0.2.x** web GUI. Unofficial plugin, not affiliated with
  DeepSeek.
- Registers against `@deepseek-ai/dsh-client-ui-layout`; a Harness upgrade that
  renames that slot needs a small adaptation.

## Files

| Path | Role |
|---|---|
| `index.js` | Host half: routes, key storage, plan probing. |
| `client.js` | Browser half: the floating card, settings dialog, locale dictionaries. |
| `lib/`, `providers/` | Plan adapters and shared helpers. |
| `cordis.patch.yml` | Loader patch that inserts the bundle row. |
| `locale/{en,zh}.json` | Plugin manager title and description. |
| `docs/PROVIDER-TEMPLATES.md` | Template format for custom plans. |
| `docs/DETAIL.md` | Routes, behavior, limitations. |
| `docs/demo-collapsed.png` | Collapsed card, as the README shows it. |
| `docs/demo-expanded.png` | Expanded card. |
| `docs/demo-dialog.png` | The dialog where a key is added. |

## License

MIT — see [LICENSE](LICENSE).

---

## 中文说明

> 在 DSH Web 界面右下角放一张浮窗，显示当前密钥所属套餐在每个额度窗口里用了多少：
> 内置 OpenCode Go 与 MiniMax Token Plan，也可用自定义模板接入任何以 `GET` 返回额度的服务。

### 它做什么

浮窗大部分收在右侧边缘之外，只露出一个竖向把手，把手上写着密钥名和最高的已用百分比 —— 悬停或聚焦展开其余部分，
拖动把手上移下移可以换位置。每 60 秒、页面重新可见时、以及手动触发时刷新。

内置套餐：

| 套餐 | 指标 |
|---|---|
| OpenCode Go | 5 小时 / 每周 / 每月 —— 已用百分比 |
| MiniMax Token Plan（M 套餐） | 5 小时 / 每周 —— 剩余百分比 |

任何通过 `GET` 返回额度的服务都能接入：在对话框点 **新增展示**，套餐选 **自定义…**，粘贴模板 JSON，
或点 **生成提示词** 让助手帮你写。模板说明去哪里查、用点号路径取哪些值、以及卡片上显示百分比、剩余次数还是余额金额。
格式见 [`docs/PROVIDER-TEMPLATES.md`](docs/PROVIDER-TEMPLATES.md)。

可以同时保存任意多个密钥，包括同一套餐的多个密钥。每个密钥有可选名称（默认用套餐名）；设置对话框列出它们，
可切换卡片显示哪个、复制、重命名或删除。对话框整体滚动，标题和关闭按钮固定。

每行还有一个 **子代理默认** 按钮：在列表下方展开一节，可把该套餐的某个模型设为子代理默认；持有该默认的那一行带徽标。
只有之后新建的会话使用新默认，当前会话保持已选的模型。

### 数据从哪来

- OpenCode Go 的用量取自 `https://opencode.ai/zen/go/v1/usage`。
- MiniMax 的用量取自文档里的 `remains` 接口；第一个能用当前密钥回答的接口会被记住（见 [`docs/DETAIL.md`](docs/DETAIL.md)）。
- 自定义模板存在 `$DSH_HOME/storages/quota-panel/templates.json`；密钥留在 profile 的凭据库里。
- 密钥以 `quota-panel/keys` 下的命名条目保存在 profile 凭据库，绝不写进 `cordis.patch.yml`。
- 子代理默认写的是默认预设 `tool-subagent` 行的 `agentOptions`，只改这一个值。
- 在保存密钥之前，profile 里的 `OPENCODE_GO_API_KEY` / `MINIMAX_API_KEY` 会被当作只读条目使用。

请求都在 Host 进程发出，不经过浏览器页面，所以密钥不会下发到客户端。

### 安装

```sh
# 从本地目录安装
dsh plugin --profile web add /绝对路径/dsh-quota-panel

# 或直接从 GitHub 安装
dsh plugin --profile web add github:greatColin/dsh-quota-panel
```

或在 Web GUI 里 **Plugins → Add plugin** 选择目录，然后刷新页面。不需要改配置文件，密钥在卡片自己的对话框里填。

### 已知限制

- 套餐必须能用普通 `GET` 回答；只支持 POST 或必须带浏览器会话的控制台读不到。
- 卡片显示的是套餐自己报的数字 —— 服务端停报某一项，这一项就消失，不做估算。
- 百分比按上报值显示；插件不会用重置时间自行推算额度。
- 一张卡同一时间显示一个密钥，其他已保存的密钥在对话框里一键切换。

### 兼容性

- 面向 DeepSeek Harness **0.2.x** Web GUI；非官方插件，与 DeepSeek 无隶属关系。
- 注册在 `@deepseek-ai/dsh-client-ui-layout` 上，Harness 若改名该插槽需要小改。

---

## More dsh plugins

Other plugins by the same author — install any of them the same way:

| Plugin | What it does |
|---|---|
| [dsh-inline-html](https://github.com/greatColin/dsh-inline-html) | Render html fences as sandboxed, interactive pages inline in the chat. |
| [dsh-prompt-manager](https://github.com/greatColin/dsh-prompt-manager) | Edit the instruction files and skills that reach the model context. |
| [dsh-screenshot-tool](https://github.com/greatColin/dsh-screenshot-tool) | Region screenshot with annotation, pin, copy, draft insert. |
| [dsh-token-usage](https://github.com/greatColin/dsh-token-usage) | Hourly token usage per session and workspace. |

同一作者的其他 dsh 插件，安装方式都相同。
