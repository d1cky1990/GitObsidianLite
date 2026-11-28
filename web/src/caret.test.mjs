// caret.js 的测试（#79：键盘把框压矮后，光标要留在框里）。
//
// 接缝：纯计算（滚多少）+ 可注入假 window / 假尺子的接线层。**真排版量出来的
// 光标位置**验不了——那要真浏览器（见 .scratch/t79-verify.mjs），这里只管
// 「该不该滚、滚多少、什么时候不许动」和「只碰 scrollTop、不碰选区」。

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CARET_MARGIN, scrollTopToReveal, caretBox, revealCaret, followEditorCaret,
} from './caret.js';

/* ---------- 纯计算：滚多少 ---------- */

test('光标已经在窗口里：一个像素都不动（返回 null，别让页面平白跳一下）', () => {
  // 窗口 0~410，光标那行在 200~228，上下都留得下 margin
  assert.equal(scrollTopToReveal({ caretTop: 200, caretHeight: 28, scrollTop: 0, clientHeight: 410, scrollHeight: 9000 }), null);
  // 窗口 900~1310，光标在 1000
  assert.equal(scrollTopToReveal({ caretTop: 1000, caretHeight: 28, scrollTop: 900, clientHeight: 410, scrollHeight: 9000 }), null);
});

test('光标被压到窗口下方：滚到「光标底 + 边距」刚露出来', () => {
  // 光标在 5000~5028，窗口 4000~4410 → 需要 5028+24-410 = 4642
  assert.equal(scrollTopToReveal({
    caretTop: 5000, caretHeight: 28, scrollTop: 4000, clientHeight: 410, scrollHeight: 9000,
  }), 4642);
});

test('光标跑到窗口上方：滚到「光标顶 − 边距」', () => {
  assert.equal(scrollTopToReveal({
    caretTop: 120, caretHeight: 28, scrollTop: 900, clientHeight: 410, scrollHeight: 9000,
  }), 120 - CARET_MARGIN);
});

test('结果夹在 [0, 内容总高 − 可见高] 里：文末就停在底，不会滚出内容外', () => {
  // 光标在最后一行：算出来 9846，但最多只能滚到 10232-410=9822
  assert.equal(scrollTopToReveal({
    caretTop: 10204, caretHeight: 28, scrollTop: 9000, clientHeight: 410, scrollHeight: 10232,
  }), 9822);
  // 光标在最开头：算出来负的 → 归 0
  assert.equal(scrollTopToReveal({
    caretTop: 2, caretHeight: 28, scrollTop: 300, clientHeight: 410, scrollHeight: 9000,
  }), 0);
  // 内容比窗口还短：没地方滚，别动
  assert.equal(scrollTopToReveal({
    caretTop: 20, caretHeight: 28, scrollTop: 0, clientHeight: 410, scrollHeight: 300,
  }), null);
});

test('差不到 1px 当成不动（亚像素别来回抖）', () => {
  // 算出来要滚到 9822（夹到底），此刻在 9821.6：差 0.4px，够不着动一下
  assert.equal(scrollTopToReveal({
    caretTop: 10204, caretHeight: 28, scrollTop: 9821.6, clientHeight: 410, scrollHeight: 10232,
  }), null);
});

test('怪输入一律不滚（量不到就别乱动）', () => {
  assert.equal(scrollTopToReveal({ caretTop: Number.NaN, clientHeight: 410, scrollHeight: 9000 }), null);
  assert.equal(scrollTopToReveal({ caretTop: 100, clientHeight: 0, scrollHeight: 9000 }), null);
  assert.equal(scrollTopToReveal({ caretTop: 100, clientHeight: undefined, scrollHeight: 9000 }), null);
  assert.equal(scrollTopToReveal(), null);
});

/* ---------- 让光标回到框里：只碰 scrollTop ---------- */

/** 假编辑框：只提供 revealCaret 真正会读写的那几个东西。 */
function fakeTa({ top = 5000, height = 28, clientH = 410, scrollH = 9000, scrollTop = 4000 } = {}) {
  const ta = {
    scrollTop, clientHeight: clientH, scrollHeight: scrollH,
    selectionStart: 7, selectionEnd: 7, selectionDirection: 'forward',
    // #33 的硬约束：组字中改选区会把组字打断——这条路径不许碰它
    setSelectionRange() { throw new Error('不许碰选区'); },
    focus() { throw new Error('不许抢焦点'); },
    _measured: { top, height },
  };
  return ta;
}

