# Quota

A floating card in the bottom-right corner of the DSH Web GUI shows how much of
the selected key's plan is used in each allowance window. Most of the card hides
past the right edge; its vertical handle carries the key's name and the highest
used percentage - hover or focus it to reveal the rest, and drag the handle up or
down to move it.

Plans it can read:

| Plan | Meters |
|---|---|
| OpenCode Go | 5-hour, weekly, monthly — percent used |
| MiniMax Token Plan (M Plan) | 5-hour, weekly — percent remaining |

Any plan that reports its allowance over a `GET` can be added: open **新增展示**
in the dialog, choose **自定义…** as the plan, and paste the template JSON — or
press **生成提示词** and let an assistant write it. A template names the endpoint,
the values to read with a dotted path, and which of them to show — a percentage,
a remaining count, or a money balance. The format is in
`docs/PROVIDER-TEMPLATES.md`.

Any number of keys can be saved at once, including several keys of the same
plan. Each key has an optional name (defaults to the plan name); the settings
dialog lists them, switches which one the card shows, and copies, renames, or
removes a saved key. The dialog scrolls as a whole; its title and close button
stay put.

Each row also has a **默认模型** button. It opens a section below the list where
one of that plan's models can be set as the main agent default or the subagent
default; rows whose plan currently holds either default carry a badge. Only
sessions created afterwards use a new default, and the current session keeps the
model it already selected.

- OpenCode Go usage comes from `https://opencode.ai/zen/go/v1/usage`.
- MiniMax usage comes from the documented `remains` endpoints; the first one
  that answers for the key is remembered (see `docs/DETAIL.md`).
- Custom templates are stored in
  `$DSH_HOME/storages/quota-panel/templates.json`; keys stay in the profile's
  credential store.
- Keys are kept in the profile's credential store as named entries under
  `quota-panel/keys`, never in `cordis.patch.yml`.
- The main agent default writes the profile's `agent-default-model` entry; the
  subagent default writes `agentOptions` on the default preset's
  `tool-subagent` row. Both writes change only those values.
- Until a key is saved, the profile's `OPENCODE_GO_API_KEY` or `MINIMAX_API_KEY`
  credential is used as a read-only entry.
- The card refreshes every 60 seconds, when the page becomes visible, and on
  demand.

See `docs/DETAIL.md` for routes, behavior, and limitations.
