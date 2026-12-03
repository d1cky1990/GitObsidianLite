# 要你本人点网页的几步（图文指引）

这份只讲**必须你亲手做、脚本代替不了**的事：注册账号、生成令牌。怎么用（三样前提、一条命令）在 [README 的「怎么用」](../../README.md#怎么用)；失败了怎么读在[开发文档](../dev.md)的「部署卡住了」——这里不复述，两处副本必然漂移。

**文字为准，图为辅。** 平台一改版截图就过期，所以每一步先写清「认哪几个字样」，图只是帮你对上号。

- **图摄日期**：2026-11-28（之后的改版若让图和页面对不上，以文字里的字样为准）
- **公开仓库**：图里不出现账号名 / 组织名 / 仓库名，令牌值一律遮掉

## 从头到尾的顺序

1. 有 Gitee（或 GitHub）账号 + 一个放笔记的仓库 → 生成**私人令牌**（第 1 节）
2. 有 Cloudflare 账号 → 生成**API 令牌**（第 2 节）
3. 新账号才需要的：`workers.dev` 子域（第 3 节）
4. 回 README 跑那条部署命令。终点是**手机打开网址看到笔记**，不是「本机跑起来了」

---

## 1. Gitee 账号与私人令牌

**要什么**：一个 Gitee 账号，和一个放笔记的仓库；仓库可以是私有仓。

**在哪做**：

- 没有账号 → `gitee.com` 注册，邮箱验证。
- 没有仓库 → **这一步不用手动建**。部署命令带 `--create-repo` 时会替你在自己账号下建私有仓，并放一篇示例笔记（见 README「怎么用」里那两条命令）。
- 生成令牌 → 登录后点**头像 → 设置 → 安全设置 → 私人令牌 → 生成新令牌**。页面上认「私人令牌」「生成新令牌」这几个字样；菜单改版时按这两个词找。左边菜单里「安全设置」那一组底下就是「私人令牌」。

![私人令牌列表页：右上角橙色的「生成新令牌」](images/01-gitee-token-list.png)

**要点什么**：除了默认已勾上、且灰掉不能取消的 `user_info`，**只再勾一个 `projects`**。别的不用给。

![新建令牌时，除默认的 user_info 外只勾 projects](images/02-gitee-token-scope.png)

**填进去的值从哪来**：提交后**只显示一次**，先粘到记事本。它就是 `server/.dev.vars` 里 `REPO_TOKEN` 的值；同一份文件里还要写 `REPO_PROVIDER = "gitee"`、`REPO_OWNER`（你的 Gitee 用户名）与 `REPO_REPO`（笔记仓库名，**大小写敏感**）。这份文件怎么弄见 README 的「怎么用」。

> **用 GitHub 当笔记仓库的话**：换的是这一步——登录 github.com → Settings → Developer settings → Personal access tokens → **Fine-grained tokens**，只授权那个笔记仓、权限给 `Contents: read and write`，然后照上面填 `REPO_TOKEN`，并把 `REPO_PROVIDER` 写成 `github`。**这一步要梯子**（`github.com` 不挂梯子打不开，而应用运行时不经过它）。这条路只给文字、不配图——它是旁路，照页面文字点就够了。

**填完怎么验证**：不用自己写请求。部署命令第 3 步会拿这份配置去问对应的平台（四项只读检查，清单见[开发文档](../dev.md)的步骤表）。全过就说明这几项都是对的。

---

## 2. Cloudflare 账号与 API 令牌

**要什么**：一个 Cloudflare 账号（免费档够用），加一个**用户级** API 令牌。

**在哪做**：

- 没有账号 → `dash.cloudflare.com` 注册、邮箱验证。这一步要能打开这个域名，大陆网络下可能得挂一次梯子。
- 生成令牌 → 登录后点**头像 → My Profile**（新版页面叫 **User settings**），左边选 **API credentials → API tokens**，再点右上角 **Create token**。

![Cloudflare 的 API 令牌页：右上角那个蓝色按钮就是新建](images/03-cf-api-tokens-page.png)

**要点什么**：模板已经带好了权限，不用自己加——在紧接着的模板列表里选 **Edit Cloudflare Workers**（13 permissions），再滚到底点 `Continue to summary` → `Create token`。

> **别用错页面**：左边往下滚还有一组 **Account settings → Account API tokens**，那一组是「账号级」令牌，`wrangler` 用不了它（撞上的样子与出路见[开发文档](../dev.md)「部署卡住了」第一条）。认准在 **User settings** 下面的那个 `API tokens`。

![模板列表里选 Edit Cloudflare Workers](images/04-cf-token-template.png)

**过期时间**：留在默认的 `No expiration` 就行——需要时随时能在同一个页面撤掉。

**填进去的值从哪来**：创建完**只显示一次**，先粘到记事本。它不进配置文件，而是本机环境变量 `CLOUDFLARE_API_TOKEN`——怎么设（在哪个终端里设、为什么设完要重开）、设完怎么确认，见 README「怎么用」的前提第 2 条。

**填完怎么验证**：部署命令第 2 步会再查一次，没设或设错就点名，并告诉你回哪个页面重新生成。

---

## 3. （顺带）`workers.dev` 子域，只有新账号会撞上

新账号第一次部署时，代码会传上去，却拿不到网址——缺的是一个一次性的名字：子域。它会进网址、全球唯一，所以脚本不替你编。

- 想先设好：控制台 **Workers & Pages → 右栏 Account details 里的 Subdomain**（后面跟着一支铅笔），点进去自己起一个。
- 想等它撞上来：部署命令会停下来，让你加一个参数重跑；参数怎么加照它的原话做（命令本身见 README）。

![右栏 Account details 里的 Subdomain，点铅笔起名字](images/05-cf-subdomain.png)

**怎么验证**：部署结束时打出来的网址形如 `https://<worker 名>.<子域>.workers.dev`，浏览器打得开就是有了。

---

## 做完之后

1. 回 [README 的「怎么用」](../../README.md#怎么用)，跑那条命令。
2. 它结尾会给你一个网址。**手机打开它**：读一篇、改一篇、点一下勾选框。到了这一步才算「跑起来」——本机跑通只算排错的手段。
3. 手机上照旧要挂着梯子，原因写在 README「怎么用」最后那段（地址本身的脾气，不是配置问题）。
