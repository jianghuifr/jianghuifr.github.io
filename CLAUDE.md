# CLAUDE.md — 本仓库铁律、构建与写作约定（任何 agent 必读）

本文件是仓库唯一的约定文件：git 铁律、目录结构、构建与体积约束、博客写作规范都在这里。
改动前通读；硬规则冲突时以本文的「铁律」与「构建」两节为准。

## 零、唯一铁律：`main` 永远只保留一个 commit

`jianghuifr.github.io` 只是一个博客网页仓库，**commit 历史没有任何保留价值**，
而历史本身就是一类真实的数据泄漏面：历史里可能残留误提交的草稿、密钥、内部
链接、临时文件、个人信息——**即使后续 commit 把它们删掉了，旧 commit 依然可达**。

因此本仓库的约定是：

> **`main` 分支永远只有 1 个 commit。任何时候都不允许出现第 2 个。**

任何 agent 在本仓库改完东西后，都必须把改动**压进那唯一一个 commit**，而不是新增
commit。历史已经被压缩过，所以这里不存在「不要重写历史」的顾虑——**重写历史正是
本仓库的明确要求**。

### 标准操作流程（日常改动）

```bash
git add -A
git commit --amend --no-edit        # 压进唯一 commit，不新增
git push --force origin main        # 强推覆盖远端
```

- **不要**用 `git commit -m "..."` 新增 commit。
- **不要** merge，**不要** rebase 出多个 commit。
- 唯一 commit 的 message 用稳定描述，不要写成流水账 changelog——它会被反复 amend。

### 新仓库 / 历史已经不止一个 commit 时

```bash
git checkout --orphan tmp-single
git add -A
git commit -m "site: jianghuifr.github.io 博客全量快照"
git branch -D main
git branch -m tmp-single main
git push --force origin main
git reflog expire --expire=now --all
git gc --prune=now
```

### 推送后必须校验

```bash
git fetch origin
git rev-list --count origin/main    # 必须输出 1，否则说明压得不干净
git ls-remote --heads origin        # 只应看到 refs/heads/main
```

### 历史已于 2026-10-11 彻底清空

仓库做过一次**删除并重建**，`refs/pull/*` 与全部旧 commit 对象都已消失：
旧 SHA 现在通过 API 返回 `422 No commit found`，`git fetch origin <old-sha>` 也取不回。

所以不要再有「反正只是个公开博客」的松懈。**一旦历史被污染，正确做法是再次重建仓库，
而不是只强推**——强推只让旧 commit 从分支上消失，服务端对象仍然可达。

重建流程（需要 `delete_repo` 权限：`gh auth refresh -s delete_repo`）：

```bash
# 0) 安全网：把当前远端完整镜像备份到仓库之外（含 refs/pull/*）
git clone --mirror git@github.com:jianghuifr/jianghuifr.github.io.git ../jhf-backup.git

# 1) 删除 + 新建同名公开仓库（保留 description / homepage）
gh repo delete jianghuifr/jianghuifr.github.io --yes
gh repo create jianghuifr/jianghuifr.github.io --public \
  --description "jianghuifr.github.io — Hexo blog (mono theme)" \
  --homepage "https://jianghuifr.github.io/"

# 2) 必须在 push 前启用 Pages，否则首次 Actions 部署会因 Pages 未开启而失败
gh api -X POST repos/jianghuifr/jianghuifr.github.io/pages -f build_type=workflow

# 3) 推唯一那个 commit
git push -u origin main --force
```

验证（旧 commit 应为 `422`，网页为 `404`，`refs/pull/*` 数量为 0）：

```bash
git ls-remote origin 'refs/pull/*' | wc -l      # 期望 0
git ls-remote --heads origin                    # 期望只有 refs/heads/main
```

若历史中确实出现过真实凭据，**必须立即轮换**——清历史不能替代轮换。

## 一、目录与内容约定

- `source/_posts/` — 已发布博客
- `source/_drafts/` — 原始对话缓存，已 gitignore，Hexo 不渲染
- `source/404.md` — 自定义 404（`permalink: /404.html`，已从 sitemap 排除）
- `source/robots.txt` — 爬虫规则（指向 `/sitemap.xml`）
- `themes/mono/` — **唯一主题**（`_config.yml` 里 `theme: mono`）
- `.local/` — **本地私有**（已 gitignore）：内部流程文档与辅助脚本。
  例如 `.local/tools/deepseek_share_to_md.py`、`.local/tools/deepseek-blog-workflow.md`。
  这类文件不参与渲染，**一律不进公开仓库**。
- **不要**新增第二个主题，也不要保留未启用主题的配置。Hexo 只会读取与当前主题
  同名的 `_config.<theme>.yml`（即 `_config.mono.yml`），其他 `_config.*.yml` 是死文件。

### Hexo 扩展点（重要）

站点根 `scripts/` 与当前主题的 `scripts/` **都会被 Hexo 当插件加载**。因此：

