// 折叠目录树（#62 实现；#61 建接口占位）。
//
// 后面五张票会照着这里的导出名 import，所以**导出名不要改**：
//   buildTree / sortEntries / refreshTree / getSelectedFolder /
//   setSelectedFolder / selectPath
// 数据源是本机那份全库名单（wikilinkIndex.notePaths），零新增取数请求。
//
// 展开规则（#78 定稿）——三句话，别再往回调：
//   1. **默认收起**。没点过的目录一律不铺子树；首屏只有顶层（870 篇的库实测：
//      全展开 916 行、46 个目录摊平，390×844 一屏约 15 行＝60 屏；「默认展开第一层」
//      也救不了，平铺 206 篇的目录一展开就全露）。
//   2. **当前这篇的路径自动铺开**。这是显示规则——每次渲染现算，不落盘、不写记录。
//   3. **点过的算数，而且压过第 2 条**。点收起就永久收起：切到同目录另一篇、
//      关掉侧栏再开，都还是收着的（代价：那篇在树里看不见，正文照常开）。
// 第 3 条曾是反过来的——「当前篇祖先强制展开」，外加把用户收起的记录删掉落盘。
// 一条显示规则被写成数据改写，手折记录就被永久抹掉了（#78 的病灶）。
// 建树 / 排序 / 缩进 / 摊平可见行 / 折叠 / 定位 / 三态 / HTML 渲染都抽成可单测的
// 纯函数；DOM 接线层注入假依赖，node 无 document 时安全退化为 no-op。

import { icon } from './icons.js';
import { isRepoAuth, REPO_AUTH_SHORT, REPO_AUTH_HINT } from './repo-auth.js';

// 模块级 controller 与未接线时的兜底值见下方「状态机与跨票接口」段。
const MD_EXT = /\.md$/i;

/** 显示名：笔记去掉 .md（与 search.js baseName 一致），文件夹用目录段名。 */
function displayName(segment, isNote) {
  return isNote ? segment.replace(MD_EXT, '') : segment;
}

/** 文件夹在前 + 名字拼音序（localeCompare，沿用目录页做法，不引拼音表）。 */
export function sortEntries(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.slice().sort((a, b) => {
    const aDir = a && a.type === 'dir' ? 0 : 1;
    const bDir = b && b.type === 'dir' ? 0 : 1;
    if (aDir !== bDir) return aDir - bDir;
    const an = a && a.name != null ? String(a.name) : '';
    const bn = b && b.name != null ? String(b.name) : '';
    return an.localeCompare(bn);
  });
}

/**
 * 从全库名单（notePaths）推嵌套树。零新增取数请求。
 * 只收 .md 笔记路径——配置 / 附件 / 脚本目录里没有笔记，因此自动消失，不用黑名单；
 * 由笔记路径反推出来的文件夹必然「子树里至少有一篇笔记」，真空文件夹根本不会出现，
 * 不为它改数据层。每层 children 用 sortEntries（文件夹在前 + 拼音序）。
 * 返回顶层节点数组（不含虚拟根行；根行由渲染层单独画，选中根＝落点仓库根）。
 * 节点：{ type:'dir'|'note', name, path, depth, noteCount, children }
 */
export function buildTree(paths) {
  const rootChildren = [];
  if (!Array.isArray(paths)) return rootChildren;
  for (const p of paths) {
    if (typeof p !== 'string' || !p || !MD_EXT.test(p)) continue;
    const segs = p.split('/').filter(Boolean);
    if (!segs.length) continue;
    let level = rootChildren;
    let prefix = '';
    for (let i = 0; i < segs.length; i++) {
      const isNote = i === segs.length - 1;
      const seg = segs[i];
      prefix = prefix ? prefix + '/' + seg : seg;
      let node = level.find((n) => n.path === prefix);
      if (!node) {
        node = {
          type: isNote ? 'note' : 'dir',
          name: displayName(seg, isNote),
          path: prefix,
          depth: i + 1,
          noteCount: 0,
          children: [],
        };
        level.push(node);
      }
      node.noteCount += 1; // 沿途每个节点都「到达」这一篇，故文件夹得到子树笔记总数
      level = node.children;
    }
  }
  function sortTree(nodes) {
    const sorted = sortEntries(nodes);
    for (const n of sorted) if (n.children.length) n.children = sortTree(n.children);
    return sorted;
  }
  return sortTree(rootChildren);
}

