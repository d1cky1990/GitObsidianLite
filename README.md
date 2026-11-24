# Obsidian 移动端轻量同步 Web 应用

手机浏览器访问的轻量应用，通过**仓库平台的 API**（Gitee 或 GitHub，一份部署只连一家）按需拉取 / 编辑笔记并提交，替代手机端 obsidian-git 的整库拉取。

## 目录

- `server/src/core.js` — 平台无关 API 核心（藏 token、解 CORS、UTF-8 编解码）；**不认识任何一家仓库平台**
- `server/src/providers/` — 仓库平台适配层：`gitee.js` / `github.js` 各一份，两家的鉴权、端点与错误码只住在各自的文件里
- `server/src/index.js` — Cloudflare Workers 入口：`/api/*` 交给 core，其余交给静态资源（**线上与本地都走它**）
- `server/wrangler.toml` — Worker 配置：入口、静态资源目录（`web/dist`）、普通变量
- `web/` — 前端（Vite + 原生 JS + markdown-it）
- `scripts/` — 仓库工具：一条命令的部署（`deploy.mjs`）、提交前凭据检查、hook 安装
- `docs/guide/` — 要你本人点网页的那几步（注册账号、生成令牌）；截图位置已留好，图待补
- `.githooks/pre-commit` — 凭据检查的挂载点（见「提交前凭据检查」）

## 本地运行

前置：Node 22。

1. 配置后端凭据：复制 `server/.dev.vars.example` 为 `server/.dev.vars`，填 `REPO_PROVIDER`（`gitee` 或 `github`）、令牌、owner、仓库名。**这份文件同时是部署用的那一份配置**，只有一处（见「部署上线」）。
2. 起后端：`cd server && npm install && npm run dev`（默认 `http://localhost:8787`）。
3. 起前端：`cd web && npm install && npm run dev`（默认 `http://localhost:5173`，`/api` 已代理到后端）。
4. 想验证**线上形态**（前后端同进程伺服）：先 `cd web && npm run build`，再 `cd server && npm run dev` 并打开 `http://localhost:8787`。线上就是这么跑的——`web/dist` 在 `wrangler.toml` 里被当作静态资源目录。

浏览器打开 `http://localhost:5173`（或第 4 步的 `http://localhost:8787`）即可。

> 后端默认端口是 8787（`wrangler dev`）。Windows 上起不来说「端口被占用」，先用 `netsh int ipv4 show excludedportrange protocol=tcp` 看一眼是不是落在系统保留段里，再换一个：`cd server && npx wrangler dev --port 8790`。

## 测试

```sh
cd server && npm test                  # 后端：路由分工、配置报错、两家的适配层与接口面（打桩 fetch，不联网）
cd web && npm test                     # 前端：双链 / 引用解析等纯函数
node --test "scripts/**/*.test.mjs"    # 仓库工具：凭据检查的规则、部署脚本的说话方式
```

三处都是 `node --test`，没有额外测试框架。后端那两个新测试文件（`server/src/providers/providers.test.mjs`、`server/src/core.test.mjs`）**不联网**：把 `fetch` 换成桩，断言的是「发出去的 URL / 方法 / body」与「回来的状态码变成哪个词」。真平台的响应另外实测（见下面「只存在于屏幕上的那些行为」）。前端里能单测的只有不碰 DOM 的部分，所以渲染与判定被刻意抽成纯函数（`web/src/wikilinks.js`、`web/src/vault-refs.js`、`web/src/tags.js`、`web/src/task-markers.js`、`web/src/tasks-query.js`、`web/src/frontmatter.js`、`web/src/search.js`）——想给某个行为加回归测试，先看它是不是还在纯函数里。

单测盯的是纯函数；**一张票交付前还要在真语料上跑一遍**：从归档解出全库路径清单与每篇正文，`import` 被测模块**本身**整体渲染一遍，用改完的真实代码路径数结果。不要另写一份复刻被测逻辑的复算脚本——两边会一起错，而且错得看不出来。

