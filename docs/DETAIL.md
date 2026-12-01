# Quota

A floating card in the bottom-right corner of the Web GUI shows how much of one
saved key's allowance is used. The shown key is chosen in the settings dialog;
the card renders that key's plan meters from top to bottom, in the order the
plan's template declares them:

| Plan | Meters | Template |
|---|---|---|
| OpenCode Go | 5-hour, weekly, monthly — percent used | `providers/opencode-go.json` |
| MiniMax Token Plan | 5-hour, weekly — percent remaining | `providers/minimax.json` |
| Any other plan | whatever its template declares | `storages/quota-panel/templates.json` |

A ratio meter shows its percentage and a progress bar, turning warning colored
from 80% and error colored at its limit. A money meter shows an amount and draws
a bar only when its limit is known. A count meter shows the number and its unit,
with the total when there is one. A meter the response cannot fill renders as
`--`; a plan that does not have that window does not render the row at all.

## Placement and reveal

The body of the card stays hidden past the right edge; a 28px vertical handle
remains visible with a status dot, the shown key's name (its custom name, else
its plan name), and the highest used percentage among that plan's ratio meters. The
name reads top to bottom; a name too long for the handle is shortened with an
ellipsis, while the card title always shows the full name. Hovering or focusing
the handle (or the card) slides the body out, and moving away collapses it again
after a short delay. Opening the settings dialog keeps it open.

Drag the handle up or down to move the whole card along the right edge. The
position is clamped to the viewport and remembered in the page's
`localStorage` under `dsh.quota-usage.top`. A drag does not open the settings
dialog; a click without movement does.

While collapsed, only the 28px handle is interactive: the shell that holds the
hidden card has `pointer-events: none` until the card is revealed, so the
invisible area the card occupies does not swallow clicks meant for the page
underneath.

## Settings dialog

The dialog has six parts:

1. **Allowance** — the shown key's meters, with reset times and a limit notice
   when a meter reports one.
2. **Saved keys** — every saved key, plus a read-only entry for a plan that only
   has the profile credential (`来自配置`). Each row shows the key's name (or its
   plan name), its masked key, and the plan it belongs to when a custom name is
   set.
   - 显示中 marks the key the card shows.
   - 子代理默认 marks a plan that currently holds the subagent default; the
     tooltip names the exact route.
   - 切换显示 switches the card to another saved key, even one of the same plan.
   - 子代理默认 opens the default-model section below, pre-selecting this plan.
   - 复制 asks the Host for the saved key and writes it to the clipboard. If the
     browser refuses clipboard access, the key is shown in a read-only field,
     selected, so it can be copied by hand.
   - 编辑 loads the key's plan, name, and current key marker into the form; the
     type and name can change, and a new key may replace the stored one.
   - 移除 deletes the entry after a second confirming click.
