---
name: winctl-desktop
description: "看你的屏幕、点鼠标、敲键盘、开窗口、跑 PowerShell——Windows 桌面实操。默认关闭，只有你亲口说了才启用；用完截图要清。"
disable-model-invocation: true
---

# winctl-desktop

Windows 桌面实操：截屏、点按拖拽、输入、窗口管理、启动应用、跑 PowerShell。

这个 skill 只能在用户明确要求时使用（`disable-model-invocation: true`）。看到屏幕上有什么之前，先说清要做什么、会不会动到他的东西。

脚本目录（下面所有命令都在这里跑，或直接用绝对路径）：

```
C:\Users\1\.dsh\skills\winctl-desktop\scripts
```

## 1. 先确认三件事再动手

1. 要看到什么 / 要操作哪个窗口。
2. 会不会改状态：点击、输入、删文件、改配置、跑命令都属于「会变状态」。
3. 有没有只读的替代路径（读文件、查进程、看日志）能先拿到答案。

只读优先：`list_windows`、`screen_info`、`clipboard`(read)、`list_installed_apps` 随便用。一旦涉及点击/输入/启动/关闭/PowerShell，先说一句要干什么，再执行。

## 2. 基本循环

每一步都走同一个循环，不要凭记忆猜坐标：

```
看 → 判断 → 动一个动作 → 再看 → 确认结果
```

```powershell
node scripts/winctl.mjs list                                  # 有哪些工具
node scripts/winctl.mjs schema screenshot                     # 某个工具的入参
node scripts/winctl.mjs call screen_info '{}'
node scripts/winctl.mjs call list_windows '{"filter":"chrome"}'
node scripts/winctl.mjs call screenshot '{"monitor":1,"grid":true,"grid_step":200}'
```

`screenshot` 返回的图片不会进会话附件库，脚本会把它写成磁盘文件并在结果里打印路径：

```
[image] C:\Users\<you>\.dsh\winctl-shots\shot-2026-12-14T05-31-02-a1b2c.png
```

再用 `read_image` 打开那个路径看。小字看不清就传 `region_x/region_y/region_width/region_height` 只截一块，比整屏缩放清楚得多。

点之前先拿 `grid=true` 的图，图上标的才是真实屏幕坐标（多显示器可能为负）。

```powershell
node scripts/winctl.mjs call mouse_click '{"x":480,"y":320}'
node scripts/winctl.mjs call type_text '{"text":"hello","window":"记事本"}'
node scripts/winctl.mjs call hotkey '{"keys":["ctrl","s"],"window":"记事本"}'
```

带 `window` 参数的动作会在焦点拿不到时直接取消，不会敲进别的窗口——能带就带上。

## 3. 输入文字的两个通道

- 短文本：`type_text`，Unicode 注入，不受键盘布局影响。
- 超过几百字：`paste_text`，走剪贴板再 Ctrl+V，快且不丢字。注意它会覆盖剪贴板，需要保留就先 `clipboard` 读出来存着。

## 4. 危险动作

`run_powershell`、`window_action`(close)、`launch_app`、`mouse_drag` 会真实改变系统状态。执行前一句话说明要做什么、影响范围；用户没回应就不要往下猜。

`send_summary` 会把摘要发到会话外（Telegram / 邮件 / 通知），只在用户要求时用。

## 5. 收尾：清截图

截图会堆在 `~/.dsh/winctl-shots`。任务做完主动问一句要不要清，得到同意再清。

```powershell
node scripts/shots.mjs list                # 看有多少、多大、多久之前
node scripts/shots.mjs clean               # 全清
node scripts/shots.mjs clean --older 24    # 只清 24 小时前的
node scripts/shots.mjs dir                 # 打印目录
```

这些是普通文件，删掉不会破坏任何会话日志。

## 6. 会话附件别乱删

DSH 的附件库（`~/.dsh/attachments/v1`）是按 sha256 内容寻址、只增不删的，而每个会话日志都按 id 引用它们。**手工删对象 = 该会话之后每一轮都 `ATTACHMENT_NOT_FOUND`**，因为组装请求时还要重新读那张图。

所以本 skill 的截图一律落在 `winctl-shots` 普通目录，不进附件库。

历史账单已经删坏了的会话，用这个修（会先 dry run，`--apply` 才动，动之前自动留备份）：

```powershell
node scripts/prune-images.mjs --session <会话id>            # 只列出哪些图片块指向已消失的对象
node scripts/prune-images.mjs --session <会话id> --apply    # 摘掉这些块并重写日志
node scripts/prune-images.mjs --session <会话id> --apply --gc   # 顺手回收没人引用的对象
```

会话日志是多个 zstd 帧拼起来的，一次解压只出第一帧，脚本按帧遍历。改写保留 header 原字节、保留其余记录顺序，重写后先自检（header 一致、记录数一致）才替换。

## 7. 排障

- 命令超时：`winctl-mcp.exe` 冷启动要几秒，脚本默认等 180 秒；可以用 `WINCTL_TIMEOUT_MS` 调。
- 找不到可执行文件：默认找 `~/.local/bin/winctl-mcp.exe`，换位置就设 `WINCTL_MCP_EXE`。
- 截出来是黑屏或出错：当前不是交互式桌面会话（远程服务模式），没有可截的画布。
- 服务端报错信息会带在 stderr 里一并回显。