这条吃过两次亏，两次都是「拿另一把尺子量」：`#7` 数出的「173 条目标非 `.md`」里只有 40 条真有文件；`#8` 数出的「107 条解析不到」里有 6 条落在 markdown-it 根本不渲染的缩进代码块里。**尺子必须和被测的东西在同一层**——文本层的正则数与渲染层真产出的 `<img>` 是两个数。

### 只存在于屏幕上的那些行为，怎么验

**先读远端那个仓库自己的规矩。** 那是别人的地盘，红线写在各家自己的 `AGENTS.md` 里，本项目文档说了不算、也不能推及（见根 `AGENTS.md` 的「Boundaries outside this repo」）。

渲染与交互抽不进纯函数（那部分是 DOM），所以它们**没有单测可依赖**，只能真跑一遍：起本地全栈（「本地运行」第 4 步），用真浏览器打它，远端用真仓库。光看代码不算验过——`#26` 的两条判据（「点「⋯」不会顺带打开笔记」「向下滚收起、向上滚出现」）都只能靠真点击和真滚动测出来，而且真点了一次就抓到一处「按下去什么都不发生」的死键。

- 浏览器不用装驱动：headless Chrome 加 `--remote-debugging-port`，用 Node 自带的 `WebSocket` 直连 CDP 就够了。
- **点之前用 `document.elementFromPoint` 复核坐标上真是它**。少了这一步，一个被浮层盖住的按钮会让测试点到别的东西上去，报出来的失败指向别处。
- 测完**必须清干净**：写操作是真的写到仓库里的，`finally` 里删掉测试文件，然后再回远端确认一遍。测试本身留下的 commit 删不掉（git 历史），所以临时目录要取一眼能认出来的名字。
- 量尺寸/等渲染之前先等**新的一屏**出来：只换 hash 的导航不会重新加载页面，上一屏还留在 DOM 里，量到的是上一屏的尺寸。
- **别假设「只换 `#` 后面那截」的站内跳转只发 `hashchange`**：真 Chrome 下 `location.hash = '#b'`（点正文双链、点树行也是这条路）实测事件顺序是 `["popstate","hashchange"]`，空页面上量过，不是 CDP 的怪癖。但凡代码里写「收到 `popstate` 就当用户按了系统返回」，点链接换篇那一刻就会把当前这篇关掉——`#72` 就是这样：地址栏被 replace 回根，界面落成空状态、目标篇打不开。要分辨只能比**地址栏**与**真的开着哪篇**，绝不能读事件里的 `state`：站内跳转那条历史记录没有状态标记，读它一定读成 `null`。
- **按返回时，「历史已经退了」是既成事实，弹窗拦不住它**：`#74` 的病根不是判定错，是顺序错——`popstate` 来的时候浏览器已经把历史退了一条，程序这时才问「放弃改动？」；点「取消」只让「退出编辑」这一步不走，那条已经发生的返回收不回来。所以**验「取消能保住草稿」不能只看「弹了没有」**：得在弹窗之后（或者把 `window.confirm` 换成同步探针，在它被调用的那一刻）读一次地址栏 + 编辑器 + 草稿，再看隔一会儿有没有迟到的 `hashchange` 把屏冲掉。修法本身写在 `spec.md`，这里只留这个坑。
- **占位历史会留在下面吃掉一次返回，量之前先看它**：`#74` 量窄屏三条进编辑态的路径，`history.state` 读到笔记那条下面压着 `{sidebarPlaceholder:true}`（侧栏滑出压的 / 分享链接冷启动补的根占位）。点开笔记时侧栏早就自动收起了，这条占位却还在——按一次返回不是「收侧栏」，而是直接跳到它、把地址栏带回根。凡是「按了返回却像没按」的怪事，先把 `history.state` 逐条读出来看这一层。
- **用一个内存版假后端，别拿真仓库当靶子**：静态托管 `web/dist` + 内存里的 `/api`（一份样本内容、一个版本号、一张提交记账），跑得快、写操作不留痕，也不用清场。`#27` 的勾选、`#28` 的记号、`#29` 的标签、`#30` 的声明区都这么验的，样本与脚本留在 `.scratch/`（已被 `.gitignore` 排除）。真仓库那套（「本地运行」第 4 步）留给最后一步的真机确认。
- **`.scratch/` 里的脚本解析不到裸包名**：它不在 `web/` 下，`import MarkdownIt from 'markdown-it'` 会报 `ERR_MODULE_NOT_FOUND`（Node 按**脚本自己所在目录**往上找 `node_modules`）。写成 `../../web/node_modules/markdown-it/index.mjs` 最省事。
- **拿真库当真数据量一遍时，先确认尺子和被测的东西在同一层**：`#29` 量标签时，用正则在原文上数出的条数比渲染后数出来的多一倍，多出来的全是 `### 标题` 这类被当成了标签的噪音。**import 被测模块本身、整体跑一遍再数**，两个口径对不上就一直查到对上为止——对不上的那部分往往正是规则该干的活。
- **量「收起来的 `<details>` 里那几行看不见」，别用 `getBoundingClientRect()`**：收起是靠 `::details-content { content-visibility: hidden }` 实现的，那几行**布局盒还在**（`#30` 实测 `offsetHeight` 26、rect 高 25.6），拿尺寸量会得出「明明收着却全都看得见」。用 `el.checkVisibility()`（它把 `content-visibility` 算进去）+ 折叠块自身的高度。
- **比「新旧两套渲染管线输出是否一致」时，比法本身也得同层**：`#30` 第一版拿「删掉声明块后的正文」去和「原文渲染结果」比，全线不一致——不是功能坏了，是删掉的那几行让**源文绝对行号**整体前移，而勾选框的 `data-task-line` 记的正是绝对行号。正确比法是**把那段原地挖空、行数不动**再渲染一遍。
- **单测「import 被测模块本身跑一遍」不等于应用里也这么接线**：`#8` 的图片规则要一个 `isIndexPending()`，而它读的是 `main.js` 里一个模块级变量；单测里传的是写死的 `false`，于是全都过，应用里那个变量却一直非空——**每一张库内图片都被摆成「正在确认位置」的中性占位，永远换不成真图**。`#33` 在真浏览器里打开一篇带图的笔记才看见。教训：跨模块的**接线**（谁读谁、什么时候清）没有单测可依赖，验它就得真跑一遍。
- **验「打字」要用输入法那条通路，别只用直接插入**：`#33` 用 `Input.insertText` 把「打一个字母之后输入状态还在不在」验得全绿，需求方一试还是「刚打一个字母就断」——因为中文用户走的是**组字**：整页重画把那个 `<input>` 换成新节点，组字当场被丢掉。换 `Input.imeSetComposition` 一测就现（框被换掉、`compositionend` 再不触发、接着敲的字母糊成一串）。**尺子和被测的东西在同一层**这条，在输入上也成立。
- **别在重画里换掉用户正在打字的那个 `<input>`**：光标丢不丢只是它的一个后果，根子是节点不能换。`#33` 的办法是把**侧栏**拆成「骨架（只建一次）+ 内容区（只换这块）」——搜索框、清空叉、树 / 搜索结果 / 设置三选一都常驻在骨架里，那些「有 / 没有」的元素（搜索行、清空叉、新建按钮、篇名）改成切 `hidden`，不靠增删节点。侧栏换内容、结果刷新、提示条出现都不许重建那个正在组字的 `<input>`。