// --------------------------------------------------------------------------
// 状态机与跨票接口（#62 真实现）
// 纯规则层在上面；DOM 接线与本机记录都收在 createTreeController（文件末尾）。
// 这里只做「导出名 → 模块级 controller」的转发，导出名不许改（#66 会照着调）。
// --------------------------------------------------------------------------

let _ctl = null;            // initTree 注入依赖后创建
let _fallbackSelected = ''; // 未接线（node 契约测试）时也能 set/get 成对

/** main.js 唯一接线入口：注入依赖 → 建 controller → 先落加载态。 */
export function initTree(deps) {
  _ctl = createTreeController(deps);
  _ctl.onLoading();
  return _ctl;
}

/** 侧栏每次出现（手机拉开、宽屏重画）由 main.js 调：重置滚动保护并重新定位。 */
export function notifySidebarShown() {
  if (_ctl) _ctl.notifySidebarShown();
}

/** 由 #62 提供：写完文件后树就地刷新（#66 会调），不等切后台再回来。 */
export function refreshTree() {
  if (_ctl) return _ctl.refreshTree();
}

/** 选中的文件夹：新建笔记落在这里，没选中就落仓库根。 */
export function getSelectedFolder() {
  return _ctl ? _ctl.getSelectedFolder() : _fallbackSelected;
}

/** 由 #62 提供：设置选中的文件夹（点树里的文件夹时）。 */
export function setSelectedFolder(path) {
  if (_ctl) return _ctl.setSelectedFolder(path);
  _fallbackSelected = path || '';
  return _fallbackSelected;
}

/** 由 #62 提供：按「打开的那篇」在树里定位（祖先展开 / 高亮 / 滚到附近）。 */
export function selectPath(path) {
  if (_ctl) return _ctl.selectPath(path);
  return path || '';
}

// ==========================================================================
// 切片 B：可单测的纯函数 + 本机的折叠 / 选中记录
// 数据源是本机那份全库名单；这里的函数都不碰 fetch、不碰 document。
// ==========================================================================

/** 展开 / 选中记录的独立键：与 fileIndexCache.v2 的 head 无关，不随仓库版本号失效。
 *  v2 = #78 换成「明确展开 / 明确收起」两份名单；v1 只有一份「收起名单」，
 *  默认是反的（不在名单里就算展开），那份记录单独读来迁移。 */
export const TREE_STATE_KEY = 'gitobsidianlite.tree.v2';
export const LEGACY_TREE_STATE_KEY = 'gitobsidianlite.tree.v1';

const INDENTS = [12, 26, 40, 54];

/** 第 1~4 层 12 / 26 / 40 / 54px；第 5 层起固定 54px 并带折角层级记号。 */
export function indentFor(depth) {
  const d = Math.max(1, Number(depth) || 1);
  return { px: INDENTS[Math.min(d, 4) - 1], corner: d >= 5 };
}

/** 笔记路径的各级祖先目录（不含文件本身、不含根行）。 */
export function ancestorsOf(path) {
  const segs = (typeof path === 'string' ? path : '').split('/').filter(Boolean);
  const out = [];
  let acc = '';
  for (let i = 0; i < segs.length - 1; i++) {
    acc = acc ? acc + '/' + segs[i] : segs[i];
    out.push(acc);
  }
  return out;
}

/** dir 是不是 path 从根起的上级目录；根行（''）不参与折叠判定。 */
export function isAncestor(dir, path) {
  if (!dir || typeof dir !== 'string') return false;
  return typeof path === 'string' && path.startsWith(dir + '/');
}