- 站点级过滤器要放在**主题目录**下（`themes/mono/scripts/`），不要放在站点根
  `scripts/`——后者会在换主题/多主题时产生跨主题耦合（历史上就踩过一次）。
- 现有扩展：主题内的 `register.js`（标签/分类索引、Atom 和 sitemap）、`summary.js`、
  `img-lazy.js`（图片尺寸与懒加载）和 `assets.js`（CSS/JS 内容哈希）。

## 二、依赖与构建约定

- **不要**在 `source/_posts/*.md` 里用 ASCII 字符画架构图，必须用 mermaid 围栏代码块
  （已装 `hexo-filter-mermaid-diagrams`，它只把围栏改写成 `pre.mermaid`，
  真正的渲染由 `themes/mono/source/js/code.js` 按需加载 CDN 完成；加载失败保留源码并支持重试；不存在 `mermaid.enable` 开关）。
- **front matter 的 `date` 用 `YYYY-MM-DD HH:MM:SS`，且时间不要早于 `08:00`**（建议 `12:00:00`）。
  原因：permalink 的 `:year/:month/:day` 取的是**构建进程时区**下的日期，而 `_config.yml`
  的 `timezone` 只管页面显示；`08:00` 之前的时间在 UTC 构建里会落到前一天，导致
  页面显示的日期与 URL 差一天（历史上线上就有过：显示 2026-07-29，URL 是 `/2026/07/28/`）。
  CI 里已用 `env: TZ: Asia/Shanghai` 钉住时区，这条约定是第二道保险，别再写出 `< 08:00` 的时间。
- 本地、CI 和 VS Code/Codespaces 都只用 `pnpm`，`pnpm-lock.yaml` 是唯一权威锁文件（`git ls-files` 里必须有它）。
  - 不使用 `npm install` / `npm ci`：根项目 `preinstall` 会拒绝非 pnpm 安装；
    `.npmrc` 禁止 npm 生成锁文件，`package-lock.json` / `npm-shrinkwrap.json` 不得提交。
  - 编辑器由 `.vscode/settings.json` 明确指定 pnpm；使用 `pnpm run build`、`pnpm run check`、`pnpm run server` 等命令。
  - Pages 构建上传前必须通过 `pnpm run check`，核对站内链接、元数据、静态资源内容哈希、图片尺寸、搜索、Atom 和 sitemap。
  - CI 命令是 `pnpm install --frozen-lockfile --config.strict-dep-builds=false`：
    后半截是必需的，否则 pnpm 会因为「忽略了 hexo-util 的 postinstall」直接失败退出。
  - 本地和 Pages 都从 `package.json` 的 `packageManager` 读取 pnpm 版本。CI 使用 Node 22。
  - 升级 pnpm 或修改依赖后，运行 `pnpm install --lockfile-only` 刷新 `pnpm-lock.yaml`，
    再用上面的 CI 命令验证冻结安装。锁文件也记录了 pnpm 自身的版本。

## 三、体积与信息最小化（同样是硬约束）

仓库只放「渲染站点必需的东西」，其余一律不放：

- 不引入大体积第三方 JS。站点仅使用深浅两套纯色背景，不添加壁纸轮播、背景图片、磨砂或光晕；正文图片不受限制。站点不再提供独立相册。
- 图片放 `source/images/`，**新增前先确认会被引用**；删除博客时顺手删掉其专属图片。
- 不提交 `public/`、`db.json`、`node_modules/`、`source/_drafts/`、`.local/`。

## 四、push 就等于上线

`.github/workflows/pages.yml` 在 push 到 `main` 时构建并部署到 GitHub Pages，
**部署触发条件就是 `main`**。因此：

- 强推前必须与用户确认。
- **不要**把默认分支改名为 `master`，否则 Actions 不触发、站点不再更新
  （除非同步改工作流与仓库设置）。
- 远端**不要**保留任何其他分支。分支会引用旧 commit，让本该消失的历史继续可达。
  dependabot 等自动分支必须及时删除（对应 PR 会关闭，这是预期行为）。
  本仓库**已删除 `.github/dependabot.yml`**：自动开的 PR/分支一旦在网页上 Merge，
  就会产生新 commit，直接破坏「永远一个 commit」。依赖升级请在本地改
  `package.json` 并刷新 `pnpm-lock.yaml`，再走 amend + 强推。
  注意：该文件只管**版本更新**；仓库设置里的 **Dependabot security updates** 是独立的
  开关，要彻底停掉自动 PR 需在 Settings → Code security 里另行关闭。

## 五、博客写作规范（`source/_posts/*.md`）

### 定位

- 技术笔记与参考手册：记录问题、结论、做法和边界。
- 不写教程连载、日记、变更记录、产品软文。
- 默认读者是工程师；不解释常识，不铺垫背景。

### Front matter

```yaml
---
title: 具体标题，含关键词
date: 2026-11-23 21:30:00
tags:
  - 主题
  - 技术
categories: [工具链]
---
```

