// 輕量 SVG 圖表（雙 Y 軸：折線 / 長條 / 面積）
const NS = 'http://www.w3.org/2000/svg';

function niceRange(min, max, zero) {
  if (zero) min = Math.min(0, min);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12;
  return [zero ? min : min - pad, max + pad];
}

const fmtNum = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : (Math.round(v * 10) / 10).toString());

/**
 * @param {HTMLElement} el
 * @param {{xMin:number,xMax:number,height?:number,series:Array<{type:'line'|'bar'|'area',axis:'l'|'r',color:string,points:Array<[number,number]>,label?:string}>, now?:number}} o
 */
export function drawChart(el, o) {
  const W = Math.max(260, el.clientWidth || 340);
  const H = o.height || 180;
  const pad = { l: 34, r: 34, t: 10, b: 22 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const span = Math.max(1, o.xMax - o.xMin);
  const X = (x) => pad.l + ((x - o.xMin) / span) * iw;

  const axes = {};
  for (const ax of ['l', 'r']) {
    const ss = o.series.filter((s) => s.axis === ax && s.points.length);
    if (!ss.length) continue;
    const ys = ss.flatMap((s) => s.points.map((p) => p[1]));
    const zero = ss.some((s) => s.type === 'bar' || s.zero);
    const [lo, hi] = niceRange(Math.min(...ys), Math.max(...ys), zero);
    axes[ax] = { lo, hi, Y: (y) => pad.t + ih - ((y - lo) / (hi - lo)) * ih };
  }

  let s = `<svg xmlns="${NS}" viewBox="0 0 ${W} ${H}" height="${H}" role="img">`;
  s += `<defs>`;
  o.series.forEach((sr, i) => {
    s += `<linearGradient id="g${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${sr.color}" stop-opacity=".35"/><stop offset="1" stop-color="${sr.color}" stop-opacity="0"/></linearGradient>`;
  });
  s += `</defs>`;

  // 格線 + Y 軸刻度
  for (let k = 0; k <= 3; k++) {
    const y = pad.t + (ih * k) / 3;
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="#27272a" stroke-dasharray="3 4"/>`;
    for (const [ax, a] of Object.entries(axes)) {
      const v = a.hi - ((a.hi - a.lo) * k) / 3;
      const x = ax === 'l' ? pad.l - 6 : W - pad.r + 6;
      s += `<text x="${x}" y="${y + 4}" fill="#71717a" font-size="10" text-anchor="${ax === 'l' ? 'end' : 'start'}">${fmtNum(v)}</text>`;
    }
  }

  // X 軸日期
  const ticks = 4;
  for (let k = 0; k <= ticks; k++) {
    const t = o.xMin + (span * k) / ticks;
    const d = new Date(t);
    const anchor = k === 0 ? 'start' : k === ticks ? 'end' : 'middle';
    s += `<text x="${X(t)}" y="${H - 6}" fill="#71717a" font-size="10" text-anchor="${anchor}">${d.getMonth() + 1}/${d.getDate()}</text>`;
  }

  // 今天
  if (o.now && o.now > o.xMin && o.now < o.xMax) {
    s += `<line x1="${X(o.now)}" x2="${X(o.now)}" y1="${pad.t}" y2="${pad.t + ih}" stroke="#a78bfa" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
  }

  o.series.forEach((sr, i) => {
    const a = axes[sr.axis];
    if (!a || !sr.points.length) return;
    const pts = sr.points.filter((p) => p[0] >= o.xMin - 1 && p[0] <= o.xMax + 1);
    if (!pts.length) return;
    if (sr.type === 'bar') {
      const bw = Math.max(4, Math.min(14, (iw / Math.max(pts.length, 1)) * 0.5));
      for (const [x, y] of pts) {
        const top = a.Y(y);
        s += `<rect x="${X(x) - bw / 2}" y="${top}" width="${bw}" height="${Math.max(1, a.Y(a.lo < 0 ? 0 : a.lo) - top)}" rx="3" fill="${sr.color}" fill-opacity=".55"/>`;
      }
      return;
    }
    const d = pts.map(([x, y], j) => `${j ? 'L' : 'M'}${X(x).toFixed(1)},${a.Y(y).toFixed(1)}`).join('');
    if (sr.type === 'area') {
      const base = a.Y(Math.max(a.lo, 0));
      s += `<path d="${d}L${X(pts.at(-1)[0]).toFixed(1)},${base}L${X(pts[0][0]).toFixed(1)},${base}Z" fill="url(#g${i})"/>`;
    }
    s += `<path d="${d}" fill="none" stroke="${sr.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (sr.type === 'line' && pts.length <= 60) {
      for (const [x, y] of pts) s += `<circle cx="${X(x)}" cy="${a.Y(y)}" r="3" fill="#0a0a0b" stroke="${sr.color}" stroke-width="2"/>`;
    }
  });

  s += `</svg>`;
  el.innerHTML = s;
}