function toSet(v) {
  if (v instanceof Set) return v;
  if (Array.isArray(v)) return new Set(v);
  return new Set();
}

function collectDirs(tree) {
  const dirs = new Set();
  (function walk(nodes) {
    for (const n of (Array.isArray(nodes) ? nodes : [])) {
      if (n && n.type === 'dir') { dirs.add(n.path); walk(n.children); }
    }
  })(tree);
  return dirs;
}

/**
 * 一个目录这一刻该不该铺开（#78）。纯函数，摊平可见行和点击判断都只走这里。
 * 顺序不能换：**收起名单压过一切**——用户点过「收起」的目录，哪怕它是当前这篇的
 * 祖先也不铺开（这是「打开那一刻展开一次、之后允许收起」里那个「之后」）；
 * 其次明确展开过的铺开；都没点过的，才按当前这篇的路径铺路。
 */
function expandedWith(dir, openDirs, closedDirs, currentPath) {
  if (!dir) return false;
  if (closedDirs.has(dir)) return false;
  if (openDirs.has(dir)) return true;
  return isAncestor(dir, currentPath);
}

/** 上面那条规则的对外形态（点击时判断「现在该切哪边」用）。 */
export function dirExpanded(dir, state) {
  const s = state || {};
  return expandedWith(
    dir,
    toSet(s.openDirs),
    toSet(s.closedDirs),
    typeof s.currentPath === 'string' ? s.currentPath : '',
  );
}

/**
 * 展开 / 收起 / 选中记录与当前全库名单对账：找不到的路径（改名 / 删除 / 换仓库）
 * 静默丢弃，不报错、不提示。跨版本留下的互斥冲突（同一目录两处都有）按「收起优先」解。
 * 返回清理后的新状态与 changed 标志（供落盘）。
 */
export function reconcileState(state, tree) {
  const dirs = collectDirs(tree);
  const openIn = toSet(state && state.openDirs);
  const closedIn = toSet(state && state.closedDirs);
  const openDirs = new Set();
  const closedDirs = new Set();
  for (const p of closedIn) {
    if (typeof p === 'string' && p && dirs.has(p)) closedDirs.add(p);
  }
  for (const p of openIn) {
    // 同一目录两处都有：收起优先，与展开规则一致（收起压过一切）
    if (typeof p === 'string' && p && dirs.has(p) && !closedDirs.has(p)) openDirs.add(p);
  }
  let selectedFolder = state && typeof state.selectedFolder === 'string' ? state.selectedFolder : '';
  let selectionMade = !!(state && state.selectionMade);
  let changed = openDirs.size !== openIn.size || closedDirs.size !== closedIn.size;
  if (selectedFolder && !dirs.has(selectedFolder)) {
    selectedFolder = '';
    selectionMade = false;
    changed = true;
  }
  return { openDirs, closedDirs, selectedFolder, selectionMade, changed };
}

function defaultTreeState() {
  return { openDirs: new Set(), closedDirs: new Set(), selectedFolder: '', selectionMade: false };
}