- `date` 用 `YYYY-MM-DD HH:MM:SS`，时间不早于 08:00（permalink 取构建时区）。
- `categories` 从现有分类选：可观测性、AI 工程、Kubernetes、后端架构、工具链、容器、速查表。新增分类先确认。
- `tags` 通常 2–4 个，优先复用可跨文章聚合的主题；保留确有检索价值的专有名词，不为凑数量增加同义词。标签合并时同步更新 `themes/mono/tag-aliases.json`，保留旧链接跳转与搜索别名，旧标签页从 sitemap 排除。
- 文件名即 slug：小写英文 + 连字符；改名会让旧 URL 404。
- 标题具体；避免「指南 / 大全 / 详解 / 一文搞懂」这类空壳词。
- 可选 `og_image: /images/xxx.png`：正文首图是 WebP 等社交平台不一定渲染的格式时，用它指定分享卡片图（缺省取正文首图）。

### 结构

- 第一段直接给问题或结论。禁止开场：「这篇文章……」「前阵子……」「最近……」「本文……」「让我们……」。
- 默认顺序：现象 / 约束 → 结论 → 机制 → 操作 → 边界与坑。按需裁剪，不硬凑小节。
- 每节只回答一个问题；能用表格、代码、图说明的，不写长段。
- 不写重复的「总结 / 小结 / 结论」；结尾停在最后一个事实或检查清单。
- 常规篇幅 100–250 行；超过 300 行先删重复或拆篇。代码只留能跑的最小片段。
- 不写作者自己的机器配置流水账或「早期设计怎么错」；技术方案的版本演进可以写，但按当前结论组织。

### 语气

- 中性陈述，少用「我」；禁止「本文 / 这篇文章 / 笔者」。
- 不写悬念、反转、感叹句；不用「！」。
- 不写「不是 A 而是 B」的对仗；直接说 B。
- 不写「我们先……再……」「接下来……」这类流程旁白。

#### 禁用措辞

| 避免 | 改为 |
|---|---|
| 核心一句话 / 一句话说清 / 判断标准一句话 | 直接陈述 |
| 答案是 X，不是 Y | 选 X，因为…… |
| 很多人以为 / 第一反应是 / 直觉上 | 直接说实际行为 |
| 其实 / 显然 / 不难看出 | 删除 |
| 某天……直到…… | 一句话交代变更与现象 |
| 没有躺平等死 / 主动让渡 | 中性描述行为 |
| 值得 / 强大 / 优雅 / 丝滑 / 完美 | 删除，或给具体指标 |
| 首先 / 其次 / 最后（纯过渡） | 删除 |
| 综上所述 / 总而言之 | 删除 |

### 事实与示例

- 命令、版本、配置必须实测，或注明来源与快照日期。
- 示例必须标「示例」；域名用 `example.com`，仓库名、主机名脱敏。不得把示例写成「实际过程」。
- 不泄露 token、密钥、内网 IP、主机名、用户名；截图打码。
- 外部项目首次出现给官方链接（GitHub / 官网），链接要能打开。
- 引用他人结论时给出来源；不确定的内容不写。

### 排版

- 架构图、流程图用 mermaid 围栏，不用 ASCII 字符画。
- 对比、参数、选型用表格；代码块标语言；命令给必要注释。
- 图片放 `source/images/`，正文引用；删除文章时同步删除专属图片。
- 图注放在图片下方居中，不把说明文字画进图片：

```html
<figure class="post-figure">
<img src="/images/example.png" alt="说明">
<figcaption>图注</figcaption>
</figure>
```

- 行内代码前后留空格；中英文、数字之间留空格。
- 正文标题用 `##` / `###`；编号（一、二、）可选，但全篇统一。

### 提交前检查

- [ ] front matter 完整，日期不早于 08:00，分类在现有列表内。
- [ ] 标题、文件名、slug 一致；改名后确认旧链接是否接受 404。
- [ ] 所有链接可访问；图片存在且被引用。
- [ ] `pnpm run build` 和 `pnpm run check` 通过；本地 `pnpm run server` 抽查页面。
- [ ] 无密钥、内网信息；示例已脱敏。
- [ ] 无「一句话 / 答案是 / 很多人以为 / 某天」等禁用措辞。
- [ ] 改动 amend 进唯一 commit；强推前确认；推送后检查 Actions 与线上 URL。

### 参考

- 现有文章可按主题参考 Kubernetes、可观测性、工具链等目录下的近期文章。

## 六、能力边界（如实说明）

单 commit 化 + 重建仓库能保证 **GitHub 上**不再有旧历史。但它防不住仓库之外的泄漏面：

- 第三方存档（Wayback Machine、搜索引擎快照）——删 git 历史管不了，需单独申请移除；
- 历史上出现过的真实凭据——**必须立即轮换**，清历史不能替代轮换。

另外，`secret_scanning_non_provider_patterns` 与 `secret_scanning_validity_checks` 这两项
**无法通过个人账户的 API 打开**（仓库级 PATCH 静默忽略，个人账户没有组织级 code security
configuration 接口）。需要就去网页 Settings → Code security 手动开；`secret_scanning` 与
`push_protection` 是默认开启的，那两项才是关键。
