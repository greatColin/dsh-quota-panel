# Quota

A floating card in the bottom-right corner of the Web GUI shows how much of one
saved key's allowance is used. The shown key is chosen in the settings dialog;
the card renders that key's plan windows from top to bottom:

| Plan | Windows | Source |
|---|---|---|
| OpenCode Go | 5-hour (`rolling`), weekly, monthly | `https://opencode.ai/zen/go/v1/usage` |
| MiniMax Token Plan | 5-hour (`rolling`), weekly | MiniMax `remains` endpoints |

Each row shows the used percentage and a progress bar. The card turns warning
colored from 80% and error colored when a window reports its limit reached or
100% used. A window the response omits renders as `--`; a plan that does not
have a window (MiniMax has no monthly allowance) does not render that row at
all.

## Placement and reveal

The body of the card stays hidden past the right edge; a 28px vertical handle
remains visible with a status dot, the shown key's name (its custom name, else
its plan name), and the highest used percentage among that plan's windows. The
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

The dialog has four parts:

1. **Allowance** — the shown key's windows, with reset times and a limit notice
   when a window reports one.
2. **Saved keys** — every saved key, plus a read-only entry for a plan that only
   has the profile credential (`来自配置`). Each row shows the key's name (or its
   plan name), its masked key, and the plan it belongs to when a custom name is
   set.
   - 显示中 marks the key the card shows.
   - 切换显示 switches the card to another saved key, even one of the same plan.
   - 复制 asks the Host for the saved key and writes it to the clipboard. If the
     browser refuses clipboard access, the key is shown in a read-only field,
     selected, so it can be copied by hand.
   - 编辑 loads the key's plan, name, and current key marker into the form; the
     type and name can change, and a new key may replace the stored one.
   - 移除 deletes the entry after a second confirming click.

   The list is capped at 168px and scrolls internally (with a visible
   scrollbar), so the form below stays reachable however many keys exist.
3. **Add or edit a key** — a plan selector, a name field (empty means "show the
   plan name"), and a key field. Saving verifies the key by reading usage first;
   a key that cannot read usage is still stored but reported with the error.
   After a successful save the form resets for the next key.
4. **Open console** — the selected plan's console page.

The card remembers the shown key under `dsh.quota-usage.entry`; without a
remembered key it shows the first saved key.

## Reading usage

The Host resolves the shown entry to its key and calls the upstream endpoint
with `Authorization: Bearer <api key>`, normalizing every window to the percent
**used**. The widget polls every 60 seconds, when the page becomes visible
again, and when you press the refresh control or open the settings dialog.

MiniMax reports the percent *remaining*, and the two generations of the service
expose different paths, so the Host tries, in order:

1. `https://www.minimax.cn/v1/token_plan/remains` (current M Plan docs)
2. `https://www.minimaxi.com/v1/api/openplatform/coding_plan/remains` (older
   Token Plan keys)
3. `https://www.minimax.io/v1/token_plan/remains` (international)

The endpoint that answers is cached for later polls. A 200 response can still be
a failure: MiniMax reports authentication and "no active plan" in
`base_resp.status_code`, which the Host maps to an error code. The 5-hour window
is `current_interval_*`; the weekly window is `current_weekly_*`. The text-model
bucket (`MiniMax-M*`) is preferred, and buckets whose
`current_interval_status` is `3` are skipped because that model is not in the
plan for the current window.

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

The Host half serves five loopback routes for the client half. `state` and
`usage` answer GET; the other three answer POST only, require
`application/json`, and refuse a cross-origin preflight.

| Route | Purpose |
|---|---|
| `GET /plugin-api/quota/state` | every entry: id, plan, name, masked tail, and source (`stored` or `environment`) |
| `GET /plugin-api/quota/usage?entry=<id>` | the normalized meters for one entry, or an error code |
| `POST /plugin-api/quota/save` | create an entry (`{ provider, name, apiKey }`) or update one (`{ id, provider, name, apiKey }`; an empty key keeps the stored one) |
| `POST /plugin-api/quota/clear` | remove one stored entry (`{ id }`) |
| `POST /plugin-api/quota/reveal` | return one stored key so the page can copy it (`{ id }`) |

`reveal` is the only route that returns a key value. It answers only for a stored
entry (not the profile credential), and the JSON content type forces a preflight
that the route denies for any origin other than the Desktop page.

## Limitations

- Only OpenCode Go and MiniMax Token Plan are supported. Other providers, and
  OpenCode Console budgets, are not read.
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
