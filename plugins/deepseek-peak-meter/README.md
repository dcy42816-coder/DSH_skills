# @xiaoyu/dsh-peak-meter · DeepSeek API 峰谷看板

DSH Web GUI 的输入框下方会多一颗小胶囊：一眼看出 DeepSeek API 现在是**峰时**还是**谷时**。点开是鲸鱼娘卡片——立绘、倒计时、24 小时时段条和当前两档模型的费率。

## 它显示什么

- **状态**：峰时（原价）/ 谷时（5 折），胶囊左侧是鲸鱼娘 Q 版头像。
- **倒计时**：距下次切换还有多久，以及切换后是几点（如“周一 09:00”）。
- **时段条**：今天 00:00–24:00（北京时间）的峰谷分布 + 当前时刻指针；周末和法定节假日整条都是谷时。
- **价格**：`deepseek-flash`、`deepseek-v4-pro` 当前的缓存命中 / 缓存未命中输入 / 输出价格（美元 / 百万 token），附官方定价页链接。
- **立绘**：谷时是白天/夜晚两套背景下的鲸鱼娘；峰时换成抱着账本那张。

## 峰谷规则

按官方定价页（2026-11 快照）实现：

- 峰时：工作日 UTC 01:00–04:00、06:00–10:00，也就是北京时间 **09:00–12:00、14:00–18:00**。
- 其余时间全部是谷时：夜间、午休空档、**周末全天**、**中国法定节假日全天**。
- 谷时费率正好是峰时的一半。

法定节假日内置了 2026 年的国务院通知（国办发明电〔2025〕7号），在 `src/client.template.js` 的 `HOLIDAY_RANGES` 里；明年通知出来后在两行注释处按格式补 `['YYYY-MM-DD','YYYY-MM-DD']` 即可。周末不需要列，代码按星期判断。

价格同样写在该模板顶部的 `PRICING` 与字典里的 `prices.snapshot`，官方调价后改这两处。

## 结构

```
src/client.template.js   可编辑源码（逻辑 + 组件 + 中英字典，立绘位置是占位符）
assets/off.webp          谷时立绘
assets/peak.webp         峰时立绘
assets/face.png          胶囊头像（也是插件图标）
dev-tools/build-client.mjs   把立绘以 base64 注入模板，生成 client.js
dev-tools/copy-art.mjs       从本机已装的 maid-atelier 皮肤里复制立绘与许可文件
dev-tools/sizes.mjs          列出候选素材尺寸（开发用）
client.js                生成产物，浏览器实际加载的文件（不要手改）
index.js                 Host 半边，空 apply()
cordis.patch.yml         往 profile 插入 deepseek-peak-meter 一行
locale/*.json            插件管理器里的标题与描述
tests/logic.mjs          峰谷计算回归测试
tests/smoke.mjs          模块加载 + 字典 + slot 注册测试
```

改完 `src/client.template.js` 或换图后执行：

```powershell
node dev-tools/copy-art.mjs     # 仅换图时需要
node dev-tools/build-client.mjs
node tests/logic.mjs
node tests/smoke.mjs
```

然后刷新 DSH 网页让浏览器加载新的 `client.js`。

## 素材与许可（重要）

**代码**：本插件自己的代码按 MIT 使用。

**立绘**：来自社区项目 [Small-tailqwq/dsh-deep-whale](https://github.com/Small-tailqwq/dsh-deep-whale) 的 `maid-atelier` 皮肤，**美术素材为 CC BY-NC-SA 4.0**（署名 / 非商业 / 相同方式共享），不是 MIT：

- 鲸鱼娘角色原案：**上善** — https://www.pixiv.net/users/62155430
- DeepSeek 元素女仆化二创：**zipzip** — https://www.pixiv.net/users/18604994（GPT Image 2 生成）
- 本插件所用素材：**Small-tailqwq** 的 `maid-atelier` 皮肤（AI 生成 / AI 辅助）

完整署名链见 [`NOTICE-ARTWORK.md`](NOTICE-ARTWORK.md)，许可全文见 [`LICENSE-ARTWORK`](LICENSE-ARTWORK)，素材对应关系见 [`ARTWORK-PROVENANCE.json`](ARTWORK-PROVENANCE.json)。本插件是个人本地使用（`private: true`，未发布）；若要分发，必须按 CC BY-NC-SA 4.0 保留署名、仅限非商业、并以相同方式共享美术部分。

## 安装 / 卸载

已注册为当前 web profile 的 bundle（`~/.dsh/profiles/web/package.json` 的 `dsh.profile.bundles` 里能看到 `@xiaoyu/dsh-peak-meter`），本地目录以 link 方式安装。卸载用 `plugin_manager remove_bundle`，或删掉 profile 里的 bundle 条目。
