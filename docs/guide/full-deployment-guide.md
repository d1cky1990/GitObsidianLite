# 完整部署指南

这份指南带你从下载源码开始，一直走到：**用手机打开自己的网址，按需输入访问密码，读一篇笔记、改一处内容，并确认改动写回仓库。**

适用于 Windows 或 macOS 电脑，笔记仓库可以放在 Gitee 或 GitHub。项目代码始终从本指南给出的公开地址下载，与你的笔记放在哪家平台无关。

开始前先分清两类令牌：

- **仓库令牌**：让应用读写你的笔记，稍后填进应用配置。
- **Cloudflare 部署令牌**：只让这台电脑把应用部署到 Cloudflare，设为本机环境变量，**不填进应用配置**。

看到 **Windows** 或 **macOS** 标题时，只读自己系统的那一段；Gitee 是默认示例，用 GitHub 时再看标出的差异。任何一步失败都先停下，按提示改完再重跑，没有强行跳过的开关。

**文字为准，图为辅。** 截图只帮助认位置；平台改版后，按正文写出的入口与按钮名称寻找。

## 1. 下载源码，备好电脑

### 下载并解压

打开[项目公开仓库](https://github.com/d1cky1990/GitObsidianLite)，点击绿色 **Code** 按钮，再点 **Download ZIP**。也可以直接[下载源码 ZIP](https://github.com/d1cky1990/GitObsidianLite/archive/refs/heads/main.zip)。

![GitHub 公开仓库主页，Code 按钮展开后显示 Download ZIP](00-source-zip-download.png)

*图摄于 2026-12-27；页面实际按钮名为 Code → Download ZIP。*

解压 ZIP，进入解压后的项目目录。目录名通常是 `GitObsidianLite-main`；正确的项目根目录里能直接看到 `README.md`、`server`、`web` 和 `scripts`。后面的命令都从这个目录运行。

### 打开终端

**Windows**

1. 在资源管理器中打开刚才的项目根目录。
2. 点击资源管理器的地址栏，输入 `cmd` 并回车，就会在这个目录打开命令提示符。

**macOS**

1. 在访达中打开刚才的项目根目录。
2. 打开「终端」，输入 `cd `（`cd` 后面有一个空格），把项目文件夹拖进终端窗口，再按回车。

### 安装并核对 Node 22

从 [Node.js 官方下载页](https://nodejs.org/zh-cn/download)选择 **Node 22（22.x）** 安装。装完后关闭终端，再按上面的方法重新打开项目根目录的终端，运行：

```sh
node --version
npm --version
```

第一条应显示以 `v22` 开头的版本号，第二条也应正常显示版本号。如果系统找不到 `node` 或 `npm`，先解决 Node 安装或终端未重开的问题；部署脚本无法代替安装 Node 本身。

**走完这一步，你应该已经**：在项目根目录打开终端，Node 22 与 npm 都能运行。

## 2. 准备笔记仓库平台与仓库令牌

### 默认：用 Gitee

1. 登录 [Gitee](https://gitee.com)；没有账号就先注册并完成邮箱验证。
2. 进入 **头像 → 设置 → 安全设置 → 私人令牌 → 生成新令牌**。

![Gitee 私人令牌列表页，右上角是生成新令牌](images/01-gitee-token-list.png)

*图摄于 2026-11-28。*

3. 除默认已勾选、且不能取消的 `user_info` 外，**只再勾一个 `projects`**，然后提交。

![新建 Gitee 私人令牌时，除默认 user_info 外只勾 projects](images/02-gitee-token-scope.png)

*图摄于 2026-11-28。*

4. 令牌只显示一次，先妥善保存。稍后把它填进应用配置的 `REPO_TOKEN`。

<details>
<summary><strong>用 GitHub 当笔记仓库？看这段。</strong></summary>

1. 登录 GitHub，进入 **Settings → Developer settings → Personal access tokens → Fine-grained tokens**，生成新令牌。
2. 在 **Repository access** 中只授权目标笔记仓库；在权限中给 **Contents: Read and write**。其他权限不必添加。
3. 保存生成的令牌，稍后同样填进 `REPO_TOKEN`，并把 `REPO_PROVIDER` 设为 `github`。
4. 中国大陆网络下，打开 GitHub 网页和生成令牌可能需要代理；应用上线后的仓库访问由 Cloudflare 服务端发起。

</details>

### 接着选一种仓库情况

**我已经有仓库**

记下仓库的 owner 与仓库名，大小写与平台页面保持完全一致。仓库可以是私有仓。

如果仓库完全为空，先在里面提交一篇笔记；或者明确删掉它，再改用下面的自动新建方式。`--create-repo` 不会替一个已经存在的空仓库补示例笔记。

**我还没有仓库**

想好 owner 与仓库名，后面运行部署命令时会加 `--create-repo`。脚本会在令牌所属账号下创建私有仓，并放一篇「从这里开始」示例笔记。此时 owner 要填这个账号的用户名；名字已被占用时脚本会停下，不会自动加后缀另建一个。

**走完这一步，你应该已经**：拿到仓库令牌、owner、仓库名，并知道自己的部署命令要不要加 `--create-repo`。

## 3. 准备 Cloudflare 与部署令牌

1. 登录 [Cloudflare 控制台](https://dash.cloudflare.com)；没有账号就先注册并完成邮箱验证，免费档够用。
2. 进入头像下的 **My Profile**（新版页面叫 **User settings**）→ **API credentials → API tokens**，点击 **Create token**。

![Cloudflare 用户设置下的 API tokens 页面，右上角是 Create token](images/03-cf-api-tokens-page.png)<!-- secret-scan:allow 这里是截图文件名，不是凭据 -->

*图摄于 2026-11-28。*

3. 在模板列表选择 **Edit Cloudflare Workers**，模板会带齐部署所需权限。滚到底点 **Continue to summary → Create token**。过期时间保持默认的 **No expiration** 即可；以后随时能在同一页面撤销令牌。

![Cloudflare 模板列表，选择 Edit Cloudflare Workers](images/04-cf-token-template.png)

*图摄于 2026-11-28。*

> 不要从 **Account settings → Account API tokens** 创建。那是账号级令牌，部署工具不能直接用它确认账号。

4. 创建完成后，部署令牌只显示一次。按自己系统的方法把它设为本机环境变量。

**Windows**

在 **cmd** 中执行下面这条命令，把引号里的内容换成刚生成的令牌：

```bat
setx CLOUDFLARE_API_TOKEN "你的部署令牌"
```

设完关闭终端，再重新打开项目根目录的 cmd。不要在 PowerShell 里执行这条命令，以免令牌随命令历史落盘。

**macOS**

在默认的 zsh 终端中逐条执行。第一条执行后粘贴令牌并回车，屏幕不会显示输入内容：

```sh
read -s CLOUDFLARE_API_TOKEN
printf '\nexport CLOUDFLARE_API_TOKEN=%q\n' "$CLOUDFLARE_API_TOKEN" >> ~/.zshrc  # secret-scan:allow 只写变量名，不打印令牌
```

设完关闭终端，再重新打开并进入项目根目录。

部署令牌只放在这个环境变量里，**不要写进下一步的应用配置**。如果后面部署时提示一个令牌能进多个账号，再到 **Workers & Pages → Account details** 找到 Account ID，按上面同样的方法另设 `CLOUDFLARE_ACCOUNT_ID`，然后重开终端。

**走完这一步，你应该已经**：仓库令牌留待填写，Cloudflare 部署令牌已设进本机环境，两者没有混用。

## 4. 填唯一一份应用配置

在项目根目录的终端中复制示例配置，再用文本编辑器打开。

**Windows**

```bat
copy server\.dev.vars.example server\.dev.vars
notepad server\.dev.vars
```

**macOS**

```sh
cp server/.dev.vars.example server/.dev.vars
open -a TextEdit server/.dev.vars
```

按自己的情况填写并保存：

```dotenv
REPO_PROVIDER = "gitee"
REPO_TOKEN = "你的仓库令牌"
REPO_OWNER = "你的用户名"
REPO_REPO = "你的笔记仓库名"

# 可选：需要访问密码时，去掉下一行行首的 # 并替换占位值
# APP_PASSWORD = "你的访问密码"
```

- 用 Gitee 时 `REPO_PROVIDER` 填 `gitee`；用 GitHub 时改成 `github`。
- `REPO_TOKEN` 填第 2 步的**仓库令牌**；owner 与仓库名的大小写必须和平台完全一致。
- `APP_PASSWORD` 是手机打开网址时的访问密码。设置后，当前手机浏览器输入一次就会记住；不设置就没有访问保护，只靠不公开地址兜底，线上建议设置。
- Cloudflare 部署令牌不在这份文件里；它已经在第 3 步设为本机环境变量。

**走完这一步，你应该已经**：四项必填配置齐全，是否启用访问密码是自己明确作出的选择。

## 5. 运行部署命令

确认终端仍位于项目根目录，然后运行对应的一条命令。

**使用已有仓库：**

```sh
node scripts/deploy.mjs
```

**让脚本新建私有仓库：**

```sh
node scripts/deploy.mjs --create-repo
```

命令会依次做六件事：

1. 读取应用配置，缺少哪项就点名哪项。
2. 检查本机的 Cloudflare 部署令牌。
3. 从本机只读检查仓库：令牌是否有效、仓库是否存在、是否有写权限、默认分支是否可读。
4. 缺少前端依赖时自动安装，然后构建前端。
5. 缺少服务端部署工具时自动按项目锁定的版本安装，再推送配置并部署；第一次部署会自动创建应用，不需要另外点「建应用」。
6. 从线上地址再读一次仓库，确认云端也连得上，然后打印网址。

如果中途停下，按提示回到对应步骤修改，再运行同一条命令。已经装好的依赖不会重复安装；反复运行不会重复创建应用。网络或平台临时出错可以重跑，但没有强行跳过检查的开关。

### 新 Cloudflare 账号可能还要选一次子域

`workers.dev` 子域会进入应用网址，全球唯一，每个账号只需注册一次。可以提前在 **Workers & Pages → 右栏 Account details → Subdomain** 设置；也可以等命令提示后，把 `--subdomain 你的名字` 加到刚才那条命令末尾重跑。名字需为 2～63 位，以小写字母或数字开头，只含小写字母、数字和横线。

![Cloudflare Workers & Pages 页面，右栏 Account details 里是 Subdomain](images/05-cf-subdomain.png)

*图摄于 2026-11-28。*

### 可选：先只做到试打包

使用已有仓库时，可以运行：

```sh
node scripts/deploy.mjs --dry-run
```

它仍会读取完整配置、要求部署令牌、联网检查仓库、安装缺少的依赖并构建和试打包，**不是离线检查**；它只跳过推送配置、真实上传和线上确认。如果同时带 `--create-repo` 且仓库不存在，创建仓库这一步仍会真实发生。

**走完这一步，你应该已经**：命令完成最后的线上检查，并打印出你的应用网址。

## 6. 用手机确认真的能用

1. 用手机浏览器打开命令最后给出的网址。
2. 如果设置了访问密码，页面会先要求输入。密码正确后进入应用，这个浏览器会记住；没有设置密码就不会出现解锁框，同时也没有访问保护。
3. 打开一篇笔记，确认内容确实来自自己的仓库。
4. 做一处允许保留的小修改并保存，再点一下笔记里的勾选框；没有勾选框就先加一条。
5. 回到仓库平台刷新这篇笔记，确认修改和勾选状态都已经写回。

如果刚才让脚本自动建仓库，直接用「从这里开始」示例笔记完成检查，不必碰真实笔记。使用已有仓库时，选一篇允许用于验收的笔记。

**到这里才算跑起来**：不是电脑上出现「构建成功」，而是手机上能读、能改，改动也确实写回仓库。

> Cloudflare 平台自带的 `*.workers.dev` 地址在中国大陆长期不稳，手机日常打开可能需要代理。这是当前托管方案的访问限制，不表示令牌或配置填错。

## 7. 卡住了去哪

先按命令停下的位置回到对应步骤，改完重跑。具体故障症状、两条网络路径的区别和已知坑，统一见[开发文档的「部署卡住了」](../dev.md#部署卡住了已知的坑)；这里不再复制一份排错手册。
