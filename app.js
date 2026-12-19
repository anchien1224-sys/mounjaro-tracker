import { store, merge } from './store.js';
import { cloud, initCloud } from './sync.js';
import { drawChart } from './charts.js';
import { icon } from './icons.js';

/* ================= 常數與工具 ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DAY = 86400000;
const DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
const SITES = ['肚臍上', '肚臍下', '肚臍左', '肚臍右', '左大腿', '右大腿', '左上臂', '右上臂'];
const OTHER = '其他';
const EFFECTS = ['噁心', '嘔吐', '腹瀉', '便秘', '胃脹氣', '胃食道逆流', '打嗝', '疲倦', '頭痛', '頭暈', '失眠', '掉髮', '注射處紅腫', '沒有不適'];
const WEEK = '日一二三四五六';
const C = { violet: '#a78bfa', pink: '#f472b6', green: '#34d399', amber: '#fbbf24' };

const ui = { view: 'dashboard', range: 90, trend: 'dose' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad2 = (n) => String(n).padStart(2, '0');
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const r1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toString());

function parseD(s) {
  if (!s) return null;
  const [d, t = '00:00'] = s.split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  return new Date(y, m - 1, dd, h || 0, mi || 0);
}
const toDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const toDT = (d) => `${toDate(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY);

const live = (arr) => arr.filter((r) => !r.deleted);
const injections = () => live(store.data.injections).sort((a, b) => parseD(b.at) - parseD(a.at));
const bodies = () => live(store.data.bodies).sort((a, b) => parseD(b.date) - parseD(a.date));
const purchases = () => live(store.data.purchases || []).sort((a, b) => parseD(b.date) - parseD(a.date));
const money = (v) => (v == null ? '—' : Math.round(v).toLocaleString('zh-TW'));
const S = () => store.data.settings || {};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ================= 計算 ================= */
// 單室一階吸收模型估算體內藥量（tirzepatide 半衰期約 5 天、Tmax 約 1 天、生體可用率約 80%）
const KE = Math.LN2 / 5;
const KA = 3;
const F = 0.8;
function drugAmount(t, list) {
  let sum = 0;
  for (const inj of list) {
    const dt = (t - parseD(inj.at).getTime()) / DAY;
    if (dt < 0 || dt > 60) continue;
    sum += ((F * inj.dose * KA) / (KA - KE)) * (Math.exp(-KE * dt) - Math.exp(-KA * dt));
  }
  return sum;
}

function nextSite(list) {
  const last = new Map();
  for (const i of [...list].reverse()) if (i.site) last.set(i.site, parseD(i.at).getTime());
  return SITES.map((s) => [s, last.get(s) ?? -Infinity]).sort((a, b) => a[1] - b[1])[0][0];
}

function weightAround(list, t) {
  // 找最接近時間 t（且不晚於 t）的體重紀錄
  return list.find((b) => parseD(b.date).getTime() <= t && b.weight != null);
}

const bmi = (w) => (S().height && w ? w / (S().height / 100) ** 2 : null);

/* ================= 導覽 ================= */
function go(view) {
  ui.view = view;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.go === view));
  $('#fab').classList.toggle('hidden', view === 'settings');
  window.scrollTo({ top: 0 });
  render();
}

function render() {
  ({ dashboard: renderDashboard, injections: renderInjections, body: renderBody, settings: renderSettings })[ui.view]();
  renderPill();
}

function renderPill() {
  const p = $('#syncPill');
  const map = {
    local: ['本機', ''],
    signedout: ['未登入', ''],
    syncing: ['同步中', 'syncing'],
    synced: ['已備份', 'synced'],
    error: ['同步錯誤', 'error'],
  };
  const [txt, cls] = map[cloud.status] || map.local;
  p.textContent = txt;
  p.className = 'pill ' + cls;
}

/* ================= 總覽 ================= */
function renderDashboard() {
  const el = $('#view-dashboard');
  const I = injections();
  const B = bodies();
  const now = Date.now();

  if (!I.length && !B.length) {
    el.innerHTML = `
      <h1 class="title">歡迎，<br><span class="grad">開始記錄你的猛健樂旅程</span></h1>
      <div class="card empty">
        <div class="e">${icon('syringe', 64)}</div>
        <p>還沒有任何紀錄。<br>先到「設定」填寫身高與目標體重，<br>再按右下角 ＋ 新增第一筆。</p>
        <div class="btn-row" style="max-width:260px;margin:0 auto">
          <button class="btn" type="button" data-act="add-inj">新增施打紀錄</button>
          <button class="btn ghost" type="button" data-act="add-body">新增體重紀錄</button>
        </div>
      </div>
      ${disclaimer()}`;
    return;
  }

  const first = I.at(-1);
  const week = first ? Math.floor((now - parseD(first.at)) / (7 * DAY)) + 1 : null;
  const head = week ? `第 <span class="grad">${week}</span> 週` : `<span class="grad">持續追蹤中</span>`;

  el.innerHTML = `
    <h1 class="title">${greeting()}，<br>${head}</h1>
    ${goalCard(B, now)}
    ${doseCard(I, now)}
    ${costMini(I)}
    <div class="card">
      <div class="card-head">
        <div class="left"><div class="icon">${icon('chart')}</div><h2>趨勢</h2></div>
        <div class="seg" data-seg="trend">
          <button type="button" data-v="dose" class="${ui.trend === 'dose' ? 'on' : ''}">劑量×體重</button>
          <button type="button" data-v="fat" class="${ui.trend === 'fat' ? 'on' : ''}">體重×體脂</button>
        </div>
      </div>
      <div class="chart" id="trendChart"></div>
      <div class="row-between" style="margin-top:8px">
        <div class="legend" id="trendLegend"></div>
        <div class="seg" data-seg="range">
          ${[[30, '30天'], [90, '90天'], [0, '全部']].map(([v, l]) => `<button type="button" data-v="${v}" class="${ui.range === v ? 'on' : ''}">${l}</button>`).join('')}
        </div>
      </div>
    </div>
    ${I.length ? levelCard(I, now) : ''}
    ${compCard(B)}
    ${effectsCard(I, now)}
    ${disclaimer()}`;

  drawTrend(I, B, now);
  if (I.length) {
    drawChart($('#levelChart'), {
      xMin: now - 42 * DAY,
      xMax: now + 10 * DAY,
      now,
      height: 150,
      series: [{ type: 'area', axis: 'l', zero: true, color: C.violet, points: sample(now - 42 * DAY, now + 10 * DAY, (t) => drugAmount(t, I)) }],
    });
  }
}

