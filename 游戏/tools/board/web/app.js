// 启明星协调看板 — the owner's page. Plain browser JS, no build step.
// Data: GET /api/board (one snapshot). Live: an EventSource on /api/stream sends "change" after every
// board write; the page re-fetches. Writes (owner only): comment, answer, request to the director.
'use strict';

const GLYPH = { draft: '✎', assigned: '◷', in_progress: '▶', handed_back: '⇪', rework: '↺', accepted: '✓', cancelled: '✕' };
const VERB = {
  create: '建了任务', update: '修改了', assign: '派发了', start: '开工', progress: '写了进度', ask: '提了问题',
  answer: '回答了问题', handback: '交回了', 'review:accepted': '验收通过', 'review:rework': '退回返工', cancel: '取消了',
  comment: '评论了', request: '给总监留了话', 'close-request': '处理了留话',
  '代记:start': '代记开工', '代记:handback+review:accepted': '代记交回并验收通过', '代记:handback+review:rework': '代记交回并退回返工',
};
const LANE_ORDER = { rework: 0, in_progress: 1, assigned: 2, handed_back: 3, draft: 4 };

const state = { data: null, open: null };
const drafts = {};
const $ = (id) => document.getElementById(id);

// ---------- tiny DOM helper (text only, never innerHTML with data) ----------
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k !== undefined && k !== null && k !== false) n.append(k instanceof Node ? k : String(k));
  return n;
}

// ---------- labels and time ----------
const agentLabel = (id) => (state.data.agents.find((a) => a.id === id) || {}).label || id || '无人';
const roleOf = (id) => (state.data.agents.find((a) => a.id === id) || {}).role;
const statusLabel = (s) => (state.data.statuses.find((x) => x.id === s) || {}).label || s;
const isDone = (s) => (state.data.statuses.find((x) => x.id === s) || {}).done;
const taskById = (id) => state.data.tasks.find((t) => t.id === id);
function ago(iso) {
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
const timeEl = (iso) => el('time', { datetime: iso, title: new Date(iso).toLocaleString('zh-CN') }, ago(iso));

// ---------- simple markdown (escaped by construction: text nodes only) ----------
function inline(text) {
  const out = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[0][0] === '`' ? el('code', {}, m[0].slice(1, -1)) : el('strong', {}, m[0].slice(2, -2)));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
function md(text) {
  const root = el('div', { class: 'md' });
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let para = [];
  let list = null;
  const flush = () => {
    if (para.length) root.append(el('p', {}, para.flatMap((l, i) => (i ? [el('br'), ...inline(l)] : inline(l)))));
    para = [];
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush();
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      root.append(el('pre', {}, el('code', {}, code.join('\n'))));
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) {
      flush();
      root.append(el(h[1].length <= 2 ? 'h4' : 'h5', {}, inline(h[2])));
      continue;
    }
    const li = /^\s*(?:[-*]|(\d+)\.)\s+(.*)$/.exec(l);
    if (li) {
      if (para.length) flush();
      const tag = li[1] ? 'ol' : 'ul';
      if (!list || list.tagName.toLowerCase() !== tag) {
        list = el(tag);
        root.append(list);
      }
      list.append(el('li', {}, inline(li[2])));
      continue;
    }
    if (!l.trim()) {
      flush();
      continue;
    }
    list = null;
    para.push(l);
  }
  flush();
  return root;
}

