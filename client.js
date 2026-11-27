/**
 * Client half of dsh-quota-panel.
 *
 * A floating quota card shows how much of the selected saved key's plan is used
 * in each window. Most of it stays hidden past the right edge behind a vertical
 * handle; hovering or focusing the handle reveals it, and dragging the handle
 * moves it vertically. Clicking the card opens the settings dialog, which lists
 * every saved key, switches the key shown by the card, adds a key with an
 * optional name, and copies, renames, or removes saved keys.
 */
window.__ModuleLoader__.load({
  id: 'dsh-quota-panel',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'quota-panel';
    const API_PATH = '/plugin-api/quota';
    const POLL_INTERVAL_MS = 60000;
    const REQUEST_TIMEOUT_MS = 30000;
    const TOP_STORAGE_KEY = 'dsh.quota-usage.top';
    const ENTRY_STORAGE_KEY = 'dsh.quota-usage.entry';
    const DRAG_THRESHOLD = 4;
    const COLLAPSE_DELAY_MS = 320;

    /** Built-in plans have translated names and key hints; custom ones bring their own. */
    const PROVIDER_NAME_KEY = {
      'opencode-go': 'providerOpencodeGo',
      minimax: 'providerMinimax',
    };

    const PROVIDER_PLACEHOLDER_KEY = {
      'opencode-go': 'placeholderOpencodeGo',
      minimax: 'placeholderMinimax',
    };

    const PROVIDER_HINT_KEY = {
      'opencode-go': 'hintOpencodeGo',
      minimax: 'hintMinimax',
    };

    /** A window length the page can name; a template may also carry its own label. */
    const PERIOD_LABEL_KEY = {
      '1d': 'day',
      '5h': 'fiveHour',
      '7d': 'week',
      '30d': 'month',
      month: 'month',
    };

    const CURRENCY_SYMBOL = { CNY: '¥', USD: '$', EUR: '€', GBP: '£', JPY: '¥', HKD: 'HK$' };

    /** Shown before the provider list arrives, so the form is never empty. */
    const FALLBACK_PROVIDER_IDS = ['opencode-go', 'minimax'];

    /** The plan selector's last entry: write a template instead of picking a plan. */
    const CUSTOM_PLAN = '__custom__';

    const EN = {
      quota: 'Quota',
      tabLabel: 'Quota',
      providerOpencodeGo: 'OpenCode Go',
      providerMinimax: 'MiniMax Token Plan',
      fiveHour: '5-hour',
      week: 'Weekly',
      month: 'Monthly',
      usedCaption: 'Used allowance',
      refresh: 'Refresh usage',
      settings: 'Settings',
      setKey: 'Set API key',
      notConfigured: 'API key not set',
      statusError: 'Usage unavailable',
      loading: 'Loading…',
      updatedAt: 'Updated {time}',
      openHint: 'Open quota settings',
      dragHint: 'Drag to move · click to configure',
      summary: '{provider} used: {values}',
      summaryUnset: '{provider}: an API key is not set',
      summaryNone: '{provider} usage is not available',
      summaryLoading: '{provider} usage is loading',
      listSeparator: ', ',
      dialogTitle: 'Quota',
      savedHeading: 'Saved keys',
      addKey: 'Add',
      activeBadge: 'Shown',
      switchTo: 'Show',
      copyKey: 'Copy',
      copying: 'Copying…',
      copied: 'Copied the {name} key.',
      copyFailed: 'Automatic copy failed. The key below is selected; copy it manually.',
      revealLabel: 'API key (copy manually)',
      hide: 'Hide',
      edit: 'Edit',
      remove: 'Remove',
      confirmRemove: 'Click “Confirm” to delete this key.',
      removeAction: 'Confirm',
      removed: 'Removed the {name} key.',
      fromProfile: 'from profile',
      emptyList: 'No keys saved yet.',
      typeName: '{plan} · {key}',
      editorHeading: 'Add a display',
      editHeading: 'Edit key',
      cancelEdit: 'Cancel',
      serviceField: 'Plan',
      nameField: 'Name',
      nameHint: 'Leave empty to show the plan name.',
      apiKey: 'API key',
      keepKey: 'Leave empty to keep the current key',
      editHint: 'Change the name, or paste a new key to replace the current one.',
      placeholderOpencodeGo: 'oc_sk_...',
      placeholderMinimax: 'sk-cp-...',
      hintOpencodeGo: 'Create a key in OpenCode Console under Account › Personal API keys, then paste it here.',
      hintMinimax: 'Copy the subscription key (sk-cp-...) from the MiniMax console and paste it here.',
      save: 'Save and check',
      saving: 'Checking…',
      savedOk: 'Saved and verified.',
      close: 'Close',
      missingKey: 'Enter an API key first.',
      resetAt: 'Resets {time}',
      limited: 'Limit reached',
      console: 'Open console',
      errNotConfigured: 'Set an API key to read usage.',
      errInvalidKey: 'The API key is invalid or expired.',
      errForbidden: 'The key cannot read usage (HTTP 403). Check its permissions.',
      errNoPlan: 'This key has no active plan.',
      errRateLimited: 'Too many requests. Try again shortly.',
      errNetwork: 'Cannot reach the usage service. Check the network and try again.',
      errUpstream: 'The service returned HTTP {status}.',
      errInvalidResponse: 'The service returned an unexpected response.',
      errUnknownProvider: 'That plan is not supported.',
      errReadOnly: 'A key from the profile cannot be changed here.',
      errEntryMissing: 'That key no longer exists.',
      errUnavailable: 'The plugin backend is not reachable. Reload the page.',
      errUnknown: 'Usage could not be read.',
      storeFailed: 'The key could not be saved.',
      keyTooLong: 'That API key is too long.',
      errNoConfigEditor: 'This profile cannot save configuration from the page.',
      errUnknownTarget: 'Choose the main agent or the subagent default.',
      errMissingModel: 'Choose a model first.',
      errNoDefaultEntry: 'The default-model entry is missing from this profile.',
      errNoPreset: 'The default agent preset is not editable here.',
      errNoSubagentTool: 'The default agent preset has no subagent tool.',
      errConfig: 'The configuration could not be saved.',
      defaultModel: 'Default model',
      defaultBadge: 'Default',
      subDefaultBadge: 'Subagent default',
      defaultHeading: 'Default model',
      defaultHint: 'Applies to sessions created after saving; the current session keeps its model.',
      modelField: 'Model',
      targetField: 'Set as',
      targetMain: 'Main agent default',
      targetSub: 'Subagent default',
      applyDefault: 'Set default',
      applyingDefault: 'Saving…',
      defaultSavedMain: 'Main agent default updated for new sessions.',
      defaultSavedSub: 'Subagent default updated for new sessions.',
      defaultNoModels: 'No models are available for this plan. Configure an LLM provider first.',
      day: 'Daily',
      usageLabel: 'Allowance',
      placeholderGeneric: 'Paste the API key',
      hintGeneric: 'The key is only used to read this plan allowance.',
      customHeading: 'Custom templates',
      customPlanOption: 'Custom…',
      customHint: 'Paste a template JSON. It is stored in this profile and appears as a plan in the selector above.',
      customPlaceholder: '{ "id": "my-plan", "label": "My plan", "request": { "url": "https://…" }, "meters": [ { "id": "balance", "kind": "count", "value": "$.data.balance", "unit": "calls" } ] }',
      customPick: 'Saved templates',
      saveTemplate: 'Save template',
      testTemplate: 'Test',
      testing: 'Testing…',
      testOk: 'Template reads: {values}',
      testEmpty: 'The template ran but produced no meters.',
      templateSaved: 'Saved the {id} template.',
      templateRemoved: 'Removed the {id} template.',
      promptButton: 'Template prompt',
      promptHeading: 'Prompt for an assistant',
      promptHint: 'Copy this prompt into a chat with an assistant, answer its questions, then paste the JSON it returns into the box above.',
      promptCopy: 'Copy prompt',
      promptCopied: 'Copied',
      errNoTemplate: 'No template describes this plan yet. Add one under Custom templates.',
      errBadTemplate: 'The template is not valid: {detail}',
      errBadJson: 'The template is not valid JSON.',
      errTemplateMissing: 'That template is no longer saved.',
      errTemplateTooLarge: 'The template is too large.',
      errTemplateInUse: 'This template still has {count} saved key(s). Remove them first.',
      promptText: [
        'You are helping write a quota template for the dsh-quota-panel DSH plugin.',
        'A template tells the plugin where to read a service\'s allowance and which values to show.',
        '',
        'Ask me for the following first, in one message, and wait for my answers:',
        '1. The service or plan name.',
        '2. The usage endpoint: a GET URL over https.',
        '3. Authentication: the header name and prefix (for example Authorization: Bearer <key>), plus any other required header.',
        '4. One real response sample as complete JSON, with the key removed.',
        '5. Which values I want to see and in which unit: a percentage, a remaining count, or a money balance with its currency.',
        '',
        'Then answer with exactly one fenced JSON block and no prose around it:',
        '',
        '{',
        '  "id": "lowercase-with-dashes",',
        '  "label": "Display name",',
        '  "keyEnv": "optional profile credential name",',
        '  "consoleUrl": "optional console URL",',
        '  "request": {',
        '    "url": "https://...",',
        '    "headers": { "authorization": "Bearer {{key}}" },',
        '    "timeoutMs": 12000',
        '  },',
        '  "endpoints": ["optional fallback URL"],',
        '  "errorPath": "optional path to a status code inside a 200 body",',
        '  "errorMap": { "0": "ok", "40101": "invalid-key" },',
        '  "select": { "array": "optional path to a list to pick from", "where": [], "prefer": {} },',
        '  "meters": []',
        '}',
        '',
        'Rules:',
        '- A path is $ plus .name and [0] segments, for example $.data.balance. No functions, filters, or arithmetic.',
        '- Every meter needs a unique id. kind is ratio (percentage), money, or count.',
        '- meters is the display part: it decides which values appear on the card and in which unit.',
        '- ratio: value is a path, a candidate list [path, path], or {"num": path, "den": path}. unit is percent by default (0-100); use ratio when the value is 0-1. When the service reports what is left, add form: "remaining".',
        '- money: an amount path plus currency (a code or a path). Add limit when a total is known, and lowAt for the amount that should warn.',
        '- count: a value path plus unit text. Add total when a total is known.',
        '- To show "remaining allowance", write form: "used" when the service reports usage and form: "remaining" when it reports what is left.',
        '- Do not invent paths. If the sample lacks a field, leave that meter out or guard it with when, for example {"exists": "$.seven_day.utilization"}.',
        '- At most 5 endpoints and 12 meters; GET and https only.',
        '',
        'Finally, add one line telling me to paste the JSON into Quota settings > Add a display, choose Custom… in the plan selector, then press Save template, and which plan name it will appear as.',
      ].join('\n'),
    };

    const ZH = {
      quota: '额度查询',
      tabLabel: '额度',
      providerOpencodeGo: 'OpenCode Go',
      providerMinimax: 'MiniMax Token Plan',
      fiveHour: '5 小时',
      week: '本周',
      month: '本月',
      usedCaption: '已用额度',
      refresh: '刷新额度',
      settings: '设置',
      setKey: '设置 API Key',
      notConfigured: '未设置 API Key',
      statusError: '额度读取失败',
      loading: '加载中…',
      updatedAt: '{time} 更新',
      openHint: '打开额度查询设置',
      dragHint: '拖动调整位置 · 点击设置',
      summary: '{provider} 已用额度：{values}',
      summaryUnset: '{provider}：尚未设置 API Key',
      summaryNone: '{provider} 额度暂不可用',
      summaryLoading: '{provider} 额度加载中',
      listSeparator: '，',
      dialogTitle: '额度查询',
      savedHeading: '已保存的密钥',
      addKey: '新增',
      activeBadge: '显示中',
      switchTo: '切换显示',
      copyKey: '复制',
      copying: '复制中…',
      copied: '已复制 {name} 的密钥。',
      copyFailed: '无法自动复制，下方的密钥已选中，请手动复制。',
      revealLabel: '密钥（手动复制）',
      hide: '隐藏',
      edit: '编辑',
      remove: '移除',
      confirmRemove: '再次点击「确认」将删除这个密钥。',
      removeAction: '确认',
      removed: '已移除 {name} 的密钥。',
      fromProfile: '来自配置',
      emptyList: '还没有保存密钥。',
      typeName: '{plan} · {key}',
      editorHeading: '新增展示',
      editHeading: '编辑密钥',
      cancelEdit: '取消',
      serviceField: '服务',
      nameField: '名称',
      nameHint: '留空则显示套餐名称。',
      apiKey: 'API Key',
      keepKey: '留空则保留当前密钥',
      editHint: '修改名称，或粘贴新密钥替换当前的密钥。',
      placeholderOpencodeGo: 'oc_sk_...',
      placeholderMinimax: 'sk-cp-...',
      hintOpencodeGo: '在 OpenCode Console 的「Account › Personal API keys」中创建，然后粘贴到这里。',
      hintMinimax: '在 MiniMax 控制台复制订阅 Key（sk-cp- 开头），然后粘贴到这里。',
      save: '保存并检测',
      saving: '检测中…',
      savedOk: '已保存并检测通过。',
      close: '关闭',
      missingKey: '请先填写 API Key。',
      resetAt: '{time} 重置',
      limited: '已达上限',
      console: '打开控制台',
      errNotConfigured: '设置 API Key 后可读取额度。',
      errInvalidKey: 'API Key 无效或已过期。',
      errForbidden: '这个 API Key 无法读取额度（HTTP 403），请检查它的权限。',
      errNoPlan: '这个密钥没有生效中的套餐。',
      errRateLimited: '请求过于频繁，请稍后再试。',
      errNetwork: '无法连接额度服务，请检查网络后重试。',
      errUpstream: '额度服务返回 HTTP {status}。',
      errInvalidResponse: '额度服务返回了无法识别的数据。',
      errUnknownProvider: '不支持这个服务。',
      errReadOnly: '来自配置的密钥不能在这里修改。',
      errEntryMissing: '这个密钥已不存在。',
      errUnavailable: '插件后台不可用，请刷新页面。',
      errUnknown: '无法读取额度。',
      storeFailed: 'API Key 保存失败。',
      keyTooLong: 'API Key 过长。',
      errNoConfigEditor: '当前 profile 不允许从页面保存配置。',
      errUnknownTarget: '请选择设为主代理默认还是子代理默认。',
      errMissingModel: '请先选择一个模型。',
      errNoDefaultEntry: '当前 profile 缺少默认模型配置条目。',
      errNoPreset: '当前 profile 的默认预设无法在这里编辑。',
      errNoSubagentTool: '默认预设里没有可用的子代理工具。',
      errConfig: '配置保存失败。',
      defaultModel: '默认模型',
      defaultBadge: '默认模型',
      subDefaultBadge: '子代理默认',
      defaultHeading: '默认模型',
      defaultHint: '保存后对之后新建的会话生效，当前会话保持原有模型。',
      modelField: '模型',
      targetField: '设为',
      targetMain: '主代理默认',
      targetSub: '子代理默认',
      applyDefault: '设为默认',
      applyingDefault: '保存中…',
      defaultSavedMain: '已更新主代理默认模型，新会话生效。',
      defaultSavedSub: '已更新子代理默认模型，新会话生效。',
      defaultNoModels: '这个套餐暂时没有可选模型，请先在设置里配置模型服务商。',
      day: '本日',
      usageLabel: '额度',
      placeholderGeneric: '粘贴 API Key',
      hintGeneric: '这个密钥只用于读取该套餐的额度。',
      customHeading: '自定义模板',
      customPlanOption: '自定义…',
      customHint: '粘贴一份模板 JSON。它保存在当前 profile 里，保存后出现在上方的服务列表。',
      customPlaceholder: '{ "id": "my-plan", "label": "我的套餐", "request": { "url": "https://…" }, "meters": [ { "id": "balance", "kind": "count", "value": "$.data.balance", "unit": "次" } ] }',
      customPick: '已保存的模板',
      saveTemplate: '保存模板',
      testTemplate: '测试',
      testing: '测试中…',
      testOk: '模板读取到：{values}',
      testEmpty: '模板执行成功，但没有解析出指标。',
      templateSaved: '已保存模板 {id}。',
      templateRemoved: '已删除模板 {id}。',
      promptButton: '生成提示词',
      promptHeading: '给助手用的提示词',
      promptHint: '复制这段提示词发给助手，回答它的问题，再把它输出的 JSON 粘贴到上面的输入框。',
      promptCopy: '复制提示词',
      promptCopied: '已复制',
      errNoTemplate: '这个套餐还没有模板，请在「自定义模板」里添加。',
      errBadTemplate: '模板不合法：{detail}',
      errBadJson: '模板不是合法的 JSON。',
      errTemplateMissing: '这个模板已不存在。',
      errTemplateTooLarge: '模板内容过大。',
      errTemplateInUse: '这个模板还有 {count} 个已保存的密钥，请先移除它们。',
      promptText: [
        '你在帮 dsh-quota-panel 这个 DSH 插件写一份「额度查询模板」。模板告诉插件去哪里取额度、显示哪些值。',
        '',
        '先一次问完下面这些信息，等我回答后再动手：',
        '1. 服务或套餐的名称。',
        '2. 查询额度的地址：必须是 https 的 GET 请求。',
        '3. 鉴权方式：Header 名称和前缀（例如 Authorization: Bearer <key>），以及其它必需的 Header。',
        '4. 一份真实的响应示例，完整 JSON，把密钥抹掉。',
        '5. 你想看到哪些值、用什么单位：百分比、剩余次数，还是余额金额（说明币种）。',
        '',
        '然后只输出一个 JSON 代码块，前后不要加解释：',
        '',
        '{',
        '  "id": "小写字母和短横线",',
        '  "label": "显示名",',
        '  "keyEnv": "可选的配置凭据名",',
        '  "consoleUrl": "可选的控制台地址",',
        '  "request": {',
        '    "url": "https://...",',
        '    "headers": { "authorization": "Bearer {{key}}" },',
        '    "timeoutMs": 12000',
        '  },',
        '  "endpoints": ["可选的备用地址"],',
        '  "errorPath": "可选：HTTP 200 里业务状态码的路径",',
        '  "errorMap": { "0": "ok", "40101": "invalid-key" },',
        '  "select": { "array": "可选：先从这个数组里选一个元素", "where": [], "prefer": {} },',
        '  "meters": []',
        '}',
        '',
        '规则：',
        '- 路径只能写 $ 加 .名字 和 [0]，例如 $.data.balance；不能有函数、过滤、运算。',
        '- 每个 meter 的 id 必须唯一，kind 是 ratio（百分比）、money（金额）或 count（数量）。',
        '- meters 就是「自定义段」：决定卡片上显示哪些值、用什么单位。',
        '- ratio：value 写路径，或候选数组 [路径1, 路径2]，或 {"num": 路径, "den": 路径}。unit 默认 percent（0-100），值是 0-1 时写 ratio。接口报的是「剩余」就加 form: "remaining"。',
        '- money：写 amount 路径和 currency（币种代码或路径）；有总额就写 limit，低于多少该提醒就写 lowAt。',
        '- count：写 value 路径和 unit 单位文字；有总量就写 total。',
        '- 想显示「剩余额度」：接口给的是已用量就 form: "used"，给的是剩余量就 form: "remaining"。',
        '- 不要编造字段：示例里没有的就不要写；某个指标可能缺失就加 when，例如 {"exists": "$.seven_day.utilization"}。',
        '- 最多 5 个备用地址、12 个指标；只允许 GET 和 https。',
        '',
        '最后加一句话，告诉我把上面的 JSON 粘贴到「额度查询 → 新增展示」，「服务」选「自定义…」后按「保存模板」，并说明它会以哪个套餐名出现。',
      ].join('\n'),
    };

    const CSS = [
      // The card and its dialog follow the same light glass language as the
      // 用量 dashboard, so the two plugins read as one product. Redefining the
      // theme aliases here keeps every rule below in that palette without
      // repeating colours: ink is fixed, fills turn into faint ink tints.
      '.dshq-root{position:absolute;inset:0;overflow:hidden;pointer-events:none;font-family:inherit;',
      '--dshq-ink:#141821;--dshq-muted:#5c6474;',
      '--dsw-alias-label-primary:var(--dshq-ink);--dsw-alias-label-secondary:var(--dshq-muted);',
      '--dsw-static-blue-500:#2f6bf6;',
      '--dsw-alias-bg-layer-1:#fff;',
      '--dsw-alias-bg-layer-2:color-mix(in srgb,var(--dshq-ink) 5%,transparent);',
      '--dsw-alias-bg-overlay:rgba(255,255,255,.86);',
      'color:var(--dsw-alias-label-primary)}',
      // One shine sweep shared by the card and the dialog.
      '@keyframes dshq-shine{0%{left:-120%}60%{left:120%}100%{left:120%}}',
      '.dshq-shell{position:absolute;right:0;display:flex;align-items:flex-start;pointer-events:none}',
      '.dshq-shell[data-expanded=true]{pointer-events:auto}',
      '.dshq-panel{width:236px;transform:translateX(100%);transition:transform .24s cubic-bezier(.2,.8,.2,1);will-change:transform;position:relative;z-index:1}',
      '.dshq-shell[data-expanded=true] .dshq-panel{transform:translateX(0)}',
      '.dshq-shell[data-dragging=true] .dshq-panel{transition:none}',
      '.dshq-widget{position:relative;overflow:hidden;width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:9px;padding:14px 14px 13px;border:1px solid rgba(255,255,255,.62);border-radius:22px 0 0 22px;background:linear-gradient(135deg,rgba(255,255,255,.78) 0%,rgba(255,255,255,.56) 100%);backdrop-filter:blur(20px) saturate(1.8);-webkit-backdrop-filter:blur(20px) saturate(1.8);box-shadow:-12px 18px 44px rgba(15,23,42,.16),inset 0 1px 0 rgba(255,255,255,.7);cursor:pointer;user-select:none;transition:box-shadow .18s ease}',
      '.dshq-widget::before{content:"";position:absolute;top:0;left:-120%;width:100%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent);animation:dshq-shine 6s ease-in-out infinite;pointer-events:none}',
      '.dshq-widget:hover{box-shadow:-12px 22px 52px rgba(15,23,42,.2),inset 0 1px 0 rgba(255,255,255,.78)}',
      '.dshq-head{display:flex;align-items:center;gap:7px;min-width:0}',
      '.dshq-dot{width:8px;height:8px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);flex:none}',
      '.dshq-dot[data-level=ok]{background:var(--dsw-alias-state-success-primary)}',
      '.dshq-dot[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-dot[data-level=error]{background:var(--dsw-alias-state-error-primary)}',
      '.dshq-title{font-size:12.5px;font-weight:650;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dshq-spacer{flex:1}',
      '.dshq-refresh{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}',
      '.dshq-refresh:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dshq-refresh:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:1px}',
      '.dshq-refresh svg{display:block}',
      '.dshq-refresh[data-spinning=true] svg{animation:dshq-spin .8s linear infinite}',
      '@keyframes dshq-spin{to{transform:rotate(360deg)}}',
      '.dshq-caption{font-size:11px;line-height:1.1;color:var(--dsw-alias-label-secondary);margin-top:-3px}',
      '.dshq-meter{display:flex;flex-direction:column;gap:6px}',
      '.dshq-meter-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-label{font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary)}',
      '.dshq-pct{font-size:13px;font-weight:650;line-height:1;font-variant-numeric:tabular-nums}',
      '.dshq-track{height:7px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}',
      // The bar colour lives in one custom property, so the gradient and its
      // glow always agree with the level instead of keeping a blue halo on an
      // amber or red bar.
      '.dshq-fill{height:100%;border-radius:999px;--dshq-fill-color:var(--dsw-static-blue-500,#3b82f6);background:linear-gradient(90deg,color-mix(in srgb,var(--dshq-fill-color) 50%,#fff),var(--dshq-fill-color));box-shadow:0 0 12px -2px color-mix(in srgb,var(--dshq-fill-color) 70%,transparent);transition:width .42s cubic-bezier(.2,.8,.2,1)}',
      '.dshq-fill[data-level=warn]{--dshq-fill-color:var(--dsw-static-amber-500,#f59e0b)}',
      '.dshq-fill[data-level=danger]{--dshq-fill-color:var(--dsw-alias-state-error-primary)}',
      '.dshq-fill[data-level=idle]{--dshq-fill-color:var(--dsw-alias-state-idle-primary)}',
      '.dshq-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:1px}',
      '.dshq-foot-text{font-size:11px;line-height:1.3;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-foot-text[data-level=error]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-foot-button{border:0;background:transparent;padding:0;font:inherit;font-size:11px;color:var(--dsw-static-blue-500,#3b82f6);cursor:pointer;flex:none}',
      '.dshq-foot-button:hover{text-decoration:underline}',
      '.dshq-foot-button:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:2px;border-radius:3px}',
      '.dshq-tab{position:relative;z-index:2;align-self:stretch;width:32px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 0;margin-left:-1px;border:1px solid rgba(255,255,255,.62);border-radius:16px 0 0 16px;background:linear-gradient(135deg,rgba(255,255,255,.78) 0%,rgba(255,255,255,.56) 100%);backdrop-filter:blur(20px) saturate(1.8);-webkit-backdrop-filter:blur(20px) saturate(1.8);box-shadow:-8px 12px 30px rgba(15,23,42,.14),inset 0 1px 0 rgba(255,255,255,.7);color:var(--dsw-alias-label-secondary);cursor:grab;touch-action:none;user-select:none;pointer-events:auto}',
      '.dshq-tab:active{cursor:grabbing}',
      '.dshq-tab:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:-2px}',
      '.dshq-tab-dot{width:8px;height:8px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);flex:none}',
      '.dshq-tab-dot[data-level=ok]{background:var(--dsw-alias-state-success-primary)}',
      '.dshq-tab-dot[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-tab-dot[data-level=error]{background:var(--dsw-alias-state-error-primary)}',
      '.dshq-tab-grip{width:2px;height:16px;border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);flex:none}',
      '.dshq-tab-label{writing-mode:vertical-rl;text-orientation:mixed;font-size:11px;line-height:1.1;letter-spacing:.03em;white-space:nowrap;color:var(--dsw-alias-label-secondary);overflow:hidden;flex:0 1 auto;min-height:0}',
      '.dshq-tab-pct{margin-top:auto;font-size:11.5px;font-weight:650;line-height:1;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dshq-tab-pct[data-level=warn]{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary))}',
      '.dshq-tab-pct[data-level=error]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-backdrop{position:absolute;inset:0;background:rgba(15,23,42,.26);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);pointer-events:auto}',
      '.dshq-dialog{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100vw - 28px));max-height:calc(100vh - 48px);overflow:hidden;overscroll-behavior:contain;box-sizing:border-box;padding:0;border:1px solid rgba(255,255,255,.7);border-radius:22px;background:linear-gradient(135deg,rgba(255,255,255,.9) 0%,rgba(255,255,255,.8) 100%);backdrop-filter:blur(26px) saturate(1.6);-webkit-backdrop-filter:blur(26px) saturate(1.6);box-shadow:0 28px 80px rgba(15,23,42,.3),inset 0 1px 0 rgba(255,255,255,.85);pointer-events:auto;display:flex;flex-direction:column;gap:0}',
      '.dshq-dialog::before{content:"";position:absolute;top:0;left:-120%;width:100%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.28),transparent);animation:dshq-shine 7s ease-in-out infinite;pointer-events:none}',
      '.dshq-dialog-head{display:flex;align-items:flex-start;gap:10px;flex:none;padding:20px 20px 12px;box-shadow:inset 0 -1px 0 color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}',
      '.dshq-dialog-headings{flex:1;min-width:0}',
      '.dshq-dialog-title{margin:0;font-size:15px;font-weight:650;line-height:1.3}',
      '.dshq-close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}',
      '.dshq-close:hover{color:var(--dsw-alias-label-primary)}',
      '.dshq-close:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:1px}',
      '.dshq-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.dshq-section-title{font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}',
      '.dshq-dialog-body{display:flex;flex:1 1 auto;flex-direction:column;gap:14px;padding:14px 20px 20px;overflow-y:auto;overscroll-behavior:contain;min-height:0;scrollbar-width:thin}',
      '.dshq-dialog-body::-webkit-scrollbar{width:8px}',
      '.dshq-dialog-body::-webkit-scrollbar-track{background:transparent}',
      '.dshq-dialog-body::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);border-radius:999px}',
      '.dshq-details{display:flex;flex-direction:column;gap:11px;padding:14px;border-radius:18px;background:var(--dsw-alias-bg-layer-2)}',
      '.dshq-details-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-details-title{font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-details-note{font-size:10.5px;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dshq-detail{display:flex;flex-direction:column;gap:6px}',
      '.dshq-detail-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-detail-label{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dshq-detail-pct{font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}',
      '.dshq-detail-sub{font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary);min-height:13px}',
      '.dshq-entries{display:flex;flex-direction:column;gap:8px}',
      '.dshq-entry-list{display:flex;flex-direction:column;gap:8px}',
      '.dshq-entry{display:flex;flex-direction:column;gap:7px;padding:11px 12px;border:0;border-radius:16px;background:var(--dsw-alias-bg-layer-2)}',
      '.dshq-entry[data-active=true]{background:color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 10%,transparent)}',
      '.dshq-entry-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.dshq-entry-name{font-size:12px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dshq-entry-sub{font-size:11px;line-height:1.2;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-entry-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.dshq-entry-note{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '.dshq-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:10.5px;font-weight:650;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 16%,transparent);flex:none}',
      '.dshq-badge::before{content:"";width:5px;height:5px;border-radius:999px;background:var(--dsw-alias-state-success-primary)}',
      '.dshq-mini{height:26px;padding:0 10px;border-radius:999px;border:0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}',
      '.dshq-mini:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}',
      '.dshq-mini:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:2px}',
      '.dshq-mini[data-variant=danger]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-mini:disabled{opacity:.55;cursor:default}',
      '.dshq-badge[data-tone=default]{background:color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 13%,transparent);color:#2359dd}',
      '.dshq-badge[data-tone=default]::before{background:var(--dsw-static-blue-500,#3b82f6)}',
      '.dshq-badge[data-tone=sub]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary))}',
      '.dshq-badge[data-tone=sub]::before{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-mini[data-active=true]{color:#2359dd;background:color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 13%,transparent)}',
      '.dshq-target-row{display:flex;flex-wrap:wrap;gap:6px}',
      '.dshq-form{display:flex;flex-direction:column;gap:11px;padding-top:12px;border-top:0}',
      '.dshq-field{display:flex;flex-direction:column;gap:6px}',
      '.dshq-field-row{display:flex;gap:8px;align-items:flex-start}',
      '.dshq-field-row>.dshq-field{flex:1 1 0;min-width:0}',
      '.dshq-field-label{font-size:11.5px;font-weight:650}',
      '.dshq-input{width:100%;box-sizing:border-box;height:36px;padding:0 12px;border:0;border-radius:12px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none}',
      '.dshq-input:focus{box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 30%,transparent)}',
      '.dshq-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.75}',
      '.dshq-select{width:100%;box-sizing:border-box;height:36px;padding:0 12px;border:0;border-radius:12px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none}',
      '.dshq-select:focus{box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 30%,transparent)}',
      '.dshq-input-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}',
      '.dshq-textarea{height:auto;min-height:110px;padding:10px 12px;line-height:1.55;resize:vertical}',
      '.dshq-select-inline{width:auto;max-width:170px;height:28px;font-size:11.5px;border-radius:999px;padding:0 8px}',
      '.dshq-prompt{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;gap:10px;padding:20px;border-radius:inherit;background:var(--dsw-alias-bg-overlay)}',
      '.dshq-prompt-head{display:flex;align-items:center;gap:10px;flex:none}',
      '.dshq-prompt-head .dshq-section-title{flex:1;min-width:0}',
      '.dshq-prompt-text{flex:1 1 auto;min-height:0;resize:none}',
      '.dshq-reveal{display:flex;flex-direction:column;gap:7px;padding:12px;border:0;border-radius:16px;background:var(--dsw-alias-bg-layer-2)}',
      '.dshq-reveal-row{display:flex;align-items:center;gap:6px}',
      '.dshq-hint{margin:0;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dshq-message{margin:0;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-state-error-primary)}',
      '.dshq-message[data-kind=info]{color:var(--dsw-alias-label-secondary)}',
      '.dshq-message[data-kind=success]{color:var(--dsw-alias-state-success-primary)}',
      '.dshq-actions{display:flex;align-items:center;gap:8px;margin-top:1px}',
      '.dshq-actions-spacer{flex:1}',
      '.dshq-btn{height:34px;padding:0 14px;border-radius:999px;border:0;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}',
      '.dshq-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}',
      '.dshq-btn:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:2px}',
      '.dshq-btn[data-variant=primary]{background:linear-gradient(135deg,#6ea8fe,#2f6bf6);color:#fff;box-shadow:0 10px 20px -12px #2f6bf6}',
      '.dshq-btn[data-variant=primary]:hover{background:linear-gradient(135deg,#5f9bfd,#2359dd)}',
      '.dshq-btn:disabled{opacity:.55;cursor:default}',
      '.dshq-link{font-size:11.5px;color:var(--dsw-static-blue-500,#3b82f6);text-decoration:none;align-self:flex-start}',
      '.dshq-link:hover{text-decoration:underline}',
      '.dshq-link:focus-visible{outline:2px solid var(--dsw-static-blue-500,#3b82f6);outline-offset:2px;border-radius:3px}',
      '@media (prefers-reduced-motion: reduce){.dshq-fill{transition:none}.dshq-panel{transition:none}.dshq-refresh[data-spinning=true] svg{animation:none}}',
    ].join('\n');

    // ------------------------------------------------------------------ utils

    function clampPercent(percent) {
      if (!Number.isFinite(percent)) return 0;
      return Math.min(100, Math.max(0, percent));
    }

    function providerOf(providers, providerId) {
      if (!Array.isArray(providers) || typeof providerId !== 'string') return undefined;
      return providers.find((item) => item.id === providerId);
    }

    /** A plan's display name: the translated built-in name, else the template's. */
    function providerName(t, providerId, providers) {
      if (typeof providerId !== 'string' || providerId === '') return t('quota');
      const key = PROVIDER_NAME_KEY[providerId];
      if (key !== undefined) return t(key);
      const template = providerOf(providers, providerId);
      if (template && typeof template.label === 'string' && template.label !== '') return template.label;
      return providerId;
    }

    /** The name a saved entry shows: its own name, else its plan's name. */
    function entryName(t, entry, providers) {
      if (entry === undefined) return t('quota');
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      return name === '' ? providerName(t, entry.provider, providers) : name;
    }

    /**
     * Shorten a name to the vertical handle's budget. Wide (CJK) glyphs cost
     * more than Latin ones, so the cut follows estimated width, not characters.
     */
    function tabText(name) {
      let width = 0;
      let text = '';
      for (const char of Array.from(name)) {
        const wide = /[\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uffef]/.test(char);
        width += wide ? 11 : 6.2;
        if (width > 118) return text + '…';
        text += char;
      }
      return text;
    }

    /** The label of one meter: its own, else the translated window length. */
    function meterLabel(t, meter) {
      if (meter === undefined) return '';
      if (typeof meter.label === 'string' && meter.label !== '') return meter.label;
      const key = PERIOD_LABEL_KEY[meter.period];
      if (key !== undefined) return t(key);
      return typeof meter.period === 'string' && meter.period !== '' ? meter.period : t('usageLabel');
    }

    function moneyText(amount, currency) {
      if (!Number.isFinite(amount)) return '--';
      const symbol = CURRENCY_SYMBOL[currency];
      const digits = Math.abs(amount) >= 100 ? 0 : 2;
      let text;
      try {
        text = amount.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
      } catch (cause) {
        text = amount.toFixed(digits);
      }
      return symbol === undefined ? text + ' ' + currency : symbol + text;
    }

    function countText(value, unit) {
      if (!Number.isFinite(value)) return '--';
      let text;
      try {
        text = value.toLocaleString();
      } catch (cause) {
        text = String(value);
      }
      return unit === undefined ? text : text + ' ' + unit;
    }

    /** The figure a meter shows, in its own terms. */
    function meterText(meter) {
      if (meter === undefined || meter.kind === undefined) return '--';
      if (meter.kind === 'money') return Number.isFinite(meter.amount) ? moneyText(meter.amount, meter.currency) : '--';
      if (meter.kind === 'count') {
        if (!Number.isFinite(meter.value)) return '--';
        const value = countText(meter.value, meter.unit);
        return meter.total === undefined ? value : value + ' / ' + countText(meter.total, meter.unit);
      }
      if (!Number.isFinite(meter.used)) return '--';
      return percentValueText(clampPercent(meter.used * 100));
    }

    /** How full a meter's track is, 0..100; a meter without a total draws empty. */
    function fillPercent(meter) {
      if (meter === undefined) return 0;
      if (meter.kind === 'money') {
        if (!Number.isFinite(meter.limit) || meter.limit <= 0) return 0;
        return clampPercent((meter.amount / meter.limit) * 100);
      }
      if (meter.kind === 'count') {
        if (!Number.isFinite(meter.total) || meter.total <= 0) return 0;
        return clampPercent((meter.value / meter.total) * 100);
      }
      return clampPercent((meter.used || 0) * 100);
    }

    function levelOf(meter) {
      if (!meter) return 'ok';
      if (meter.level === 'danger' || meter.level === 'warn' || meter.level === 'ok') return meter.level;
      if (meter.kind === 'money') return meter.amount <= 0 ? 'danger' : 'ok';
      if (meter.kind === 'count') {
        return meter.total !== undefined && meter.value >= meter.total ? 'danger' : 'ok';
      }
      if (meter.limited || (meter.used || 0) >= 1) return 'danger';
      return (meter.used || 0) >= 0.8 ? 'warn' : 'ok';
    }

    /** The worst state across the shown meters, for the card and the handle. */
    function worstLevel(meters) {
      let level = 'ok';
      for (const meter of Array.isArray(meters) ? meters : []) {
        const current = levelOf(meter);
        if (current === 'danger') return 'error';
        if (current === 'warn') level = 'warn';
      }
      return level;
    }

    function percentValueText(percent) {
      if (!Number.isFinite(percent)) return '--';
      if (percent <= 0) return '0%';
      if (percent < 1) return '<1%';
      return Math.round(percent) + '%';
    }

    /** The highest used ratio, which is what the collapsed handle shows. */
    function peakPercent(meters) {
      let highest;
      for (const meter of Array.isArray(meters) ? meters : []) {
        if (meter.kind !== 'ratio') continue;
        const value = clampPercent((meter.used || 0) * 100);
        highest = highest === undefined ? value : Math.max(highest, value);
      }
      return highest;
    }

    /** The meters a successful `/usage` response carries, with its fetch time. */
    function usageOf(response) {
      if (!response || response.ok !== true) return undefined;
      if (!Array.isArray(response.meters) || response.meters.length === 0) return undefined;
      return { meters: response.meters, fetchedAt: response.fetchedAt };
    }

    function summaryValues(t, usage) {
      if (usage === undefined) return '';
      return usage.meters.map((meter) => meterLabel(t, meter) + ' ' + meterText(meter)).join(t('listSeparator'));
    }

    /**
     * The template prompt is copied and pasted verbatim, so it is read from the
     * dictionary directly instead of going through the interpolating `t`, whose
     * `{...}` placeholders appear in the JSON the prompt contains.
     */
    function promptOf(locale) {
      const dict = String(locale || '').toLowerCase().startsWith('zh') ? ZH : EN;
      return dict.promptText;
    }

    function formatClock(ms, locale) {
      if (!ms) return '--:--';
      try {
        return new Date(ms).toLocaleTimeString(locale || undefined, { hour: '2-digit', minute: '2-digit' });
      } catch (cause) {
        return new Date(ms).toTimeString().slice(0, 5);
      }
    }

    function formatReset(ms, locale) {
      if (!ms) return '';
      try {
        return new Date(ms).toLocaleString(locale || undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch (cause) {
        return new Date(ms).toLocaleString();
      }
    }

    function errorText(error, t) {
      const code = error && error.code ? error.code : 'unknown';
      switch (code) {
        case 'not-configured':
          return t('errNotConfigured');
        case 'invalid-key':
          return t('errInvalidKey');
        case 'forbidden':
          return t('errForbidden');
        case 'no-plan':
          return t('errNoPlan');
        case 'rate-limited':
          return t('errRateLimited');
        case 'network':
          return t('errNetwork');
        case 'upstream':
          return t('errUpstream', { status: String(error.status || '') });
        case 'invalid-response':
          return t('errInvalidResponse');
        case 'no-template':
          return t('errNoTemplate');
        case 'bad-template':
          return t('errBadTemplate', { detail: String((error && error.detail) || '') });
        case 'bad-json':
          return t('errBadJson');
        case 'template-missing':
          return t('errTemplateMissing');
        case 'template-too-large':
          return t('errTemplateTooLarge');
        case 'template-in-use':
          return t('errTemplateInUse', { count: String((error && error.detail) || '') });
        case 'unknown-provider':
          return t('errUnknownProvider');
        case 'read-only-entry':
          return t('errReadOnly');
        case 'entry-missing':
        case 'missing-entry':
          return t('errEntryMissing');
        case 'unavailable':
        case 'unsupported-media-type':
          return t('errUnavailable');
        case 'missing-key':
          return t('missingKey');
        case 'store-failed':
          return t('storeFailed');
        case 'key-too-long':
          return t('keyTooLong');
        case 'no-config-editor':
          return t('errNoConfigEditor');
        case 'unknown-target':
          return t('errUnknownTarget');
        case 'missing-model':
          return t('errMissingModel');
        case 'no-default-entry':
          return t('errNoDefaultEntry');
        case 'no-preset':
          return t('errNoPreset');
        case 'no-subagent-tool':
          return t('errNoSubagentTool');
        case 'config-error':
        case 'no-llm':
          return t('errConfig');
        default:
          return t('errUnknown');
      }
    }

    function readStoredTop() {
      try {
        const raw = window.localStorage.getItem(TOP_STORAGE_KEY);
        if (raw === null) return undefined;
        const value = Number(raw);
        return Number.isFinite(value) ? value : undefined;
      } catch (cause) {
        return undefined;
      }
    }

    function writeStoredTop(value) {
      try {
        window.localStorage.setItem(TOP_STORAGE_KEY, String(Math.round(value)));
      } catch (cause) {
        // A private or full storage area only loses the remembered position.
      }
    }

    function readStoredEntry() {
      try {
        const raw = window.localStorage.getItem(ENTRY_STORAGE_KEY);
        return raw === null || raw === '' ? undefined : raw;
      } catch (cause) {
        return undefined;
      }
    }

    function writeStoredEntry(entryId) {
      try {
        if (entryId === undefined) window.localStorage.removeItem(ENTRY_STORAGE_KEY);
        else window.localStorage.setItem(ENTRY_STORAGE_KEY, entryId);
      } catch (cause) {
        // The selection then lasts for this page's lifetime only.
      }
    }

    /** The saved key the card shows: the remembered one, else the first entry. */
    function chooseEntry(entries, current, preferredProvider) {
      if (current !== undefined && entries.some((entry) => entry.id === current)) return current;
      if (preferredProvider !== undefined) {
        const preferred = entries.find((entry) => entry.provider === preferredProvider);
        if (preferred !== undefined) return preferred.id;
      }
      return entries.length > 0 ? entries[0].id : undefined;
    }

    /** Read (and consume) the plan the previous version remembered showing. */
    function takeLegacyProvider() {
      try {
        const raw = window.localStorage.getItem('dsh.quota-usage.provider');
        if (raw === null) return undefined;
        window.localStorage.removeItem('dsh.quota-usage.provider');
        return raw;
      } catch (cause) {
        return undefined;
      }
    }

    /** Copy through the Clipboard API, falling back to a hidden textarea. */
    async function writeClipboard(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (cause) {
        // The page may refuse clipboard access; the textarea path still works.
      }
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(area);
        return copied;
      } catch (cause) {
        return false;
      }
    }

    // ---------------------------------------------------------------- transport

    /**
     * Candidate API roots. The Desktop application page runs on `dsh-app://app`
     * and forwards its own-origin requests to the Host; a plain Web page fetches
     * the same path on its own HTTP origin. The absolute Host origin from the
     * page transport is a fallback for a carrier that does not forward the
     * custom-scheme path.
     */
    function apiBases() {
      const bases = [];
      const page = typeof location === 'undefined' ? undefined : location;
      const httpPage = page !== undefined && (page.protocol === 'http:' || page.protocol === 'https:');
      if (httpPage) {
        bases.push(API_PATH);
      } else {
        bases.push(API_PATH.slice(1));
        try {
          const transport = globalThis.__DSH_TRANSPORT__;
          const origin = transport && typeof transport.streamBaseUrl === 'string' ? transport.streamBaseUrl : '';
          if (origin !== '') bases.push(new URL(API_PATH, origin).href);
        } catch (cause) {
          // No absolute fallback; the page origin is the only carrier.
        }
      }
      return bases;
    }

    let activeBase;
    const configuredBases = apiBases();

    function baseOrder() {
      if (activeBase === undefined) return configuredBases;
      return [activeBase, ...configuredBases.filter((base) => base !== activeBase)];
    }

    function timeoutSignal() {
      try {
        return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      } catch (cause) {
        return undefined;
      }
    }

    async function callApi(path, init) {
      let last = { ok: false, code: 'unavailable' };
      for (const base of baseOrder()) {
        let response;
        try {
          response = await fetch(base + path, Object.assign({}, init, {
            cache: 'no-store',
            signal: timeoutSignal(),
          }));
        } catch (cause) {
          last = { ok: false, code: 'unavailable' };
          continue;
        }
        let text = '';
        try {
          text = await response.text();
        } catch (cause) {
          text = '';
        }
        let body;
        try {
          body = text === '' ? undefined : JSON.parse(text);
        } catch (cause) {
          body = undefined;
        }
        if (body === undefined) {
          last = response.status === 404 || response.status === 405 || response.status === 415
            ? { ok: false, code: 'unavailable' }
            : { ok: false, code: 'upstream', status: response.status };
          continue;
        }
        if (!response.ok && body.ok !== false) {
          last = { ok: false, code: 'upstream', status: response.status };
          continue;
        }
        activeBase = base;
        return body;
      }
      return last;
    }

    function getJson(path) {
      return callApi(path, { headers: { accept: 'application/json' } });
    }

    function postJson(path, payload) {
      return callApi(path, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    // ------------------------------------------------------------------- data

    function useQuotaData(entryId) {
      const [entries, setEntries] = React.useState(undefined);
      const [view, setView] = React.useState({ entryId: undefined, usage: undefined, error: undefined });
      const [pending, setPending] = React.useState(true);
      const generation = React.useRef(0);
      const lastStart = React.useRef(0);

      const applyEntries = React.useCallback((next) => {
        if (Array.isArray(next)) setEntries(next);
      }, []);

      const refresh = React.useCallback(async () => {
        const current = ++generation.current;
        lastStart.current = Date.now();
        setPending(true);
        try {
          // The state route is local and fast; apply it before waiting on upstream.
          const nextState = await getJson('/state');
          if (current !== generation.current) return undefined;
          if (nextState && Array.isArray(nextState.entries)) setEntries(nextState.entries);
          if (entryId === undefined) return undefined;

          setView((previous) =>
            previous.entryId === entryId
              ? previous
              : { entryId, usage: undefined, error: undefined },
          );

          const nextUsage = await getJson('/usage?entry=' + encodeURIComponent(entryId));
          if (current !== generation.current) return undefined;
          const nextMeters = usageOf(nextUsage);
          if (nextMeters !== undefined) {
            setView({ entryId, usage: nextMeters, error: undefined });
          } else {
            setView({
              entryId,
              usage: undefined,
              error: nextUsage && typeof nextUsage.code === 'string' ? nextUsage : { code: 'unavailable' },
            });
          }
          return nextUsage;
        } catch (cause) {
          if (current !== generation.current) return undefined;
          if (entryId !== undefined) {
            setView({ entryId, usage: undefined, error: { code: 'unavailable' } });
          }
          return undefined;
        } finally {
          if (current === generation.current) setPending(false);
        }
      }, [entryId]);

      React.useEffect(() => {
        void refresh();
        const timer = window.setInterval(() => {
          void refresh();
        }, POLL_INTERVAL_MS);
        const onVisibility = () => {
          if (document.visibilityState === 'visible') void refresh();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
          window.clearInterval(timer);
          document.removeEventListener('visibilitychange', onVisibility);
          generation.current += 1;
        };
      }, [refresh]);

      return { entries, view, pending, refresh, applyEntries, lastStart };
    }

    /**
     * The plans the Host can read: the shipped templates plus whatever the user
     * saved. The page keeps no provider list of its own, so a custom template
     * appears in the selector the moment it is saved.
     */
    function useProviders() {
      const [state, setState] = React.useState(undefined);
      const refresh = React.useCallback(async () => {
        try {
          const result = await getJson('/providers');
          if (result && result.ok === true) setState(result);
        } catch (cause) {
          // Without the list the dialog still shows the plans it ships with.
        }
      }, []);
      React.useEffect(() => {
        void refresh();
      }, [refresh]);
      return { state, refresh };
    }

    // ------------------------------------------------------------ presentation

    function MeterRow(props) {
      const meter = props.meter;
      const level = levelOf(meter);
      const label = props.label === undefined ? meterLabel(props.t, meter) : props.label;
      return h(
        'div',
        { className: 'dshq-meter' },
        h(
          'div',
          { className: 'dshq-meter-head' },
          h('span', { className: 'dshq-label' }, label),
          h('span', { className: 'dshq-pct', 'data-kind': meter ? meter.kind : undefined }, meterText(meter)),
        ),
        h(
          'div',
          { className: 'dshq-track' },
          h('div', {
            className: 'dshq-fill',
            'data-level': level,
            style: { width: fillPercent(meter) + '%' },
          }),
        ),
      );
    }

    function DetailRow(props) {
      const meter = props.meter;
      const level = levelOf(meter);
      const label = props.label === undefined ? meterLabel(props.t, meter) : props.label;
      const notes = [];
      if (meter && meter.limited) notes.push(props.t('limited'));
      if (meter && meter.resetAt) notes.push(props.t('resetAt', { time: formatReset(meter.resetAt, props.locale) }));
      if (meter && meter.detail) {
        for (const [key, value] of Object.entries(meter.detail)) notes.push(key + ' ' + value);
      }
      return h(
        'div',
        { className: 'dshq-detail' },
        h(
          'div',
          { className: 'dshq-detail-head' },
          h('span', { className: 'dshq-detail-label' }, label),
          h('span', { className: 'dshq-detail-pct', 'data-kind': meter ? meter.kind : undefined }, meterText(meter)),
        ),
        h(
          'div',
          { className: 'dshq-track' },
          h('div', {
            className: 'dshq-fill',
            'data-level': level,
            style: { width: fillPercent(meter) + '%' },
          }),
        ),
        h('div', { className: 'dshq-detail-sub' }, notes.join(' · ')),
      );
    }

    function RefreshIcon() {
      return h(
        'svg',
        {
          width: 12,
          height: 12,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M13 6.4a5.2 5.2 0 1 0 .1 3.4' }),
        h('path', { d: 'M13.1 2.9v3.8H9.3' }),
      );
    }

    function CloseIcon() {
      return h(
        'svg',
        {
          width: 12,
          height: 12,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4 4l8 8M12 4l-8 8' }),
      );
    }

    function SettingsDialog(props) {
      const t = props.t;
      const active = props.active;
      const entries = Array.isArray(props.entries) ? props.entries : undefined;
      const [editingId, setEditingId] = React.useState(undefined);
      const [formProvider, setFormProvider] = React.useState(() => {
        const list = Array.isArray(props.entries) ? props.entries : [];
        const entry = list.find((item) => item.id === props.active);
        return entry ? entry.provider : FALLBACK_PROVIDER_IDS[0];
      });
      const [name, setName] = React.useState('');
      const [apiKey, setApiKey] = React.useState('');
      const [busy, setBusy] = React.useState(undefined);
      const [confirming, setConfirming] = React.useState(undefined);
      const [message, setMessage] = React.useState(undefined);
      const [revealed, setRevealed] = React.useState(undefined);
      const dialogRef = React.useRef(null);
      const nameRef = React.useRef(null);
      const keyRef = React.useRef(null);
      const formRef = React.useRef(null);
      const revealRef = React.useRef(null);
      const defaultRef = React.useRef(null);
      const defaultModelRef = React.useRef(null);
      const [catalog, setCatalog] = React.useState(undefined);
      const [defaultEditor, setDefaultEditor] = React.useState(undefined);
      const [defaultMessage, setDefaultMessage] = React.useState(undefined);
      const busyAny = busy !== undefined;

      // The plan list comes from the Host, so a saved custom template appears in
      // the selector without a reload.
      const providerState = useProviders();
      const providerList =
        providerState.state && Array.isArray(providerState.state.providers)
          ? providerState.state.providers
          : undefined;
      const providerIds =
        providerList === undefined || providerList.length === 0
          ? FALLBACK_PROVIDER_IDS
          : providerList.map((item) => item.id);
      const customPlans = providerList === undefined ? [] : providerList.filter((item) => item.builtin !== true);
      const [templateText, setTemplateText] = React.useState('');
      const [templateMessage, setTemplateMessage] = React.useState(undefined);
      const [templateId, setTemplateId] = React.useState('');
      const [promptOpen, setPromptOpen] = React.useState(false);
      const [promptCopied, setPromptCopied] = React.useState(false);
      const promptRef = React.useRef(null);

      React.useEffect(() => {
        const timer = window.setTimeout(() => {
          const empty = !Array.isArray(props.entries) || props.entries.length === 0;
          if (empty && nameRef.current) nameRef.current.focus();
          else if (dialogRef.current) dialogRef.current.focus();
        }, 0);
        return () => window.clearTimeout(timer);
      }, []);

      // The catalog carries the plan's adapter routes, their models, and the
      // defaults already configured in this profile.
      React.useEffect(() => {
        let cancelled = false;
        (async () => {
          const result = await getJson('/models');
          if (cancelled) return;
          if (result && result.ok === true) setCatalog(result);
        })();
        return () => {
          cancelled = true;
        };
      }, []);

      React.useEffect(() => {
        if (confirming === undefined) return undefined;
        const timer = window.setTimeout(() => setConfirming(undefined), 5000);
        return () => window.clearTimeout(timer);
      }, [confirming]);

      React.useEffect(() => {
        if (!revealed) return undefined;
        const node = revealRef.current;
        if (node) {
          node.focus();
          node.select();
        }
        return undefined;
      }, [revealed]);

      React.useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            props.onClose();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
      }, [props.onClose]);

      React.useEffect(() => {
        const node = dialogRef.current;
        if (!node) return undefined;
        const onTab = (event) => {
          if (event.key !== 'Tab') return;
          const focusables = Array.prototype.filter.call(
            node.querySelectorAll('button, input, select, a[href]'),
            (element) => !element.disabled,
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        };
        node.addEventListener('keydown', onTab);
        return () => node.removeEventListener('keydown', onTab);
      }, []);

      const focusForm = () => {
        if (formRef.current) formRef.current.scrollIntoView({ block: 'nearest' });
        window.setTimeout(() => {
          if (nameRef.current) nameRef.current.focus();
        }, 0);
      };

      const defaults = catalog && catalog.defaults ? catalog.defaults : undefined;

      const samePlan = (providerId, plan) =>
        typeof providerId === 'string' && (providerId === plan || providerId.startsWith(plan + '-'));

      const planGroups = (plan) => {
        const groups = catalog && catalog.plans ? catalog.plans[plan] : undefined;
        if (!Array.isArray(groups)) return [];
        return groups.filter((group) => Array.isArray(group.models) && group.models.length > 0);
      };

      const startDefault = (entry) => {
        const plan = entry.provider;
        const groups = planGroups(plan);
        const current = defaults && defaults.sub && samePlan(defaults.sub.provider, plan)
          ? defaults.sub
          : defaults && defaults.main && samePlan(defaults.main.provider, plan)
            ? defaults.main
            : undefined;
        let provider = groups.length > 0 ? groups[0].provider : '';
        let model = groups.length > 0 && groups[0].models.length > 0 ? groups[0].models[0].id : '';
        if (current) {
          const group = groups.find((candidate) => candidate.provider === current.provider);
          if (group && group.models.some((item) => item.id === current.model)) {
            provider = current.provider;
            model = current.model;
          }
        }
        const target = defaults && defaults.sub && samePlan(defaults.sub.provider, plan) ? 'sub' : 'main';
        setDefaultEditor({ plan, provider, model, target });
        setDefaultMessage(undefined);
        window.setTimeout(() => {
          if (defaultRef.current) defaultRef.current.scrollIntoView({ block: 'nearest' });
          if (defaultModelRef.current) defaultModelRef.current.focus();
        }, 0);
      };

      const submitDefault = async (event) => {
        if (event) event.preventDefault();
        if (!defaultEditor) return;
        if (defaultEditor.provider === '' || defaultEditor.model === '') {
          setDefaultMessage({ kind: 'error', text: t('defaultNoModels') });
          return;
        }
        setBusy({ action: 'default' });
        setDefaultMessage(undefined);
        try {
          const result = await postJson('/default-model', {
            target: defaultEditor.target,
            provider: defaultEditor.provider,
            model: defaultEditor.model,
          });
          if (!result || result.ok !== true) {
            setDefaultMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          setCatalog((previous) => (previous ? { ...previous, defaults: result.defaults } : previous));
          setDefaultMessage({
            kind: 'success',
            text: defaultEditor.target === 'main' ? t('defaultSavedMain') : t('defaultSavedSub'),
          });
        } catch (cause) {
          setDefaultMessage({ kind: 'error', text: t('errConfig') });
        } finally {
          setBusy(undefined);
        }
      };

      const startCreate = (providerId) => {
        const fallback =
          providerId ||
          (entries && entries.find((entry) => entry.id === active)?.provider) ||
          FALLBACK_PROVIDER_IDS[0];
        setEditingId(undefined);
        setFormProvider(fallback);
        setName('');
        setApiKey('');
        setMessage(undefined);
        setConfirming(undefined);
        focusForm();
      };

      const startEdit = (entry) => {
        setEditingId(entry.id);
        setFormProvider(entry.provider);
        setName(entry.name);
        setApiKey('');
        setMessage(undefined);
        setConfirming(undefined);
        focusForm();
      };

      const submit = async (event) => {
        if (event) event.preventDefault();
        const key = apiKey.trim();
        if (editingId === undefined && key === '') {
          setMessage({ kind: 'error', text: t('missingKey') });
          if (keyRef.current) keyRef.current.focus();
          return;
        }
        setBusy({ action: 'save' });
        setConfirming(undefined);
        setMessage(undefined);
        try {
          const payload = { provider: formProvider, name: name.trim(), apiKey: key };
          if (editingId !== undefined) payload.id = editingId;
          const saved = await postJson('/save', payload);
          if (!saved || saved.ok !== true) {
            setMessage({ kind: 'error', text: errorText(saved, t) });
            return;
          }
          const nextEntries = saved.state && Array.isArray(saved.state.entries) ? saved.state.entries : entries;
          props.onEntries(nextEntries);
          const check = saved.id ? await getJson('/usage?entry=' + encodeURIComponent(saved.id)) : undefined;
          if (check && check.ok === true) {
            props.onSaved(saved.id, nextEntries);
            setEditingId(undefined);
            setName('');
            setApiKey('');
            setMessage({ kind: 'success', text: t('savedOk') });
            window.setTimeout(() => {
              if (nameRef.current) nameRef.current.focus();
            }, 0);
          } else {
            setMessage({ kind: 'error', text: errorText(check, t) });
            props.onRefresh();
          }
        } catch (cause) {
          setMessage({ kind: 'error', text: t('errUnavailable') });
        } finally {
          setBusy(undefined);
        }
      };

      const templateDraft = () => {
        const text = templateText.trim();
        return text === '' ? undefined : text;
      };

      const saveTemplateDraft = async () => {
        const text = templateDraft();
        if (text === undefined) return;
        setTemplateMessage({ kind: 'info', text: t('saving') });
        try {
          const result = await postJson('/template', { json: text });
          if (!result || result.ok !== true) {
            setTemplateMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          // The form switches to the new plan, so the confirmation belongs on the
          // form's own message line rather than inside the editor that closes.
          setTemplateMessage(undefined);
          setMessage({ kind: 'success', text: t('templateSaved', { id: result.id }) });
          setFormProvider(result.id);
          await providerState.refresh();
        } catch (cause) {
          setTemplateMessage({ kind: 'error', text: t('errUnavailable') });
        }
      };

      const testTemplateDraft = async () => {
        const text = templateDraft();
        if (text === undefined) return;
        setTemplateMessage({ kind: 'info', text: t('testing') });
        try {
          const result = await postJson('/template-test', { json: text, entry: active });
          if (!result || result.ok !== true) {
            setTemplateMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          const probe = usageOf(result);
          setTemplateMessage({
            kind: 'success',
            text: probe === undefined ? t('testEmpty') : t('testOk', { values: summaryValues(t, probe) }),
          });
        } catch (cause) {
          setTemplateMessage({ kind: 'error', text: t('errUnavailable') });
        }
      };

      const removeTemplate = async () => {
        if (templateId === '') return;
        setTemplateMessage(undefined);
        try {
          const result = await postJson('/template-clear', { id: templateId });
          if (!result || result.ok !== true) {
            setTemplateMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          setTemplateMessage({ kind: 'success', text: t('templateRemoved', { id: templateId }) });
          setTemplateId('');
          await providerState.refresh();
        } catch (cause) {
          setTemplateMessage({ kind: 'error', text: t('errUnavailable') });
        }
      };

      const copyPrompt = async () => {
        const copied = await writeClipboard(promptOf(props.locale));
        setPromptCopied(copied === true);
      };

      const copy = async (entry) => {
        setBusy({ action: 'copy', id: entry.id });
        setConfirming(undefined);
        setMessage(undefined);
        try {
          const result = await postJson('/reveal', { id: entry.id });
          if (!result || result.ok !== true) {
            setMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          const copied = await writeClipboard(result.apiKey);
          const label = entryName(t, entry, providerList);
          if (copied) {
            setRevealed(undefined);
            setMessage({ kind: 'success', text: t('copied', { name: label }) });
          } else {
            setRevealed({ name: label, key: result.apiKey });
            setMessage({ kind: 'info', text: t('copyFailed') });
          }
        } catch (cause) {
          setMessage({ kind: 'error', text: t('errUnavailable') });
        } finally {
          setBusy(undefined);
        }
      };

      const remove = async (entry) => {
        if (confirming !== entry.id) {
          setConfirming(entry.id);
          setMessage({ kind: 'info', text: t('confirmRemove') });
          return;
        }
        setBusy({ action: 'remove', id: entry.id });
        setConfirming(undefined);
        setMessage(undefined);
        try {
          const result = await postJson('/clear', { id: entry.id });
          if (!result || result.ok !== true) {
            setMessage({ kind: 'error', text: errorText(result, t) });
            return;
          }
          const nextEntries = result.state && Array.isArray(result.state.entries) ? result.state.entries : entries;
          setRevealed(undefined);
          setMessage({ kind: 'success', text: t('removed', { name: entryName(t, entry, providerList) }) });
          if (editingId === entry.id) {
            setEditingId(undefined);
            setName('');
            setApiKey('');
          }
          props.onEntries(nextEntries);
          props.onRemoved(entry.id, nextEntries);
        } catch (cause) {
          setMessage({ kind: 'error', text: t('errUnavailable') });
        } finally {
          setBusy(undefined);
        }
      };

      const activeEntry = entries === undefined ? undefined : entries.find((entry) => entry.id === active);
      const customMode = formProvider === CUSTOM_PLAN;
      const activePlan = providerOf(providerList, activeEntry && activeEntry.provider);
      const display = entryName(t, activeEntry, providerList);
      const current = props.view && props.view.entryId === active ? props.view : undefined;
      const usage = current ? current.usage : undefined;
      const usageError = current && current.error && current.error.code !== 'not-configured' ? current.error : undefined;
      // A plan with no reading yet still shows its declared meters, so the card
      // keeps its shape and every row reads "--".
      const planMeters = activePlan && Array.isArray(activePlan.meters) ? activePlan.meters : [];
      const formPlan = providerOf(providerList, formProvider);
      const formPlaceholderKey = PROVIDER_PLACEHOLDER_KEY[formProvider];
      const formPlaceholder =
        formPlaceholderKey !== undefined
          ? t(formPlaceholderKey)
          : formPlan && typeof formPlan.placeholder === 'string' && formPlan.placeholder !== ''
            ? formPlan.placeholder
            : t('placeholderGeneric');
      const formHintKey = PROVIDER_HINT_KEY[formProvider];
      const formHint =
        formHintKey !== undefined
          ? t(formHintKey)
          : formPlan && typeof formPlan.hint === 'string' && formPlan.hint !== ''
            ? formPlan.hint
            : t('hintGeneric');
      const consoleUrl = formPlan && typeof formPlan.consoleUrl === 'string' ? formPlan.consoleUrl : undefined;
      const defaultGroups = defaultEditor ? planGroups(defaultEditor.plan) : [];

      const renderEntry = (entry) => {
        const isActive = entry.id === active;
        const stored = entry.source === 'stored';
        const custom = typeof entry.name === 'string' && entry.name.trim() !== '';
        const meta = custom ? t('typeName', { plan: providerName(t, entry.provider, providerList), key: entry.masked }) : entry.masked;
        const copying = busy && busy.action === 'copy' && busy.id === entry.id;
        const isMainDefault = defaults && defaults.main && samePlan(defaults.main.provider, entry.provider);
        const isSubDefault = defaults && defaults.sub && samePlan(defaults.sub.provider, entry.provider);
        return h(
          'div',
          { key: entry.id, className: 'dshq-entry', 'data-active': isActive ? 'true' : 'false' },
          h(
            'div',
            { className: 'dshq-entry-head' },
            h('span', { className: 'dshq-entry-name', title: entryName(t, entry, providerList) }, entryName(t, entry, providerList)),
            isActive ? h('span', { className: 'dshq-badge' }, t('activeBadge')) : null,
            isMainDefault
              ? h(
                  'span',
                  {
                    className: 'dshq-badge',
                    'data-tone': 'default',
                    title: defaults.main.provider + ' / ' + defaults.main.model,
                  },
                  t('defaultBadge'),
                )
              : null,
            isSubDefault
              ? h(
                  'span',
                  {
                    className: 'dshq-badge',
                    'data-tone': 'sub',
                    title: defaults.sub.provider + ' / ' + defaults.sub.model,
                  },
                  t('subDefaultBadge'),
                )
              : null,
          ),
          h('div', { className: 'dshq-entry-sub' }, meta),
          h(
            'div',
            { className: 'dshq-entry-actions' },
            !isActive
              ? h(
                  'button',
                  { type: 'button', className: 'dshq-mini', onClick: () => props.onActivate(entry.id), disabled: busyAny },
                  t('switchTo'),
                )
              : null,
            stored
              ? h(
                  'button',
                  { type: 'button', className: 'dshq-mini', onClick: () => copy(entry), disabled: busyAny },
                  copying ? t('copying') : t('copyKey'),
                )
              : null,
            stored
              ? h(
                  'button',
                  { type: 'button', className: 'dshq-mini', onClick: () => startDefault(entry), disabled: busyAny },
                  t('defaultModel'),
                )
              : null,
            stored
              ? h(
                  'button',
                  { type: 'button', className: 'dshq-mini', onClick: () => startEdit(entry), disabled: busyAny },
                  t('edit'),
                )
              : null,
            stored
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'dshq-mini',
                    'data-variant': 'danger',
                    onClick: () => remove(entry),
                    disabled: busyAny,
                  },
                  confirming === entry.id ? t('removeAction') : t('remove'),
                )
              : h('span', { className: 'dshq-entry-note' }, t('fromProfile')),
          ),
        );
      };

      return h(
        'div',
        null,
        h('div', { className: 'dshq-backdrop', onClick: props.onClose }),
        h(
          'div',
          {
            className: 'dshq-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'dshq-dialog-title',
            tabIndex: -1,
            ref: dialogRef,
          },
          h(
            'div',
            { className: 'dshq-dialog-head' },
            h(
              'div',
              { className: 'dshq-dialog-headings' },
              h('h2', { id: 'dshq-dialog-title', className: 'dshq-dialog-title' }, t('dialogTitle')),
            ),
            h('button', { type: 'button', className: 'dshq-close', 'aria-label': t('close'), onClick: props.onClose }, h(CloseIcon)),
          ),
          h('div', { className: 'dshq-dialog-body' },
          h(
            'div',
            { className: 'dshq-details' },
            h(
              'div',
              { className: 'dshq-details-head' },
              h('span', { className: 'dshq-details-title', title: display }, display),
              activeEntry && activeEntry.name.trim() !== ''
                ? h('span', { className: 'dshq-details-note' }, providerName(t, activeEntry.provider, providerList))
                : null,
            ),
            (usage === undefined ? planMeters : usage.meters).map((meter) =>
              h(DetailRow, {
                key: meter.id,
                meter,
                locale: props.locale,
                t,
              }),
            ),
          ),
          usageError ? h('p', { className: 'dshq-message', role: 'alert' }, errorText(usageError, t)) : null,
          h(
            'div',
            { className: 'dshq-entries' },
            h(
              'div',
              { className: 'dshq-section-head' },
              h('div', { className: 'dshq-section-title' }, t('savedHeading')),
              h(
                'button',
                { type: 'button', className: 'dshq-mini', onClick: () => startCreate(), disabled: busyAny },
                t('addKey'),
              ),
            ),
            entries === undefined
              ? h('p', { className: 'dshq-hint' }, t('loading'))
              : entries.length === 0
                ? h('p', { className: 'dshq-hint' }, t('emptyList'))
                : h('div', { className: 'dshq-entry-list' }, entries.map(renderEntry)),
          ),
          defaultEditor
            ? h(
                'form',
                { className: 'dshq-form', ref: defaultRef, onSubmit: submitDefault },
                h(
                  'div',
                  { className: 'dshq-section-head' },
                  h('div', { className: 'dshq-section-title' }, t('defaultHeading')),
                  h('span', { className: 'dshq-entry-note' }, providerName(t, defaultEditor.plan, providerList)),
                ),
                h('p', { className: 'dshq-hint' }, t('defaultHint')),
                defaultGroups.length === 0
                  ? h('p', { className: 'dshq-hint' }, t('defaultNoModels'))
                  : h(
                      'div',
                      { className: 'dshq-field-row' },
                      h(
                        'div',
                        { className: 'dshq-field' },
                        h('label', { className: 'dshq-field-label', htmlFor: 'dshq-default-model' }, t('modelField')),
                        h(
                          'select',
                          {
                            id: 'dshq-default-model',
                            ref: defaultModelRef,
                            className: 'dshq-select',
                            value: defaultEditor.provider + '\u0000' + defaultEditor.model,
                            disabled: busyAny,
                            onChange: (event) => {
                              const parts = event.target.value.split('\u0000');
                              setDefaultEditor({
                                ...defaultEditor,
                                provider: parts[0] || '',
                                model: parts[1] || '',
                              });
                            },
                          },
                          defaultGroups.map((group) =>
                            h(
                              'optgroup',
                              { key: group.provider, label: group.name || group.provider },
                              group.models.map((item) =>
                                h(
                                  'option',
                                  { key: item.id, value: group.provider + '\u0000' + item.id },
                                  item.name || item.id,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      h(
                        'div',
                        { className: 'dshq-field' },
                        h('span', { className: 'dshq-field-label' }, t('targetField')),
                        h(
                          'div',
                          { className: 'dshq-target-row' },
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'dshq-mini',
                              'data-active': defaultEditor.target === 'main' ? 'true' : 'false',
                              onClick: () => setDefaultEditor({ ...defaultEditor, target: 'main' }),
                              disabled: busyAny,
                            },
                            t('targetMain'),
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'dshq-mini',
                              'data-active': defaultEditor.target === 'sub' ? 'true' : 'false',
                              onClick: () => setDefaultEditor({ ...defaultEditor, target: 'sub' }),
                              disabled: busyAny,
                            },
                            t('targetSub'),
                          ),
                        ),
                      ),
                    ),
                h(
                  'div',
                  { className: 'dshq-actions' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dshq-mini',
                      onClick: () => {
                        setDefaultEditor(undefined);
                        setDefaultMessage(undefined);
                      },
                      disabled: busyAny,
                    },
                    t('cancelEdit'),
                  ),
                  h('span', { className: 'dshq-actions-spacer' }),
                  h(
                    'button',
                    {
                      type: 'submit',
                      className: 'dshq-btn',
                      'data-variant': 'primary',
                      disabled: busyAny || defaultGroups.length === 0,
                    },
                    busy && busy.action === 'default' ? t('applyingDefault') : t('applyDefault'),
                  ),
                ),
                defaultMessage
                  ? h(
                      'p',
                      { className: 'dshq-message', 'data-kind': defaultMessage.kind, role: 'alert' },
                      defaultMessage.text,
                    )
                  : null,
              )
            : null,
          revealed
            ? h(
                'div',
                { className: 'dshq-reveal' },
                h(
                  'label',
                  { className: 'dshq-field-label', htmlFor: 'dshq-reveal-key' },
                  t('revealLabel') + ' · ' + revealed.name,
                ),
                h(
                  'div',
                  { className: 'dshq-reveal-row' },
                  h('input', {
                    id: 'dshq-reveal-key',
                    ref: revealRef,
                    className: 'dshq-input dshq-input-mono',
                    type: 'text',
                    value: revealed.key,
                    readOnly: true,
                    spellCheck: false,
                    onFocus: (event) => event.target.select(),
                  }),
                  h(
                    'button',
                    { type: 'button', className: 'dshq-mini', onClick: () => setRevealed(undefined) },
                    t('hide'),
                  ),
                ),
              )
            : null,
          message
            ? h('p', { className: 'dshq-message', 'data-kind': message.kind, role: 'alert' }, message.text)
            : null,
          h(
            'form',
            { className: 'dshq-form', onSubmit: submit, ref: formRef },
            h(
              'div',
              { className: 'dshq-section-head' },
              h('div', { className: 'dshq-section-title' }, customMode ? t('customHeading') : editingId === undefined ? t('editorHeading') : t('editHeading')),
              h(
                'div',
                { className: 'dshq-actions' },
                editingId !== undefined
                  ? h(
                      'button',
                      { type: 'button', className: 'dshq-mini', onClick: () => startCreate(), disabled: busyAny },
                      t('cancelEdit'),
                    )
                  : null,
                consoleUrl === undefined
                  ? null
                  : h(
                      'a',
                      {
                        className: 'dshq-link',
                        href: consoleUrl,
                        target: '_blank',
                        rel: 'noreferrer',
                      },
                      t('console'),
                    ),
              ),
            ),
            h(
              'div',
              { className: 'dshq-field-row' },
              h(
                'div',
                { className: 'dshq-field' },
                h('label', { className: 'dshq-field-label', htmlFor: 'dshq-service' }, t('serviceField')),
                h(
                  'select',
                  {
                    id: 'dshq-service',
                    className: 'dshq-select',
                    value: formProvider,
                    disabled: busyAny,
                    onChange: (event) => {
                      setFormProvider(event.target.value);
                      setMessage(undefined);
                    },
                  },
                  providerIds.map((providerId) =>
                    h('option', { key: providerId, value: providerId }, providerName(t, providerId, providerList)),
                  ),
                  h('option', { key: CUSTOM_PLAN, value: CUSTOM_PLAN }, t('customPlanOption')),
                ),
              ),
              customMode
                ? null
                : h(
                    'div',
                    { className: 'dshq-field' },
                    h('label', { className: 'dshq-field-label', htmlFor: 'dshq-entry-name' }, t('nameField')),
                    h('input', {
                      id: 'dshq-entry-name',
                      ref: nameRef,
                      className: 'dshq-input',
                      type: 'text',
                      value: name,
                      maxLength: 60,
                      placeholder: providerName(t, formProvider, providerList),
                      title: t('nameHint'),
                      autoComplete: 'off',
                      onChange: (event) => setName(event.target.value),
                      disabled: busyAny,
                    }),
                  ),
            ),
            customMode
              ? h(
                  'div',
                  { className: 'dshq-custom-editor' },
                  h('p', { className: 'dshq-hint' }, t('customHint')),
                  h('textarea', {
                    className: 'dshq-input dshq-input-mono dshq-textarea',
                    rows: 9,
                    value: templateText,
                    spellCheck: false,
                    placeholder: t('customPlaceholder'),
                    onChange: (event) => setTemplateText(event.target.value),
                    disabled: busyAny,
                  }),
                  h(
                    'div',
                    { className: 'dshq-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dshq-mini',
                        onClick: testTemplateDraft,
                        disabled: busyAny || templateText.trim() === '',
                      },
                      t('testTemplate'),
                    ),
                    h(
                      'button',
                      { type: 'button', className: 'dshq-mini', onClick: () => setPromptOpen(true), disabled: busyAny },
                      t('promptButton'),
                    ),
                    h('span', { className: 'dshq-actions-spacer' }),
                    customPlans.length === 0
                      ? null
                      : h(
                          'select',
                          {
                            className: 'dshq-select dshq-select-inline',
                            value: templateId,
                            disabled: busyAny,
                            onChange: (event) => setTemplateId(event.target.value),
                          },
                          h('option', { value: '' }, t('customPick')),
                          customPlans.map((plan) => h('option', { key: plan.id, value: plan.id }, plan.label || plan.id)),
                        ),
                    customPlans.length === 0
                      ? null
                      : h(
                          'button',
                          {
                            type: 'button',
                            className: 'dshq-mini',
                            'data-variant': 'danger',
                            onClick: removeTemplate,
                            disabled: busyAny || templateId === '',
                          },
                          t('remove'),
                        ),
                  ),
                  templateMessage
                    ? h(
                        'p',
                        { className: 'dshq-message', 'data-kind': templateMessage.kind, role: 'alert' },
                        templateMessage.text,
                      )
                    : null,
                )
              : null,
            customMode
              ? null
              : h(
                  'div',
                  { className: 'dshq-field' },
                  h('label', { className: 'dshq-field-label', htmlFor: 'dshq-api-key' }, t('apiKey')),
                  h('input', {
                    id: 'dshq-api-key',
                    ref: keyRef,
                    className: 'dshq-input',
                    type: 'password',
                    value: apiKey,
                    placeholder: editingId === undefined ? formPlaceholder : t('keepKey'),
                    autoComplete: 'off',
                    spellCheck: false,
                    onChange: (event) => setApiKey(event.target.value),
                    disabled: busyAny,
                  }),
                  h('p', { className: 'dshq-hint' }, editingId === undefined ? formHint : t('editHint')),
                ),
            h(
              'div',
              { className: 'dshq-actions' },
              h('button', { type: 'button', className: 'dshq-btn', onClick: props.onClose, disabled: busyAny }, t('close')),
              h('span', { className: 'dshq-actions-spacer' }),
              customMode
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dshq-btn',
                      'data-variant': 'primary',
                      onClick: saveTemplateDraft,
                      disabled: busyAny || templateText.trim() === '',
                    },
                    t('saveTemplate'),
                  )
                : h(
                    'button',
                    { type: 'submit', className: 'dshq-btn', 'data-variant': 'primary', disabled: busyAny },
                    busy && busy.action === 'save' ? t('saving') : t('save'),
                  ),
            ),
          ),
          promptOpen
            ? h(
                'div',
                { className: 'dshq-prompt' },
                h(
                  'div',
                  { className: 'dshq-prompt-head' },
                  h('div', { className: 'dshq-section-title' }, t('promptHeading')),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dshq-close',
                      'aria-label': t('close'),
                      onClick: () => setPromptOpen(false),
                    },
                    h(CloseIcon),
                  ),
                ),
                h('p', { className: 'dshq-hint' }, t('promptHint')),
                h('textarea', {
                  className: 'dshq-input dshq-input-mono dshq-textarea dshq-prompt-text',
                  readOnly: true,
                  rows: 18,
                  value: promptOf(props.locale),
                  ref: promptRef,
                  onFocus: (event) => event.target.select(),
                }),
                h(
                  'div',
                  { className: 'dshq-actions' },
                  h('span', { className: 'dshq-actions-spacer' }),
                  h(
                    'button',
                    { type: 'button', className: 'dshq-btn', 'data-variant': 'primary', onClick: copyPrompt },
                    promptCopied ? t('promptCopied') : t('promptCopy'),
                  ),
                ),
              )
            : null,
          ),
        ),
      );
    }

    function UsageWidget(props) {
      const t = props.t;
      const ctx = props.ctx;
      const [open, setOpen] = React.useState(false);
      const [expanded, setExpanded] = React.useState(false);
      const [dragging, setDragging] = React.useState(false);
      const [top, setTop] = React.useState(readStoredTop);
      const [active, setActive] = React.useState(readStoredEntry);
      const [, setLocaleVersion] = React.useState(0);
      const shellRef = React.useRef(null);
      const panelRef = React.useRef(null);
      const triggerRef = React.useRef(null);
      const hovered = React.useRef(false);
      const collapseTimer = React.useRef(0);
      const dragState = React.useRef(undefined);
      const suppressClick = React.useRef(false);
      const openRef = React.useRef(false);
      const legacyProvider = React.useRef(takeLegacyProvider());
      const data = useQuotaData(active);
      const providerState = useProviders();

      React.useEffect(() => {
        return ctx.locale.subscribe(() => setLocaleVersion((value) => value + 1));
      }, [ctx]);

      // Follow the entry list: keep the shown key while it exists, otherwise use
      // the first saved key, and clear the selection when nothing is left.
      React.useEffect(() => {
        if (!Array.isArray(data.entries)) return;
        const next = chooseEntry(data.entries, active, legacyProvider.current);
        legacyProvider.current = undefined;
        if (next === active) return;
        setActive(next);
        writeStoredEntry(next);
      }, [active, data.entries]);

      const cancelCollapse = React.useCallback(() => {
        if (collapseTimer.current !== 0) {
          window.clearTimeout(collapseTimer.current);
          collapseTimer.current = 0;
        }
      }, []);

      const scheduleCollapse = React.useCallback(() => {
        cancelCollapse();
        collapseTimer.current = window.setTimeout(() => {
          collapseTimer.current = 0;
          if (openRef.current || hovered.current || dragState.current !== undefined) return;
          setExpanded(false);
        }, COLLAPSE_DELAY_MS);
      }, [cancelCollapse]);

      const maybeRefresh = () => {
        if (Date.now() - data.lastStart.current > 20000) void data.refresh();
      };

      const revealPanel = () => {
        hovered.current = true;
        cancelCollapse();
        setExpanded(true);
        maybeRefresh();
      };

      React.useEffect(() => {
        openRef.current = open;
        if (open) {
          cancelCollapse();
          setExpanded(true);
        }
      }, [open, cancelCollapse]);

      React.useEffect(() => {
        const node = panelRef.current;
        if (!node) return undefined;
        if (expanded) node.removeAttribute('inert');
        else node.setAttribute('inert', '');
        return () => node.removeAttribute('inert');
      }, [expanded]);

      React.useEffect(() => {
        const clamp = () => {
          const shell = shellRef.current;
          const height = shell ? shell.getBoundingClientRect().height : 200;
          const max = Math.max(8, window.innerHeight - height - 8);
          setTop((value) => (value === undefined ? value : Math.min(max, Math.max(8, value))));
        };
        clamp();
        window.addEventListener('resize', clamp);
        return () => window.removeEventListener('resize', clamp);
      }, []);

      React.useEffect(() => {
        return () => {
          if (collapseTimer.current !== 0) window.clearTimeout(collapseTimer.current);
        };
      }, []);

      const close = React.useCallback(() => {
        setOpen(false);
        const node = triggerRef.current;
        if (node) node.focus();
        if (!hovered.current) {
          window.setTimeout(() => {
            if (!openRef.current && !hovered.current) setExpanded(false);
          }, 0);
        }
      }, []);

      const openDialog = React.useCallback(() => {
        cancelCollapse();
        setExpanded(true);
        setOpen(true);
        void data.refresh();
      }, [cancelCollapse, data.refresh]);

      const startDrag = (event) => {
        if (event.button !== 0) return;
        const shell = shellRef.current;
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        dragState.current = {
          pointerId: event.pointerId,
          startY: event.clientY,
          startTop: rect.top,
          height: rect.height,
          moved: false,
        };
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch (cause) {
          // A browser without pointer capture still receives the click.
        }
        setDragging(true);
      };

      const moveDrag = (event) => {
        const drag = dragState.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.abs(dy) < DRAG_THRESHOLD) return;
        drag.moved = true;
        const max = Math.max(8, window.innerHeight - drag.height - 8);
        setTop(Math.min(max, Math.max(8, drag.startTop + dy)));
      };

      const endDrag = (event) => {
        const drag = dragState.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        dragState.current = undefined;
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch (cause) {
          // The pointer may already be gone.
        }
        setDragging(false);
        if (drag.moved) {
          const shell = shellRef.current;
          if (shell) writeStoredTop(shell.getBoundingClientRect().top);
          suppressClick.current = true;
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 250);
          if (!hovered.current && !openRef.current) scheduleCollapse();
        }
      };

      const locale = ctx.locale.getSnapshot().active;
      const entryList = Array.isArray(data.entries) ? data.entries : undefined;
      const activeEntry =
        entryList === undefined || active === undefined
          ? undefined
          : entryList.find((entry) => entry.id === active);
      const noEntries = entryList !== undefined && entryList.length === 0;
      const providerId = activeEntry ? activeEntry.provider : undefined;
      const activePlan = providerOf(providerState.state ? providerState.state.providers : undefined, providerId);
      const display = entryName(t, activeEntry, providerState.state ? providerState.state.providers : undefined);
      // Without a reading yet, the plan's declared meters still give the card its shape.
      const planMeters = activePlan && Array.isArray(activePlan.meters) ? activePlan.meters : [];
      const current = active !== undefined && data.view.entryId === active ? data.view : undefined;
      const usage = current ? current.usage : undefined;
      const error = noEntries
        ? { code: 'not-configured' }
        : current
          ? current.error
          : undefined;
      const overall = error
        ? error.code === 'not-configured'
          ? 'idle'
          : 'error'
        : usage
          ? worstLevel(usage.meters)
          : 'idle';

      let statusText;
      if (error) {
        statusText = error.code === 'not-configured' ? t('notConfigured') : t('statusError');
      } else if (!usage) {
        statusText = t('loading');
      } else {
        statusText = t('updatedAt', { time: formatClock(usage.fetchedAt, locale) });
      }

      let summary;
      if (error && error.code === 'not-configured') summary = t('summaryUnset', { provider: display });
      else if (error) summary = t('summaryNone', { provider: display });
      else if (usage) summary = t('summary', { provider: display, values: summaryValues(t, usage) });
      else summary = t('summaryLoading', { provider: display });

      const highest = peakPercent(usage && usage.meters);
      const tabPercent = highest === undefined ? '--' : percentValueText(highest);

      const card = h(
        'div',
        {
          className: 'dshq-widget',
          'data-level': overall,
          onPointerEnter: revealPanel,
          onClick: () => {
            if (suppressClick.current) {
              suppressClick.current = false;
              return;
            }
            openDialog();
          },
          title: error ? errorText(error, t) : t('openHint'),
        },
        h(
          'div',
          { className: 'dshq-head' },
          h('span', { className: 'dshq-dot', 'data-level': overall, 'aria-hidden': 'true' }),
          h('span', { className: 'dshq-title', title: display }, display),
          h('span', { className: 'dshq-spacer' }),
          h(
            'button',
            {
              type: 'button',
              className: 'dshq-refresh',
              'data-spinning': data.pending ? 'true' : 'false',
              'aria-label': t('refresh'),
              'aria-busy': data.pending ? 'true' : 'false',
              title: t('refresh'),
              onClick: (event) => {
                event.stopPropagation();
                void data.refresh();
              },
            },
            h(RefreshIcon),
          ),
        ),
        h('div', { className: 'dshq-caption' }, t('usedCaption')),
        (usage === undefined ? planMeters : usage.meters).map((meter) => h(MeterRow, { key: meter.id, t, meter })),
        h(
          'div',
          { className: 'dshq-foot' },
          h('span', { className: 'dshq-foot-text', 'data-level': overall === 'error' ? 'error' : 'ok' }, statusText),
          h(
            'button',
            {
              type: 'button',
              className: 'dshq-foot-button',
              'aria-label': (activeEntry ? t('settings') : t('setKey')) + ' — ' + summary,
              'aria-haspopup': 'dialog',
              onClick: (event) => {
                event.stopPropagation();
                openDialog();
              },
            },
            activeEntry ? t('settings') : t('setKey'),
          ),
        ),
      );

      return h(
        'div',
        { className: 'dshq-root', style: { pointerEvents: 'none' } },
        h('style', null, CSS),
        h(
          'div',
          {
            className: 'dshq-shell',
            'data-expanded': expanded ? 'true' : 'false',
            'data-dragging': dragging ? 'true' : 'false',
            style: top === undefined ? { bottom: 16 } : { top: top },
            ref: shellRef,
            onPointerLeave: () => {
              hovered.current = false;
              if (dragState.current === undefined) scheduleCollapse();
            },
            onFocusCapture: () => {
              cancelCollapse();
              setExpanded(true);
              maybeRefresh();
            },
            onBlurCapture: (event) => {
              if (shellRef.current && !shellRef.current.contains(event.relatedTarget)) scheduleCollapse();
            },
          },
          h('div', { className: 'dshq-panel', ref: panelRef }, card),
          h(
            'button',
            {
              type: 'button',
              ref: triggerRef,
              className: 'dshq-tab',
              'aria-label': summary,
              'aria-expanded': open ? 'true' : 'false',
              'aria-haspopup': 'dialog',
              title: t('dragHint') + ' — ' + summary,
              onPointerEnter: revealPanel,
              onClick: () => {
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                openDialog();
              },
              onPointerDown: startDrag,
              onPointerMove: moveDrag,
              onPointerUp: endDrag,
              onPointerCancel: endDrag,
            },
            h('span', { className: 'dshq-tab-dot', 'data-level': overall, 'aria-hidden': 'true' }),
            h('span', { className: 'dshq-tab-grip', 'aria-hidden': 'true' }),
            h('span', { className: 'dshq-tab-label' }, tabText(display)),
            h('span', { className: 'dshq-tab-pct', 'data-level': overall, 'aria-hidden': 'true' }, tabPercent),
          ),
        ),
        open
          ? h(SettingsDialog, {
              t,
              locale,
              active,
              entries: data.entries,
              view: data.view,
              onClose: close,
              onActivate: (nextEntry) => {
                setActive(nextEntry);
                writeStoredEntry(nextEntry);
              },
              onEntries: data.applyEntries,
              onRefresh: data.refresh,
              onSaved: (savedId, nextEntries) => {
                data.applyEntries(nextEntries);
                if (active === savedId) void data.refresh();
                else {
                  setActive(savedId);
                  writeStoredEntry(savedId);
                }
              },
              onRemoved: (removedId, nextEntries) => {
                data.applyEntries(nextEntries);
                if (active !== removedId) return;
                const next = chooseEntry(nextEntries, undefined);
                if (next === active) void data.refresh();
                else {
                  setActive(next);
                  writeStoredEntry(next);
                }
              },
            })
          : null,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', EN), 'quota-panel: English copy');
        ctx.effect(() => ctx.locale.register(NS, 'zh', ZH), 'quota-panel: Chinese copy');
        const t = ctx.locale.bind(NS);
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            {
              name: 'shell.overlay',
              id: 'quota-panel',
              order: 30,
            },
            () => h(UsageWidget, { ctx, t }),
          ),
        );
      },
    };
  },
});