function sample(a, b, f) {
  const out = [];
  for (let t = a; t <= b; t += DAY / 4) out.push([t, f(t)]);
  return out;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? '夜深了' : h < 11 ? '早安' : h < 14 ? '午安' : h < 18 ? '午後好' : '晚安';
}

const disclaimer = () => `<p class="disclaimer">僅供個人紀錄參考，非醫療器材；劑量與用藥請遵照醫師指示。</p>`;

function goalCard(B, now) {
  const st = S();
  const cur = B.find((b) => b.weight != null)?.weight;
  const start = st.startWeight ?? [...B].reverse().find((b) => b.weight != null)?.weight;
  const target = st.targetWeight;
  if (cur == null) return '';
  let pct = null;
  if (start != null && target != null && start !== target) pct = Math.max(0, Math.min(1, (start - cur) / (start - target)));
  const latest = B.find((b) => b.weight != null);
  const prev = weightAround(B, parseD(latest.date).getTime() - 7 * DAY);
  const weekly = prev && prev !== latest ? cur - prev.weight : null;
  const lost = start != null ? start - cur : null;
  let daysLeft = '';
  if (st.targetDate) {
    const d = dayDiff(parseD(st.targetDate), new Date(now));
    daysLeft = d >= 0 ? `距離目標日 ${d} 天` : `已超過目標日 ${-d} 天`;
  }
  const b = bmi(cur);
  return `
    <div class="card">
      <div class="card-head">
        <div class="left"><div class="icon">${icon('target')}</div><h2>體重目標</h2></div>
        ${b ? `<span class="tag">BMI ${r1(b)}</span>` : ''}
      </div>
      <div class="stats">
        <div class="stat"><div class="k">起始</div><div class="v">${r1(start)}<small>kg</small></div></div>
        <div class="stat hl"><div class="k">目前</div><div class="v">${r1(cur)}<small>kg</small></div></div>
        <div class="stat"><div class="k">目標</div><div class="v">${r1(target)}<small>kg</small></div></div>
      </div>
      ${pct != null ? `<div class="bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>` : ''}
      <div class="row-between sub">
        <span>${pct != null ? `進度 ${(pct * 100).toFixed(1)}%` : '到設定填寫目標體重'}</span>
        <span>${lost != null ? `已減 ${r1(lost)} kg` : ''}</span>
      </div>
      ${weekly != null || daysLeft ? `<div class="note">${weekly != null ? `本週變化 ${weekly > 0 ? '+' : ''}${r1(weekly)} kg` : ''}${weekly != null && daysLeft ? '　·　' : ''}${daysLeft}</div>` : ''}
    </div>`;
}

function doseCard(I, now) {
  if (!I.length) {
    return `<div class="card"><div class="card-head"><div class="left"><div class="icon">${icon('syringe')}</div><h2>本週施打</h2></div></div>
      <p class="sub">尚無施打紀錄。</p><button class="btn" type="button" data-act="add-inj">新增施打</button></div>`;
  }
  const last = I[0];
  const lastD = parseD(last.at);
  const nextD = new Date(lastD.getTime() + 7 * DAY);
  const left = dayDiff(nextD, new Date(now));
  const tag =
    left > 0 ? `<span class="tag">${left} 天後</span>` : left === 0 ? `<span class="tag amber">今天施打</span>` : `<span class="tag red">逾期 ${-left} 天</span>`;
  const atDose = I.filter((i) => i.dose === last.dose);
  const sinceDose = Math.floor((now - parseD(atDose.at(-1).at)) / (7 * DAY)) + 1;
  const ns = nextSite(I);
  const lastUse = new Map();
  for (const i of [...I].reverse()) if (i.site) lastUse.set(i.site, parseD(i.at));
  return `
    <div class="card">
      <div class="card-head">
        <div class="left"><div class="icon">${icon('syringe')}</div><h2>本週施打</h2></div>${tag}
      </div>
      <div class="row-between">
        <div><div class="big">${last.dose}<small>mg</small></div>
          <div class="sub">上次 ${md(lastD)}（${WEEK[lastD.getDay()]}）· 此劑量第 ${sinceDose} 週</div></div>
        <div style="text-align:right"><div class="sub">下次</div><div style="font-weight:700;font-size:18px">${md(nextD)}（${WEEK[nextD.getDay()]}）</div></div>
      </div>
      <div class="section-label" style="margin:14px 0 8px">建議施打部位</div>
      <div class="sites">
        ${SITES.map((s) => `<div class="${s === ns ? 'next' : ''}"><b>${s}</b>${lastUse.has(s) ? md(lastUse.get(s)) : '未使用'}</div>`).join('')}
      </div>
    </div>`;
}

function drawTrend(I, B, now) {
  const all = [...I.map((i) => parseD(i.at).getTime()), ...B.map((b) => parseD(b.date).getTime())];
  const earliest = Math.min(...all);
  const xMin = ui.range ? now - ui.range * DAY : earliest - DAY;
  const xMax = now + DAY;
  const wPts = B.filter((b) => b.weight != null).map((b) => [parseD(b.date).getTime(), b.weight]).reverse();
  const inRange = (p) => p[0] >= xMin;
  let series, legend;
  if (ui.trend === 'dose') {
    series = [
      { type: 'bar', axis: 'r', color: C.violet, points: I.map((i) => [parseD(i.at).getTime(), i.dose]).filter(inRange) },
      { type: 'line', axis: 'l', color: C.pink, points: wPts.filter(inRange) },
    ];
    legend = [[C.pink, '體重 kg（左）'], [C.violet, '劑量 mg（右）']];
  } else {
    const fPts = B.filter((b) => b.bodyFat != null).map((b) => [parseD(b.date).getTime(), b.bodyFat]).reverse();
    series = [
      { type: 'line', axis: 'l', color: C.pink, points: wPts.filter(inRange) },
      { type: 'line', axis: 'r', color: C.green, points: fPts.filter(inRange) },
    ];
    legend = [[C.pink, '體重 kg（左）'], [C.green, '體脂 %（右）']];
  }
  const el = $('#trendChart');
  if (!series.some((s) => s.points.length)) {
    el.innerHTML = `<div class="empty sub">這段期間沒有資料</div>`;
  } else {
    drawChart(el, { xMin, xMax, now, series });
  }
  $('#trendLegend').innerHTML = legend.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('');
}

function levelCard(I, now) {
  const cur = drugAmount(now, I);
  let peak = 0;
  for (let t = now - 7 * DAY; t <= now; t += DAY / 8) peak = Math.max(peak, drugAmount(t, I));
  return `
    <div class="card">
      <div class="card-head">
        <div class="left"><div class="icon">${icon('flask')}</div><h2>估計體內藥量</h2></div>
        <span class="tag">估算</span>
      </div>
      <div class="row-between">
        <div><div class="big">${r1(cur)}<small>mg</small></div><div class="sub">目前估計值</div></div>
        <div style="text-align:right"><div style="font-weight:700;font-size:18px">${r1(peak)} mg</div><div class="sub">近 7 天高峰</div></div>
      </div>
      <div class="chart" id="levelChart" style="margin-top:10px"></div>
      <p class="sub" style="margin:6px 0 0;font-size:12px">以半衰期約 5 天的藥動模型粗估，僅供觀察趨勢，非實際血中濃度。</p>
    </div>`;
}

function compCard(B) {
  const fields = [
    ['bodyFat', '體脂', '%'],
    ['muscle', '肌肉量', 'kg'],
    ['visceral', '內臟脂肪', ''],
    ['waist', '腰圍', 'cm'],
    ['hip', '臀圍', 'cm'],
  ];
  const cells = [];
  for (const [k, l, u] of fields) {
    const latest = B.find((b) => b[k] != null);
    if (!latest) continue;
    const first = [...B].reverse().find((b) => b[k] != null);
    const d = latest[k] - first[k];
    cells.push(`<div class="stat"><div class="k">${l}</div><div class="v" style="font-size:18px">${r1(latest[k])}<small>${u}</small></div>
      ${first !== latest ? `<div class="delta ${d > 0 ? 'up' : 'down'}" style="font-size:12px">${d > 0 ? '+' : ''}${r1(d)}</div>` : ''}</div>`);
  }
  const lw = B.find((b) => b.waist != null && b.hip != null);
  if (lw) cells.push(`<div class="stat"><div class="k">腰臀比</div><div class="v" style="font-size:18px">${(lw.waist / lw.hip).toFixed(2)}</div></div>`);
  if (!cells.length) return '';
  return `<div class="card"><div class="card-head"><div class="left"><div class="icon">${icon('heart')}</div><h2>身體組成</h2></div><span class="sub">與第一筆比較</span></div>
    <div class="stats">${cells.join('')}</div></div>`;
}

function effectsCard(I, now) {
  const recent = I.filter((i) => now - parseD(i.at) < 60 * DAY);
  if (!recent.length) return '';
  const cnt = {};
  for (const i of recent) for (const e of i.effects || []) if (e !== '沒有不適') cnt[e] = (cnt[e] || 0) + 1;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const avg = (k) => {
    const v = recent.slice(0, 4).map((i) => i[k]).filter((x) => x != null);
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '—';
  };
  return `<div class="card"><div class="card-head"><div class="left"><div class="icon">${icon('cloud')}</div><h2>近況</h2></div><span class="sub">近 60 天</span></div>
    <div class="stats">
      <div class="stat"><div class="k">食慾</div><div class="v" style="font-size:18px">${avg('appetite')}<small>/5</small></div></div>
      <div class="stat"><div class="k">精神</div><div class="v" style="font-size:18px">${avg('energy')}<small>/5</small></div></div>
      <div class="stat"><div class="k">心情</div><div class="v" style="font-size:18px">${avg('mood')}<small>/5</small></div></div>
    </div>
    <div class="chips" style="margin-top:12px">${top.length ? top.map(([e, n]) => `<span class="tag">${esc(e)} ×${n}</span>`).join('') : '<span class="tag green">近期沒有記錄副作用 🎉</span>'}</div>
  </div>`;
}

/* ================= 施打紀錄 ================= */
function renderInjections() {
  const el = $('#view-injections');
  const I = injections();
  const total = I.reduce((a, i) => a + (i.dose || 0), 0);
  el.innerHTML = `
    <h1 class="title">施打<span class="grad">紀錄</span></h1>
    <div class="card"><div class="stats">
      <div class="stat"><div class="k">總次數</div><div class="v">${I.length}</div></div>
      <div class="stat hl"><div class="k">目前劑量</div><div class="v">${I[0]?.dose ?? '—'}<small>mg</small></div></div>
      <div class="stat"><div class="k">累計</div><div class="v">${r1(total)}<small>mg</small></div></div>
    </div></div>
    ${costCard(I)}
    ${I.length ? `<div class="list">${I.map(injItem).join('')}</div>` : `<div class="card empty"><div class="e">${icon('syringe', 64)}</div><p>還沒有施打紀錄</p></div>`}`;
}

/* ================= 費用 ================= */
function costStats(I) {
  const P = purchases();
  const spent = P.reduce((a, p) => a + (p.amount || 0), 0);
  const doses = P.reduce((a, p) => a + (p.doses || 0), 0);
  // 剩餘針數只算第一次購買之後打的針，避免把開始記帳前打的也扣掉
  const first = P.length ? Math.min(...P.map((p) => parseD(p.date).getTime())) : null;
  const used = first == null ? 0 : I.filter((i) => startOfDay(parseD(i.at)) >= first).length;
  return { P, spent, doses, avg: doses ? spent / doses : null, left: Math.max(0, doses - used) };
}

function costCard(I) {
  const { P, spent, avg, left } = costStats(I);
  return `<div class="card">
    <div class="card-head"><div class="left"><h2>費用</h2></div>
      <button class="btn ghost small" type="button" data-act="add-buy">＋ 購買紀錄</button></div>
    ${P.length ? `<div class="stats">
      <div class="stat"><div class="k">總花費</div><div class="v">${money(spent)}<small>元</small></div></div>
      <div class="stat hl"><div class="k">平均每針</div><div class="v">${money(avg)}<small>元</small></div></div>
      <div class="stat"><div class="k">剩餘</div><div class="v">${left}<small>針</small></div></div>
    </div>
    <div class="list" style="margin-top:10px">${P.map(buyItem).join('')}</div>` : `<p class="sub" style="margin:0">記下每次買藥的金額和針數，就能算出平均每針費用。</p>`}
  </div>`;
}

// 總覽頁的費用摘要：有購買紀錄才顯示
function costMini(I) {
  const { P, spent, avg, left } = costStats(I);
  if (!P.length) return '';
  return `<div class="card">
    <div class="card-head"><div class="left"><h2>費用</h2></div>
      <button class="btn ghost small" type="button" data-go="injections">明細</button></div>
    <div class="row-between">
      <div><div class="sub">平均每針</div><div class="big">${money(avg)}<small>元</small></div></div>
      <div style="text-align:right"><div class="sub">總花費 ${money(spent)} 元</div><div class="sub">剩餘 ${left} 針</div></div>
    </div>
  </div>`;
}

function buyItem(p) {
  const d = parseD(p.date);
  const per = p.doses ? p.amount / p.doses : null;
  return `<button type="button" class="item" data-edit-buy="${p.id}">
    <div class="badge"><div><b>${p.doses ?? '—'}</b><small>針</small></div></div>
    <div class="main">
      <div class="t">${d.getFullYear()}/${md(d)}　${money(p.amount)} 元</div>
      <div class="d">${[per != null && `每針 ${money(per)} 元`, p.notes].filter(Boolean).map(esc).join(' · ')}</div>
    </div></button>`;
}

function buyForm(rec) {
  const last = purchases()[0] || {};
  const r = rec || { date: toDate(new Date()), doses: last.doses ?? 4 };
  openSheet(
    `<h3>${rec ? '編輯' : '新增'}購買紀錄</h3>
    <div class="field"><label>購買日期</label><input class="input" type="date" name="date" value="${esc(r.date)}" required></div>
    <div class="grid2">
      <div class="field"><label>金額（元）*</label><input class="input" type="number" inputmode="numeric" step="1" min="0" name="amount" value="${r.amount ?? ''}" placeholder="${last.amount ?? ''}"></div>
      <div class="field"><label>可打幾針 *</label><input class="input" type="number" inputmode="numeric" step="1" min="1" name="doses" value="${r.doses ?? ''}"></div>
    </div>
    <div class="field"><label>備註（地點、劑量等）</label><textarea class="input" name="notes">${esc(r.notes || '')}</textarea></div>
    <div class="actions">
      ${rec ? `<button class="btn danger" type="button" data-del-buy="${rec.id}">刪除</button>` : `<button class="btn ghost" value="cancel">取消</button>`}
      <button class="btn" value="save">儲存</button>
    </div>`,
    (fd) => {
      const amount = num(fd.get('amount'));
      const doses = num(fd.get('doses'));
      if (amount == null || amount < 0) return toast('請輸入金額'), false;
      if (!doses || doses < 1) return toast('請輸入可打幾針'), false;
      store.upsert('purchases', { id: rec?.id, date: fd.get('date'), amount, doses: Math.round(doses), notes: fd.get('notes').trim() || null });
      toast('已儲存購買紀錄');
    }
  );
}

function injItem(i) {
  const d = parseD(i.at);
  const effects = (i.effects || []).filter((e) => e !== '沒有不適');
  return `<button type="button" class="item" data-edit-inj="${i.id}">
    <div class="badge"><div><b>${i.dose}</b><small>mg</small></div></div>
    <div class="main">
      <div class="t">${d.getFullYear()}/${md(d)}（${WEEK[d.getDay()]}）${pad2(d.getHours())}:${pad2(d.getMinutes())}</div>
      <div class="d">${[i.site, i.batch && '批號 ' + i.batch, i.notes].filter(Boolean).map(esc).join(' · ') || '—'}</div>
      ${effects.length ? `<div class="chips">${effects.map((e) => `<span>${esc(e)}</span>`).join('')}</div>` : ''}
    </div></button>`;
}

/* ================= 體重紀錄 ================= */
function renderBody() {
  const el = $('#view-body');
  const B = bodies();
  const W = B.filter((b) => b.weight != null);
  el.innerHTML = `
    <h1 class="title">體重<span class="grad">與體態</span></h1>
    ${W.length >= 2 ? `<div class="card"><div class="chart" id="bodyChart"></div><div class="legend"><span><i style="background:${C.pink}"></i>體重 kg</span></div></div>` : ''}
    ${B.length ? `<div class="list">${B.map((b, k) => bodyItem(b, B.slice(k + 1).find((x) => x.weight != null))).join('')}</div>` : `<div class="card empty"><div class="e">${icon('scale', 64)}</div><p>還沒有體重紀錄</p></div>`}`;
  if (W.length >= 2) {
    const pts = W.map((b) => [parseD(b.date).getTime(), b.weight]).reverse();
    drawChart($('#bodyChart'), { xMin: pts[0][0], xMax: pts.at(-1)[0], height: 160, series: [{ type: 'area', axis: 'l', color: C.pink, points: pts }] });
  }
}

function bodyItem(b, prev) {
  const d = parseD(b.date);
  const diff = prev && b.weight != null ? b.weight - prev.weight : null;
  const info = [
    b.bodyFat != null && `體脂 ${b.bodyFat}%`,
    b.muscle != null && `肌肉 ${b.muscle}kg`,
    b.visceral != null && `內臟 ${b.visceral}`,
    b.waist != null && `腰 ${b.waist}`,
    bmi(b.weight) && `BMI ${r1(bmi(b.weight))}`,
  ].filter(Boolean);
  return `<button type="button" class="item" data-edit-body="${b.id}">
    <div class="badge"><div><b>${r1(b.weight)}</b><small>kg</small></div></div>
    <div class="main">
      <div class="t">${d.getFullYear()}/${md(d)}（${WEEK[d.getDay()]}）</div>
      <div class="d">${esc(info.join(' · ') || b.notes || '—')}</div>
    </div>
    ${diff != null ? `<div class="delta ${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${r1(diff)}</div>` : ''}
  </button>`;
}

/* ================= 設定 ================= */
function renderSettings() {
  const el = $('#view-settings');
  const st = S();
  const lastInj = injections()[0];
  const doseDay = st.doseDay ?? (lastInj ? parseD(lastInj.at).getDay() : 1);
  const u = cloud.user;
  let account;
  if (!cloud.enabled) {
    account = `<p class="sub" style="margin:0 0 8px">尚未設定雲端。目前資料只存在這台裝置的瀏覽器中。</p>
      <p class="sub" style="margin:0">要啟用 Google 登入與雲端備份，請依 README 在 <span class="code">firebase-config.js</span> 填入 Firebase 設定。</p>`;
  } else if (!cloud.ready) {
    account = `<p class="sub">${cloud.status === 'error' ? esc(cloud.error) : '正在連線…'}</p>`;
  } else if (!u) {
    account = `<p class="sub" style="margin-top:0">登入後資料會自動備份到雲端，並在手機、電腦間同步。</p>
      <button class="btn" type="button" data-act="signin">使用 Google 登入</button>
      ${cloud.status === 'error' ? `<p class="sub" style="color:var(--red)">${esc(cloud.error)}</p>` : ''}`;
  } else {
    const stTxt = { syncing: '同步中…', synced: '已備份', error: '錯誤：' + esc(cloud.error) }[cloud.status] || '';
    account = `<div class="account">
        ${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : ''}
        <div style="flex:1;min-width:0"><div style="font-weight:600">${esc(u.displayName || '已登入')}</div><div class="sub" style="overflow:hidden;text-overflow:ellipsis">${esc(u.email || '')}</div></div>
      </div>
      <div class="setting-row"><span>雲端狀態</span><span class="sub">${stTxt}${cloud.lastSync ? '　' + pad2(cloud.lastSync.getHours()) + ':' + pad2(cloud.lastSync.getMinutes()) : ''}</span></div>
      <div class="actions"><button class="btn ghost" type="button" data-act="push">立即備份</button><button class="btn ghost" type="button" data-act="signout">登出</button></div>`;
  }

  el.innerHTML = `
    <h1 class="title"><span class="grad">設定</span></h1>
    <div class="section-label">帳號與雲端備份</div>
    <div class="card">${account}</div>

    <div class="section-label">個人資料</div>
    <div class="card" id="profile">
      <div class="setting-row"><span>身高 (cm)</span><input class="input" type="number" inputmode="decimal" step="0.1" name="height" value="${st.height ?? ''}"></div>
      <div class="setting-row"><span>起始體重 (kg)</span><input class="input" type="number" inputmode="decimal" step="0.1" name="startWeight" value="${st.startWeight ?? ''}" placeholder="自動"></div>
      <div class="setting-row"><span>目標體重 (kg)</span><input class="input" type="number" inputmode="decimal" step="0.1" name="targetWeight" value="${st.targetWeight ?? ''}"></div>
      <div class="setting-row"><span>目標日期</span><input class="input" type="date" name="targetDate" value="${st.targetDate ?? ''}" style="width:160px"></div>
    </div>

    <div class="section-label">提醒</div>
    <div class="card">
      <div class="setting-row"><span>每週施打日</span>
        <select class="input" name="doseDay" id="doseDay" style="width:120px">${[...WEEK].map((w, k) => `<option value="${k}" ${doseDay === k ? 'selected' : ''}>星期${w}</option>`).join('')}</select></div>
      <div class="setting-row"><span>提醒時間</span><input class="input" type="time" id="doseTime" value="${st.doseTime || '20:00'}"></div>
      <button class="btn ghost" type="button" data-act="ics" style="margin-top:8px">加入手機行事曆（每週重複提醒）</button>
    </div>

    <div class="section-label">資料</div>
    <div class="card btn-row">
      <button class="btn ghost" type="button" data-act="export">匯出備份 (JSON)</button>
      <button class="btn ghost" type="button" data-act="import">從檔案匯入</button>
      <button class="btn danger" type="button" data-act="clear">清除所有紀錄</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
    </div>
    ${disclaimer()}`;

  $$('#profile input').forEach((inp) =>
    inp.addEventListener('change', () => {
      store.setSettings({ [inp.name]: inp.type === 'date' ? inp.value || null : num(inp.value) });
      toast('已儲存');
    })
  );
  $('#doseDay').addEventListener('change', (e) => store.setSettings({ doseDay: +e.target.value }));
  $('#doseTime').addEventListener('change', (e) => store.setSettings({ doseTime: e.target.value }));
  $('#importFile').addEventListener('change', importFile);
}

function makeICS() {
  const st = S();
  const day = st.doseDay ?? (injections()[0] ? parseD(injections()[0].at).getDay() : 1);
  const [hh, mm] = (st.doseTime || '20:00').split(':').map(Number);
  const d = new Date();
  d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7));
  d.setHours(hh, mm, 0, 0);
  const f = (x) => `${x.getFullYear()}${pad2(x.getMonth() + 1)}${pad2(x.getDate())}T${pad2(x.getHours())}${pad2(x.getMinutes())}00`;
  const end = new Date(d.getTime() + 15 * 60000);
  const byday = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][day];
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tirzlog//zh-TW', 'BEGIN:VEVENT',
    `UID:tirzlog-weekly-${Date.now()}`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(d)}`, `DTEND:${f(end)}`, `RRULE:FREQ=WEEKLY;BYDAY=${byday}`,
    'SUMMARY:💉 猛健樂施打時間', 'DESCRIPTION:記得施打並在 App 記錄劑量與部位',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:猛健樂施打時間', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  download('猛健樂提醒.ics', ics, 'text/calendar');
}