## 提交前凭据检查

`scripts/check-secrets.mjs` 在 `git commit` 时扫一遍暂存内容，把误提交拦在本地。理由是**删文件 ≠ 删内容**：凭据一旦进了提交，要清干净得重写 git 历史；要是已经 push 过，还得当它已泄漏、轮换掉。

装一次：

```sh
node scripts/install-hooks.mjs
```

`core.hooksPath` 是**本地**配置、存在 `.git/config` 里、不进版本库——所以 hook 文件可以跟进仓库，但「指向它」这个动作必须每人各做一次，clone 完不装就等于没有。装没装别靠猜：

```sh
node scripts/check-secrets.mjs --status   # 未启用时退出码为 1
```

也支持手工跑：不带参数检查暂存内容（与 hook 同一入口），`--all` 检查所有可能被提交的文件（含未跟踪、不含被忽略的）。

**误报怎么办**——这层能否成立只看一件事：会不会被人主动 `--no-verify` 掉。一个误报频繁的 hook 等于没装，而且更糟：它会让人以为有防护。所以规则只拦「看起来像真值」的，文档里光出现 `REPO_TOKEN` 这类字样不算。

- 误报：该行任意位置加 `secret-scan:allow`，或把占位值改成一眼假的（`your-token`、`你的令牌`）
- 真泄漏：从改动里拿掉，改放 `server/.dev.vars`（已被 `server/.gitignore` 排除）
- 确实要绕过：`git commit --no-verify` ← 绕过的正是这一层，别当成没事

