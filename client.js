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

    /** Every plan type the settings dialog offers, in display order. */
    const PROVIDER_IDS = ['opencode-go', 'minimax'];

    /** Windows each plan reports, in display order. */
    const PROVIDER_WINDOWS = {
      'opencode-go': ['rolling', 'weekly', 'monthly'],
      minimax: ['rolling', 'weekly'],
    };

    const WINDOW_LABEL_KEY = {
      rolling: 'fiveHour',
      weekly: 'week',
      monthly: 'month',
    };

    /** Locale keys per plan, kept flat: the dictionary is a plain string map. */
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

    const CONSOLE_URLS = {
      'opencode-go': 'https://opencode.ai/console',
      minimax: 'https://platform.minimax.cn/console/usage',
    };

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
      editorHeading: 'Add a key',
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
      editorHeading: '新增密钥',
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
    };

    const CSS = [
      '.dshq-root{position:absolute;inset:0;overflow:hidden;pointer-events:none;color:var(--dsw-alias-label-primary);font-family:inherit}',
      '.dshq-shell{position:absolute;right:0;display:flex;align-items:flex-start;pointer-events:none}',
      '.dshq-shell[data-expanded=true]{pointer-events:auto}',
      '.dshq-panel{width:224px;transform:translateX(100%);transition:transform .22s ease;will-change:transform;position:relative;z-index:1}',
      '.dshq-shell[data-expanded=true] .dshq-panel{transform:translateX(0)}',
      '.dshq-shell[data-dragging=true] .dshq-panel{transition:none}',
      '.dshq-widget{width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:7px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-right:0;border-radius:12px 0 0 12px;background:var(--dsw-alias-bg-overlay);box-shadow:0 10px 30px rgba(0,0,0,.18);cursor:pointer;user-select:none;transition:border-color .15s ease}',
      '.dshq-widget:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dshq-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.dshq-dot{width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);flex:none}',
      '.dshq-dot[data-level=ok]{background:var(--dsw-alias-state-success-primary)}',
      '.dshq-dot[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-dot[data-level=error]{background:var(--dsw-alias-state-error-primary)}',
      '.dshq-title{font-size:12px;font-weight:600;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dshq-spacer{flex:1}',
      '.dshq-refresh{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}',
      '.dshq-refresh:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dshq-refresh:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:1px}',
      '.dshq-refresh svg{display:block}',
      '.dshq-refresh[data-spinning=true] svg{animation:dshq-spin .8s linear infinite}',
      '@keyframes dshq-spin{to{transform:rotate(360deg)}}',
      '.dshq-caption{font-size:11px;line-height:1.1;color:var(--dsw-alias-label-secondary);margin-top:-3px}',
      '.dshq-meter{display:flex;flex-direction:column;gap:4px}',
      '.dshq-meter-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-label{font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary)}',
      '.dshq-pct{font-size:12px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}',
      '.dshq-track{height:4px;border-radius:999px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.dshq-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);background:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));transition:width .35s ease}',
      '.dshq-fill[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-fill[data-level=danger]{background:var(--dsw-alias-state-error-primary)}',
      '.dshq-fill[data-level=idle]{background:var(--dsw-alias-state-idle-primary)}',
      '.dshq-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:1px}',
      '.dshq-foot-text{font-size:11px;line-height:1.3;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-foot-text[data-level=error]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-foot-button{border:0;background:transparent;padding:0;font:inherit;font-size:11px;color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));cursor:pointer;flex:none}',
      '.dshq-foot-button:hover{text-decoration:underline}',
      '.dshq-foot-button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:2px;border-radius:3px}',
      '.dshq-tab{position:relative;z-index:2;align-self:stretch;width:28px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 0;margin-left:-1px;border:1px solid var(--dsw-alias-border-l1);border-right:0;border-radius:10px 0 0 10px;background:var(--dsw-alias-bg-overlay);box-shadow:-4px 8px 22px rgba(0,0,0,.14);color:var(--dsw-alias-label-secondary);cursor:grab;touch-action:none;user-select:none;pointer-events:auto}',
      '.dshq-tab:active{cursor:grabbing}',
      '.dshq-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:-2px}',
      '.dshq-tab-dot{width:7px;height:7px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);flex:none}',
      '.dshq-tab-dot[data-level=ok]{background:var(--dsw-alias-state-success-primary)}',
      '.dshq-tab-dot[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}',
      '.dshq-tab-dot[data-level=error]{background:var(--dsw-alias-state-error-primary)}',
      '.dshq-tab-grip{width:2px;height:16px;border-radius:2px;background:var(--dsw-alias-border-l2);flex:none}',
      '.dshq-tab-label{writing-mode:vertical-rl;text-orientation:mixed;font-size:11px;line-height:1.1;letter-spacing:.03em;white-space:nowrap;color:var(--dsw-alias-label-secondary);overflow:hidden;flex:0 1 auto;min-height:0}',
      '.dshq-tab-pct{margin-top:auto;font-size:11px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dshq-tab-pct[data-level=warn]{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary))}',
      '.dshq-tab-pct[data-level=error]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-backdrop{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.32));pointer-events:auto}',
      '.dshq-dialog{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 28px));max-height:calc(100vh - 48px);overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-overlay);box-shadow:0 24px 64px rgba(0,0,0,.3);pointer-events:auto;display:flex;flex-direction:column;gap:11px}',
      '.dshq-dialog-head{display:flex;align-items:flex-start;gap:10px}',
      '.dshq-dialog-headings{flex:1;min-width:0}',
      '.dshq-dialog-title{margin:0;font-size:14px;font-weight:600;line-height:1.3}',
      '.dshq-close{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}',
      '.dshq-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dshq-close:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:1px}',
      '.dshq-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.dshq-section-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}',
      '.dshq-details{display:flex;flex-direction:column;gap:9px;padding:10px;border-radius:10px;background:var(--dsw-alias-bg-layer-1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}',
      '.dshq-details-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-details-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-details-note{font-size:10.5px;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dshq-detail{display:flex;flex-direction:column;gap:4px}',
      '.dshq-detail-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dshq-detail-label{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.dshq-detail-pct{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}',
      '.dshq-detail-sub{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);min-height:13px}',
      '.dshq-entries{display:flex;flex-direction:column;gap:6px}',
      '.dshq-entry-list{display:flex;flex-direction:column;gap:6px;max-height:168px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;scrollbar-width:thin}',
      '.dshq-entry-list::-webkit-scrollbar{width:6px}',
      '.dshq-entry-list::-webkit-scrollbar-track{background:transparent}',
      '.dshq-entry-list::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px}',
      '.dshq-entry{display:flex;flex-direction:column;gap:5px;padding:8px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.dshq-entry[data-active=true]{border-color:var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}',
      '.dshq-entry-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.dshq-entry-name{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dshq-entry-sub{font-size:11px;line-height:1.2;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshq-entry-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.dshq-entry-note{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '.dshq-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 16%,transparent);flex:none}',
      '.dshq-badge::before{content:"";width:5px;height:5px;border-radius:999px;background:var(--dsw-alias-state-success-primary)}',
      '.dshq-mini{height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}',
      '.dshq-mini:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dshq-mini:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:1px}',
      '.dshq-mini[data-variant=danger]{color:var(--dsw-alias-state-error-primary)}',
      '.dshq-mini:disabled{opacity:.55;cursor:default}',
      '.dshq-form{display:flex;flex-direction:column;gap:9px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.dshq-field{display:flex;flex-direction:column;gap:5px}',
      '.dshq-field-row{display:flex;gap:8px;align-items:flex-start}',
      '.dshq-field-row>.dshq-field{flex:1 1 0;min-width:0}',
      '.dshq-field-label{font-size:11.5px;font-weight:600}',
      '.dshq-input{width:100%;box-sizing:border-box;height:32px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none}',
      '.dshq-input:focus{border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 25%,transparent)}',
      '.dshq-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.75}',
      '.dshq-select{width:100%;box-sizing:border-box;height:32px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none}',
      '.dshq-select:focus{border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 25%,transparent)}',
      '.dshq-input-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}',
      '.dshq-reveal{display:flex;flex-direction:column;gap:5px;padding:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.dshq-reveal-row{display:flex;align-items:center;gap:6px}',
      '.dshq-hint{margin:0;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dshq-message{margin:0;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-state-error-primary)}',
      '.dshq-message[data-kind=info]{color:var(--dsw-alias-label-secondary)}',
      '.dshq-message[data-kind=success]{color:var(--dsw-alias-state-success-primary)}',
      '.dshq-actions{display:flex;align-items:center;gap:8px;margin-top:1px}',
      '.dshq-actions-spacer{flex:1}',
      '.dshq-btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap}',
      '.dshq-btn:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dshq-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:2px}',
      '.dshq-btn[data-variant=primary]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}',
      '.dshq-btn[data-variant=primary]:hover{filter:brightness(1.06)}',
      '.dshq-btn:disabled{opacity:.55;cursor:default}',
      '.dshq-link{font-size:11.5px;color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));text-decoration:none;align-self:flex-start}',
      '.dshq-link:hover{text-decoration:underline}',
      '.dshq-link:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));outline-offset:2px;border-radius:3px}',
      '@media (prefers-reduced-motion: reduce){.dshq-fill{transition:none}.dshq-panel{transition:none}.dshq-refresh[data-spinning=true] svg{animation:none}}',
    ].join('\n');

    // ------------------------------------------------------------------ utils

    function clampPercent(percent) {
      if (!Number.isFinite(percent)) return 0;
      return Math.min(100, Math.max(0, percent));
    }

    function windowsOf(providerId) {
      return PROVIDER_WINDOWS[providerId] || ['rolling', 'weekly', 'monthly'];
    }

    function providerName(t, providerId) {
      const key = PROVIDER_NAME_KEY[providerId];
      if (key === undefined) return t('quota');
      return t(key);
    }

    /** The name a saved entry shows: its own name, else its plan's name. */
    function entryName(t, entry) {
      if (entry === undefined) return t('quota');
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      return name === '' ? providerName(t, entry.provider) : name;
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

    function levelOf(meter) {
      if (!meter) return 'ok';
      if (meter.limited || meter.percent >= 100) return 'danger';
      if (meter.percent >= 80) return 'warn';
      return 'ok';
    }

    function worstLevel(usage, windows) {
      let level = 'ok';
      for (const key of windows) {
        const current = levelOf(usage && usage[key]);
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

    function percentText(meter) {
      if (!meter) return '--';
      return percentValueText(clampPercent(meter.percent));
    }

    /** The most-used window, shown on the collapsed handle as an at-a-glance figure. */
    function maxPercent(usage, windows) {
      let highest;
      for (const key of windows) {
        const meter = usage && usage[key];
        if (!meter) continue;
        const value = clampPercent(meter.percent);
        highest = highest === undefined ? value : Math.max(highest, value);
      }
      return highest;
    }

    /** The meters carried by a successful `/usage` response, with its fetch time. */
    function usageOf(response) {
      if (!response || response.ok !== true) return undefined;
      const meters = response.usage;
      if (meters === null || typeof meters !== 'object') return undefined;
      return Object.assign({}, meters, { fetchedAt: response.fetchedAt });
    }

    function summaryValues(t, usage, windows) {
      return windows
        .map((key) => t(WINDOW_LABEL_KEY[key]) + ' ' + percentText(usage && usage[key]))
        .join(t('listSeparator'));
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

    // ------------------------------------------------------------ presentation

    function MeterRow(props) {
      const meter = props.meter;
      const level = levelOf(meter);
      return h(
        'div',
        { className: 'dshq-meter' },
        h(
          'div',
          { className: 'dshq-meter-head' },
          h('span', { className: 'dshq-label' }, props.label),
          h('span', { className: 'dshq-pct' }, percentText(meter)),
        ),
        h(
          'div',
          { className: 'dshq-track' },
          h('div', {
            className: 'dshq-fill',
            'data-level': level,
            style: { width: (meter ? clampPercent(meter.percent) : 0) + '%' },
          }),
        ),
      );
    }

    function DetailRow(props) {
      const meter = props.meter;
      const level = levelOf(meter);
      const notes = [];
      if (meter && meter.limited) notes.push(props.t('limited'));
      if (meter && meter.resetsAt) notes.push(props.t('resetAt', { time: formatReset(meter.resetsAt, props.locale) }));
      return h(
        'div',
        { className: 'dshq-detail' },
        h(
          'div',
          { className: 'dshq-detail-head' },
          h('span', { className: 'dshq-detail-label' }, props.label),
          h('span', { className: 'dshq-detail-pct' }, percentText(meter)),
        ),
        h(
          'div',
          { className: 'dshq-track' },
          h('div', {
            className: 'dshq-fill',
            'data-level': level,
            style: { width: (meter ? clampPercent(meter.percent) : 0) + '%' },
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
        return entry ? entry.provider : PROVIDER_IDS[0];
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
      const busyAny = busy !== undefined;

      React.useEffect(() => {
        const timer = window.setTimeout(() => {
          const empty = !Array.isArray(props.entries) || props.entries.length === 0;
          if (empty && nameRef.current) nameRef.current.focus();
          else if (dialogRef.current) dialogRef.current.focus();
        }, 0);
        return () => window.clearTimeout(timer);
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

      const startCreate = (providerId) => {
        const fallback =
          providerId ||
          (entries && entries.find((entry) => entry.id === active)?.provider) ||
          PROVIDER_IDS[0];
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
          const label = entryName(t, entry);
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
          setMessage({ kind: 'success', text: t('removed', { name: entryName(t, entry) }) });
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
      const display = entryName(t, activeEntry);
      const current = props.view && props.view.entryId === active ? props.view : undefined;
      const usage = current ? current.usage : undefined;
      const usageError = current && current.error && current.error.code !== 'not-configured' ? current.error : undefined;
      const windows = windowsOf(activeEntry && activeEntry.provider);

      const renderEntry = (entry) => {
        const isActive = entry.id === active;
        const stored = entry.source === 'stored';
        const custom = typeof entry.name === 'string' && entry.name.trim() !== '';
        const meta = custom ? t('typeName', { plan: providerName(t, entry.provider), key: entry.masked }) : entry.masked;
        const copying = busy && busy.action === 'copy' && busy.id === entry.id;
        return h(
          'div',
          { key: entry.id, className: 'dshq-entry', 'data-active': isActive ? 'true' : 'false' },
          h(
            'div',
            { className: 'dshq-entry-head' },
            h('span', { className: 'dshq-entry-name', title: entryName(t, entry) }, entryName(t, entry)),
            isActive ? h('span', { className: 'dshq-badge' }, t('activeBadge')) : null,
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
          h(
            'div',
            { className: 'dshq-details' },
            h(
              'div',
              { className: 'dshq-details-head' },
              h('span', { className: 'dshq-details-title', title: display }, display),
              activeEntry && activeEntry.name.trim() !== ''
                ? h('span', { className: 'dshq-details-note' }, providerName(t, activeEntry.provider))
                : null,
            ),
            windows.map((key) =>
              h(DetailRow, {
                key,
                label: t(WINDOW_LABEL_KEY[key]),
                meter: usage && usage[key],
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
              h('div', { className: 'dshq-section-title' }, editingId === undefined ? t('editorHeading') : t('editHeading')),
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
                h(
                  'a',
                  {
                    className: 'dshq-link',
                    href: CONSOLE_URLS[formProvider] || CONSOLE_URLS[PROVIDER_IDS[0]],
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
                  PROVIDER_IDS.map((providerId) => h('option', { key: providerId, value: providerId }, providerName(t, providerId))),
                ),
              ),
              h(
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
                  placeholder: providerName(t, formProvider),
                  title: t('nameHint'),
                  autoComplete: 'off',
                  onChange: (event) => setName(event.target.value),
                  disabled: busyAny,
                }),
              ),
            ),
            h(
              'div',
              { className: 'dshq-field' },
              h('label', { className: 'dshq-field-label', htmlFor: 'dshq-api-key' }, t('apiKey')),
              h('input', {
                id: 'dshq-api-key',
                ref: keyRef,
                className: 'dshq-input',
                type: 'password',
                value: apiKey,
                placeholder:
                  editingId === undefined
                    ? t(PROVIDER_PLACEHOLDER_KEY[formProvider] || PROVIDER_PLACEHOLDER_KEY[PROVIDER_IDS[0]])
                    : t('keepKey'),
                autoComplete: 'off',
                spellCheck: false,
                onChange: (event) => setApiKey(event.target.value),
                disabled: busyAny,
              }),
              h(
                'p',
                { className: 'dshq-hint' },
                editingId === undefined
                  ? t(PROVIDER_HINT_KEY[formProvider] || PROVIDER_HINT_KEY[PROVIDER_IDS[0]])
                  : t('editHint'),
              ),
            ),
            h(
              'div',
              { className: 'dshq-actions' },
              h('button', { type: 'button', className: 'dshq-btn', onClick: props.onClose, disabled: busyAny }, t('close')),
              h('span', { className: 'dshq-actions-spacer' }),
              h(
                'button',
                { type: 'submit', className: 'dshq-btn', 'data-variant': 'primary', disabled: busyAny },
                busy && busy.action === 'save' ? t('saving') : t('save'),
              ),
            ),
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
      const display = entryName(t, activeEntry);
      const windows = windowsOf(providerId);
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
          ? worstLevel(usage, windows)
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
      else if (usage) summary = t('summary', { provider: display, values: summaryValues(t, usage, windows) });
      else summary = t('summaryLoading', { provider: display });

      const highest = maxPercent(usage, windows);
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
        windows.map((key) => h(MeterRow, { key, label: t(WINDOW_LABEL_KEY[key]), meter: usage && usage[key] })),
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
