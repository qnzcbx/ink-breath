import './style.css';
import { InkEngine, type Renderer, type Quality, type Motif, type BambooOptions } from '../../src/main';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const host = $('stage'), input = $<HTMLInputElement>('phrase');
let ink: InkEngine, dark = false, composing = false, waitText = 0, toastTimer = 0;
// 参考图只属于演示页。发布包和普通首页都不请求它。
const [reference] = Object.values(import.meta.glob<string>('../../tasks/assets/*静夜早安.png', {
  eager: true, query: '?url', import: 'default',
}));
if (!reference) document.querySelector('#bambooView option[value="compare"]')?.remove();
function bambooSettings(): BambooOptions {
  return {
    view: $<HTMLSelectElement>('bambooView').value as BambooOptions['view'],
    mode: $<HTMLSelectElement>('bambooMode').value as BambooOptions['mode'],
    breeze: $('breezeToggle').getAttribute('aria-pressed') === 'true',
    reference,
  };
}
function mount() {
  ink?.destroy();
  ink = new InkEngine({ container: host, bamboo: bambooSettings(), theme: dark ? 'dark' : 'light',
    renderer: $<HTMLSelectElement>('renderer').value as Renderer,
    quality: $<HTMLSelectElement>('quality').value as Quality });
  syncSettings(); ink.setMotif($<HTMLSelectElement>('motif').value as Motif);
  ink.setText(input.value);
}
function syncSettings() {
  ink.configure({ density: +$<HTMLInputElement>('density').value / 100,
    flow: +$<HTMLInputElement>('flow').value / 100,
    auto: $('autoToggle').getAttribute('aria-pressed') === 'true',
    motif: $('motifToggle').getAttribute('aria-pressed') === 'true',
    vertical: $('verticalToggle').getAttribute('aria-pressed') === 'true' });
}
function notify(text: string) {
  $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('show'), 2300);
}
function submit() {
  clearTimeout(waitText); if (composing) return;
  ink.setText(input.value); input.blur();
  const caption = document.getElementById('verticalCaption');
  if (caption) caption.textContent = /[荷莲池塘]/.test(input.value) ? '雨从荷心落，鱼向水底游。' : /雨/.test(input.value) ? '雨落无声，墨自成波。' : '一池墨色，听见片刻心绪。';
}
function schedule() { clearTimeout(waitText); if (!composing) waitText = window.setTimeout(() => ink.setText(input.value), 450); }
input.addEventListener('compositionstart', () => { composing = true; clearTimeout(waitText); });
input.addEventListener('compositionend', () => { composing = false; schedule(); });
input.addEventListener('input', schedule);
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
$('submitBtn').onclick = submit;
document.querySelectorAll<HTMLButtonElement>('.example').forEach(button => button.onclick = () => { input.value = button.dataset.phrase ?? ''; submit(); });
const moonIcon = $('themeBtn').innerHTML;
$('themeBtn').onclick = () => {
  dark = !dark; document.body.dataset.theme = dark ? 'dark' : 'light'; ink.setTheme(dark ? 'dark' : 'light');
  $('themeBtn').innerHTML = dark ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="12" cy="12" r="3.7"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/></svg>' : moonIcon;
};
$('settingsBtn').onclick = () => { const show = $('settings').classList.toggle('show'); $('settingsBtn').setAttribute('aria-expanded', String(show)); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('settings').classList.remove('show'); $('settingsBtn').setAttribute('aria-expanded', 'false'); input.blur(); } });
for (const id of ['density', 'flow']) $<HTMLInputElement>(id).oninput = () => { $(id + 'Val').textContent = $<HTMLInputElement>(id).value + '%'; syncSettings(); };
for (const id of ['autoToggle', 'motifToggle', 'verticalToggle']) $(id).onclick = () => { $(id).setAttribute('aria-pressed', String($(id).getAttribute('aria-pressed') !== 'true')); syncSettings(); };
for (const id of ['bambooView', 'bambooMode']) {
  $(id).onchange = () => ink.configure({ bamboo: bambooSettings() });
}
$('breezeToggle').onclick = () => {
  const button = $('breezeToggle');
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  ink.configure({ bamboo: bambooSettings() });
};
$('clearBtn').onclick = () => { clearTimeout(waitText); ink.clear(); input.value = ''; notify('水面澄明，万物归于静'); };
$('inkBtn').onclick = () => { ink.dropInk(.17 + Math.random() * .65, .2 + Math.random() * .62, 1.1); notify('一滴墨，落入水中'); };
$('replayBtn').onclick = submit;
for (const id of ['renderer', 'quality']) $(id).onchange = () => { try { mount(); } catch (error) { notify(String(error)); } };
$('motif').onchange = () => ink.setMotif($<HTMLSelectElement>('motif').value as Motif);
$('size').onchange = () => {
  const size = $<HTMLSelectElement>('size').value;
  host.style.width = size === 'small' ? '768px' : size === 'mobile' ? '400px' : '100%';
  host.style.height = size === 'small' ? '560px' : size === 'mobile' ? '800px' : '100svh';
  host.style.maxWidth = '100%'; ink.resize();
};
mount();
window.addEventListener('pagehide', () => { clearTimeout(waitText); clearTimeout(toastTimer); ink.destroy(); });
