# 安装和升级 Tap 技能与 MCP

[Tap 插件](https://github.com/LeonTing1010/taprun)包含一个 MCP 服务和三个技能。插件 0.1.3 可搭配 [npm 版 Tap CLI 0.30.5](https://www.npmjs.com/package/@taprun/cli/v/0.30.5) 使用。两者的版本号分别管理。CLI 同时提供 `tap mcp stdio`，升级后需重新连接已启动的 MCP 进程。

## Codex

确认终端能运行 Codex CLI、Node.js 和 `npx`。在终端添加 Tap 的插件市场并安装插件。

```sh
codex plugin marketplace add LeonTing1010/taprun
codex plugin add tap@taprun
codex plugin list --marketplace taprun
```

确认 `tap@taprun` 已启用，启动新的 Codex 会话。检查 `tap:setup`、`tap:capture-replay`、`tap:triggers` 三个技能，以及同一个 Tap MCP 服务提供的 `capture`、`mark`、`run`、`verify` 四个工具。先用只读样本核对结果和失败证据。

从 Git 安装的用户可以先执行 `codex plugin marketplace upgrade taprun`，再执行 `codex plugin add tap@taprun`。运行 `tap embed codex` 可查看接入说明。如果只需要使用独立 Chrome 配置的 MCP，运行 `tap embed codex --no-extension`，按提示注册一个服务，避免与插件重复。

## Claude Code

已安装插件的用户在 Claude Code 中更新插件并重新加载。

```text
/plugin update tap@taprun
/reload-plugins
```

初次安装时，确认客户端能找到 Node.js 和 `npx`。先加入市场，再安装插件。

```text
/plugin marketplace add LeonTing1010/taprun
/plugin install tap@taprun
/reload-plugins
```

插件通过 `npx -y @taprun/cli mcp stdio` 启动 MCP。首次连接可能需要下载程序。已有 Tap 服务时检查来源，避免重复添加。

| 技能 | 适用任务 | 如何确认完成 |
| --- | --- | --- |
| [setup](https://github.com/LeonTing1010/taprun/blob/main/plugins/tap/skills/setup/SKILL.md) | 配置 Chrome、处理 Windows 升级或连接问题 | 核对宿主注册、扩展、实际连接和目标账号 |
| [capture-replay](https://github.com/LeonTing1010/taprun/blob/main/plugins/tap/skills/capture-replay/SKILL.md) | 保存流程、重放、核实结果、修复错误 | 确认保存成功，核实数据或写入效果 |
| [triggers](https://github.com/LeonTing1010/taprun/blob/main/plugins/tap/skills/triggers/SKILL.md) | 在 macOS 上用 launchd 定时运行 | 核对任务已加载，并用运行 ID 和时间匹配新输出 |

## 其他客户端

CodeBuddy Code 使用相同的插件市场，安装后重启客户端。WorkBuddy 用户可查看[中文技能与接入说明](https://github.com/LeonTing1010/taprun/tree/main/workbuddy)。仅需 MCP 的客户端可用 [接入指南](https://taprun.dev/add)。例如在终端运行以下命令，按提示连接 Cursor。

```sh
npx -y @taprun/cli@latest embed cursor
```

## 检查录制进度

Tap 0.30.5 在终端提供 `--digest`、`--ops` 和 `--draft`，分别用于查看页面、批量操作和预览草稿。执行 `tap capture --help` 查看参数。录制期间的操作会立即生效。三步中如果第二步失败，`results` 只会列出前两步，第三步没有执行。先核查实际页面，再决定是否继续，避免重复提交。参见[录制示例](https://taprun.dev/capture/#live-recording)。

使用 [Playwright 模式](https://taprun.dev/add#noext)时，在同一个 MCP 进程内完成实时录制。点击按钮后，可以等待页面进入预期地址，再读取结果字段。需要读取浏览器捕获的网络响应时，请使用 Chrome 扩展。

## 需要浏览器时再配置桥接

公开 HTTP 接口可直接读取。要使用 Chrome 标签页，请在目标配置文件中安装 [Taprun 扩展](https://chromewebstore.google.com/detail/tap/llcidejeoobdegbkolbjhfoeckphldce)，由用户检查并批准权限。

Windows x64 需要 Chrome、Windows PowerShell 和 Tap 0.30.4 或更高版本。升级后保留扩展，用运行 Chrome 的系统账号重新执行 `bridge setup`，刷新当前用户已注册的宿主。0.30.5 将 Windows 监听进程的启动等待上限调整为 15 秒。如果系统提示文件占用，先保存浏览器里的工作，退出 Chrome，重新执行安装命令后再打开 Chrome。PowerShell 可直接使用以下命令。

```powershell
npx.cmd -y @taprun/cli@latest --version
npx.cmd -y @taprun/cli@latest bridge setup
```

打开扩展，必要时点击 **Retry**，再检查完整连接。

```powershell
npx.cmd -y @taprun/cli@latest embed --verify
```

macOS 和 Linux 在终端注册宿主。

```sh
npx -y @taprun/cli@latest bridge setup
```

打开目标 Chrome 配置文件的扩展弹窗后，检查连接。

```sh
npx -y @taprun/cli@latest embed --verify
```

多配置文件、受管设备等问题见 [Windows 安装与升级](https://taprun.dev/install#windows)。不要把密码、Cookie 或验证码写进流程或诊断记录。Windows 的 Chrome 支持不包含定时调度。

## 给 Agent 的验收步骤

1. 仅在用户要求的范围内接入和执行。查看 MCP 握手版本与 `capture`、`verify`、`mark`、`run` 四个工具，用 `resources/list` 列出站点，依次读取 `tap://site/{site}` 和匹配的 `tap://{site}/{name}`。
2. `capture({url})` 是探查。返回 `saved:false`、`flow:null` 时没有保存流程。需要录制浏览器任务时使用 `capture({url,live:true})`，保留 `live_session`，逐步检查操作，预览 `draft` 后再 `freeze`。核对 `saved:true` 并回读保存结果。也可从[公开的只读流程](https://taprun.dev/capture/)开始。
3. `verify` 的 `live` 只说明观测步骤正常。读取时检查 `state`、`read.outcome`、`read.check`、字段完整性、目标身份及 `read.observed_at`。缺少验收条件时独立核对实际数据。即使 HTTP 200 或执行已提交，[微信验证页也不能当正文交付](https://taprun.dev/#demo)。
4. 写入前确认授权，之后通过目标记录核实效果。遇到 `intent_uncertain`，先用 `tap mark <site>/<name> <key> --probe` 只读核对。结果仍不明就保留未决，避免重复提交。
5. 修复后复测正确对象、错误对象和不完整内容。分别报告执行、业务验收和多次运行的结果。估算节约时扣除失败回退、人工复核和维护成本。
