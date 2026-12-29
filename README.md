# GitObsidianLite

手机上打开浏览器，就能读、能改自己的 Obsidian 笔记，改完存回原来的仓库——不用装 App，也不把整个库同步到手机。

![GitObsidianLite：轻量化的移动端笔记仓库。不用安装 App，不做整库同步，手机随看随改，配合 Obsidian 桌面端。](docs/images/readme-hero.png)

## 它能干什么

- **按需取一篇**：只拉你点开的那一篇，不整库同步。
- **读常用格式**：双链、标签、可直接点的勾选框、Tasks 记号、图片和声明区（frontmatter）。
- **改完存回去**：直接提交回仓库。编辑期间如果别的设备改过同一篇，会先把两边摆出来给你合并，不静默覆盖。
- **管理文件**：新建、改名、移动、删除。
- **仓库自选**：Gitee 或 GitHub，一份部署连一家。
- **可选访问口令**：设了之后，输入一次就会记住；不设就没有访问保护，只能靠不公开地址兜底。

| 读一篇：保留常用 Obsidian 格式 | 找一篇：按目录浏览 |
|---|---|
| <img src="docs/images/readme-reading.png" alt="手机上的笔记阅读界面，展示标题、正文、勾选框、双链与标签" width="360"> | <img src="docs/images/readme-sidebar.png" alt="手机上的侧边栏目录界面，展示工作、学习、生活三个目录及示例笔记" width="360"> |

## 它和 Obsidian 手机版 + Git 插件怎么选

它不是 Obsidian 的替代品，更像是给现有笔记库加一个**手机上的轻量入口**。

**GitObsidianLite 更省事的地方**，是不用安装 App，也不用在手机上保存和同步整个仓库。临时看一篇、改一句，只处理当前这篇，等待和存储占用都更少。代价是要自己部署一个小服务、使用时需要联网；它没有全文搜索、离线全库，也不提供 Obsidian 的完整插件能力。

**Obsidian 手机版 + Git 插件更强的地方**，是完整笔记库就在手机上：可以离线查阅、搜索正文、使用插件，并保留 Git 的历史记录与差异查看能力。代价是整个仓库都要同步到手机；大仓库或一次更新很多文件时，等待与内存压力也会增加。Git 插件作者目前把手机端标为实验性，并单独列出了[手机端的限制](https://github.com/Vinzent03/obsidian-git#mobile-support-experimental)。

**比较顺手的搭配是：电脑上继续用 Obsidian 高频整理，手机上用 GitObsidianLite 临时看一篇、改一句。** 如果手机本来就是你的主力笔记设备，或者你离不开全文搜索、离线全库和插件，继续用 Obsidian 手机版更合适。

## 它不适合谁

- 想在手机上做**全文搜索**或批量改名的：它只搜标题与路径，正文不进手机（[为什么](docs/adr/0003-no-vault-body-on-device.md)）。
- 想当**公共服务**给别人用的：它是自托管、单用户，数据始终在你自己的仓库里。

## 怎么用

第一次部署，从下面两个入口开始。指南会带你从解压源码、准备 Node 22 和两类令牌，一直走到手机读、改、写回笔记；首页不再另列一套步骤。

- **[下载源码 ZIP](https://github.com/d1cky1990/GitObsidianLite/archive/refs/heads/main.zip)**
- **[打开完整部署指南](docs/guide/full-deployment-guide.md)**

## 文档在哪

| 想知道 | 去哪看 |
|---|---|
| 第一次部署，从下载源码到手机验收 | [完整部署指南](docs/guide/full-deployment-guide.md) |
| 本地怎么跑、怎么测、部署卡住了怎么排查 | [开发文档](docs/dev.md) |
| 为什么这样设计、接口长什么样、边界在哪 | [方案文档](docs/design/obsidian-mobile-web/spec.md) |

## 许可证

[MIT](LICENSE) © 2026 d1cky1990