// ---------- pieces ----------
function statusPill(s) {
  return el('span', { class: `pill st-${s}` }, el('span', { 'aria-hidden': 'true' }, GLYPH[s] || '•'), statusLabel(s));
}
function badges(t) {
  return [
    t.waiting ? el('span', { class: 'badge ask', title: '有问题还没人回答' }, '？', state.data.waitingLabel) : null,
    t.warnings.length ? el('span', { class: 'badge warn', title: t.warnings.join('\n') }, '⚠ 文件可能冲突') : null,
    t.handback && t.handback.onBehalfOf ? el('span', { class: 'badge proxy', title: `总监替 ${agentLabel(t.handback.onBehalfOf)} 记录的交回` }, '代记') : null,
  ];
}
function card(t, compact) {
  return el(
    'button',
    { type: 'button', class: `card st-${t.status}${compact ? ' compact' : ''}`, onclick: () => openTask(t.id), 'aria-label': `${t.title}，${statusLabel(t.status)}${t.waiting ? '，等答复' : ''}` },
    el('div', { class: 't' }, t.title),
    el('div', { class: 'meta' }, statusPill(t.status), badges(t), compact && t.assignee ? el('span', {}, agentLabel(t.assignee)) : null, t.worker ? el('span', {}, t.worker) : null, el('span', { class: 'id' }, t.id), timeEl(t.updatedAt)),
  );
}
function writeBox(key, placeholder, label, onsubmit) {
  const ta = el('textarea', { rows: 2, placeholder, dataset: { draft: key }, 'aria-label': placeholder });
  const err = el('span', { class: 'err', role: 'alert' });
  const btn = el('button', { type: 'submit' }, label);
  return el('form', { class: 'write', onsubmit: (e) => { e.preventDefault(); onsubmit(ta, btn, err); } }, ta, el('div', { class: 'row' }, err, btn));
}

// ---------- writes ----------
async function post(url, body, key, btn, err) {
  btn.disabled = true;
  err.textContent = '';
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      err.textContent = r.status === 409 && j.code === 'stale' ? '刚刚有人改过这张卡片，已刷新。请看一眼再提交一次（你写的字还在）。' : j.error || `提交失败（${r.status}）`;
      await load();
      return false;
    }
    delete drafts[key];
    await load();
    return true;
  } catch {
    err.textContent = '连不上看板服务器，请确认它还在运行。';
    return false;
  } finally {
    btn.disabled = false;
  }
}
function answerForm(t, q) {
  const key = `ans:${t.id}:${q.id}`;
  return writeBox(key, '写下你的回答…', '回答', (ta, btn, err) => {
    if (!ta.value.trim()) return;
    post(`/api/tasks/${t.id}/answers`, { expectRev: t.rev, questionId: q.id, answer: ta.value }, key, btn, err);
  });
}
function commentForm(t) {
  const key = `cmt:${t.id}`;
  return writeBox(key, '写一条留言（各工具下次看这张卡片时会读到）', '留言', (ta, btn, err) => {
    if (!ta.value.trim()) return;
    post(`/api/tasks/${t.id}/comments`, { expectRev: t.rev, text: ta.value }, key, btn, err);
  });
}

// ---------- board ----------
function renderLanes() {
  const lanes = $('lanes');
  lanes.replaceChildren();
  const open = state.data.tasks.filter((t) => !isDone(t.status));
  const cols = state.data.agents.filter((a) => a.role !== 'owner').map((a) => ({ title: a.label, tasks: open.filter((t) => t.assignee === a.id) }));
  const unassigned = open.filter((t) => !t.assignee);
  if (unassigned.length) cols.push({ title: '还没派发（草稿）', tasks: unassigned });
  for (const c of cols) {
    c.tasks.sort((a, b) => (LANE_ORDER[a.status] ?? 9) - (LANE_ORDER[b.status] ?? 9) || Number(b.waiting) - Number(a.waiting) || b.updatedAt.localeCompare(a.updatedAt));
    const n = (s) => c.tasks.filter((t) => t.status === s).length;
    const parts = [];
    if (n('in_progress')) parts.push(`进行中 ${n('in_progress')}`);
    if (n('rework')) parts.push(`返工 ${n('rework')}`);
    if (n('assigned')) parts.push(`待开工 ${n('assigned')}`);
    if (n('handed_back')) parts.push(`已交回 ${n('handed_back')}`);
    if (n('draft')) parts.push(`草稿 ${n('draft')}`);
    const waiting = c.tasks.filter((t) => t.waiting).length;
    if (waiting) parts.push(`等答复 ${waiting}`);
    lanes.append(
      el('section', { class: 'lane', 'aria-label': c.title },
        el('h2', {}, c.title, el('span', { class: 'sum' }, parts.join(' · ') || '空闲')),
        el('div', { class: 'cards' }, c.tasks.length ? c.tasks.map((t) => card(t)) : el('p', { class: 'empty' }, '手上没有任务'))),
    );
  }
}

