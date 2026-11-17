# Quota

A floating card in the bottom-right corner of the DSH Web GUI shows how much of
the selected key's plan is used in each allowance window. Most of the card hides
past the right edge; its vertical handle carries the key's name and the highest
used percentage - hover or focus it to reveal the rest, and drag the handle up or
down to move it.

Plans it can read:

| Plan | Windows |
|---|---|
| OpenCode Go | 5-hour, weekly, monthly |
| MiniMax Token Plan (M Plan) | 5-hour, weekly |

Any number of keys can be saved at once, including several keys of the same
plan. Each key has an optional name (defaults to the plan name); the settings
dialog lists them, switches which one the card shows, and copies, renames, or
removes a saved key. The list scrolls after a few entries, so the dialog keeps
its shape however many keys are saved.

- OpenCode Go usage comes from `https://opencode.ai/zen/go/v1/usage`.
- MiniMax usage comes from the documented `remains` endpoints; the first one
  that answers for the key is remembered (see `docs/DETAIL.md`).
- Keys are kept in the profile's credential store as named entries under
  `quota-panel/keys`, never in `cordis.patch.yml`.
- Until a key is saved, the profile's `OPENCODE_GO_API_KEY` or `MINIMAX_API_KEY`
  credential is used as a read-only entry.
- The card refreshes every 60 seconds, when the page becomes visible, and on
  demand.

See `docs/DETAIL.md` for routes, behavior, and limitations.
