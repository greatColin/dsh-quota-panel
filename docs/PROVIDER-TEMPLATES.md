# Provider templates

A plan is data, not code. A template says where to ask for an allowance, which
values to read out of the answer, and what those values mean. The engine that
applies it is `lib/template.js`; the shipped templates are `providers/*.json`;
yours live in the profile and are written from the settings dialog.

## Why it is shaped this way

Each service answers differently, and the differences are not cosmetic:

| Plan | Reports | Windows |
|---|---|---|
| OpenCode Go | percent used per window | 5-hour, weekly, monthly |
| MiniMax Token Plan | percent *remaining*, or remaining/total counts | 5-hour, weekly |
| DeepSeek | a currency balance, no windows at all | — |
| Anthropic | percent used, plus model-scoped and credit-based extras | 5-hour, weekly, per-model |

"62% of a 5-hour window" and "¥112.30 left" are not comparable. Adding them, or
reducing a plan to one percentage, produces a number that is wrong for every
plan. What is unified is the *description*: every plan yields a list of
**meters**, and the page presents each meter according to its kind. A plan with
three windows yields three ratio meters; a plan with a balance yields one money
meter; a plan with both yields both.

## Meters

```js
Meter = {
  id: 'rolling',            // stable, from the template
  label: '5-hour',          // optional; else derived from `period`
  period: '5h',             // 5h | 1d | 7d | 30d | month | none
  kind: 'ratio',            // ratio | money | count
  used: 0.62,               // ratio only, 0..1
  amount: 112.3,            // money only
  currency: 'CNY',          // money only, ISO 4217
  limit: 500,               // money: optional total, enables a bar
  value: 1280,              // count only
  total: 5000,              // count: optional total, enables a bar
  unit: 'calls',            // count only, the unit text
  detail: { granted: '10.00' }, // money only, secondary text
  resetAt: 1730000000000,   // optional epoch ms
  limited: false,           // ratio only, the service reported a block
  level: 'ok',              // ok | warn | danger
}
```

Every consumer works from the meter list: the card, the handle's peak figure,
the dialog's allowance section. None of them knows a provider id except to name
it.

## Template

```jsonc
{
  "id": "minimax",
  "label": "MiniMax",
  "keyEnv": "MINIMAX_API_KEY",          // profile credential used until a key is saved
  "consoleUrl": "https://platform.minimax.cn/console/usage",

  "request": {
    "method": "GET",
    "url": "https://www.minimax.cn/v1/token_plan/remains",
    "headers": { "accept": "application/json" },
    "timeoutMs": 9000
  },
  "endpoints": [                         // tried after `request.url`; the first that
    "https://www.minimaxi.com/v1/api/openplatform/coding_plan/remains",  // answers is
    "https://www.minimax.io/v1/token_plan/remains"                       // remembered
  ],

  "errorPath": "$.base_resp.status_code",
  "errorMap": { "0": "ok", "1004": "invalid-key", "2062": "no-plan" },

  "select": {                            // optional: narrow an array first
    "array": "$.model_remains",
    "where": [{ "ne": ["$.current_interval_status", 3] }],
    "prefer": { "path": "$.model_name", "regex": "^minimax-m" }
  },

  "meters": []
}
```

`{{key}}` in `request.url` or a header is replaced with the entry's key when the
request is built; a template never contains a secret. When no `authorization`
header is declared, `Bearer <key>` is sent.

`errorPath` covers services that answer HTTP 200 and put the failure in the body:
the value found there is looked up in `errorMap`, an unmapped value becomes
`upstream`, and `ok` continues to the meters.

### Selecting an element

Some services answer with an array and expect the caller to pick the row that
matters. `select` does that once, before any meter is read:

- `array` is required. `where` keeps the elements that satisfy every condition.
- `prefer` picks the first remaining element whose `path` matches `regex`.
- Without a match, the first remaining element is used.
- An empty result fails the snapshot with `invalid-response`.

Paths inside `meters` — `value`, `resetAt`, `detail` — then resolve relative to
the chosen element, so none of them repeats it.

## Reading values

A meter names values with **paths**, not expressions. The whole path language is
three productions:

```
path      := "$" segment*
segment   := "." name | "[" index "]"
value     := path | [path, path, ...]        // candidates, first usable wins
```

`$.balance_infos[0].total_balance` is valid; there is no filter, function call,
or arithmetic in a path. A missing path, `null`, `""`, or a non-numeric string
makes that candidate unusable and the next one is tried; if every candidate
fails, the meter is omitted rather than rendered as `--`.