3. **Default model** — opened by a row's 子代理默认 button; see below.
4. **Add or edit a key** — a plan selector, a name field (empty means "show the
   plan name"), and a key field. Saving verifies the key by reading usage first;
   a key that cannot read usage is still stored but reported with the error.
   After a successful save the form resets for the next key.
5. **Custom templates** — the plan selector ends with 自定义…; choosing it swaps
   the key fields for a JSON box, 测试, and a saved-template selector with 移除.
   保存模板 validates and stores it, then switches the form to the new plan. A
   saved template is a plan in the selector for every key. 生成提示词 opens a
   read-only prompt describing the format, with a copy button, for handing the
   task to an assistant.
6. **Open console** — the selected plan's console page, when its template names
   one.

The card remembers the shown key under `dsh.quota-usage.entry`; without a
remembered key it shows the first saved key.

## Default models

A row's 子代理默认 button opens a section below the saved-key list with the
plan's models (grouped by adapter route) and one save. The section sets the
**subagent default** (子代理默认).

- The subagent default writes `agentOptions` on the `tool-subagent` row of the
  preset new sessions start on (the registry's saved selection, else its
  `default`). The callback changes only that child's `agentOptions` and writes
  the rest of the declaration back unchanged; because a preset override replaces
  the complete child list, the first write pins the shipped list into
  `cordis.patch.yml`, `!!js` expressions included. Later edits keep the rest of
  that pinned list.
- The write goes through the configuration editor, so other settings are not
  touched. A model outside the plan's routes is not offered.
- Defaults apply to agents created afterwards; an existing session keeps the
  model and preset revision it already resolved.
- The routes are resolved from the plan by prefix: `opencode-go` serves its own
  plan, and any `minimax*` route serves the MiniMax plan (`minimax-cn` here).

The main agent's default is not shown here either. It lives in the profile's
`agent-default-model` entry, and the chat model picker writes that same entry
whenever a model is picked by hand (`dsh-api-session-controller` calls
`agentDefaultModel.saveSelection`). A value this plugin wrote there would
therefore be replaced by the next manual pick, and the panel and the composer
would disagree about the current default. The subagent default has no such
writer, which is why it is the one the panel owns.

## Reading usage

The Host resolves the shown entry to its key and reads the plan through the
template registered under the entry's provider. A template names the endpoint,
the headers, and the meters to build from the answer; the engine that applies it
is `lib/template.js`, described in `PROVIDER-TEMPLATES.md`.

The shipped templates are `providers/opencode-go.json` and
`providers/minimax.json`. Custom ones live in the profile's
`storages/quota-panel/templates.json` and are written from the settings dialog.
An entry whose plan has no template reports `no-template`, not a network error.

Every meter is a ratio (percent used), a money amount, or a count; each carries
its own window label and reset time. OpenCode Go answers with the percent used
per window. MiniMax answers with the percent *remaining* and with remaining
counts, so its template declares `form: "remaining"` and takes the fraction when
the percent is absent. MiniMax also serves more than one host: its template
lists three endpoints, the first that answers is remembered for later polls, and
`base_resp.status_code` maps body-level failures (`no-plan`, an invalid key) to
error codes.

The widget polls every 60 seconds, when the page becomes visible again, and when
you press the refresh control or open the settings dialog.

## Saving keys

Every saved key is one entry with `id`, `provider`, `name`, and `key`. The list
lives in one `grant` credential record of this plugin (`quota-panel/keys`,
payload `{ entries }`), not in `cordis.patch.yml`; writes go through the
credential store's serialized read-modify-write, so two saves cannot lose one
another. The page only ever sees the last four characters of each key.

The plugin was called `opencode-go-usage` before it grew past OpenCode Go.
Records under that scope are read as they are, and retired after the next
successful write: the entry list `opencode-go-usage/keys` is adopted as-is, and
the per-plan records of the first version (`opencode-go-usage/opencode-go` and
`opencode-go-usage/minimax`) are folded into the entry list. A plan with no
saved entry and an available profile credential is shown as a read-only entry
whose usage still works; that entry cannot be edited, copied, or removed.

## Routes

The Host half serves seven loopback routes for the client half. `state`, `usage`,
and `models` answer GET; the other four answer POST only, require
`application/json`, and refuse a cross-origin preflight.

| Route | Purpose |
|---|---|
| `GET /plugin-api/quota/state` | every entry: id, plan, name, masked tail, and source (`stored` or `environment`) |
| `GET /plugin-api/quota/usage?entry=<id>` | the normalized meters for one entry, or an error code |
| `GET /plugin-api/quota/raw?entry=<id>` | the upstream body for one entry, for writing a template |
| `GET /plugin-api/quota/providers` | every plan the Host can read, its meters, and the custom templates that do not validate |
| `GET /plugin-api/quota/models` | each plan's adapter routes and models, plus the configured subagent default |
| `POST /plugin-api/quota/template` | validate and store a custom template (`{ json }`), then return the provider list |
| `POST /plugin-api/quota/template-clear` | remove a custom template (`{ id }`) |
| `POST /plugin-api/quota/template-test` | run a template without saving it (`{ json, entry }` or `{ json, apiKey }`), returning its meters and the raw body |
| `POST /plugin-api/quota/save` | create an entry (`{ provider, name, apiKey }`) or update one (`{ id, provider, name, apiKey }`; an empty key keeps the stored one) |
| `POST /plugin-api/quota/clear` | remove one stored entry (`{ id }`) |
| `POST /plugin-api/quota/reveal` | return one stored key so the page can copy it (`{ id }`) |
| `POST /plugin-api/quota/default-model` | set the subagent default (`{ target: 'sub', provider, model }`) and return the new defaults |

`reveal` is the only route that returns a key value. It answers only for a stored
entry (not the profile credential), and the JSON content type forces a preflight
that the route denies for any origin other than the Desktop page.

`default-model` answers `no-config-editor`, `no-llm`, `unknown-target`,
`missing-model`, `no-preset`, or `no-subagent-tool` when the profile cannot
accept that write; the page words each code. `unknown-target` also answers a
request that names the main agent: the panel no longer writes that value.

`models` answers `no-llm` or `catalog-failed` instead of failing the request:
a rejected route would reach the page as an empty 400, which reads as "this
plan has no models" and hides the real cause.

## Limitations

- Only plans with a template are read. OpenCode Console budgets, and services
  that do not expose an allowance over GET, need a template of their own.
- A template write is a plain file write under the profile; two DSH windows
  open at once can overwrite each other's last save.
- Default models apply only to agents created afterwards; a running session keeps
  the model and preset revision it already resolved.
- Setting the subagent default pins the shipped preset's complete child list in
  the profile patch, so a later DSH release that changes the built-in preset does
  not merge into that override.
- The percentages are reported by the upstream service; this plugin does not
  estimate usage from local token counts.
- MiniMax returns per-model buckets. The card shows the text-model bucket, so a
  plan drained only by image or video models can still read low.
- If a provider changes its allowance endpoint or its response, the widget shows
  "Usage unavailable" until the plugin is updated.
- The widget lives in the `shell.overlay` slot at the frame's z-index 20, so a
  fullscreen right sidebar or an open sidebar drawer covers it. It also floats
  over the bottom-right corner of the content area.
- The reveal zone follows the shell's full width, so moving the pointer near the
  right edge at the card's height can reveal it before touching the handle.
