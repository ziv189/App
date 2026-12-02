// Keyboard, mouse and simple touch. `down(code)` is held, `pressed(code)` is true for one frame.
export class Input {
  constructor(target) {
    this.held = new Set(); this.hit = new Set(); this.mouse = { x: 0, y: 0, dx: 0, dy: 0, down: false, clicked: false, wheel: 0 };
    this.touchMove = { x: 0, y: 0 }; this.touchActive = false;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.held.add(e.code); this.hit.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    target.addEventListener('pointerdown', e => { this.mouse.down = true; this.mouse.clicked = true; this.mouse.x = e.clientX; this.mouse.y = e.clientY; this._start = [e.clientX, e.clientY]; if (e.pointerType === 'touch') this.touchActive = true; });
    addEventListener('pointerup', () => { this.mouse.down = false; this.touchActive = false; this.touchMove.x = this.touchMove.y = 0; });
    addEventListener('pointermove', e => {
      this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.touchActive && this._start) {
        const dx = e.clientX - this._start[0], dy = e.clientY - this._start[1], r = Math.max(1, Math.hypot(dx, dy));
        const k = Math.min(1, r / 60); this.touchMove.x = dx / r * k; this.touchMove.y = dy / r * k;
      }
    });
    target.addEventListener('wheel', e => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  down(...codes) { return codes.some(c => this.held.has(c)); }
  pressed(...codes) { return codes.some(c => this.hit.has(c)); }
  // movement axes from WASD / arrows / touch drag
  axis() {
    let x = 0, y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1; if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1; if (this.down('KeyS', 'ArrowDown')) y += 1;
    if (this.touchActive) { x += this.touchMove.x; y += this.touchMove.y; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  endFrame() { this.hit.clear(); this.mouse.clicked = false; this.mouse.dx = this.mouse.dy = 0; this.mouse.wheel = 0; }
}
