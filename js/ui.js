// Tiny DOM helpers. All text goes in as text nodes, so imported notes can never run as code.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false));
  if (tag === 'select' && props?.value !== undefined) el.value = props.value;
  return el;
}
export const needs = (v, unit = '') => v === null || v === undefined || v === '' ? h('span', { class: 'needs' }, 'needs entry') : `${v}${unit}`;
export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), control, hint && h('span', { class: 'hint' }, hint));

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
}
export function ask({ title, body, yes = 'OK', no = 'Cancel', danger = false }) {
  return new Promise(ok => {
    const done = v => { d.close(); d.remove(); ok(v); };
    const d = h('dialog', { 'aria-label': title, oncancel: e => { e.preventDefault(); done(false); } },
      h('h2', {}, title), [body].flat().map(b => typeof b === 'string' ? h('p', {}, b) : b),
      h('div', { class: 'row' }, no && h('button', { onclick: () => done(false) }, no), h('button', { class: danger ? 'danger' : 'primary', onclick: () => done(true) }, yes)));
    document.body.append(d); d.showModal();
  });
}
// One-tap choices. Tapping the chosen one again clears it.
export function chips(label, options, value, onpick, cls = '') {
  const btns = options.map(([v, text]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === value), onclick: () => { value = v === value ? null : v; paint(); onpick(value); } }, text));
  const paint = () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === value)));
  const el = h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', { class: 'label' }, label), h('div', { class: `chips ${cls}` }, btns));
  el.set = v => { value = v; paint(); };
  return el;
}
export async function shareFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
export const pickFile = accept => new Promise(ok => {
  const i = h('input', { type: 'file', accept, class: 'offscreen', onchange: async () => { const f = i.files[0]; i.remove(); ok(f ? await f.text() : null); }, oncancel: () => { i.remove(); ok(null); } });
  document.body.append(i); i.click();
});
export function swipe(el, move) {
  let t0 = null;
  el.addEventListener('touchstart', e => { t0 = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!t0) return;
    const dx = e.changedTouches[0].clientX - t0[0], dy = e.changedTouches[0].clientY - t0[1]; t0 = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
  }, { passive: true });
  return el;
}