规则分三层（本机真值指纹 / 赋值形态 / 敏感词紧邻的高熵串），每层为什么这么定写在脚本头部注释里。改规则后跑一遍测试：

```sh
node --test "scripts/**/*.test.mjs"
```

## 部署上线（Cloudflare Workers）

```sh
node scripts/deploy.mjs
```

一条命令跑完，不用先建应用、也不用逐个推变量。

**前提只有两件**：

1. 一个 Cloudflare 账号（免费档够用）。
2. 本机环境变量 `CLOUDFLARE_API_TOKEN` 里放一个 API 令牌：

   ```
   setx CLOUDFLARE_API_TOKEN "..."
   ```

   在 cmd 里跑，然后**重开终端**。用 cmd 而不是 PowerShell：后者会把命令记进历史文件，令牌跟着落盘。

   这个令牌**必须是「用户级」的**：账号页的 Account API Tokens、以及对象存储（R2）那边生成的都属于「账号级」，wrangler 认不出该往哪个账号部署。在哪生成、模板选哪个，见指引；撞上了看下面「已知的坑」第一条。

这两件事都要你**本人登录后点网页**，截图与逐步说明在 [`docs/guide/manual-steps.md`](docs/guide/manual-steps.md)。本节只写本机要做什么。

**配置只有一处**：`server/.dev.vars`（从 `.dev.vars.example` 复制）。四项必填——`REPO_PROVIDER`（`gitee` 或 `github`，**没有默认值**）/ `REPO_TOKEN` / `REPO_OWNER` / `REPO_REPO`，加一个可选的 `APP_PASSWORD`。本地开发和部署读的是同一份，脚本**只挑这几项**推上去，文件里多出来的键一律不推。

