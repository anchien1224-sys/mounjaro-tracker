// 可愛手繪風圖示（32×32，奶油色描邊 + 粉彩填色 + 小臉）
// 線條抖動感由 index.html 裡的 #wobble 濾鏡產生
const INK = '#3b2546';
const LINE = '#fff4ea';

const face = (cx, cy, w = 3.6) => `
  <g stroke="none" fill="${INK}"><circle cx="${cx - w / 2}" cy="${cy}" r=".95"/><circle cx="${cx + w / 2}" cy="${cy}" r=".95"/></g>
  <path d="M${cx - 1.1} ${cy + 1.5} Q${cx} ${cy + 2.7} ${cx + 1.1} ${cy + 1.5}" stroke="${INK}" stroke-width="1.1" fill="none"/>
  <g stroke="none" fill="#fb7185" opacity=".6"><ellipse cx="${cx - w / 2 - 1.3}" cy="${cy + 1.3}" rx="1.1" ry=".7"/><ellipse cx="${cx + w / 2 + 1.3}" cy="${cy + 1.3}" rx="1.1" ry=".7"/></g>`;

const sparkle = (x, y, r = 2.6, fill = '#fde68a') =>
  `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}" stroke-width="1.1"/>`;

function gearBumps() {
  let s = '';
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + 0.2;
    s += `<circle cx="${(16 + Math.cos(a) * 10).toFixed(2)}" cy="${(16.5 + Math.sin(a) * 10).toFixed(2)}" r="3.1" fill="#c4b5fd"/>`;
  }
  return s;
}