A meter is a small record; every field is optional except `id` and the value
fields its `kind` requires:

| Field | Kind | Meaning |
|---|---|---|
| `id` | all | stable name, also the render key |
| `kind` | all | `ratio` (default), `money`, or `count` |
| `period` | all | window length driving the label: `5h`, `1d`, `7d`, `30d`, `month`, `none` |
| `label` | all | overrides the translated period |
| `value` | ratio, count | a path, a candidate list, or `{ "num": …, "den": … }` for a fraction |
| `form` | ratio | `used` (default) or `remaining` — which side the value describes |
| `unit` | ratio | `percent` (0–100, default) or `ratio` (0–1); a fraction is always a ratio |
| `unit` | count | the unit text, for example `calls` |
| `resetAt` | all | epoch seconds or milliseconds; magnitude decides which |
| `amount` | money | the numeric value; a string such as `"110.00"` is parsed |
| `currency` | money | ISO 4217 code, from a path or a literal |
| `limit` | money | the total the amount is measured against; enables a bar |
| `lowAt` | money | amount at or below which the meter is `warn` |
| `detail` | money | named extra paths shown as secondary text |
| `total` | count | the total the value is measured against; enables a bar |
| `when` | all | condition; the meter is dropped when it fails |
| `blocked` | ratio | condition reporting the window as blocked, which makes it `danger` |
| `warnAt` / `dangerAt` | ratio | thresholds as ratios, default `0.8` / `1` |

`form` exists because providers disagree about the sign of the same number:
MiniMax reports what is left, and calls the field `current_interval_usage_count`
while meaning the remaining count. Declaring the side once keeps that knowledge
in the template instead of in code.

Normalization is fixed:

- `used = unit === 'percent' ? v / 100 : v`, then inverted to `1 - used` when
  `form` is `remaining`.
- A fraction (`{num, den}`) is already a ratio; `unit` is ignored.
- The result is clamped to `0..1`. Values outside it are a template bug, not a
  provider state.
- `level` is `danger` when `used` reaches `dangerAt` or `blocked` holds, `warn`
  when it reaches `warnAt`.

`when` and `blocked` avoid an expression parser and still cover the real cases:

```jsonc
{ "when": { "exists": "$.seven_day_opus.utilization" } }
{ "when": { "truthy": "$.extra_usage.is_enabled" } }
{ "blocked": { "eq": ["$.usage.rolling.status", "rate-limited"] } }
```

`exists`, `truthy`, `eq`, `ne`, `gt`, `gte`, `lt`, `lte` are the whole set. A
condition is evaluated against the same document as the paths, after `select`.

## Examples

**OpenCode Go** — already percent used:

```jsonc
"meters": [
  { "id": "rolling", "period": "5h",
    "value": "$.usage.rolling.percent", "resetAt": "$.usage.rolling.resetsAt",
    "blocked": { "eq": ["$.usage.rolling.status", "rate-limited"] } },
  { "id": "weekly",  "period": "7d",
    "value": "$.usage.weekly.percent",  "resetAt": "$.usage.weekly.resetsAt" },
  { "id": "monthly", "period": "30d",
    "value": "$.usage.monthly.percent", "resetAt": "$.usage.monthly.resetsAt" }
]
```

**MiniMax** — remaining counts, preferring the reported percentage:

```jsonc
"meters": [
  { "id": "rolling", "period": "5h", "form": "remaining",
    "value": ["$.current_interval_remaining_percent",
              { "num": "$.current_interval_usage_count",
                "den": "$.current_interval_total_count" }],
    "resetAt": "$.end_time" },
  { "id": "weekly", "period": "7d", "form": "remaining",
    "value": ["$.current_weekly_remaining_percent",
              { "num": "$.current_weekly_usage_count",
                "den": "$.current_weekly_total_count" }],
    "resetAt": "$.weekly_end_time" }
]
```

A candidate list may mix a path and a fraction, because "which field the service
filled in" is exactly the variability a candidate list is for.

**DeepSeek** — a balance, no windows:

```jsonc
"select": { "array": "$.balance_infos",
            "where": [{ "eq": ["$.currency", "CNY"] }] },
"meters": [
  { "id": "balance", "kind": "money", "period": "none",
    "amount": "$.total_balance", "currency": "$.currency", "lowAt": 10,
    "detail": { "granted": "$.granted_balance", "toppedUp": "$.topped_up_balance" } }
]
```

