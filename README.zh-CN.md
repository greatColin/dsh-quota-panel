<p align="center"><img src="icon.svg" width="96" alt="dsh-quota-panel"></p>

<h1 align="center">dsh-quota-panel</h1>

<p align="center"><a href="README.md">English</a> · <b>中文</b></p>

> 在 DSH Web 界面右下角放一张浮窗，显示当前密钥所在套餐用了多少、或还剩多少钱。
> 内置 OpenCode Go、MiniMax Token Plan、DeepSeek、Moonshot、SiliconFlow、OpenRouter，
> 也可用自定义模板接入任何以 `GET` 返回额度的服务。

### 它做什么

浮窗大部分收在右侧边缘之外，只露出一个竖向把手，把手上写着密钥名和最高的已用百分比 —— 悬停或聚焦展开其余部分，
拖动把手上移下移可以换位置。每 60 秒、页面重新可见时、以及手动触发时刷新。

内置套餐：

| 套餐 | 指标 |
|---|---|
| OpenCode Go | 5 小时 / 每周 / 每月 —— 已用百分比 |
| MiniMax Token Plan（M 套餐） | 5 小时 / 每周 —— 剩余百分比 |
| DeepSeek | 账户余额，人民币或美元 |
| Moonshot / Kimi | 账户余额，人民币 |
| SiliconFlow | 账户余额，人民币 |
| OpenRouter | 密钥剩余额度与上限，美元 |

前两个报的是额度窗口，后四个报的是余额。卡片按套餐实际返回的内容渲染，
读不到数额的那一项直接不显示，而不是留一个占位符。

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

## 其他 dsh 插件

同一作者的其他 dsh 插件，安装方式都相同：

| 插件 | 作用 |
|---|---|
| [dsh-inline-html](https://github.com/greatColin/dsh-inline-html) | 把聊天里的 html 代码块直接渲染成可交互的沙箱页面。 |
| [dsh-prompt-manager](https://github.com/greatColin/dsh-prompt-manager) | 编辑真正会进入模型上下文的指令文件与技能。 |
| [dsh-screenshot-tool](https://github.com/greatColin/dsh-screenshot-tool) | 区域截图，带标注、钉图、复制与插入草稿。 |
| [dsh-token-usage](https://github.com/greatColin/dsh-token-usage) | 按会话与工作区统计每小时的 Token 消耗。 |