export const ICONS = {
  syringe: `
    <g transform="rotate(-38 16 16)">
      <path d="M16 9 L16.1 4.9 M12.6 4.4 C14.4 4 17.8 4.1 19.5 4.6" fill="none"/>
      <path d="M16 25.2 L16.1 30" fill="none"/>
      <path d="M11.4 9.6 C11.2 8.6 20.8 8.4 20.6 9.5 L20.8 23.9 C20.7 25.3 11.5 25.2 11.3 24 Z" fill="#ffb3c7"/>
      <path d="M11.6 20.4 C14 20.1 18 20.6 20.6 20.3" fill="none" stroke-width="1.1" opacity=".8"/>
      ${face(16, 14.2, 3.4)}
    </g>
    ${sparkle(26.4, 6, 2.6)}`,

  scale: `
    <path d="M6.2 9.6 C6 6.9 7.6 6.1 10 6.2 L22.3 6 C25 6.1 26 7.4 25.8 9.8 L25.7 23.4 C25.8 25.8 24.4 26.3 22 26.2 L9.6 26.4 C7.2 26.3 6.3 25.4 6.4 23 Z" fill="#a7f3d0"/>
    <path d="M10.6 13.4 C11.2 9.4 20.8 9.2 21.4 13.3 Z" fill="#fff7ed" stroke-width="1.3"/>
    <path d="M16 12.9 L18.3 10.7" stroke="${INK}" stroke-width="1.1"/>
    ${face(16, 18.4, 4.2)}`,

  chart: `
    <path d="M6.6 25.6 L6.8 17.4 C6.9 16 10 16 10.1 17.4 L10.3 25.5 Z" fill="#c4b5fd"/>
    <path d="M13.8 25.6 L14 11.4 C14.1 10 17.3 10 17.3 11.4 L17.5 25.5 Z" fill="#fbcfe8"/>
    <path d="M21 25.6 L21.2 14.6 C21.3 13.2 24.4 13.2 24.5 14.6 L24.7 25.5 Z" fill="#fde68a"/>
    <path d="M4.4 26.1 C11 25.5 20 26.5 27.6 25.9" fill="none"/>
    <g stroke="none" fill="${INK}"><circle cx="14.9" cy="15.2" r=".75"/><circle cx="16.5" cy="15.2" r=".75"/></g>
    <path d="M15.1 16.7 Q15.7 17.5 16.3 16.7" stroke="${INK}" stroke-width="1" fill="none"/>
    ${sparkle(8.4, 8.6, 2.8)}`,

  gear: `
    ${gearBumps()}
    <circle cx="16" cy="16.5" r="9.6" fill="#c4b5fd" stroke="none"/>
    <path d="M16 7.4 C21.4 7.2 25.3 11.4 25.1 16.6 C24.9 21.8 20.9 25.7 15.8 25.6 C10.6 25.4 6.8 21.4 7 16.2 C7.2 11.2 10.8 7.5 16 7.4 Z" fill="none" stroke-width="1.2" opacity=".5"/>
    ${face(16, 15.6, 4)}`,

  target: `
    <path d="M16 4.6 C22.6 4.4 27.6 9.4 27.4 16.2 C27.2 22.6 22.4 27.6 15.8 27.4 C9.4 27.2 4.4 22.2 4.6 15.8 C4.8 9.4 9.6 4.8 16 4.6 Z" fill="#fecdd3"/>
    <path d="M16 9.4 C19.9 9.2 22.8 12.2 22.6 16.1 C22.4 19.8 19.6 22.7 15.9 22.6 C12.1 22.5 9.3 19.6 9.4 15.8 C9.6 12.1 12.4 9.5 16 9.4 Z" fill="#fff7ed"/>
    <path d="M16 19.8 C13.2 17.9 12.4 16.4 12.6 15.2 C12.9 13.6 15 13.2 16 14.6 C17 13.2 19.1 13.6 19.3 15.2 C19.5 16.4 18.7 17.9 16 19.8 Z" fill="#fb7185" stroke-width="1.2"/>
    ${sparkle(26.6, 5.4, 2.4)}`,

  flask: `
    <path d="M13.6 5 L13.5 12.4 L6.6 24.2 C5.6 26.2 6.8 27.4 8.8 27.3 L23.4 27.2 C25.4 27.3 26.4 26 25.4 24.1 L18.5 12.3 L18.4 5" fill="#ede9fe"/>
    <path d="M9.4 19.4 C13 18.3 19 20.3 22.6 19.1 L25.1 24 C26 26 25.2 27 23.3 27 L8.9 27.1 C6.9 27.2 6 26.1 6.9 24.3 Z" fill="#c084fc" stroke="none"/>
    <path d="M13.6 5 L13.5 12.4 L6.6 24.2 C5.6 26.2 6.8 27.4 8.8 27.3 L23.4 27.2 C25.4 27.3 26.4 26 25.4 24.1 L18.5 12.3 L18.4 5" fill="none"/>
    <path d="M12.4 4.7 C14.6 4.4 17.4 4.4 19.6 4.7" fill="none"/>
    <circle cx="19.6" cy="15.6" r="1.1" fill="#fff7ed" stroke-width="1"/>
    <circle cx="17.4" cy="12.6" r=".7" fill="#fff7ed" stroke="none"/>
    ${face(16, 22.4, 3.8)}`,

  heart: `
    <path d="M16 26.6 C9 21.6 4.8 17.6 5.2 12.2 C5.6 8 10.6 6.2 13.4 9.4 C14.6 10.6 15.4 11.6 16 12.4 C16.8 11.4 17.6 10.4 18.8 9.3 C21.8 6.3 26.8 8.2 26.9 12.6 C27 17.8 22.6 21.8 16 26.6 Z" fill="#f9a8d4"/>
    <path d="M9 11.6 C9.4 10.4 10.4 9.8 11.4 10" fill="none" stroke-width="1.3" opacity=".9"/>
    ${face(16, 15.8, 4)}`,

  cloud: `
    <path d="M9 24.6 C5.4 24.7 4.2 20.4 6.8 18.4 C6 14.6 10 12.4 12.6 14.2 C13.6 10 19.6 9.4 21.2 13.6 C24.6 13 27.4 16.4 25.8 19.4 C28.4 21.4 26.8 24.8 23.6 24.7 Z" fill="#bae6fd"/>
    ${face(16.2, 18.6, 4.2)}
    ${sparkle(7.4, 7.6, 2.6)}
    ${sparkle(26.2, 8.6, 1.7, '#fbcfe8')}`,

  plus: `
    <path d="M16 6.4 C16.4 12 15.8 20 16.2 25.8 M6.4 16.2 C12 15.8 20 16.4 25.6 15.9" fill="none" stroke-width="3"/>`,
};

export const icon = (name, size = 42, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"><g filter="url(#wobble)" stroke="${LINE}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g></svg>`;