test('revealCaret：把被裁掉的光标滚回来，只改 scrollTop', () => {
  const ta = fakeTa();
  const scrolled = revealCaret(ta, { measure: (t) => t._measured });
  assert.equal(scrolled, true);
  assert.equal(ta.scrollTop, 4642);
  assert.equal(ta.selectionStart, 7);
  assert.equal(ta.selectionEnd, 7);
  assert.equal(ta.selectionDirection, 'forward');
});

test('revealCaret：本来就看得见 → 不滚、返回 false', () => {
  const ta = fakeTa({ top: 100, scrollTop: 0 });
  assert.equal(revealCaret(ta, { measure: (t) => t._measured }), false);
  assert.equal(ta.scrollTop, 0);
});

test('revealCaret：量不到光标（没有布局 / 没 document）→ 安全退化，不抛', () => {
  assert.equal(revealCaret(null), false);
  assert.equal(revealCaret(fakeTa(), { measure: () => null }), false);
  // 真路子走 caretBox：node 里没有布局也没有 document，应当什么都不做
  assert.equal(revealCaret({ value: '', selectionStart: 0, selectionEnd: 0, scrollTop: 0 }), false);
  assert.equal(caretBox(null), null);
});

/* ---------- 接线：框的尺寸一变就跟一次 ---------- */

function fakeWindow() {
  const observers = [];
  class RO {
    constructor(cb) { this.cb = cb; this.targets = []; this.dead = false; observers.push(this); }
    observe(t) { this.targets.push(t); }
    disconnect() { this.dead = true; }
    fire() { if (!this.dead) this.cb([], this); }
  }
  return { win: { ResizeObserver: RO }, observers };
}

test('followEditorCaret：尺寸真变了、框又在编辑中，才补一次', () => {
  const doc = { activeElement: null };
  const ta = { clientWidth: 340, clientHeight: 700, ownerDocument: doc };
  doc.activeElement = ta;
  const { win, observers } = fakeWindow();
  const calls = [];

  const handle = followEditorCaret(ta, { window: win, reveal: (t) => { calls.push(t.clientHeight); return true; } });
  assert.ok(handle && typeof handle.disconnect === 'function');
  assert.equal(observers.length, 1, '必须观察编辑框本身');
  assert.equal(observers[0].targets[0], ta);

  // 键盘还没动（尺寸没变）：不掺和
  observers[0].fire();
  assert.deepEqual(calls, []);

  // 被键盘压矮：补一次
  ta.clientHeight = 410;
  observers[0].fire();
  assert.deepEqual(calls, [410]);

  // 同一个高度再触发一次：不重复补
  observers[0].fire();
  assert.deepEqual(calls, [410]);

  // 键盘收起、框变高：也叫一次（要不要真滚由 revealCaret 自己判定）
  ta.clientHeight = 700;
  observers[0].fire();
  assert.deepEqual(calls, [410, 700]);

  // 焦点不在框里（这篇没在编辑）：尺寸变了也不动人家看到的
  doc.activeElement = null;
  ta.clientHeight = 410;
  observers[0].fire();
  assert.deepEqual(calls, [410, 700]);

  handle.disconnect();
  assert.equal(observers[0].dead, true);
});

test('followEditorCaret：转屏改的是宽度（软换行整篇重排）也算尺寸变了', () => {
  const doc = { activeElement: null };
  const ta = { clientWidth: 340, clientHeight: 700, ownerDocument: doc };
  doc.activeElement = ta;
  const { win, observers } = fakeWindow();
  let n = 0;
  followEditorCaret(ta, { window: win, reveal: () => { n += 1; return true; } });
  ta.clientWidth = 700;
  observers[0].fire();
  assert.equal(n, 1);
});

test('followEditorCaret：没有 ResizeObserver 时退回窗口 resize，仍能用', () => {
  const doc = { activeElement: null };
  const ta = { clientWidth: 340, clientHeight: 700, ownerDocument: doc };
  doc.activeElement = ta;
  const listeners = [];
  const win = { addEventListener: (k, fn) => listeners.push([k, fn]), removeEventListener: () => {} };
  let n = 0;
  const handle = followEditorCaret(ta, { window: win, reveal: () => { n += 1; return true; } });
  assert.equal(listeners.length, 1);
  assert.equal(listeners[0][0], 'resize');
  ta.clientHeight = 410;
  listeners[0][1]();
  assert.equal(n, 1);
  handle.disconnect();
});

test('followEditorCaret：没有编辑框 / 没有 window 时返回 null，不抛', () => {
  assert.equal(followEditorCaret(null, { window: {} }), null);
  assert.equal(followEditorCaret({ ownerDocument: {} }, {}), null);
});