function renderSide() {
  const d = state.data;
  const open = d.tasks.filter((t) => !isDone(t.status));
  // questions waiting for an answer (the owner may answer any)
  const qs = open.flatMap((t) => t.questions.filter((q) => q.answer === undefined).map((q) => ({ t, q })));
  qs.sort((a, b) => Number(roleOf(b.q.askedBy) === 'director') - Number(roleOf(a.q.askedBy) === 'director') || a.q.askedAt.localeCompare(b.q.askedAt));
  $('wait').replaceChildren(
    ...(qs.length
      ? qs.map(({ t, q }) =>
          el('div', { class: 'q' },
            el('button', { type: 'button', class: 'linkish', onclick: () => openTask(t.id) }, t.title),
            el('div', { class: 'who' }, roleOf(q.askedBy) === 'director' ? '总监问你' : `${agentLabel(q.askedBy)} 问（总监也可以答）`, ' · ', timeEl(q.askedAt), ' · ', el('span', { class: 'id' }, `${t.id} ${q.id}`)),
            el('div', { class: 'text' }, q.text),
            answerForm(t, q)))
      : [el('p', { class: 'empty' }, '现在没有等你回答的问题。')]),
  );
  const review = open.filter((t) => t.status === 'handed_back');
  $('review').replaceChildren(...(review.length ? review.map((t) => card(t, true)) : [el('p', { class: 'empty' }, '没有。')]));

  // requests to the director
  const sel = $('req-task');
  const keep = sel.value;
  sel.replaceChildren(el('option', { value: '' }, '不针对具体任务'), ...open.map((t) => el('option', { value: t.id }, `${t.title}（${t.id}）`)));
  sel.value = open.some((t) => t.id === keep) ? keep : '';
  const reqs = d.requests.filter((r) => r.by === 'owner').sort((a, b) => b.at.localeCompare(a.at));
  const shown = [...reqs.filter((r) => !r.closed), ...reqs.filter((r) => r.closed).slice(0, 5)];
  $('requests').replaceChildren(
    ...shown.map((r) =>
      el('div', { class: 'req' },
        el('div', { class: 'who' }, r.closed ? '✓ 总监已处理' : '◷ 等总监处理', ' · ', timeEl(r.at), r.task ? ` · 关于「${(taskById(r.task) || { title: r.task }).title}」` : ''),
        el('div', {}, r.text),
        r.closed && r.closed.note ? el('div', { class: 'reply' }, `总监：${r.closed.note}`) : null)),
  );

  const done = d.tasks.filter((t) => isDone(t.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);
  $('done').replaceChildren(...(done.length ? done.map((t) => card(t, true)) : [el('p', { class: 'empty' }, '还没有。')]));

  const ev = [...d.events].reverse().slice(0, 40);
  $('activity').replaceChildren(
    ...(ev.length
      ? ev.map((e) => {
          const what = e.task.startsWith('R-') ? '' : `「${(taskById(e.task) || { title: e.task }).title}」`;
          return el('li', {}, timeEl(e.at), `${agentLabel(e.actor)} ${VERB[e.action] || e.action}${what}${e.onBehalfOf ? `（替 ${agentLabel(e.onBehalfOf)}）` : ''}`, e.channel === 'web' ? '（网页）' : '');
        })
      : [el('li', { class: 'empty' }, '还没有动态。')]),
  );
}

// ---------- detail ----------
function sec(title, ...body) {
  return el('section', { class: 'sec' }, el('h3', {}, title), ...body);
}
const codeList = (items) => el('ul', { class: 'plain' }, items.map((x) => el('li', { class: 'code' }, x)));
function note(who, at, body, channel) {
  return el('div', { class: 'note' }, el('div', { class: 'who' }, agentLabel(who), channel === 'web' ? '（网页）' : '', ' · ', timeEl(at)), body);
}
function renderDetail() {
  const t = taskById(state.open);
  const dlg = $('detail');
  if (!t) {
    $('d-title').textContent = '这张卡片已经不在了';
    $('d-body').replaceChildren();
    return;
  }
  $('d-title').textContent = t.title;
  const B = [];
  B.push(el('div', { class: 'd-meta' }, statusPill(t.status), badges(t), el('span', {}, `交给：${t.assignee ? agentLabel(t.assignee) : '还没派发'}${t.worker ? ` · ${t.worker}` : ''}`), el('span', { class: 'id' }, t.id), el('span', {}, '建于 ', timeEl(t.createdAt), '，更新于 ', timeEl(t.updatedAt))));
  if (t.workdir || t.branch) B.push(el('div', { class: 'd-meta' }, t.workdir ? el('span', {}, '在 ', el('span', { class: 'code' }, t.workdir)) : null, t.branch ? el('span', {}, '分支 ', el('span', { class: 'code' }, t.branch)) : null));
  if (t.warnings.length) B.push(el('div', { class: 'warnbox' }, el('strong', {}, '⚠ 文件可能冲突（自动比对，仅供参考）'), el('ul', { class: 'plain' }, t.warnings.map((w) => el('li', {}, w)))));
  if (t.questions.length)
    B.push(sec('问题与回答', t.questions.map((q) =>
      el('div', { class: 'note' },
        el('div', { class: 'who' }, `${agentLabel(q.askedBy)} 问 · `, timeEl(q.askedAt), ' · ', el('span', { class: 'id' }, q.id)),
        el('div', {}, q.text),
        q.answer !== undefined
          ? el('div', { class: 'answer' }, el('div', { class: 'who' }, `${agentLabel(q.answeredBy)}${q.channel === 'web' ? '（网页）' : ''} 答 · `, timeEl(q.answeredAt)), el('div', {}, q.answer))
          : isDone(t.status) ? null : answerForm(t, q)))));
  if (t.handback) {
    const h = t.handback;
    B.push(sec(h.onBehalfOf ? `交回报告（${agentLabel(h.by)} 代记，替 ${agentLabel(h.onBehalfOf)} · ${ago(h.at)}）` : `交回报告（${agentLabel(h.by)} · ${ago(h.at)}）`, md(h.report),
      h.commit || h.branch ? el('div', { class: 'd-meta' }, h.commit ? el('span', {}, '提交 ', el('span', { class: 'code' }, h.commit)) : null, h.branch ? el('span', {}, '分支 ', el('span', { class: 'code' }, h.branch)) : null) : null,
      h.proofs.length ? el('div', {}, el('div', { class: 'who' }, '证明文件：'), codeList(h.proofs)) : null));
  }
  if (t.verdict) B.push(sec('总监的结论', el('div', {}, t.verdict.result === 'accepted' ? '✓ 验收通过' : '↺ 退回返工', ' · ', timeEl(t.verdict.at)), t.verdict.notes ? md(t.verdict.notes) : null));
  if (t.progress.length) B.push(sec('进度', [...t.progress].reverse().map((p) => note(p.by, p.at, el('div', {}, p.text), p.channel))));
  if (t.brief) B.push(sec('任务说明', t.brief.ref ? el('div', {}, '说明文件：', el('span', { class: 'code' }, t.brief.ref)) : null, t.brief.text ? md(t.brief.text) : null));
  if (t.owns.length) B.push(sec('负责的文件', codeList(t.owns)));
  if (t.forbidden.length) B.push(sec('不许碰的文件', codeList(t.forbidden)));
  if (t.acceptance.length) B.push(sec('验收标准', codeList(t.acceptance)));
  if (t.dependsOn.length) B.push(sec('要等这些先完成', el('ul', { class: 'plain' }, t.dependsOn.map((id) => { const o = taskById(id); return el('li', {}, o ? `${o.title}（${statusLabel(o.status)}）` : '（找不到）', ' ', el('span', { class: 'id' }, id)); }))));
  B.push(sec('留言', t.comments.map((c) => note(c.by, c.at, el('div', {}, c.text), c.channel)), commentForm(t)));
  $('d-body').replaceChildren(...B);
  if (!dlg.open) dlg.showModal();
}
function openTask(id) {
  state.open = id;
  renderDetail();
}

// ---------- render with drafts and focus kept ----------
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.draft;
  if (k) drafts[k] = e.target.value;
});
function render() {
  if (!state.data) return;
  const a = document.activeElement;
  const focusKey = a && a.dataset ? a.dataset.draft : undefined;
  const sel = focusKey && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
  const scroll = $('d-body').parentElement.scrollTop;
  renderLanes();
  renderSide();
  if (state.open) renderDetail();
  $('detail').scrollTop = scroll;
  for (const n of document.querySelectorAll('[data-draft]')) if (drafts[n.dataset.draft] !== undefined && n.tagName === 'TEXTAREA') n.value = drafts[n.dataset.draft];
  if (focusKey) {
    const n = document.querySelector(`[data-draft="${CSS.escape(focusKey)}"]`);
    if (n) {
      n.focus();
      if (sel && n.setSelectionRange) n.setSelectionRange(sel[0], sel[1]);
    }
  }
  const s = state.data.schema;
  const banner = $('banner');
  banner.hidden = !(s.store > s.program);
  banner.textContent = banner.hidden ? '' : '看板数据比这个网页程序新：请更新仓库后重启网页。现在只能看，不能写。';
}

