<p align="center"><img src="icon.svg" width="96" alt="dsh-quota-panel"></p>

<h1 align="center">dsh-quota-panel</h1>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">中文</a></p>

<div align="center">

<a href="#compatibility"><img src="https://img.shields.io/badge/dsh-0.2.x-4b6bfb" alt="dsh"></a>
<a href="#compatibility"><img src="https://img.shields.io/badge/platform-web%20GUI-8b5cf6" alt="platform"></a>
<a href="https://github.com/topics/dsh-plugin"><img src="https://img.shields.io/badge/topic-dsh--plugin-orange" alt="topic"></a>
<img src="https://img.shields.io/badge/license-MIT-3da639" alt="license">

</div>

> A floating card in the bottom-right corner of the DSH Web GUI showing how much
> of the selected key's plan is used — or how much credit is left. OpenCode Go,
> MiniMax Token Plan, DeepSeek, Moonshot, SiliconFlow and OpenRouter ship built in;
> any `GET`-readable plan can be added by template.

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
| DeepSeek | account balance, CNY or USD |
| Moonshot / Kimi | account balance, CNY |
| SiliconFlow | account balance, CNY |
| OpenRouter | key credit remaining and its limit, USD |

The first two report allowance windows; the other four report a money
balance. The card renders whichever the plan actually returns, and a plan
with no reading is left out instead of showing a placeholder.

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

---

## More dsh plugins

Other plugins by the same author — install any of them the same way:

| Plugin | What it does |
|---|---|
| [dsh-inline-html](https://github.com/greatColin/dsh-inline-html) | Render html fences as sandboxed, interactive pages inline in the chat. |
| [dsh-prompt-manager](https://github.com/greatColin/dsh-prompt-manager) | Edit the instruction files and skills that reach the model context. |
| [dsh-screenshot-tool](https://github.com/greatColin/dsh-screenshot-tool) | Region screenshot with annotation, pin, copy, draft insert. |
| [dsh-token-usage](https://github.com/greatColin/dsh-token-usage) | Hourly token usage per session and workspace. |