**Anthropic** — windows, model-scoped windows that may be absent, and a credit
meter in the same response:

```jsonc
"meters": [
  { "id": "five_hour", "period": "5h",
    "value": "$.five_hour.utilization", "resetAt": "$.five_hour.resets_at" },
  { "id": "seven_day", "period": "7d",
    "value": "$.seven_day.utilization", "resetAt": "$.seven_day.resets_at" },
  { "id": "seven_day_opus", "period": "7d", "label": "Opus, weekly",
    "when": { "exists": "$.seven_day_opus.utilization" },
    "value": "$.seven_day_opus.utilization",
    "resetAt": "$.seven_day_opus.resets_at" },
  { "id": "extra", "kind": "money", "period": "month",
    "when": { "truthy": "$.extra_usage.is_enabled" },
    "amount": "$.extra_usage.used_credits",
    "limit": "$.extra_usage.monthly_limit",
    "currency": "USD" }
]
```

**A count plan** — "1,280 calls left of 5,000":

```jsonc
"meters": [
  { "id": "calls", "kind": "count", "period": "month", "label": "Calls",
    "value": "$.data.remaining", "total": "$.data.total", "unit": "calls",
    "resetAt": "$.data.resets_at" }
]
```

## Display

| kind | Value | Bar | Level |
|---|---|---|---|
| `ratio` | rounded percentage of `used` | filled to `used` | `warnAt`, `dangerAt`, `blocked` |
| `money` | symbol plus amount, two decimals under 100 | only with `limit` | `lowAt`, and `danger` at zero |
| `count` | number and unit, with `/ total` | only with `total` | `danger` at the total |

- The label is translated from `period` (`5h` → 5-hour, `7d` → weekly,
  `month` → this month, `none` → no label) unless the meter sets `label`.
- A meter that fails extraction is absent and the rows below it move up; there
  is no reserved slot for a window a plan does not have.
- Nothing aggregates across providers or across kinds. The handle shows the
  highest ratio of the shown entry; a money-only entry shows no percentage.
- A failed read renders one line with the error code: `no-plan`, `invalid-key`,
  `forbidden`, `rate-limited`, `network`, `upstream`, `invalid-response`, or
  `no-template` for a plan with no template at all.

## Storage

- `providers/*.json` ships with the package and is validated once per process.
- `$DSH_HOME/storages/quota-panel/templates.json` holds
  `{ "providers": { "<id>": { … } } }`. A custom template with a built-in id
  replaces it; a new id adds a plan. The file keeps the author's text verbatim.
- A template that fails validation is reported by `GET /plugin-api/quota/providers`
  under `invalid`, with the field that is wrong; it does not break the others.
- Results stay on the existing 60-second poll, so a template cannot raise the
  request rate. The endpoint that answered is remembered per template.

## Editing from the dialog

The plan selector in **新增展示** ends with **自定义…**. Choosing it swaps the key
fields for the template editor:

- 保存模板 validates the JSON and stores it; the plan appears in the selector at
  once and the form switches to it.
- 测试 runs the template against the shown key (or a key pasted into the box) and
  reports the meters it read, without saving.
- The saved-template selector with 移除 deletes a custom template.
- 生成提示词 shows a prompt that describes this format and asks the assistant for
  the endpoint, the auth header, one real response, and the values to show. Its
  output is a single JSON block to paste back.

## Validation

`validateTemplate` rejects a template whose `id` is not lowercase, whose URL is
not `https` (plain `http` is allowed only for a loopback host), whose method is
not `GET`, whose `meters` are empty or over 12, whose endpoints exceed 5, whose
paths do not parse, or whose meter is missing the field its kind needs. The
error carries `code: "bad-template"` and a `detail` naming the field.

## Safety

- `https` only; `http` only for a loopback host, for a local proxy.
- `GET` only. No template can write, delete, or spend a balance.
- No JavaScript in a template. A response that cannot be described with paths and
  conditions does not get a template; there is no escape hatch that executes
  code.
- The existing limits stay: 64 KiB body cap on the routes, 1 MiB body cap on the
  upstream answer, a per-request timeout, one request per poll per entry.

## Adding a plan

1. Press 生成提示词 in the dialog and paste the prompt into an assistant, or read
   this file and write the template by hand.
2. Answer the questions: endpoint, auth header, one full response sample, and the
   values to show.
3. Paste the JSON into 自定义模板 and press 测试. A wrong path comes back as
   `bad-template` with the field name, or as an empty result.
4. Press 保存模板, then add a key for the new plan.