> **旧变量名（`GITEE_TOKEN` / `GITEE_OWNER` / `GITEE_REPO`）已经不再认**：硬切、没有静默回落。配着旧名字跑，服务端与部署脚本都会**逐条点名**该改成哪个新名。理由见 [#17 §4](https://github.com/d1cky1990/GitObsidianLite/issues/17)——「兼容 + 提示」在这套形态里只剩两条出路：退化成静默，或者破掉「前端零改动」。

**部署令牌不进这个文件**：它只在本机环境变量里。那份文件会被整份读进应用进程（`wrangler dev` 直接读它），把不属于应用的东西放进去，等于顺手交出去。

### 这条命令会依次做什么

| 步 | 做什么 | 没过时 |
|---|---|---|
| 1 | 读 `server/.dev.vars` | 点名缺哪一项、该去哪补 |
| 2 | 查 `CLOUDFLARE_API_TOKEN` | 点名令牌没设，附去哪生成 |
| 3 | **自检**（本机 → 仓库平台）：令牌活否 / 仓库在否 / 有没有写权限 / 默认分支读不读得到 | 配置类点名改哪一项；网络类说重跑一次 |
| 4 | 构建前端（`web/dist`；缺依赖时先 `npm install`） | 给最后几行输出与手动复现的命令 |
| 5 | 推机密（`REPO_TOKEN`，设了密码再加 `APP_PASSWORD`）→ `wrangler deploy`（供应商 / owner / 仓库名跟着这条命令走） | 认得出就点名：令牌不认 / 账号不止一个 / 没连上 |
| 6 | **确认**（Cloudflare → 仓库平台）：打一次线上地址、读一次仓库最新版本 | 分清「没部署成功」与「部署成功但连不上仓库」 |

第 3 步放在开头不是随手排的：它走「本机 → 仓库平台」，五秒出结果。放在构建之后才停，就白等几分钟。

第 6 步不能省，因为它走的是**另一条网络路**——「Cloudflare → 仓库平台」。本机自检全过，不等于线上够得到仓库；这两句话说的不是一件事。

**幂等**：Workers 没有「建应用」这一步，`wrangler deploy` 第一次跑就把 Worker 建出来。紧接着再跑一次只是重新构建、重新上传，机密已存在就改值。

### 失败怎么读

两种话，对应两种动作：

- **说得清的**（令牌 / 仓库名 / 写权限 / 缺变量）→ 点名哪一项、去哪改。改完重跑。
- **说不清的**（网络 / 对方临时出错）→ 「这项没测出来，多半是网络，重跑一次」。

**没有强行部署的开关。** 这条命令包的只是几步标准步骤、不是黑盒：它每一步都以 `▸ n/6 …` 打出来，背后就是 `wrangler`（装在 `server/` 里，部署由 `wrangler deploy` 完成）。检查本身有毛病时，人看得到卡在哪一步。

### 已知的坑

一处一条，写的都是**撞上时看到的样子**——这些是 2026-10 搬到 Workers 时真撞出来的，而症状和原因通常对不上号。

- **`Authentication failed (status: 400) [code: 9106]`，打头就是 `/memberships`** → 用的是**账号级**令牌（账号页的 Account API Tokens、R2 那边生成的都算）。wrangler 部署前要先问「这个令牌属于哪个账号」，账号级令牌答不上这个问题。换成用户级令牌——生成路径见[指引](docs/guide/manual-steps.md)第 2 节，或者把账号 ID 也设上。**它不是「令牌不对」**——同一个令牌可能调别的接口是好的。
- **代码确实传上去了，却一个网址都没给** → 这个账号还没注册过 `workers.dev` 子域（每个账号只注册一次）。脚本会停下来让你加 `--subdomain 你的名字` 重跑，因为这个名字会进网址、全球唯一，只能你自己选。**别把这一步当成「部署失败」**。
- **`wrangler` 一启动就报找不到 `../web/dist`** → 静态资源目录还没有内容。先 `cd web && npm run build`；走部署脚本的话第 4 步会替你构建。
- **页面打得开，所有接口却都是 404，报错里一个字都不提路由** → `web/dist` 里出现了一个叫 `api` 的东西（多半是有人往 `web/public/` 放了同名文件，Vite 会原样复制过去）。静态资源优先匹配，`/api/*` 就被挡在门外。机制写在 `server/wrangler.toml` 的 `[assets]` 注释里，`server/src/index.test.mjs` 有一条测试守着。
- **页面打得开，界面却说「连不上服务端」** → 先别查手机网络，查**服务端到仓库那一跳**：多半是仓库平台的令牌过期或被撤销了。页面是 Cloudflare 上的静态文件、本来就不碰仓库，所以它照开；接口全挂才是真症状。2026-11 那次就是 Gitee 私人令牌到期。现在的界面会说「连不上你的仓库」并把下一步指到令牌（[#75](https://github.com/d1cky1990/GitObsidianLite/issues/75)）——**看到旧的「恢复联网后再试」，说明手机拿到的是那一版之前的代码**（刷新一次，`index.html` 每次都会跟服务器核对）。
- **电脑上正常，手机上打不开** → 这不是配置没调好，而是地址本身的脾气，见下面「自行部署须知」的「访问方式」。
- **第一次打开带图的笔记，像卡住了十几秒** → 冷启动要先拉全库名单、再逐张取图；同一篇再开是秒开。慢不构成故障（那条判据已撤销），数字记在 [#41](https://github.com/d1cky1990/GitObsidianLite/issues/41)。

### 仓库还没建？

```
node scripts/deploy.mjs --create-repo
```

脚本会在**你自己的账号下**建一个私有仓，并在仓库根放一篇示例笔记（`从这里开始.md`：标题 / 列表 / 勾选框 / 双链 / 标签各演示一遍），让第一次打开不是空白页。名字被占了就停下让你改名，**不自动加后缀**——那样会凭空多出一个仓，你自己都找不到。已有仓库不用管这个参数。

### 想先看会不会炸？

```
node scripts/deploy.mjs --dry-run
```

自检、构建、试打包，不上传、不推变量。

### 访问保护

`APP_PASSWORD`（可选）：设了之后所有 `/api` 请求要带 `X-Auth` 头，前端输一次存 localStorage。**不设就完全不鉴权**——靠「地址不公开 + 免费档没人枚举」兜底，地址一旦泄漏即等同无保护。

### 连 GitHub 当笔记仓库（另一种供应商）

**现在走通了**：`REPO_PROVIDER = "github"`，适配层在 `server/src/providers/github.js`。两家对前端是同一套接口，形态与取舍定在 [#17](https://github.com/d1cky1990/GitObsidianLite/issues/17)，实现见 [#36](https://github.com/d1cky1990/GitObsidianLite/issues/36)。

- **配置阶段要梯子一次**。`github.com`（网页、生成令牌、首次授权）在大陆不挂梯子实测不通，而 `api.github.com` 通——所以「接口回得正常」不能当作「配置这一步不用梯子」。**运行时不需要**：调用是服务端发起的，跑在云上。
- **令牌用细粒度 PAT**：只授权这个仓库的 Contents: read and write（最小权限）；经典令牌勾 `repo` 也能用，但权限更大。Gitee 那边勾的是 `projects`。
- **一份部署只连一个仓库**。想同时用 Gitee 和 GitHub 的两个笔记仓，部署两份——「前端每次请求带仓库标识」会推翻「owner / repo 固定在后端」这条安全线，代价不值。
- **搜索不碰供应商的接口**：两边都只在本机那份全库名单上搜标题与路径。GitHub 自带的代码搜索不用——它（仅默认分支、单文件 < 384 KB、10 次/分钟）并不更好，而且换个供应商就换一套搜索体验。正文搜索不做，理由见 [ADR-0003](docs/adr/0003-no-vault-body-on-device.md)。
- 两家的脾气差异（冲突、撞名、不存在的路径、删除参数位置）**全在适配层里吸收**，前端一个字不改——具体那张表见 [#17 §2](https://github.com/d1cky1990/GitObsidianLite/issues/17)，下面「写操作的脾气」只登记实测到的长相。

## 后端 API

| 方法 | 路径 | 功能 |
|---|---|---|
| GET | `/api/head` | 默认分支 + 最新 commit sha |
| GET | `/api/tree?path=` | 列目录 / 文件（**重画后可能没人再调，删不删等动工确认**：侧栏树改为从全库名单本机推，见 `docs/design/obsidian-mobile-web/spec.md` §4/§5/§6） |
| GET | `/api/tree/recursive` | 整棵树（path→blob sha） |
| GET | `/api/file?path=` | 读文件（utf8） |
| PUT | `/api/file` | 写文件（body: path/message/content/sha）。**带 sha 是改，不带是建** |
| DELETE | `/api/file` | 删文件（body: path/sha/message） |
| GET | `/api/raw?path=` | 图片 / 附件 raw |

这一面**与连哪一家无关**：`server/src/core.js` 是这一面的唯一出处，两家的差异在 `server/src/providers/` 里吸收；改接口先看 core。

### 写操作的脾气（只能实测得来，别再靠猜）

这几条都是状态码看不出来、只能实测得来的。踩过一次就会以「功能死活不对」的样子出现，所以留在这里。**两家的长相不同，但都在适配层里吸收成同一句回答**（`server/src/providers/`，形态见 [#17 §2](https://github.com/d1cky1990/GitObsidianLite/issues/17)）。

**Gitee 侧（2026-09-21 在真仓库实测）**：

- **新建与更新是两个端点。** `PUT contents` 的 `sha` 是必填（缺了回 `400 {"messages":["sha is missing","sha is empty"]}`），**新建走 `POST contents`**（无 sha，成功 201）。服务端按「body 里有没有 sha」自己选路，浏览器不必知道。
- **`400` 被三种情况共用**：缺 sha / 内容为空 / sha 对不上。**不能只看状态码**，要按措辞判——认错一个，「远端被改过」会被说成「参数不对」，而一件要用户去合并、一件是本端 bug。
- **写冲突是 `400`，不是 409**：`{"message":"Blob SHA does not match"}`，且远端内容不会被覆盖。适配层识别后统一回 409。
- **同名新建由 Gitee 挡下**：`400 {"message":"文件名已存在"}`，原文件不动。重名检查不用自己做第一道。
- **不存在的路径回 `200 + []`**（文件和目录都是），不是 404。拿状态码判存在性会全判错，只能看 body 是不是数组。
- **空内容建不出来**：`400 {"messages":["content is empty"]}`。「建一篇空笔记」写的是一个换行。
- **往还不存在的目录里建文件不用先建目录**：Gitee 顺着路径把目录带出来（201，随后 GET 就能列到）。git 里本来也没有目录这个东西。
- **`DELETE contents` 的参数在 query**（`sha` + `message`），不像 `PUT` 走 body；成功回 `200`，但 **`content` 是 `null`**——别去取 `content.sha`。

**GitHub 侧（按 REST API 2022-11-28 的规约实现，2026-10-24）**：

- **写冲突是 `409`**（不是 400）。这条最不能漏：漏判成普通失败，冲突合并界面永远不出现，用户会以为改动丢了。
- **新建与更新是同一个 `PUT`**，靠带不带 `sha` 区分；**新建撞名回 `422`**（`Invalid request. "sha" wasn't supplied.`，或 `errors[].code = already_exists`）→ 归一成「这个名字已经有了」。422 也可能是路径不合法，所以只认措辞，不认号码。
- **不存在的路径回 `404`**（Gitee 是 `200 + []`）——同一个意思，两家两个长相，适配层归一。
- **删除的参数在 body**（Gitee 在 query），成功回一个新 commit；前端只看 `{deleted:true}`。
- **鉴权走 `Authorization: Bearer` 头**，令牌不进 URL；**必须带 `User-Agent`**，缺了直接 403，而报错里不会说「缺 UA」。
- **附件回来时 `Content-Type` 是笼统的 `application/vnd.github.raw`**，连 PNG 也是（2026-10-24 实测）。原样交给浏览器，图片会当场裂开，而报错里一个字都不会提到它——所以适配层按扩展名补一次。
- **空内容按规约能建出来**（Gitee 明确不能）。应用层统一「至少写一个换行」，所以两边最终行为一致；这一条没有对真仓库实测——不需要，因为它不构成分叉。

## 自行部署须知

这是一个 **self-hosted 单用户**应用，不提供公共实例：clone 后填自己的仓库令牌部署即可，数据始终在自己的仓库里。

前置条件：
- **一个仓库平台账号 + 一个存放笔记的仓库**，二选一：
  - Gitee（公开私有都行，令牌需 `projects` 权限）
  - GitHub（令牌用细粒度 PAT，只授权该仓库的 Contents: read/write；**配置阶段要梯子一次**）
- 一台能跑 Node 22 的机器（构建前端、跑那条部署命令都要它）
- 一个 Cloudflare 账号 + 一个 API 令牌（见「部署上线」与[图文指引](docs/guide/manual-steps.md)）
- **访问方式**：`*.workers.dev` 在国内长期不稳，日常打开大概要挂着梯子。这是选这个平台时明确接受的代价（[#39](https://github.com/d1cky1990/GitObsidianLite/issues/39)），不是配置没调好

## 许可证

[MIT](LICENSE) © 2026 d1cky1990

