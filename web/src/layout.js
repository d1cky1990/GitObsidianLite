// 一屏两栏骨架：一次性 HTML + 事件接线（#61）。
//
// 骨架只建一次：所有输入框节点（侧栏的搜索框）自始至终在 DOM 里，「有/没有」
// 的元素切 hidden，不靠增删节点——中文输入法组字时换掉 input 节点会当场断掉。
// 骨架放在 #app **之外**（main.js 仍往 #app 写现有各态内容），所以重画正文
// 永远碰不到这些常驻节点。事件接线只操作骨架层，不改 main.js 的 render。
//
// 侧栏三块内容（树 / 搜索结果 / 设置）的容器与切换都归 #61；#62/#63 只往
// 对应容器里填内容，不重做骨架、不改这里的布局函数（handoff 波次 2 约定）。
//
// 真浏览器里的侧栏开合 / 占位历史 / 返回四层，判据见票 #61 验收；本模块把
// 逻辑决策抽到 navigation.js（有单测），DOM 接线留在这里（真浏览器验）。

import { icon } from './icons.js';
import { applyTheme } from './theme.js';
import {
  SIDEBAR_BREAKPOINT, createNavState, pushSidebarPlaceholder, popSidebarPlaceholder,
  parseHash, decideBack, isNoteSwitchOnPopstate, sidebarCountsAsBackLayer,
  createSelfBackGuard,
} from './navigation.js';

export { SIDEBAR_BREAKPOINT };

// 宽屏「收起侧栏」本机记住，与窄屏滑出的开合是两件事（G-6）。
const COLLAPSED_KEY = 'gitobsidianlite.sidebar.collapsed';

/** 侧栏三块内容的名字。#62/#63 只往对应容器里填内容，切换由 showSidebarView 管。 */
export const SIDEBAR_VIEWS = ['tree', 'search', 'settings'];
const VIEW_IDS = { tree: 'tree-view', search: 'search-results', settings: 'settings-view' };

/** 一次性骨架。所有图标内联自绘，无外链、无字符/emoji 图标。 */
export function shellHtml() {
  return [
    '<aside id="sidebar" class="sidebar" hidden>',
    '  <div class="sidebar-head">',
    '    <h1 class="sidebar-title" id="sidebar-title">笔记库</h1>',
    '    <button id="search-toggle" class="icon-btn" data-shell="search" aria-label="搜索">' + icon('search') + '</button>',
    // 骨架的搜索框用独立 id（sidebar-q），与 main.js 旧列表页 listShellHtml() 里的
    // #q 不重名：那个在 #app 内会随重画被换掉，本票的常驻节点在 #app 之外，
    // renderEditor() 的整块 app.innerHTML 永远碰不到它——输入法组字不会断。
    '    <div id="search-row" class="search-row" hidden>',
    '      <input id="sidebar-q" class="search-input" type="text" placeholder="只搜标题与路径" autocapitalize="off" autocomplete="off" spellcheck="false">',
    // #69：框内清空用独立的 clear（裸叉、比 close 小一号、不套底板），与侧栏外
    // 那颗「圆盘上的 close」靠容器区分；两枚命中区不重叠（§5.3 / §8.2 定稿）。
    '      <button id="sidebar-q-clear" class="icon-btn" data-shell="clear" aria-label="清空搜索">' + icon('clear') + '</button>',
    '    </div>',
    '  </div>',
    // 三块内容共用一块滚动区，各自是一个常驻容器；切换只切 hidden，不增删节点。
    '  <div id="sidebar-content" class="sidebar-content">',
    '    <div id="tree-view" class="sidebar-view"><!-- 树：由 #62 填 --></div>',
    '    <div id="search-results" class="sidebar-view" hidden><!-- 搜索结果：由 #63 填 --></div>',
    '    <div id="settings-view" class="sidebar-view" hidden><!-- 设置：由 #63 填 --></div>',
    '  </div>',
    '  <div id="sidebar-foot" class="sidebar-foot">',
    '    <button id="btn-new" class="icon-btn" data-shell="new" aria-label="新建">' + icon('new-note') + '</button>',
    '    <button id="btn-settings" class="icon-btn" data-shell="settings" aria-label="设置">' + icon('settings') + '</button>',
    '  </div>',
    '</aside>',
    // 窄屏遮罩只覆盖露出的那 1/4（宽度由 style.css 定），点它关侧栏。
    '<div id="scrim" class="scrim" data-shell="close" hidden></div>',
    // #76：关闭键必须在顶栏**外面**。顶栏是 position:sticky + z-index:10，自成一个层叠
    // 上下文——放进去了，它自己的 z-index:40 就只在顶栏内部有效，整颗按钮压在遮罩（20）
    // 底下，真机上点下去命中的是遮罩：看着像一颗按钮，其实谁也点不到它。
    // 它是 position:fixed，位置由 CSS 算，站到哪儿都一样。
    '<button id="btn-close" class="icon-btn" data-shell="close" aria-label="关闭侧栏" hidden>' + icon('close') + '</button>',
    '<div id="main" class="main">',
    '  <header class="topbar">',
    // #68：编辑 / 冲突态左上那颗「退出编辑 / 返回」。骨架顶栏是正文唯一的一条栏，
    // 这颗按钮与 ☰ 占同一格：平时藏起来，进了编辑 / 冲突态换成它（文字与显隐由
    // main.js 的 syncEditorChrome 按 state.mode 同步，监听只绑一次）。
    '    <button id="btn-layer-back" class="topbar-text-btn" aria-label="退出编辑" hidden>‹ 退出编辑</button>',
    '    <button id="btn-open" class="icon-btn" data-shell="open" aria-label="打开侧栏">' + icon('sidebar-open') + '</button>',
    // #71：篇名左边那截父目录与它后面那道斜杠，两个独立节点、初始都 hidden
    // （文字与显隐由 syncEditorChrome 按「这篇真的打开了没」同步）。为什么斜杠
    // 单独一个节点，见 style.css 那条注释。
    '    <span class="topbar-parent" id="doc-parent" hidden></span>',
    '    <span class="topbar-sep" id="doc-sep" aria-hidden="true" hidden>/</span>',
    '    <span class="topbar-title" id="doc-title"></span>',
    '    <button id="btn-more" class="icon-btn" data-shell="more" aria-label="更多操作">' + icon('more') + '</button>',
    '  </header>',
    '  <div id="app"></div>',
    '  <footer id="edit-actions" class="edit-actions" hidden></footer>',
    '</div>',
    // 全局提示条不属于任何一栏，永远相对整个界面居中。
    '<div id="toast-host" class="toast-host"></div>',
  ].join('\n');
}