function readJson(storage, key) {
  let raw;
  try { raw = storage.getItem(key); } catch (_) { return null; }
  if (typeof raw !== 'string' || !raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch (_) { return null; }
  return data && typeof data === 'object' ? data : null;
}

function pathSet(v) {
  return new Set((Array.isArray(v) ? v : []).filter((p) => typeof p === 'string' && p));
}

/**
 * 读本机记录：坏值 / 非法 JSON / 读不了存储都静默回落默认（＝全收起）。
 * v2 优先；只有老记录时把那份「收起名单」搬成明确收起——语义一致，默认反过来了
 * （老版本里「不在名单里」算展开，所以老首屏全开；#78 之后没点过的一律收起）。
 */
export function loadTreeState(storage) {
  const fallback = defaultTreeState();
  if (!storage || typeof storage.getItem !== 'function') return fallback;
  const v2 = readJson(storage, TREE_STATE_KEY);
  if (v2) {
    return {
      openDirs: pathSet(v2.openDirs),
      closedDirs: pathSet(v2.closedDirs),
      selectedFolder: typeof v2.selectedFolder === 'string' ? v2.selectedFolder : '',
      selectionMade: !!v2.selectionMade,
    };
  }
  const v1 = readJson(storage, LEGACY_TREE_STATE_KEY);
  if (v1) {
    return {
      openDirs: new Set(),
      closedDirs: pathSet(v1.collapsed),
      selectedFolder: typeof v1.selectedFolder === 'string' ? v1.selectedFolder : '',
      selectionMade: !!v1.selectionMade,
    };
  }
  return fallback;
}

/** 写本机记录：单独一份、不含仓库版本号；配额 / 隐私模式抛异常时静默不炸。 */
export function saveTreeState(storage, state) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(TREE_STATE_KEY, JSON.stringify({
      openDirs: [...toSet(state && state.openDirs)],
      closedDirs: [...toSet(state && state.closedDirs)],
      selectedFolder: state && typeof state.selectedFolder === 'string' ? state.selectedFolder : '',
      selectionMade: !!(state && state.selectionMade),
    }));
    return true;
  } catch (_) { return false; }
}

/** 是否自动滚到当前篇：就绪、有打开的那篇、这次拉开期间用户没手动滚过。 */
export function shouldAutoScroll(model) {
  return !!(model && model.status === 'ready' && model.currentPath && !model.userScrolled);
}

/** HTML 转义（与 main.js 的 esc 同一套；树行名字 / 路径都过这里）。 */
function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ==========================================================================
// 切片 C：摊平可见行 + 树行 HTML + 加载三态
// ==========================================================================

/**
 * 把树摊平成可见行（第一行是根行）。展开与否只问 expandedWith（#78）：
 * 用户点过收起的不铺开、点过展开的铺开、都没点过的按当前这篇的路径铺。
 * 每行带缩进、折角记号、选中 / 当前两个独立记号、展开态。
 */
export function flattenVisible(tree, opts) {
  const o = opts || {};
  const openDirs = toSet(o.openDirs);
  const closedDirs = toSet(o.closedDirs);
  const currentPath = typeof o.currentPath === 'string' ? o.currentPath : '';
  const selectedFolder = typeof o.selectedFolder === 'string' ? o.selectedFolder : '';
  const selectionMade = !!o.selectionMade;
  const topNodes = Array.isArray(tree) ? tree : [];
  const rows = [];

  const rootNoteCount = topNodes.reduce((sum, n) => sum + (n && n.noteCount ? n.noteCount : 0), 0);
  rows.push({
    type: 'dir', name: '根目录', path: '', depth: 0, noteCount: rootNoteCount,
    indentPx: 12, corner: false,
    selected: selectionMade && selectedFolder === '',
    current: false, expanded: true, isRoot: true,
  });

  function walk(nodes) {
    for (const n of (Array.isArray(nodes) ? nodes : [])) {
      if (!n) continue;
      const ind = indentFor(n.depth);
      const expanded = n.type === 'dir' && expandedWith(n.path, openDirs, closedDirs, currentPath);
      rows.push({
        type: n.type, name: n.name, path: n.path, depth: n.depth,
        noteCount: n.noteCount,
        indentPx: ind.px, corner: ind.corner,
        selected: selectionMade && n.type === 'dir' && n.path === selectedFolder,
        current: n.type === 'note' && n.path === currentPath,
        expanded, isRoot: false,
      });
      if (n.type === 'dir' && expanded) walk(n.children);
    }
  }
  walk(topNodes);
  return rows;
}