async function importFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.injections) || !Array.isArray(data.bodies)) throw new Error('格式不符');
    store.replace(merge(store.data, data));
    toast(`已匯入 ${live(data.injections).length} 筆施打、${live(data.bodies).length} 筆體重`);
  } catch (err) {
    toast('匯入失敗：' + err.message);
  }
  e.target.value = '';
}

/* ================= 表單（底部抽屜） ================= */
const sheet = $('#sheet');
const form = $('#sheetForm');

function openSheet(html, onSubmit) {
  form.innerHTML = `<div class="grab"></div>${html}`;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (e.submitter?.value === 'cancel') return sheet.close();
    if (onSubmit(new FormData(form)) !== false) sheet.close();
  };
  sheet.showModal();
}

const chipsHTML = (group, opts, sel, single = true, fmt = (x) => x) =>
  `<div class="chips">${opts.map((o) => `<button type="button" class="chip ${(Array.isArray(sel) ? sel.includes(o) : sel === o) ? 'on' : ''}" data-group="${group}" ${single ? 'data-single' : ''} data-v="${esc(o)}">${esc(fmt(o))}</button>`).join('')}</div>`;

const scaleHTML = (group, val) =>
  `<div class="scale">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="chip ${val === n ? 'on' : ''}" data-group="${group}" data-single data-v="${n}">${n}</button>`).join('')}</div>`;

const picked = (group) => $$(`.chip.on[data-group="${group}"]`, form).map((c) => c.dataset.v);

function chooseAdd() {
  openSheet(
    `<h3>新增紀錄</h3><div class="btn-row">
      <button class="btn" type="button" data-act="add-inj">${icon('syringe', 24)}施打紀錄</button>
      <button class="btn ghost" type="button" data-act="add-body">${icon('scale', 24)}體重 / 體態紀錄</button>
      <button class="btn ghost" type="button" data-act="add-buy">購買紀錄（金額）</button>
    </div>`,
    () => {}
  );
}

function injForm(rec) {
  const I = injections();
  const r = rec || { at: toDT(new Date()), dose: I[0]?.dose ?? 2.5, site: nextSite(I), effects: [] };
  const custom = !DOSES.includes(r.dose);
  const otherSite = r.site && !SITES.includes(r.site) ? r.site : '';
  openSheet(
    `<h3>${rec ? '編輯' : '新增'}施打紀錄</h3>
    <div class="field"><label>施打時間</label><input class="input" type="datetime-local" name="at" value="${esc(r.at)}" required></div>
    <div class="field"><span class="lbl">劑量 (mg)</span>${chipsHTML('dose', DOSES.map(String), custom ? '' : String(r.dose))}
      <input class="input" style="margin-top:8px" type="number" step="0.1" inputmode="decimal" name="doseCustom" placeholder="其他劑量" value="${custom ? r.dose : ''}"></div>
    <div class="field"><span class="lbl">施打部位</span>${chipsHTML('site', [...SITES, OTHER], otherSite ? OTHER : r.site)}
      <input class="input" style="margin-top:8px" name="siteOther" placeholder="自己填施打部位" value="${esc(otherSite)}" autocomplete="off" ${otherSite ? '' : 'hidden'}></div>
    <div class="field"><label>批號（選填）</label><input class="input" name="batch" value="${esc(r.batch || '')}" autocomplete="off"></div>
    <div class="field"><span class="lbl">副作用 / 感受</span>${chipsHTML('effects', EFFECTS, r.effects || [], false)}</div>
    <div class="field"><span class="lbl">食慾（1 很低 → 5 很好）</span>${scaleHTML('appetite', r.appetite)}</div>
    <div class="field"><span class="lbl">精神</span>${scaleHTML('energy', r.energy)}</div>
    <div class="field"><span class="lbl">心情</span>${scaleHTML('mood', r.mood)}</div>
    <div class="field"><label>備註</label><textarea class="input" name="notes">${esc(r.notes || '')}</textarea></div>
    <div class="actions">
      ${rec ? `<button class="btn danger" type="button" data-del-inj="${rec.id}">刪除</button>` : `<button class="btn ghost" value="cancel">取消</button>`}
      <button class="btn" value="save">儲存</button>
    </div>`,
    (fd) => {
      const dose = num(fd.get('doseCustom')) ?? num(picked('dose')[0]);
      if (!dose) return toast('請選擇劑量'), false;
      if (picked('site')[0] === OTHER && !fd.get('siteOther').trim()) return toast('請填寫施打部位'), false;
      const one = (g) => num(picked(g)[0]);
      store.upsert('injections', {
        id: rec?.id,
        at: fd.get('at'),
        dose,
        site: (picked('site')[0] === OTHER ? fd.get('siteOther').trim() : picked('site')[0]) || null,
        batch: fd.get('batch').trim() || null,
        effects: picked('effects'),
        appetite: one('appetite'),
        energy: one('energy'),
        mood: one('mood'),
        notes: fd.get('notes').trim() || null,
      });
      toast('已儲存施打紀錄');
    }
  );
  // 自訂劑量與 chips 互斥
  $('[name=doseCustom]', form).addEventListener('input', (e) => {
    if (e.target.value) $$('[data-group=dose]', form).forEach((c) => c.classList.remove('on'));
  });
}

function bodyForm(rec) {
  const last = bodies()[0] || {};
  const r = rec || { date: toDate(new Date()) };
  const f = (name, label, ph, step = '0.1') =>
    `<div class="field"><label>${label}</label><input class="input" type="number" inputmode="decimal" step="${step}" name="${name}" value="${r[name] ?? ''}" placeholder="${ph ?? ''}"></div>`;
  openSheet(
    `<h3>${rec ? '編輯' : '新增'}體重 / 體態</h3>
    <div class="grid2">
      <div class="field"><label>日期</label><input class="input" type="date" name="date" value="${esc(r.date)}" required></div>
      ${f('weight', '體重 (kg) *', last.weight)}
    </div>
    <div class="grid2">
      ${f('bodyFat', '體脂率 (%)', last.bodyFat)}
      ${f('muscle', '肌肉量 (kg)', last.muscle)}
      ${f('visceral', '內臟脂肪等級', last.visceral, '0.5')}
      ${f('waist', '腰圍 (cm)', last.waist)}
      ${f('hip', '臀圍 (cm)', last.hip)}
    </div>
    <div class="field"><label>備註</label><textarea class="input" name="notes">${esc(r.notes || '')}</textarea></div>
    <div class="actions">
      ${rec ? `<button class="btn danger" type="button" data-del-body="${rec.id}">刪除</button>` : `<button class="btn ghost" value="cancel">取消</button>`}
      <button class="btn" value="save">儲存</button>
    </div>`,
    (fd) => {
      const weight = num(fd.get('weight'));
      if (weight == null) return toast('請輸入體重'), false;
      store.upsert('bodies', {
        id: rec?.id,
        date: fd.get('date'),
        weight,
        bodyFat: num(fd.get('bodyFat')),
        muscle: num(fd.get('muscle')),
        visceral: num(fd.get('visceral')),
        waist: num(fd.get('waist')),
        hip: num(fd.get('hip')),
        notes: fd.get('notes').trim() || null,
      });
      toast('已儲存體重紀錄');
    }
  );
}

/* ================= 事件 ================= */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;

  if (t.matches('.chip[data-group]')) {
    if (t.hasAttribute('data-single')) {
      const was = t.classList.contains('on');
      $$(`[data-group="${t.dataset.group}"]`, form).forEach((c) => c.classList.remove('on'));
      t.classList.toggle('on', !was);
      if (t.dataset.group === 'dose') $('[name=doseCustom]', form).value = '';
      if (t.dataset.group === 'site') {
        const box = $('[name=siteOther]', form);
        box.hidden = !(t.dataset.v === OTHER && t.classList.contains('on'));
        if (!box.hidden) box.focus();
      }
    } else {
      t.classList.toggle('on');
    }
    return;
  }
  if (t.dataset.go) return go(t.dataset.go);
  if (t.closest('[data-seg]')) {
    const seg = t.closest('[data-seg]').dataset.seg;
    ui[seg] = seg === 'range' ? +t.dataset.v : t.dataset.v;
    return render();
  }
  if (t.dataset.editInj) return injForm(store.data.injections.find((i) => i.id === t.dataset.editInj));
  if (t.dataset.editBody) return bodyForm(store.data.bodies.find((b) => b.id === t.dataset.editBody));
  if (t.dataset.delInj && confirm('確定刪除這筆施打紀錄？')) { store.remove('injections', t.dataset.delInj); sheet.close(); return toast('已刪除'); }
  if (t.dataset.editBuy) return buyForm(store.data.purchases.find((p) => p.id === t.dataset.editBuy));
  if (t.dataset.delBuy && confirm('確定刪除這筆購買紀錄？')) { store.remove('purchases', t.dataset.delBuy); sheet.close(); return toast('已刪除'); }
  if (t.dataset.delBody && confirm('確定刪除這筆體重紀錄？')) { store.remove('bodies', t.dataset.delBody); sheet.close(); return toast('已刪除'); }

  switch (t.dataset.act) {
    case 'add-inj': sheet.close(); return injForm();
    case 'add-body': sheet.close(); return bodyForm();
    case 'add-buy': sheet.close(); return buyForm();
    case 'signin': return cloud.signIn().catch((err) => toast('登入失敗：' + err.message));
    case 'signout': if (confirm('登出後，這台裝置上的資料仍會保留。確定登出？')) await cloud.signOut(); return;
    case 'push': cloud.pushNow(); return toast('備份中…');
    case 'export': return download(`猛健樂紀錄備份-${toDate(new Date())}.json`, JSON.stringify(store.data, null, 2));
    case 'import': return $('#importFile').click();
    case 'ics': return makeICS();
    case 'clear':
      if (confirm('確定要清除所有施打與體重紀錄？（已登入時，雲端也會一起清除）') && confirm('再次確認：此動作無法復原，建議先匯出備份。')) {
        store.removeAll();
        toast('已清除');
      }
      return;
  }
});

$('#fab').addEventListener('click', () => {
  if (ui.view === 'injections') injForm();
  else if (ui.view === 'body') bodyForm();
  else chooseAdd();
});

// 只有「按下與放開都在抽屜外的暗色背景」才關閉。
// 日期／時間選擇器是系統原生視窗，點它時瀏覽器可能把 click 算在 dialog 上，不能只看 e.target。
let downOnBackdrop = false;
const outsideSheet = (e) => {
  const r = sheet.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};
sheet.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === sheet && outsideSheet(e); });
sheet.addEventListener('click', (e) => {
  const close = downOnBackdrop && e.target === sheet && outsideSheet(e);
  downOnBackdrop = false;
  if (close) sheet.close();
});

// 輸入框（尤其是日期選擇器）開著時重畫畫面，會把輸入框換掉、選擇器就被關掉，所以等離開輸入框再重畫。
let waitingBlur = false;
function safeRender() {
  const a = document.activeElement;
  if (a && a.matches('input, select, textarea') && a.closest('.view')) {
    if (!waitingBlur) {
      waitingBlur = true;
      a.addEventListener('blur', () => { waitingBlur = false; setTimeout(safeRender, 0); }, { once: true });
    }
    return;
  }
  render();
}

// 手機開啟鍵盤或選擇器時只會改變高度，寬度沒變就不用重畫
let rz, lastW = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastW) return;
  lastW = window.innerWidth;
  clearTimeout(rz);
  rz = setTimeout(safeRender, 150);
});

$$('[data-icon]').forEach((s) => (s.innerHTML = icon(s.dataset.icon, 30)));
$('#fab').innerHTML = icon('plus', 30);

store.subscribe(() => safeRender());
cloud.on(() => safeRender());

render();
initCloud();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