/** 幂等注入：只有 #shell 里还没有 #app 时才建骨架，返回 #app。 */
export function mountShell(host) {
  const el = host || (typeof document !== 'undefined' ? document.getElementById('shell') : null);
  if (!el) return null;
  const hasApp = typeof el.querySelector === 'function' && el.querySelector('#app');
  if (!hasApp) el.innerHTML = shellHtml();
  return typeof el.querySelector === 'function' ? el.querySelector('#app') : null;
}

/** #77 写到 :root 的 CSS 变量名：#app 按它让开底部那一块。 */
export const ACTIONS_HEIGHT_VAR = '--actions-h';

/**
 * #77：把动作区的**实测**高度写进 --actions-h，供 #app 让出底部。
 *
 * 为什么量、不写死：动作区是 position:fixed，不占文档流；它有多高取决于里面是
 * 一个按钮还是两个、底部安全区多大、字号缩放多少——写死一个数字，换个机型就会
 * 差一截（这也正是 128px 那笔旧账的来路）。收起时（hidden）量到 0，正文就整屏
 * 可用，不留一条没人用的白。
 *
 * 只写一个 CSS 变量：不 render、不换任何输入框节点（§6 第 1 条）。
 * 返回同步函数便于调用方当场补一次；没有 ResizeObserver 的老环境退化为
 * 窗口 resize 时重算，不会抛。
 */
export function trackActionsHeight(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return null;
  const host = d.getElementById('edit-actions');
  const root = d.documentElement;
  if (!host || !root || !root.style || typeof root.style.setProperty !== 'function') return null;

  const sync = () => {
    const h = typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect().height : 0;
    root.style.setProperty(ACTIONS_HEIGHT_VAR, (Number.isFinite(h) && h > 0 ? h : 0) + 'px');
    return h;
  };
  sync();

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(sync).observe(host);
  } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', sync);
  }
  return sync;
}

/**
 * 三块内容切换：只切 hidden，不增删节点（搜索框与各容器已填内容都不重建）。
 * 未知名回落到 tree。doc 可注入，便于单测。
 */
export function showSidebarView(name, doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const target = SIDEBAR_VIEWS.includes(name) ? name : 'tree';
  if (!d || typeof d.getElementById !== 'function') return target;
  for (const key of SIDEBAR_VIEWS) {
    const node = d.getElementById(VIEW_IDS[key]);
    if (node) node.hidden = key !== target;
  }
  return target;
}

