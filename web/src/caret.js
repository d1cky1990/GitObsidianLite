// 光标跟随（#79）。
//
// 键盘顶上来时，编辑框由布局压矮（#77 那套让位：--actions-h + --vv-inset 撑住
// #app 底部，编辑框吃剩下那块）。**框内的滚动位置不在那套让位里**：高度变小
// 只是把可见窗口变短，scrollTop 留着原值，原先看得见的底部就被切到窗口外了。
// 光标正好在那儿，于是看上去像「键盘盖住了光标」——其实是光标被裁到框外面。
//
// 浏览器只在它自己发起的输入 / 点选里顺手把光标滚进视野；我们自己改 CSS 把框
// 压矮，它不会补这一次。所以这里补：框高（或宽）一变，就把框内滚动位置挪一点，
// 让光标留在可见窗口里；本来就在视野里就一个像素都不动。
//
// **只改 scrollTop。不碰选区、不碰节点。** 输入法组字中改选区会当场把组字打断
// （#33 踩过：节点被换、组字被丢，敲出来的字母糊成一串），换节点同理。滚一下
// 是安全的，改 selection 不是。
//
// 量光标位置用的是「镜像」：临时造一块和编辑框同字体、同内边距、同宽、同样软换行
// 的隐形 div，把「光标之前的正文」铺进去，末尾插一个零宽定位点，读它落在哪一行。
// 这块影子元素 position:fixed、量完立刻摘掉，不进文档流、不改页面高度。这是浏览器
// 给的唯一一条「按真实排版量位置」的路——光靠数换行符会在软换行的地方算错。

/** 光标离框边留的呼吸量：贴着边看不出光标在哪儿，留一行不到的一点。 */
export const CARET_MARGIN = 24;

/**
 * 纯计算：要让光标留在可见窗口里，框内滚动位置该是多少。
 *
 *  - 已经在窗口里（上下都留够 margin）→ 返回 null，一个像素都不动；
 *  - 光标在窗口下方 → 往下滚到「光标底 + margin」刚露出来；
 *  - 光标在窗口上方 → 往上滚到「光标顶 − margin」。
 *
 * 结果夹在 [0, scrollHeight − clientHeight] 里；与当前位置差不到 1px 也算不动
 * （避免亚像素来回抖）。
 */
export function scrollTopToReveal({
  caretTop, caretHeight = 0, scrollTop = 0, clientHeight, scrollHeight, margin = CARET_MARGIN,
} = {}) {
  if (!Number.isFinite(caretTop) || !Number.isFinite(clientHeight) || clientHeight <= 0) return null;
  const h = Number.isFinite(caretHeight) && caretHeight > 0 ? caretHeight : 0;
  const top = Number(scrollTop) || 0;
  const max = Math.max(0, (Number.isFinite(scrollHeight) ? scrollHeight : 0) - clientHeight);
  const m = Number.isFinite(margin) && margin >= 0 ? margin : 0;

  const needBottom = caretTop + h + m; // 光标下方还想要的量
  const needTop = caretTop - m;        // 光标上方还想要的量
  let next = null;
  if (needBottom > top + clientHeight) next = needBottom - clientHeight;
  else if (needTop < top) next = needTop;
  if (next === null) return null;

  next = Math.min(max, Math.max(0, next));
  return Math.abs(next - top) < 1 ? null : next;
}

/**
 * 光标那一行在框内容里的位置（{ top, height }，与 scrollTop 同一个坐标系）。
 * 量不到（没有 document / 没有布局）时返回 null。
 */
