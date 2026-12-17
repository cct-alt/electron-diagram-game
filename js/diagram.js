/**
 * diagram.js
 * SVG 電子圖渲染器：中央只顯示化學符號（無外框圓圈），支援互動、示範動畫及小型對照圖
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

class ElectronDiagram {
  /**
   * @param {HTMLElement} container - 要放入 SVG 的 DOM 容器
   * @param {Object} options
   * @param {boolean} options.interactive - 是否容許點擊電子層加電子／點交叉移除
   * @param {boolean} options.showEmptyShells - 是否顯示尚未放置電子的空電子層（虛線）
   * @param {boolean} options.compact - 是否為小型預覽模式（例如錯題對照圖）
   * @param {Function} options.onChange - (shells, info) => void
   * @param {Function} options.onLimitReached - (shellIndex, max) => void
   */
  constructor(container, options = {}) {
    this.container = container;
    this.interactive = options.interactive !== false;
    this.showEmptyShells = options.showEmptyShells !== false;
    this.compact = Boolean(options.compact);
    this.onChange = options.onChange || null;
    this.onLimitReached = options.onLimitReached || null;
    this.disabled = false;

    this.cx = 210;
    this.cy = 210;
    this.shellRadii = [68, 108, 148, 186];
    this.crossHalf = this.compact ? 6.8 : 6.4;
    this.haloR = this.compact ? 9.8 : 9.4;

    this.symbol = '?';
    this.shells = [0, 0, 0, 0];
    this.highlightShell = -1;
    this.newestElectron = null; // { shellIndex, slotIndex }

    this.uid = 'dg_' + Math.random().toString(36).slice(2, 9);
    this._initSvg();
    this.render();
  }

  _initSvg() {
    this.container.innerHTML = '';
    this.svg = createSvgEl('svg', {
      viewBox: '0 0 420 420',
      class: `electron-svg ${this.interactive ? 'is-interactive' : 'is-readonly'} ${this.compact ? 'is-compact' : ''}`,
      role: 'img',
      'aria-label': '原子電子圖'
    });

    // 層次群組（由底層至頂層）
    this.bgHoverGroup = createSvgEl('g', { class: 'layer-hover-bg' });
    this.ringsGroup = createSvgEl('g', { class: 'layer-rings' });
    this.hitGroup = createSvgEl('g', { class: 'layer-hit-rings' });
    this.nucleusGroup = createSvgEl('g', { class: 'layer-nucleus' });
    this.electronsGroup = createSvgEl('g', { class: 'layer-electrons' });

    this.svg.appendChild(this.bgHoverGroup);
    this.svg.appendChild(this.ringsGroup);
    this.svg.appendChild(this.hitGroup);
    this.svg.appendChild(this.nucleusGroup);
    this.svg.appendChild(this.electronsGroup);

    this.container.appendChild(this.svg);
  }

  /**
   * 計算某個電子層所有電子（交叉 ×）的 SVG 座標
   * 第 1 層（上限 2）：先「上」，第 2 粒放「下」
   * 第 2、3、4 層（最多顯示 8）：先「上、右、下、左」單放，滿 4 粒才兩兩成對
   */
  getElectronPositions(shellIndex, count) {
    const r = this.shellRadii[shellIndex];
    const cx = this.cx;
    const cy = this.cy;
    const positions = [];

    if (count <= 0) return positions;

    if (shellIndex === 0) {
      const angles = [-Math.PI / 2, Math.PI / 2];
      for (let i = 0; i < Math.min(count, 2); i++) {
        positions.push({
          x: cx + r * Math.cos(angles[i]),
          y: cy + r * Math.sin(angles[i]),
          angle: angles[i],
          slotIndex: i
        });
      }
      return positions;
    }

    const cardinalAngles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
    const tangentHalfGap = shellIndex === 1 ? 10.6 : shellIndex === 2 ? 11.4 : 12.0;
    const deltaTheta = tangentHalfGap / r;
    const limit = ElementData.SHELL_MAX[shellIndex] || 8;

    for (let k = 0; k < Math.min(count, limit); k++) {
      const cardinal = k % 4;
      const isSecondInPair = k >= 4;
      const hasPair = count > cardinal + 4;

      let angle = cardinalAngles[cardinal];
      if (hasPair) {
        angle += isSecondInPair ? deltaTheta : -deltaTheta;
      }

      positions.push({
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        angle,
        slotIndex: k
      });
    }
    return positions;
  }

  /** 更新顯示狀態 */
  setState({ symbol, shells, highlightShell = -1, newestElectron = null }) {
    if (symbol !== undefined) this.symbol = symbol;
    if (shells !== undefined) this.shells = ElementData.normalizeConfig(shells);
    this.highlightShell = highlightShell;
    this.newestElectron = newestElectron;
    this.render();
  }

  setDisabled(flag) {
    this.disabled = Boolean(flag);
    this.svg.classList.toggle('is-disabled', this.disabled);
  }

  clear(silent = false) {
    this.shells = [0, 0, 0, 0];
    this.newestElectron = null;
    this.render();
    if (!silent && this.onChange) {
      this.onChange([...this.shells], { action: 'clear' });
    }
  }

  addElectron(shellIndex) {
    if (this.disabled) return false;
    const max = ElementData.SHELL_MAX[shellIndex];
    if (this.shells[shellIndex] >= max) {
      this._shakeRing(shellIndex);
      if (this.onLimitReached) this.onLimitReached(shellIndex, max);
      return false;
    }
    const newCount = this.shells[shellIndex] + 1;
    this.shells[shellIndex] = newCount;
    this.newestElectron = { shellIndex, slotIndex: newCount - 1 };
    this.render();
    if (this.onChange) {
      this.onChange([...this.shells], { action: 'add', shellIndex, count: newCount });
    }
    return true;
  }

  removeElectron(shellIndex) {
    if (this.disabled) return false;
    if (this.shells[shellIndex] <= 0) return false;
    const newCount = this.shells[shellIndex] - 1;
    this.shells[shellIndex] = newCount;
    this.newestElectron = null;
    this.render();
    if (this.onChange) {
      this.onChange([...this.shells], { action: 'remove', shellIndex, count: newCount });
    }
    return true;
  }

  getShells() {
    return [...this.shells];
  }

  getTotalElectrons() {
    return this.shells.reduce((sum, n) => sum + n, 0);
  }

  _shakeRing(shellIndex) {
    const ringEl = this.ringsGroup.querySelector(`[data-shell="${shellIndex}"]`);
    if (!ringEl) return;
    ringEl.classList.remove('ring-limit-flash');
    void ringEl.getBoundingClientRect();
    ringEl.classList.add('ring-limit-flash');
  }

  render() {
    this.bgHoverGroup.innerHTML = '';
    this.ringsGroup.innerHTML = '';
    this.hitGroup.innerHTML = '';
    this.nucleusGroup.innerHTML = '';
    this.electronsGroup.innerHTML = '';

    let maxActiveShell = -1;
    for (let i = 3; i >= 0; i--) {
      if (this.shells[i] > 0) {
        maxActiveShell = i;
        break;
      }
    }

    // 1. 電子層圓環與點擊感應區
    this.shellRadii.forEach((r, idx) => {
      const count = this.shells[idx];
      const meta = ElementData.SHELL_META[idx];
      const shouldShow = this.showEmptyShells || idx <= Math.max(0, maxActiveShell);
      if (!shouldShow) return;

      const hoverRing = createSvgEl('circle', {
        cx: this.cx,
        cy: this.cy,
        r,
        fill: 'none',
        stroke: meta.soft,
        'stroke-width': 32,
        opacity: this.highlightShell === idx ? 0.92 : 0,
        class: `shell-glow shell-glow-${idx}`
      });
      hoverRing.dataset.shell = idx;
      this.bgHoverGroup.appendChild(hoverRing);

      const isFilled = count > 0;
      const isFull = count >= meta.max;
      const ring = createSvgEl('circle', {
        cx: this.cx,
        cy: this.cy,
        r,
        fill: 'none',
        stroke: isFilled ? meta.color : '#CBD5E1',
        'stroke-width': this.compact ? (isFilled ? 3.2 : 1.6) : (isFilled ? (isFull ? 3.0 : 2.5) : 1.9),
        'stroke-dasharray': isFilled ? 'none' : '6 6',
        opacity: isFilled ? 1 : (this.interactive ? 0.85 : 0.45),
        class: `shell-ring shell-ring-${idx} ${isFilled ? 'has-electrons' : 'is-empty'}`
      });
      ring.dataset.shell = idx;
      this.ringsGroup.appendChild(ring);

      if (!this.compact && this.interactive && !isFilled) {
        const labelAngle = Math.PI / 4;
        const tx = this.cx + r * Math.cos(labelAngle);
        const ty = this.cy + r * Math.sin(labelAngle);
        const pill = createSvgEl('circle', {
          cx: tx,
          cy: ty,
          r: 8.5,
          fill: '#FFFFFF',
          stroke: '#CBD5E1',
          'stroke-width': 1.2
        });
        const label = createSvgEl('text', {
          x: tx,
          y: ty + 3.2,
          'text-anchor': 'middle',
          'font-size': 9.5,
          'font-weight': '700',
          fill: '#94A3B8',
          class: 'shell-num-hint'
        });
        label.textContent = String(idx + 1);
        this.ringsGroup.appendChild(pill);
        this.ringsGroup.appendChild(label);
      }

      if (this.interactive) {
        const hitRing = createSvgEl('circle', {
          cx: this.cx,
          cy: this.cy,
          r,
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': 35,
          class: 'shell-hit-area'
        });
        hitRing.dataset.shell = idx;
        hitRing.addEventListener('pointerenter', () => {
          if (this.disabled) return;
          hoverRing.setAttribute('opacity', '0.88');
        });
        hitRing.addEventListener('pointerleave', () => {
          hoverRing.setAttribute('opacity', this.highlightShell === idx ? '0.92' : '0');
        });
        hitRing.addEventListener('click', (e) => {
          e.stopPropagation();
          this.addElectron(idx);
        });
        this.hitGroup.appendChild(hitRing);
      }
    });

    // 2. 中央只顯示化學符號（不繪製任何圓圈或底色）
    const symbolLen = String(this.symbol || '').length;
    const fontSize = this.compact
      ? (symbolLen >= 2 ? 32 : 36)
      : (symbolLen >= 2 ? 32 : 38);

    const nucText = createSvgEl('text', {
      x: this.cx,
      y: this.cy,
      dy: '0.35em',
      'text-anchor': 'middle',
      'font-size': fontSize,
      'font-weight': '900',
      fill: '#2D3748',
      class: 'nucleus-symbol'
    });
    nucText.textContent = this.symbol || '';
    this.nucleusGroup.appendChild(nucText);

    // 3. 繪製各電子層上的交叉 ×
    this.shellRadii.forEach((r, shellIndex) => {
      const count = this.shells[shellIndex];
      if (count <= 0) return;

      const meta = ElementData.SHELL_META[shellIndex];
      const positions = this.getElectronPositions(shellIndex, count);

      positions.forEach(pos => {
        const isNew =
          this.newestElectron &&
          this.newestElectron.shellIndex === shellIndex &&
          this.newestElectron.slotIndex === pos.slotIndex;

        const g = createSvgEl('g', {
          transform: `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`,
          class: `electron-marker ${this.interactive ? 'is-removable' : ''}`
        });
        g.dataset.shell = shellIndex;

        const inner = createSvgEl('g', {
          class: `electron-inner ${isNew ? 'electron-pop-in' : ''}`
        });

        const halo = createSvgEl('circle', {
          cx: 0,
          cy: 0,
          r: this.haloR,
          fill: '#FFFFFF',
          stroke: meta.soft,
          'stroke-width': 1.5,
          class: 'electron-halo'
        });
        inner.appendChild(halo);

        const h = this.crossHalf;
        const strokeW = this.compact ? 3.5 : 3.2;
        const l1 = createSvgEl('line', {
          x1: -h, y1: -h, x2: h, y2: h,
          stroke: meta.dark,
          'stroke-width': strokeW,
          'stroke-linecap': 'round',
          class: 'electron-cross-stroke'
        });
        const l2 = createSvgEl('line', {
          x1: h, y1: -h, x2: -h, y2: h,
          stroke: meta.dark,
          'stroke-width': strokeW,
          'stroke-linecap': 'round',
          class: 'electron-cross-stroke'
        });
        inner.appendChild(l1);
        inner.appendChild(l2);

        g.appendChild(inner);

        if (this.interactive) {
          const touchTarget = createSvgEl('circle', {
            cx: 0,
            cy: 0,
            r: 15,
            fill: 'transparent',
            class: 'electron-touch-target'
          });
          g.appendChild(touchTarget);

          const title = createSvgEl('title');
          title.textContent = `點擊移除第 ${shellIndex + 1} 層電子`;
          g.appendChild(title);

          g.addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeElectron(shellIndex);
          });
        }

        this.electronsGroup.appendChild(g);
      });
    });

    this.svg.setAttribute(
      'aria-label',
      `${this.symbol} 電子圖，目前電子排佈：${ElementData.formatConfig(this.shells)}`
    );
  }
}

window.ElectronDiagram = ElectronDiagram;