/**
 * main.js 唯一的接线入口：注入骨架 → 应用主题（system 时挂系统外观监听）→
 * 侧栏开合 / 三块内容切换 / 占位历史 / 返回四层。只操作骨架层，
 * 不碰 #app 内容与勾选队列。
 *
 * deps（#72 起的两个取值器，不传就退回本模块自己的 navState 镜像）：
 *  - getOpenedPath()：正文区现在真的是哪一篇（空＝没打开笔记）
 *  - getMode()：现在是什么态（read / edit / conflict）
 * 「哪一篇开着」与「什么态」的真相在 main.js，本模块的 navState 只是镜像，
 * 可能滞后（#65 的提醒）；要据此下判断的（比如把 popstate 认成换篇）就读注入的。
 */
export function initLayout(deps = {}) {
  const app = mountShell();
  applyTheme(); // 主程序启动后读同一份记录；与 index.html 内联脚本互为镜像
  if (!app || typeof document === 'undefined') return null;

  // #77：动作区一露头 / 一改高（阅读态一颗「编辑」、编辑态两颗；加了底部安全区），
  // 就把它的高度写到 --actions-h，正文据此让位。与上面的侧栏逻辑无关、各管各的。
  trackActionsHeight(document);

  const state = createNavState();
  const openedPathOf = typeof deps.getOpenedPath === 'function' ? deps.getOpenedPath : () => state.openedPath;
  const modeOf = typeof deps.getMode === 'function' ? deps.getMode : () => state.mode;
  const isWide = () => typeof globalThis.matchMedia === 'function' &&
    globalThis.matchMedia('(min-width: ' + SIDEBAR_BREAKPOINT + 'px)').matches;
  const el = (id) => document.getElementById(id);

  let collapsed = false;
  try { collapsed = localStorage.getItem(COLLAPSED_KEY) === '1'; } catch (_) { /* 忽略 */ }
  state.sidebarOpen = isWide() && !collapsed;

  // #76：关侧栏时吃掉占位的那次 back，也会派发 popstate。用这个守卫认回自己那一下，
  // 否则它会被当成「用户按了系统返回」，把正在读的那篇一起关掉。
  const selfBack = createSelfBackGuard();

  function persistCollapsed(v) {
    try { localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0'); } catch (_) { /* 忽略 */ }
  }

  function updateVisibility() {
    const wide = isWide();
    const sidebar = el('sidebar'), scrim = el('scrim'), btnClose = el('btn-close'), shell = el('shell');
    if (sidebar) sidebar.hidden = wide ? collapsed : !state.sidebarOpen;
    if (scrim) scrim.hidden = wide || !state.sidebarOpen; // 宽屏没有遮罩
    // #69：侧栏外那把叉**只在窄屏出现**（它贴在遮罩上、只在滑出的侧栏旁才有位置）；
    // 宽屏侧栏常驻，收起走正文顶栏的「☰」（§5.2 / §7.2）。
    if (btnClose) btnClose.hidden = wide || !state.sidebarOpen;
    // 同一颗「☰」在宽屏兼作收起：文字说清楚它这一步会做什么，别留着「打开侧栏」却说反话。
    const btnOpen = el('btn-open');
    if (btnOpen) btnOpen.setAttribute('aria-label', wide && state.sidebarOpen ? '收起侧栏' : '打开侧栏');
    if (shell) shell.classList.toggle('sidebar-collapsed', wide && collapsed);
  }

  function openSidebar() {
    if (state.sidebarOpen) return;
    if (isWide()) {
      collapsed = false; persistCollapsed(false);
    } else {
      // 侧栏滑出时压一条占位历史，地址栏不变（history.state 里只放一个标记）
      const entry = pushSidebarPlaceholder(state);
      try { history.pushState(entry.historyState, '', location.href); } catch (_) {
        // 压不进去就别记这笔账（#76）：不然关侧栏时会 back() 退到别人的一条记录上
        popSidebarPlaceholder(state);
      }
    }
    state.sidebarOpen = true;
    updateVisibility();
  }

  function closeSidebar({ fromSystemBack = false } = {}) {
    if (!state.sidebarOpen) return;
    if (isWide()) {
      collapsed = true; persistCollapsed(true);
    } else if (fromSystemBack) {
      // 系统返回已经把占位吃掉，这里只配平深度，不再 history.back()
      popSidebarPlaceholder(state);
    } else if (popSidebarPlaceholder(state)) {
      // 点关闭键 / 点遮罩：把那条占位吃掉，否则按返回会出现「按了没反应」。
      // #76：这一下 back 会派发一次 popstate，先认领它，别让四层判断把它当返回。
      selfBack.arm(location.hash);
      try {
        history.back();
      } catch (_) {
        selfBack.disarm();
      }
    }
    state.sidebarOpen = false;
    updateVisibility();
  }

  updateVisibility();

  // 开合只靠按钮，不做边缘滑动。关闭键与遮罩都是 data-shell="close"。
  document.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-shell]') : null;
    if (!target) return;
    const act = target.dataset.shell;
    // 「☰」是开合同一个入口：宽屏侧栏常驻时没有别的收起键（#69），
    // 所以它按当前状态开或收；窄屏侧栏盖着正文，这颗其实点不到。
    if (act === 'open') {
      if (state.sidebarOpen) closeSidebar(); else openSidebar();
      return;
    }
    if (act === 'close') { closeSidebar(); return; }
    // 容器切换归 #61：放大镜 → 搜索结果、设置 → 设置面板（只切 hidden）
    if (act === 'search') showSidebarView('search');
    if (act === 'settings') showSidebarView('settings');
    // 内容填充与放大镜/清空叉的点滑规则由 #63、新建由 #66、更多由 #65 接这个意图
    try {
      document.dispatchEvent(new CustomEvent('ui:shell-action', { detail: { action: act } }));
    } catch (_) { /* 老环境没有 CustomEvent 就跳过 */ }
  });

  // 侧栏开着按系统返回：先收侧栏、不动笔记。侧栏没开时把四层决策派发出去，
  // 由 #64/#65 接 ui:back 去真正「关掉这篇 / 退出编辑 / 退回编辑」。
  //
  // #72：点正文双链换篇时，这个浏览器也会发一次 popstate（脾气写在 docs/dev.md 那条里）。
  // 先认一下地址栏指的是不是另一篇——是就不当返回：交给 hashchange → navigate()
  // 正常打开，绝不派发 ui:back（派发了会被判成「关掉这篇」，地址栏 replace 回根、
  // 目标篇打不开）。判定读注入的真值（开的是哪篇 / 什么态），理由见 isNoteSwitchOnPopstate。
  window.addEventListener('popstate', () => {
    // #76：这一下若是刚才那颗关闭键（或遮罩）发起的 back，就不是用户返回——
    // 直接吞掉，不进下面任何一层判断。认法见 navigation.js 的 createSelfBackGuard。
    if (selfBack.consume(location.hash)) return;
    if (isNoteSwitchOnPopstate({ openedPath: openedPathOf(), mode: modeOf() }, location.hash)) return;
    // #74：编辑 / 冲突态里侧栏不是「用户刚拉开的那一层」（窄屏锁死、宽屏常驻）。
    // 这一下若照旧当成「收侧栏」再 return，编辑态那一问会被整个吞掉——实测宽屏按返回
    // 只把侧栏收掉、笔记随之一并没了，连「放弃改动？」都不弹。判据在 navigation.js。
    if (sidebarCountsAsBackLayer({ sidebarOpen: state.sidebarOpen, mode: modeOf() })) {
      closeSidebar({ fromSystemBack: true }); return;
    }
    // #76 顺手：判据读注入的真值，别读本模块那份镜像——它只在地址栏变化时更新，
    // 「现在是什么态」从来没被同步过（恒为阅读态），照它判必把开着的那篇判成关掉它。
    const decision = decideBack({ openedPath: openedPathOf(), mode: modeOf() });
    try {
      document.dispatchEvent(new CustomEvent('ui:back', { detail: { decision } }));
    } catch (_) { /* 忽略 */ }
  });

  // 点开一篇笔记，手机上侧栏自动收（关法之三）；地址栏只跟那篇变。
  // #72：宽屏侧栏是常驻的（#69 定稿），点开一篇不该把它算成「关掉了」——窄屏才收，
  // 否则 state 说关了、侧栏还立在屏上，☰ 会变成「打开侧栏」而那一下看不出反应。
  window.addEventListener('hashchange', () => {
    const parsed = parseHash(location.hash);
    if (parsed.kind === 'note') {
      state.openedPath = parsed.path;
      if (state.sidebarOpen && !isWide()) {
        popSidebarPlaceholder(state);
        state.sidebarOpen = false;
        updateVisibility();
      }
    }
  });

  return { openSidebar, closeSidebar, showSidebarView, state };
}
