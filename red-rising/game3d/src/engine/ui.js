// DOM overlays: fades, subtitles, chapter cards, prompts, HUD meters and help text.
const $ = id => document.getElementById(id);

const NAMES = { darrow: 'Darrow', augustus: 'The Gold', narol: 'Narol', barlow: 'Barlow', kieran: 'Kieran', loran: 'Loran' };
const PORTRAITS = {
  augustus: 'assets/chars/portrait_augustus.webp', narol: 'assets/chars/portrait_narol.webp', barlow: 'assets/chars/portrait_barlow.webp',
  kieran: 'assets/chars/portrait_kieran.webp', loran: 'assets/chars/portrait_loran.webp', darrow: 'assets/chars/portrait_darrow.webp',
};

export class UI {
  constructor() {
    this.fadeEl = $('fade'); this.sub = $('sub'); this.subName = $('subName'); this.subText = $('subText'); this.subPortrait = $('subPortrait');
    this.card = $('card'); this.hud = $('hud'); this.hudTop = $('hudTop'); this.prompt = $('prompt'); this.toastEl = $('toast'); this.help = $('help');
    this.panel = $('hudPanel'); this.skipHint = $('skipHint');
    this.meters = {};
  }
  fade(alpha, sec = 0.6, color = '#000') {
    this.fadeEl.style.transition = `opacity ${sec}s linear`; this.fadeEl.style.background = color;
    this.fadeEl.style.opacity = alpha; return new Promise(r => setTimeout(r, sec * 1000));
  }
  say(speaker, text, { narration = false, radio = false } = {}) {
    this.sub.hidden = false; this.sub.classList.toggle('narration', narration); this.sub.classList.toggle('radio', radio);
    this.subName.textContent = narration ? '' : (NAMES[speaker] || speaker) + (radio ? ' · radio' : '');
    this.subName.hidden = narration;
    this.subText.textContent = text;
    const p = !narration && PORTRAITS[speaker];
    this.subPortrait.hidden = !p; if (p) this.subPortrait.style.backgroundImage = `url('${p}')`;
  }
  unsay() { this.sub.hidden = true; }
  showCard(kicker, title, sub = '') { this.card.hidden = false; $('cardKicker').textContent = kicker; $('cardTitle').textContent = title; $('cardSub').textContent = sub; }
  hideCard() { this.card.hidden = true; }
  showHud(v = true) { this.hud.hidden = !v; }
  setPrompt(html) { if (!html) { this.prompt.hidden = true; return; } this.prompt.hidden = false; if (this.prompt.innerHTML !== html) this.prompt.innerHTML = html; }
  toast(text) { const t = this.toastEl; t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
  setHelp(html) { this.help.hidden = !html; if (html) this.help.innerHTML = html; }
  // meters in the top bar: meter(id, label, valueText, frac 0..1, cls)
  meter(id, label, value, frac = null, cls = '') {
    let m = this.meters[id];
    if (!m) {
      m = document.createElement('div'); m.className = 'meter'; m.innerHTML = `<span class="l"></span><b></b>${frac == null ? '' : '<div class="bar"><i></i></div>'}`;
      this.hudTop.appendChild(m); this.meters[id] = m;
    }
    m.querySelector('.l').textContent = label; m.querySelector('b').textContent = value;
    const bar = m.querySelector('.bar i'); if (bar && frac != null) bar.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
    m.className = 'meter ' + cls;
  }
  clearMeters() { this.hudTop.innerHTML = ''; this.meters = {}; }
  showPanel(v) { this.panel.hidden = !v; document.body.classList.toggle('panel-on', !!v); }
}
