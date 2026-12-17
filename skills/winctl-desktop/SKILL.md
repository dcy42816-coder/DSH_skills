---
name: winctl-desktop
description: "Windows 桌面实操：截屏、鼠标键盘、窗口、启动应用、PowerShell。只有用户明确要求时才用；用完截图要清。"
disable-model-invocation: true
---

# winctl-desktop

winctl 目前是常驻 MCP（`mcp__winctl__*` 工具），所以调用是即时的，没有冷启动开销。

**什么时候能用：只有用户明确说要操作桌面时才用。** 用户没提就别碰这些工具。只读优先（`screen_info`、`list_windows`、`clipboard` 读）；一旦涉及点击、输入、启动、关闭、`run_powershell`，先说一句要做什么。

调用基本循环：看 → 判断 → 动一个动作 → 再看。点之前用 `grid=true` 截图拿真实坐标；带 `window` 参数的动作会在焦点拿不到时取消，不会敲错窗口。

截图会进入 DSH 附件库（`~/.dsh/attachments/v1`），**不要手工删对象**，否则会话会 `ATTACHMENT_NOT_FOUND`。任务做完主动问用户要不要清；用户同意后按需处理：

```powershell
node C:\Users\1\.dsh\skills\winctl-desktop\scripts\prune-images.mjs --session <会话id> --apply
```