/** 一行的 HTML。折叠箭头 / 文件夹 / 笔记图标都走 icons.js 的内联 SVG。 */
export function rowHtml(row) {
  const r = row || {};
  const isDir = r.type === 'dir';
  const cls = [
    'tree-row',
    r.isRoot ? 'is-root' : '',
    isDir ? 'is-dir' : 'is-note',
    r.selected ? 'is-selected' : '',
    r.current ? 'is-current' : '',
  ].filter(Boolean).join(' ');

  let tag, extra;
  if (isDir) {
    tag = 'button';
    extra = 'type="button" data-tree-dir="' + escHtml(r.path) + '"';
  } else {
    tag = 'a';
    extra = 'href="#/edit/' + encodeURIComponent(r.path || '') + '"';
  }
  const attrs = [
    'class="' + cls + '"',
    'style="padding-left:' + (Number(r.indentPx) || 12) + 'px"',
  ];
  if (r.current) attrs.push('data-tree-current="1"');

  // 第 5 层起：行首图标前加 6×6 折角层级记号（不是图标、不响应点击）。
  const corner = r.corner ? '<span class="tree-corner" aria-hidden="true"></span>' : '';
  const chevronBody = isDir ? icon(r.expanded ? 'chevron-down' : 'chevron-right', 12) : '';
  const chevron = '<span class="tree-chevron" aria-hidden="true">' + chevronBody + '</span>';
  const glyph = '<span class="tree-ic" aria-hidden="true">' + icon(isDir ? 'folder' : 'note', 18) + '</span>';
  const name = '<span class="tree-name">' + escHtml(r.name) + '</span>';
  const count = isDir && r.noteCount
    ? '<span class="tree-count">' + escHtml(r.noteCount) + '</span>'
    : '';

  return '<' + tag + ' ' + extra + ' ' + attrs.join(' ') + '>'
    + corner + chevron + glyph + name + count
    + '</' + tag + '>';
}

function loadingBlock(active) {
  return '<div class="tree-status tree-loading" data-tree-status="loading"' + (active ? '' : ' hidden') + '>'
    + '<p class="tree-status-title">正在读取笔记名单…</p>'
    + '<p class="tree-status-sub">首次打开整库约需几秒</p>'
    + '<div class="tree-skeleton" aria-hidden="true"></div>'
    + '<div class="tree-skeleton" aria-hidden="true"></div>'
    + '</div>';
}

function offlineBlock(active) {
  return '<div class="tree-status tree-offline" data-tree-status="offline"' + (active ? '' : ' hidden') + '>'
    + '<p class="tree-status-title">连不上服务端</p>'
    + '<p class="tree-status-sub">暂时读不到笔记名单，恢复联网后再试。</p>'
    + '<button type="button" class="tree-retry" data-tree-retry>重试</button>'
    + '</div>';
}

/**
 * 服务端连不上你的仓库（#75）：和上面那个方向相反，副文第一句就把「不是你的网络」说掉。
 * 重试照样给——换完令牌这一下就该通，不用退出去重开。
 */
function repoAuthBlock(active) {
  return '<div class="tree-status tree-repo-auth" data-tree-status="repoAuth"' + (active ? '' : ' hidden') + '>'
    + '<p class="tree-status-title">' + REPO_AUTH_SHORT + '</p>'
    + '<p class="tree-status-sub">' + REPO_AUTH_HINT + '</p>'
    + '<button type="button" class="tree-retry" data-tree-retry>重试</button>'
    + '</div>';
}

/**
 * 完整树容器。加载 / 失败 / 树行四个容器自始至终常驻同一块 .tree，按 status
 * 只切 hidden——冷启动、版本号变了全量重拉都不增删节点，不会有布局跳动。
 * 加载用静态文字 + 两条固定高度浅色占位，不闪烁、不画空树；两种失败分开说：
 * 服务端连不上（断网）/ 服务端连不上你的仓库（令牌 #75），都明说、都给重试，
 * 不说「没有笔记」、不拿过期名单硬画。
 */
export function renderTreeHtml(model) {
  const m = model || {};
  const ok = m.status === 'ready' || m.status === 'offline' || m.status === 'repoAuth';
  const status = ok ? m.status : 'loading';
  const rows = Array.isArray(m.rows) ? m.rows : flattenVisible(m.tree || [], m);
  const body = status === 'ready' ? rows.map(rowHtml).join('') : '';
  return '<div class="tree">'
    + loadingBlock(status === 'loading')
    + offlineBlock(status === 'offline')
    + repoAuthBlock(status === 'repoAuth')
    + '<div class="tree-rows"' + (status === 'ready' ? '' : ' hidden') + '>' + body + '</div>'
    + '</div>';
}