async function load() {
  try {
    const r = await fetch('/api/board', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    state.data = await r.json();
    render();
    $('live-text').textContent = `${live ? '实时更新' : '已刷新'} · ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    $('live-text').textContent = '连不上看板服务器';
    $('live').classList.remove('on');
  }
}

// ---------- live updates ----------
let live = false;
let pollTimer = null;
function connect() {
  if (!('EventSource' in window)) return startPolling();
  const es = new EventSource('/api/stream');
  es.addEventListener('hello', () => {
    live = true;
    $('live').classList.add('on');
    stopPolling();
    load();
  });
  es.addEventListener('change', () => load());
  es.onerror = () => {
    live = false;
    $('live').classList.remove('on');
    $('live-text').textContent = '实时连接断开，正在重连…';
    startPolling(); // EventSource retries on its own; poll meanwhile
  };
}
function startPolling() {
  if (!pollTimer) pollTimer = setInterval(load, 10000);
}
function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

document.addEventListener('DOMContentLoaded', () => {
  $('d-close').addEventListener('click', () => $('detail').close());
  $('detail').addEventListener('close', () => { state.open = null; });
  $('detail').addEventListener('click', (e) => { if (e.target === $('detail')) $('detail').close(); });
  $('req-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const ta = $('req-text');
    if (!ta.value.trim()) return;
    let err = $('req-form').querySelector('.err');
    if (!err) {
      err = el('span', { class: 'err', role: 'alert' });
      $('req-form').append(err);
    }
    const btn = $('req-form').querySelector('button');
    post('/api/requests', { text: ta.value, task: $('req-task').value || undefined }, 'request', btn, err).then((ok) => {
      if (ok) ta.value = '';
    });
  });
  load();
  connect();
  setInterval(render, 60000); // keep "N 分钟前" fresh
});