export function caretBox(ta, doc) {
  const d = doc || (ta && ta.ownerDocument) || (typeof document !== 'undefined' ? document : null);
  const win = d && d.defaultView;
  if (!ta || !d || !win || typeof win.getComputedStyle !== 'function') return null;
  if (typeof ta.value !== 'string') return null;

  const cs = win.getComputedStyle(ta);
  // 选区反向时「光标」在开头那一头；没有选区就是插入点本身。
  const pos = ta.selectionDirection === 'backward' ? ta.selectionStart : ta.selectionEnd;
  const at = Number.isInteger(pos) ? pos : ta.value.length;

  const mirror = d.createElement('div');
  const st = mirror.style;
  st.position = 'fixed'; // 不进文档流、不撑页面高度（#77 才刚把多余可滚量清掉）
  st.top = '0';
  st.left = '0';
  st.visibility = 'hidden';
  st.overflow = 'hidden';
  st.margin = '0';
  st.borderStyle = 'none';
  st.boxSizing = 'border-box';
  st.whiteSpace = 'pre-wrap';    // 与 textarea 的软换行同一套
  st.overflowWrap = 'break-word';
  st.fontFamily = cs.fontFamily;
  st.fontSize = cs.fontSize;
  st.fontWeight = cs.fontWeight;
  st.fontStyle = cs.fontStyle;
  st.fontVariant = cs.fontVariant;
  st.lineHeight = cs.lineHeight;
  st.letterSpacing = cs.letterSpacing;
  st.textTransform = cs.textTransform;
  st.padding = cs.padding;
  st.width = (Number(ta.clientWidth) || 0) + 'px';

  mirror.textContent = ta.value.slice(0, at);
  const marker = d.createElement('span');
  marker.textContent = '\u200b'; // 零宽定位点：有行盒可量，不推开任何字
  mirror.appendChild(marker);

  const host = d.body || ta.parentNode;
  if (!host) return null;
  host.appendChild(mirror);
  // 定位点是**行内**元素：它的矩形是字体内容区（字身），不是行盒。行盒比它高出来的
  // 那点，是行距按上下各一半填出来的（半行距）。要的是行盒的顶，所以减掉这一半——
  // 不减的话每一行都差这 3px（16px 字、28px 行高时实测），滚出来的位置就偏。
  const base = mirror.getBoundingClientRect().top;
  const rect = marker.getBoundingClientRect();
  const lineHeight = parseFloat(cs.lineHeight);
  host.removeChild(mirror);

  if (!Number.isFinite(rect.top) || !Number.isFinite(base)) return null;
  const fontBox = Number.isFinite(rect.height) && rect.height > 0 ? rect.height : 0;
  const lh = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : fontBox;
  const halfLeading = lh > fontBox ? (lh - fontBox) / 2 : 0;
  return { top: rect.top - base - halfLeading, height: lh };
}

/**
 * 让光标回到框里。改的只有 ta.scrollTop；返回是否真的滚了。
 * opts.measure / opts.margin 是给单测换假尺子用的接缝。
 */
export function revealCaret(ta, opts = {}) {
  if (!ta) return false;
  const measure = typeof opts.measure === 'function' ? opts.measure : caretBox;
  const box = measure(ta);
  if (!box) return false;
  const next = scrollTopToReveal({
    caretTop: box.top,
    caretHeight: box.height,
    scrollTop: ta.scrollTop,
    clientHeight: ta.clientHeight,
    scrollHeight: ta.scrollHeight,
    margin: opts.margin,
  });
  if (next === null) return false;
  ta.scrollTop = next;
  return true;
}

/**
 * 接线：编辑框尺寸一变（键盘起落、转屏、动作区换高度、字体缩放）就跟一次。
 *
 * 只在**框正在被编辑**（文档焦点在它身上）时才动滚动位置——否则那篇没在编辑的
 * 笔记会因为别的原因变尺寸而自己跳一下。尺寸没变（只是挪了位置）时什么都不做。
 *
 * 返回 { sync, disconnect }；换节点前必须 disconnect，别把旧框一直留在观察名单里。
 * deps.window / deps.reveal 可注入，便于 node 单测。
 */
export function followEditorCaret(ta, deps = {}) {
  const win = deps.window || (ta && ta.ownerDocument && ta.ownerDocument.defaultView) || null;
  if (!ta || typeof ta !== 'object' || !win) return null;
  const reveal = typeof deps.reveal === 'function' ? deps.reveal : revealCaret;
  const RO = win.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);

  let lastH = Number(ta.clientHeight) || 0;
  let lastW = Number(ta.clientWidth) || 0;

  const sync = () => {
    const h = Number(ta.clientHeight) || 0;
    const w = Number(ta.clientWidth) || 0;
    if (h === lastH && w === lastW) return false; // 尺寸没变，不掺和
    lastH = h;
    lastW = w;
    const doc = ta.ownerDocument;
    if (!doc || doc.activeElement !== ta) return false; // 没在编辑，不动人家看到的
    return reveal(ta);
  };

  if (typeof RO === 'function') {
    const ro = new RO(sync);
    ro.observe(ta);
    return { sync, disconnect: () => ro.disconnect() };
  }
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('resize', sync); // 没有 ResizeObserver 时的兜底
    return { sync, disconnect: () => win.removeEventListener('resize', sync) };
  }
  return { sync, disconnect() {} };
}