// ==========================================================================
// 切片 D：状态机 / DOM 接线（注入假依赖，node 无 document 时安全退化为 no-op）
// ==========================================================================

export function createTreeController(deps) {
  const o = deps || {};
  const doc = o.doc || (typeof document !== 'undefined' ? document : null);
  const storage = o.storage !== undefined ? o.storage
    : (typeof localStorage !== 'undefined' ? localStorage : null);
  const getNotePaths = typeof o.getNotePaths === 'function' ? o.getNotePaths : () => null;
  const reloadIndex = typeof o.reloadIndex === 'function' ? o.reloadIndex : null;
  const getCurrentNote = typeof o.getCurrentNote === 'function' ? o.getCurrentNote : () => '';

  const model = {
    notePaths: [], tree: [], status: 'loading',
    openDirs: new Set(), closedDirs: new Set(), selectedFolder: '', selectionMade: false,
    currentPath: '', userScrolled: false,
  };
  const saved = loadTreeState(storage);
  model.openDirs = saved.openDirs;
  model.closedDirs = saved.closedDirs;
  model.selectedFolder = saved.selectedFolder;
  model.selectionMade = saved.selectionMade;

  function persist() { saveTreeState(storage, model); }

  function hostNode() {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById('tree-view') : null;
  }
  function scrollerNode() {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById('sidebar-content') : null;
  }
  function paint() {
    const host = hostNode();
    if (!host) return;   // node 无 DOM：no-op
    const scroller = scrollerNode();
    const top = scroller && typeof scroller.scrollTop === 'number' ? scroller.scrollTop : 0;
    host.innerHTML = renderTreeHtml(model);
    if (scroller && typeof scroller.scrollTop === 'number') scroller.scrollTop = top;
  }
  function scrollToCurrent() {
    if (!doc || typeof doc.querySelector !== 'function') return;
    const row = doc.querySelector('[data-tree-current="1"]');
    if (row && typeof row.scrollIntoView === 'function') {
      try { row.scrollIntoView({ block: 'center' }); } catch (_) { /* 老环境忽略 */ }
    }
  }
  function autoScrollIfNeeded() {
    if (shouldAutoScroll(model)) scrollToCurrent();
  }
  function syncPaths() {
    // 数据源只有本机那份全库名单（wikilinkIndex.notePaths），零新增取数请求。
    const paths = getNotePaths();
    // 名单还没到手（不是数组）：不建树、**不对账、不落盘**。
    // 冷启动那一瞬 wikilinkIndex 还是 null，而对账会把「树里找不到的路径」当成
    // 改名 / 删除静默丢掉——拿一份还没到的名单去对账，等于把用户的记录清空并写回去。
    if (!Array.isArray(paths)) return;
    const next = paths;
    if (next === model.notePaths) return; // 同一份名单引用：不重算、不丢状态
    model.notePaths = next;
    model.tree = buildTree(model.notePaths);
    const r = reconcileState(model, model.tree);
    model.openDirs = r.openDirs;
    model.closedDirs = r.closedDirs;
    model.selectedFolder = r.selectedFolder;
    model.selectionMade = r.selectionMade;
    if (r.changed) persist();
  }
  function onLoading() {
    // 冷启动 / 版本号变了全量重拉：三个常驻容器只切 hidden，不增删节点、不闪。
    model.status = 'loading';
    paint();
  }
  function onReady() {
    syncPaths();
    model.status = 'ready';
    paint();
    autoScrollIfNeeded();
  }
  function onOffline(err) {
    // 两个方向分开说（#75）：fetch 抛错 / 5xx 是「服务端连不上」；
    // 502+repoAuth 是「服务端连不上你的仓库」——后者让人去换令牌，不是去折腾网络
    model.status = isRepoAuth(err) ? 'repoAuth' : 'offline';
    model.tree = [];          // 不画空树、不拿过期名单硬画
    model.notePaths = [];
    paint();
  }
  function refreshTree() {
    // #66 写成功后只调这里：重建全库名单并让侧栏树立刻反映新世界。
    onLoading();
    if (!reloadIndex) { onReady(); return; }
    Promise.resolve(reloadIndex()).then(() => onReady(), (err) => onOffline(err));
  }
  function getSelectedFolder() { return model.selectedFolder; }
  function setSelectedFolder(path) {
    model.selectedFolder = path || '';
    model.selectionMade = true;
    persist();
    paint();
    return model.selectedFolder;
  }
  function selectPath(path) {
    const p = typeof path === 'string' ? path : '';
    model.currentPath = p;
    if (p) {
      // 打开一篇：选中退回它所在的文件夹（F-3）
      const segs = p.split('/');
      model.selectedFolder = segs.length > 1 ? segs.slice(0, -1).join('/') : '';
      model.selectionMade = true;
    }
    // 不碰展开记录：这条路径铺不铺开是显示时现算的（#78）。
    // 这里以前会把它从「收起名单」删掉落盘——一条显示规则被写成数据改写，
    // 用户的手动收起就这么被永久抹掉了。
    persist();
    if (model.status === 'ready') { paint(); autoScrollIfNeeded(); }
    return p;
  }
  function onFolderClick(path) {
    const p = typeof path === 'string' ? path : '';
    if (p === '') {
      model.selectedFolder = '';        // 根目录行同样可选中
      model.selectionMade = true;
    } else {
      // 点一下 = 展开 / 折上切换，同时选为「选中的文件夹」——不拆成两个概念
      // （§4.1：不能让人点第二下才选中）。再点折上时选中与落点仍在这个目录。
      // 切哪边按**这一刻画出来的样子**判断，不按记录里有没有——当前路径会自动
      // 铺开，那也算「现在开着」，点一下就该收起来（#78）。
      if (dirExpanded(p, model)) {
        model.closedDirs.add(p);
        model.openDirs.delete(p);
      } else {
        model.openDirs.add(p);
        model.closedDirs.delete(p);
      }
      model.selectedFolder = p;
      model.selectionMade = true;
    }
    persist();
    paint();
  }
  function notifySidebarShown() {
    // 侧栏每次出现：一次新的拉开，重置手动滚动保护，按打开的那篇摆好。
    // 顺带从本机名单重读一次（零新增请求）：切回前台 recheckRepo() 的
    // ensureIndex({force:true}) 换了名单后，下一次拉开树就是新世界。
    // 同样不碰展开记录：用户收起的目录，关掉侧栏再开还是收着的（#78）。
    syncPaths();
    model.userScrolled = false;
    if (!model.currentPath) {
      const p = getCurrentNote();
      if (p) model.currentPath = p;
    }
    if (model.status === 'ready') paint();
    autoScrollIfNeeded();
  }
  function markUserScrolled() { model.userScrolled = true; }

  // DOM 事件接线：node 无 doc 时整段跳过；点击坐标 / 长按 / 可见视口留真浏览器验。
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', (e) => {
      const t = e && e.target;
      const closest = t && typeof t.closest === 'function' ? (sel) => t.closest(sel) : () => null;
      if (closest('[data-tree-retry]')) { refreshTree(); return; }
      const dirRow = closest('[data-tree-dir]');
      if (dirRow && dirRow.dataset) onFolderClick(dirRow.dataset.treeDir);
    });
    // 只认明确的用户滚动手势，避免程序 scrollIntoView 把自己误判成「用户滚过」。
    for (const type of ['wheel', 'touchmove']) {
      doc.addEventListener(type, markUserScrolled, { passive: true });
    }
  }

  return {
    model, onLoading, onReady, onOffline, refreshTree,
    getSelectedFolder, setSelectedFolder, selectPath,
    onFolderClick, notifySidebarShown, markUserScrolled,
    paint, syncPaths, autoScrollIfNeeded,
  };
}
