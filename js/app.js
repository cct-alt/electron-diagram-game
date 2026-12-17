/**
 * app.js
 * 整合三個主要分頁：
 *   1. 電子圖小教室（點選元素預設空白試畫＋逐步動畫示範＋解答查看）
 *   2. 3 分鐘限時挑戰（直接點擊圓環作答、放多電子或放滿再按斷連擊、修正答對照常加分並觸發答對特效）
 *   3. 排行榜（全級頭 10 ＋ 分班 3A–3D 頭 10）
 */

document.addEventListener('DOMContentLoaded', () => {
  // ===== 狀態管理 =====
  let activeTab = 'learn';
  let selectedLearnElement = ElementData.getElementByNumber(6); // 預設選取「碳 C」，初始不顯示畫好的電子圖
  let learnMode = 'practice'; // 'practice' | 'explore'
  let demoTimerId = null;

  let activeLbTab = 'ALL'; // 'ALL' | '3A' | '3B' | '3C' | '3D'
  let cachedLeaderboard = null;
  let lastPlayerHighlight = null; // { className, studentNo, score }

  let confirmCallback = null;

  // ===== 共用輔助 =====
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function padNo(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateShort(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    const mm = d.getMonth() + 1;
    const dd = d.getDate();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${min}`;
  }

  function showToast(msg, type = 'info') {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.className = `toast is-visible toast-${type}`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  function launchConfetti(count = 26) {
    const colors = ['#3B8EEA', '#26B394', '#FF8C69', '#FFD166', '#876AE8', '#FF99C8'];
    const layer = $('#confettiLayer');
    if (!layer) return;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-piece';
      p.style.left = `${8 + Math.random() * 84}%`;
      p.style.background = colors[i % colors.length];
      p.style.width = `${7 + Math.random() * 6}px`;
      p.style.height = `${10 + Math.random() * 8}px`;
      p.style.animationDuration = `${1.1 + Math.random() * 1.1}s`;
      p.style.animationDelay = `${Math.random() * 0.2}s`;
      p.style.setProperty('--drift', `${(Math.random() - 0.5) * 140}px`);
      p.style.setProperty('--rot', `${(Math.random() - 0.5) * 720}deg`);
      layer.appendChild(p);
      setTimeout(() => p.remove(), 2400);
    }
  }

  function openConfirmModal(title, message, okLabel, onConfirm) {
    $('#confirmTitle').textContent = title;
    $('#confirmMessage').textContent = message;
    $('#confirmOkBtn').textContent = okLabel || '確定';
    confirmCallback = onConfirm;
    $('#confirmModal').classList.add('is-open');
  }

  function closeConfirmModal() {
    $('#confirmModal').classList.remove('is-open');
    confirmCallback = null;
  }

  // ===== 音效開關 =====
  function updateSoundButton() {
    const btn = $('#soundToggleBtn');
    const muted = SoundFX.isMuted();
    btn.innerHTML = muted ? '🔇 <span class="hide-xs">靜音</span>' : '🔊 <span class="hide-xs">音效</span>';
    btn.setAttribute('aria-pressed', String(!muted));
    btn.classList.toggle('is-muted', muted);
  }

  $('#soundToggleBtn').addEventListener('click', () => {
    SoundFX.toggleMute();
    updateSoundButton();
  });
  updateSoundButton();

  // ===== 分頁切換 =====
  function switchTab(tabName) {
    if (activeTab === 'game' && tabName !== 'game' && (game.state === 'playing' || game.state === 'feedback')) {
      openConfirmModal(
        '確定離開目前挑戰？',
        '你而家仲有時間進行緊挑戰，如果離開分頁將會提早交卷並記錄目前分數。',
        '提早交卷並離開',
        () => {
          game.finish(false);
          doSwitchTab(tabName);
        }
      );
      return;
    }
    SoundFX.playClick();
    doSwitchTab(tabName);
  }

  function doSwitchTab(tabName) {
    activeTab = tabName;
    $$('.nav-tab').forEach(btn => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    $$('.tab-panel').forEach(panel => {
      panel.classList.toggle('is-active', panel.id === `panel-${tabName}`);
    });

    if (tabName === 'leaderboard') {
      loadAndRenderLeaderboard();
    }
    if (tabName !== 'learn') {
      stopLearnDemo();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  $$('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('#confirmCancelBtn').addEventListener('click', closeConfirmModal);
  $('#confirmOkBtn').addEventListener('click', () => {
    const fn = confirmCallback;
    closeConfirmModal();
    if (fn) fn();
  });
  $('#confirmModal').addEventListener('click', (e) => {
    if (e.target === $('#confirmModal')) closeConfirmModal();
  });

  // ===== 連線狀態標記 =====
  function updateConnectionBanner() {
    const configured = SheetAPI.isConfigured();
    const pending = SheetAPI.getPendingCount();
    const badge = $('#sheetStatusBadge');
    const note = $('#lbSourceNote');

    if (configured) {
      badge.className = 'status-pill status-online';
      badge.textContent = pending > 0 ? `待補傳 ${pending} 筆` : '已連接 Google Sheet';
      if (note) {
        note.innerHTML = '資料來源：<strong>即時 Google Sheet</strong>（每人取最高分上榜，<code>Records</code> 工作表保存全部作答紀錄）';
      }
      $('#demoResetBtn').classList.add('is-hidden');
    } else {
      badge.className = 'status-pill status-demo';
      badge.textContent = '示範預覽模式';
      if (note) {
        note.innerHTML = '目前為<strong>示範預覽資料</strong>。完成 <code>js/api.js</code> 填寫 Google Sheet 網址後，將自動同步全級真實成績。';
      }
      $('#demoResetBtn').classList.remove('is-hidden');
    }
    const retryBtn = $('#retryUploadBtn');
    if (retryBtn) {
      retryBtn.classList.toggle('is-hidden', !configured || pending === 0);
      retryBtn.textContent = `重試補傳 (${pending})`;
    }
  }

  // ===== 建構小教室 4 層電子微調控制列 =====
  function buildShellControls(containerEl, diagram, onAction) {
    containerEl.innerHTML = '';
    const rows = [];

    ElementData.SHELL_META.forEach((meta, idx) => {
      const row = document.createElement('div');
      row.className = `shell-ctrl-row shell-ctrl-${idx}`;
      row.innerHTML = `
        <div class="shell-ctrl-info">
          <div class="shell-ctrl-title-line">
            <span class="shell-color-dot" style="background:${meta.color}"></span>
            <span class="shell-ctrl-name">${meta.label}</span>
            <span class="shell-ctrl-cap">${meta.capLabel}</span>
          </div>
          <div class="shell-dots" aria-hidden="true">
            ${Array.from({ length: meta.max }).map(() => '<span class="shell-dot"></span>').join('')}
          </div>
        </div>
        <div class="shell-ctrl-btns">
          <button type="button" class="ctrl-round-btn btn-minus" aria-label="移除${meta.label}電子">−</button>
          <span class="ctrl-count" aria-live="polite">0</span>
          <button type="button" class="ctrl-round-btn btn-plus" aria-label="加入${meta.label}電子">＋</button>
        </div>
      `;

      const minusBtn = row.querySelector('.btn-minus');
      const plusBtn = row.querySelector('.btn-plus');
      const countEl = row.querySelector('.ctrl-count');
      const dotEls = Array.from(row.querySelectorAll('.shell-dot'));

      minusBtn.addEventListener('click', () => {
        if (diagram.disabled) return;
        diagram.removeElectron(idx);
      });
      plusBtn.addEventListener('click', () => {
        if (diagram.disabled) return;
        diagram.addElectron(idx);
      });

      containerEl.appendChild(row);
      rows.push({ row, minusBtn, plusBtn, countEl, dotEls, meta });
    });

    return {
      update(shells, disabled = false) {
        rows.forEach((item, idx) => {
          const val = shells[idx] || 0;
          item.countEl.textContent = String(val);
          item.minusBtn.disabled = disabled || val <= 0;
          item.plusBtn.disabled = disabled || val >= item.meta.max;
          item.row.classList.toggle('is-active', val > 0);
          item.row.classList.toggle('is-full', val >= item.meta.max);
          item.dotEls.forEach((d, di) => {
            d.classList.toggle('is-filled', di < val);
            d.style.background = di < val ? item.meta.color : '';
          });
        });
        if (onAction) onAction(shells);
      }
    };
  }

  // =========================================================
  // 分頁 1：電子圖小教室（教學互動）
  // =========================================================
  const learnDiagram = new ElectronDiagram($('#learnDiagramContainer'), {
    interactive: true,
    showEmptyShells: true,
    onChange(shells, info) {
      if (info && info.action === 'add') SoundFX.playAdd(info.shellIndex);
      if (info && info.action === 'remove') SoundFX.playRemove();
      learnControls.update(shells);
      updateLearnCounter(shells);
      if (learnMode === 'practice') {
        $('#learnPracticeFeedback').classList.add('is-hidden');
      }
    },
    onLimitReached(shellIndex, max) {
      SoundFX.playFull();
      const msg = shellIndex >= 2
        ? `第 ${shellIndex + 1} 層於本畫布最多顯示 ${max} 粒電子！`
        : `第 ${shellIndex + 1} 層最多只可放 ${max} 粒電子！`;
      showToast(msg, 'warn');
    }
  });

  const learnControls = buildShellControls($('#learnShellControls'), learnDiagram);

  function updateLearnCounter(shells) {
    const total = shells.reduce((a, b) => a + b, 0);
    $('#learnPlacedCount').textContent = `${total} 粒`;
    $('#learnConfigPreview').textContent = ElementData.formatConfig(shells);
  }

  function renderElementPicker() {
    const groups = [
      { period: 1, title: '第 1 週期（1 層）', range: [1, 2] },
      { period: 2, title: '第 2 週期（2 層）', range: [3, 10] },
      { period: 3, title: '第 3 週期（3 層）', range: [11, 18] },
      { period: 4, title: '第 4 週期（4 層）', range: [19, 20] }
    ];
    const grid = $('#elementPicker');
    grid.innerHTML = '';

    groups.forEach(g => {
      const wrap = document.createElement('div');
      wrap.className = 'period-group';
      wrap.innerHTML = `<div class="period-label">${g.title}</div><div class="period-buttons"></div>`;
      const btns = wrap.querySelector('.period-buttons');

      ElementData.ELEMENTS
        .filter(el => el.atomicNumber >= g.range[0] && el.atomicNumber <= g.range[1])
        .forEach(el => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `el-chip cat-${el.categoryKey}`;
          btn.dataset.num = el.atomicNumber;
          btn.innerHTML = `
            <span class="el-chip-num">${el.atomicNumber}</span>
            <span class="el-chip-sym">${el.symbol}</span>
            <span class="el-chip-zh">${el.nameZh}</span>
          `;
          btn.addEventListener('click', () => {
            SoundFX.playClick();
            selectLearnElement(el.atomicNumber, false);
          });
          btns.appendChild(btn);
        });
      grid.appendChild(wrap);
    });
  }

  function stopLearnDemo() {
    if (demoTimerId) {
      clearInterval(demoTimerId);
      demoTimerId = null;
    }
    const demoBtn = $('#learnDemoBtn');
    if (demoBtn) {
      demoBtn.textContent = '▶ 逐步示範排電子';
      demoBtn.classList.remove('is-running');
    }
    const caption = $('#learnDemoCaption');
    if (caption) caption.classList.add('is-hidden');
  }

  function selectLearnElement(atomicNumber, showAnswer = false) {
    stopLearnDemo();
    selectedLearnElement = ElementData.getElementByNumber(atomicNumber);
    if (!selectedLearnElement) return;

    $$('#elementPicker .el-chip').forEach(btn => {
      btn.classList.toggle('is-selected', Number(btn.dataset.num) === atomicNumber);
    });

    const el = selectedLearnElement;
    $('#learnAtomicNum').textContent = `原子序 ${el.atomicNumber}`;
    $('#learnSymbolTitle').textContent = el.symbol;
    $('#learnNameZh').textContent = el.nameZh;
    $('#learnNameEn').textContent = el.nameEn;

    const catBadge = $('#learnCategoryBadge');
    catBadge.textContent = el.category;
    catBadge.className = `category-badge cat-${el.categoryKey}`;

    $('#learnFactText').textContent = el.tip;

    const pillsWrap = $('#learnConfigPills');
    pillsWrap.innerHTML = '';
    el.config.forEach((cnt, idx) => {
      const meta = ElementData.SHELL_META[idx];
      const pill = document.createElement('span');
      pill.className = 'config-pill';
      pill.style.background = meta.soft;
      pill.style.color = meta.dark;
      pill.style.borderColor = meta.color;
      pill.textContent = `第${idx + 1}層：${cnt}`;
      pillsWrap.appendChild(pill);
    });

    if (showAnswer) {
      setLearnMode('explore');
    } else {
      setLearnMode('practice');
    }
  }

  function setLearnMode(mode) {
    stopLearnDemo();
    learnMode = mode;
    const el = selectedLearnElement;
    const isPractice = mode === 'practice';

    $('#learnConfigBox').classList.toggle('is-blurred', isPractice);
    $('#learnPracticeFeedback').classList.add('is-hidden');
    $('#learnCheckBtn').classList.toggle('is-hidden', !isPractice);
    $('#learnPracticeBtn').classList.toggle('is-hidden', isPractice);
    $('#learnShowAnsBtn').classList.toggle('is-hidden', !isPractice);
    $('#learnModeBadge').textContent = isPractice ? '練習模式：動手試畫' : '示範模式：已顯示答案';
    $('#learnModeBadge').className = `mode-badge ${isPractice ? 'mode-practice' : 'mode-explore'}`;

    const shells = isPractice ? [0, 0, 0, 0] : ElementData.normalizeConfig(el.config);
    learnDiagram.setState({ symbol: el.symbol, shells, newestElectron: null });
    learnControls.update(shells);
    updateLearnCounter(shells);
  }

  function startLearnDemo() {
    if (demoTimerId) {
      stopLearnDemo();
      return;
    }
    const el = selectedLearnElement;
    if (!el) return;
    setLearnMode('explore');

    const target = ElementData.normalizeConfig(el.config);
    const steps = [];
    const cardinalNames = ['上', '右', '下', '左'];

    target.forEach((cnt, sIdx) => {
      for (let k = 0; k < cnt; k++) {
        let note = '';
        if (sIdx === 0) {
          note = `第 1 層第 ${k + 1} 粒：放喺正${k === 0 ? '上' : '下'}方`;
        } else if (k < 4) {
          note = `第 ${sIdx + 1} 層第 ${k + 1} 粒：先單放「${cardinalNames[k]}」方`;
        } else {
          note = `第 ${sIdx + 1} 層第 ${k + 1} 粒：同「${cardinalNames[k - 4]}」方兩兩成對！`;
        }
        steps.push({ shellIndex: sIdx, note });
      }
    });

    const cur = [0, 0, 0, 0];
    learnDiagram.setState({ symbol: el.symbol, shells: cur, highlightShell: 0 });
    learnControls.update(cur);
    updateLearnCounter(cur);

    const demoBtn = $('#learnDemoBtn');
    demoBtn.textContent = '⏹ 停止示範';
    demoBtn.classList.add('is-running');

    const caption = $('#learnDemoCaption');
    caption.classList.remove('is-hidden');
    caption.textContent = `準備幫「${el.nameZh} (${el.symbol})」由內而外填入 ${el.atomicNumber} 粒電子…`;

    let idx = 0;
    demoTimerId = setInterval(() => {
      if (idx >= steps.length) {
        caption.textContent = `✅ 完成！「${el.nameZh} (${el.symbol})」嘅電子排佈係 ${ElementData.formatConfig(target)}。`;
        learnDiagram.setState({ highlightShell: -1, newestElectron: null });
        clearInterval(demoTimerId);
        demoTimerId = null;
        demoBtn.textContent = '▶ 再示範一次';
        demoBtn.classList.remove('is-running');
        SoundFX.playCorrect(1);
        return;
      }
      const step = steps[idx++];
      cur[step.shellIndex] += 1;
      learnDiagram.setState({
        symbol: el.symbol,
        shells: cur,
        highlightShell: step.shellIndex,
        newestElectron: { shellIndex: step.shellIndex, slotIndex: cur[step.shellIndex] - 1 }
      });
      learnControls.update(cur);
      updateLearnCounter(cur);
      SoundFX.playAdd(step.shellIndex);
      caption.textContent = `步驟 ${idx}/${steps.length}：${step.note}`;
    }, 520);
  }

  $('#learnDemoBtn').addEventListener('click', startLearnDemo);
  $('#learnPracticeBtn').addEventListener('click', () => {
    SoundFX.playClick();
    setLearnMode('practice');
    showToast(`請試吓自己畫出「${selectedLearnElement.nameZh} (${selectedLearnElement.symbol})」嘅電子圖！`, 'info');
  });
  $('#learnShowAnsBtn').addEventListener('click', () => {
    SoundFX.playClick();
    setLearnMode('explore');
  });
  $('#learnClearBtn').addEventListener('click', () => {
    stopLearnDemo();
    SoundFX.playRemove();
    learnDiagram.clear();
  });
  $('#learnCheckBtn').addEventListener('click', () => {
    const el = selectedLearnElement;
    const mine = learnDiagram.getShells();
    const ok = ElementData.isConfigEqual(mine, el.config);
    const fb = $('#learnPracticeFeedback');
    fb.classList.remove('is-hidden', 'is-ok', 'is-err');
    if (ok) {
      SoundFX.playCorrect(2);
      launchConfetti(18);
      fb.classList.add('is-ok');
      fb.innerHTML = `🎉 畫得啱哂！<strong>${el.nameZh} (${el.symbol})</strong> 正確排佈係 <strong>${ElementData.formatConfig(el.config)}</strong>。`;
      $('#learnConfigBox').classList.remove('is-blurred');
    } else {
      SoundFX.playWrong();
      fb.classList.add('is-err');
      const extraHint = mine[3] > 2
        ? '（注意：頭 20 種元素第 4 層只會用到 1–2 粒電子，唔會放多過 2 粒！）'
        : '提示：由內向外填，頭 20 種元素排佈口訣為 2, 8, 8, 2。';
      fb.innerHTML = `💪 差少少！你目前放咗 <strong>${ElementData.formatConfig(mine)}</strong>，${extraHint}`;
    }
  });

  // =========================================================
  // 分頁 2：3 分鐘限時挑戰遊戲
  // =========================================================
  function populateStudentDropdowns() {
    const clsSelect = $('#classSelect');
    const noSelect = $('#studentNoSelect');

    clsSelect.innerHTML = '<option value="">請選擇班別</option>';
    API_CONFIG.CLASSES.forEach(cls => {
      const opt = document.createElement('option');
      opt.value = cls;
      opt.textContent = cls;
      clsSelect.appendChild(opt);
    });

    noSelect.innerHTML = '<option value="">請選擇學號</option>';
    for (let i = 1; i <= 40; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `${i} 號`;
      noSelect.appendChild(opt);
    }

    const validateStartReady = () => {
      const ready = Boolean(clsSelect.value && noSelect.value);
      $('#startGameBtn').disabled = !ready;
      $('#startHint').textContent = ready
        ? `準備就緒：${clsSelect.value} 班 · ${noSelect.value} 號同學，祝你挑戰成功！`
        : '請先選擇班別（3A–3D）同學號（1–40）';
      $('#startHint').classList.toggle('is-ready', ready);
    };
    clsSelect.addEventListener('change', validateStartReady);
    noSelect.addEventListener('change', validateStartReady);
    validateStartReady();
  }

  function showGameScreen(screenName) {
    ['setup', 'playing', 'result'].forEach(s => {
      $(`#gameScreen-${s}`).classList.toggle('is-hidden', s !== screenName);
    });
  }

  const gameDiagram = new ElectronDiagram($('#gameDiagramContainer'), {
    interactive: true,
    showEmptyShells: true,
    onChange(shells, info) {
      if (info && info.action === 'add') {
        const overplaced = game.handleDiagramChange(shells, info);
        if (!overplaced) {
          SoundFX.playAdd(info.shellIndex);
          if (!game.currentQuestionOverplaced) {
            $('#gameOverplaceAlert').classList.add('is-hidden');
          }
        }
      } else if (info && info.action === 'remove') {
        SoundFX.playRemove();
        game.handleDiagramChange(shells, info);
        if (!game.currentQuestionOverplaced) {
          $('#gameOverplaceAlert').classList.add('is-hidden');
        }
      } else if (info && info.action === 'clear') {
        game.handleDiagramChange(shells, info);
        if (!game.currentQuestionOverplaced) {
          $('#gameOverplaceAlert').classList.add('is-hidden');
        }
      }
    },
    onLimitReached(shellIndex, max) {
      // 該層已放滿還繼續按：立即當作斷連擊並提示
      game.handleShellLimitReached(shellIndex, max);
    }
  });

  const game = new TimedGameController(gameDiagram, {
    onStart(snap) {
      showGameScreen('playing');
      $('#gameStudentBadge').textContent = `${snap.className} · ${padNo(snap.studentNo)}號`;
      updateGameHud(snap);
      $('#gameFeedbackPanel').classList.add('is-hidden');
      $('#gameOverplaceAlert').classList.add('is-hidden');
      $('#gameSubmitBtn').disabled = false;
      $('#gameClearBtn').disabled = false;
    },

    onTick(timeLeft, totalSec) {
      const pct = Math.max(0, Math.min(100, (timeLeft / totalSec) * 100));
      $('#gameTimerText').textContent = formatTime(timeLeft);
      $('#gameTimerBar').style.width = `${pct}%`;

      const timerWrap = $('#gameTimerBox');
      timerWrap.classList.toggle('is-warn', timeLeft <= 45 && timeLeft > 15);
      timerWrap.classList.toggle('is-urgent', timeLeft <= 15);
    },

    onQuestion(el, snap) {
      $('#gameFeedbackPanel').classList.add('is-hidden');
      const alertEl = $('#gameOverplaceAlert');
      alertEl.classList.add('is-hidden');
      alertEl.classList.remove('is-over', 'is-recovered');

      $('#gameStageCard').classList.remove('flash-correct', 'flash-wrong');
      $('#gameSubmitBtn').disabled = false;
      $('#gameClearBtn').disabled = false;

      $('#gameAtomicNum').textContent = String(el.atomicNumber);
      $('#gameSymbolBig').textContent = el.symbol;
      $('#gameNameZh').textContent = el.nameZh;
      $('#gamePointHint').textContent = el.atomicNumber >= 11 ? '本題 +15 分' : '本題 +10 分';
      $('#gameRoundTag').textContent = `第 ${snap.roundNo} 輪 · ${snap.questionIndexInRound}/20`;
      updateGameHud(snap);
    },

    onShellLimitViolation({ shellIndex, max, snapshot }) {
      updateGameHud(snapshot);

      const stage = $('#gameStageCard');
      stage.classList.remove('flash-correct', 'flash-wrong');
      void stage.offsetWidth;
      stage.classList.add('flash-wrong');

      const alertEl = $('#gameOverplaceAlert');
      alertEl.classList.remove('is-hidden', 'is-recovered');
      alertEl.classList.add('is-over');
      const layerMsg = shellIndex >= 2
        ? `第 ${shellIndex + 1} 層於本畫布已達上限（${max} 粒）`
        : `第 ${shellIndex + 1} 層已經放滿（最多 ${max} 粒）`;
      alertEl.innerHTML = `❌ <strong>${layerMsg}，唔可以再放！</strong>連擊已中斷，請繼續畫好並提交答案。`;
    },

    onOverplace({ snapshot }) {
      updateGameHud(snapshot);

      const stage = $('#gameStageCard');
      stage.classList.remove('flash-correct', 'flash-wrong');
      void stage.offsetWidth;
      stage.classList.add('flash-wrong');

      const alertEl = $('#gameOverplaceAlert');
      alertEl.classList.remove('is-hidden', 'is-recovered');
      alertEl.classList.add('is-over');
      alertEl.innerHTML = '❌ <strong>電子放多咗！</strong>原有連擊已中斷，請點擊「×」刪除多餘電子後繼續完成（修正答對仍可加分）。';
    },

    onOverplaceCleared() {
      const alertEl = $('#gameOverplaceAlert');
      alertEl.classList.remove('is-hidden', 'is-over');
      alertEl.classList.add('is-recovered');
      alertEl.innerHTML = 'ℹ️ 已刪除多餘電子，請繼續畫好並按「提交答案」（修正答對可獲基本分數）。';
    },

    onFeedback({ isCorrect, fixedAfterOverplace, element, expectedConfig, studentConfig, basePoints, comboBonus, points, streak, snapshot }) {
      updateGameHud(snapshot);
      $('#gameOverplaceAlert').classList.add('is-hidden');
      $('#gameSubmitBtn').disabled = true;
      $('#gameClearBtn').disabled = true;

      const stage = $('#gameStageCard');
      stage.classList.remove('flash-correct', 'flash-wrong');
      void stage.offsetWidth;
      stage.classList.add(isCorrect ? 'flash-correct' : 'flash-wrong');

      const fb = $('#gameFeedbackPanel');
      fb.classList.remove('is-hidden', 'fb-correct', 'fb-wrong');
      fb.classList.add(isCorrect ? 'fb-correct' : 'fb-wrong');

      const miniWrap = $('#gameAnswerMiniSvg');
      miniWrap.innerHTML = '';

      if (isCorrect && fixedAfterOverplace) {
        $('#gameFbTitle').textContent = '✅ 修正答對！做得好！';
        $('#gameFbDetail').innerHTML = `<strong>${element.nameZh} (${element.symbol})</strong>：${ElementData.formatConfig(expectedConfig)} · <strong>+${points} 分</strong>（已修正完成，獲基本分數）`;
        $('#gameFbCompareWrap').classList.add('is-hidden');
        launchConfetti(14);
      } else if (isCorrect) {
        $('#gameFbTitle').textContent = streak >= 3 ? `🔥 太勁喇！${streak} 連擊！` : '✅ 答啱喇！做得好！';
        $('#gameFbDetail').innerHTML = `<strong>${element.nameZh} (${element.symbol})</strong>：${ElementData.formatConfig(expectedConfig)} · <strong>+${points} 分</strong>${comboBonus > 0 ? `（基本 ${basePoints} + 連擊 ${comboBonus}）` : ''}`;
        $('#gameFbCompareWrap').classList.add('is-hidden');
        if (streak >= 3) launchConfetti(14);
      } else {
        $('#gameFbTitle').textContent = '❌ 唔啱呀，睇清楚正確畫法：';
        $('#gameFbDetail').innerHTML = `你畫咗 <strong>${ElementData.formatConfig(studentConfig)}</strong>，<strong>${element.nameZh} (${element.symbol})</strong> 正確排佈係 <strong>${ElementData.formatConfig(expectedConfig)}</strong>`;
        $('#gameFbCompareWrap').classList.remove('is-hidden');
        const miniDiagram = new ElectronDiagram(miniWrap, {
          interactive: false,
          showEmptyShells: false,
          compact: true
        });
        miniDiagram.setState({ symbol: element.symbol, shells: expectedConfig });
      }
    },

    async onFinish({ isTimeUp, record, wrongItems }) {
      showGameScreen('result');
      launchConfetti(record.score >= 80 ? 34 : 18);

      $('#resHeadline').textContent = isTimeUp ? '⏰ 時間到！挑戰完成！' : '🏁 已提早交卷！';
      $('#resStudent').textContent = `${record.className} 班 · ${padNo(record.studentNo)} 號`;
      $('#resScore').textContent = String(record.score);
      $('#resCorrect').textContent = `${record.correctCount} / ${record.totalAnswered}`;
      $('#resAccuracy').textContent = `${record.accuracy}%`;
      $('#resMaxStreak').textContent = String(record.maxStreak);

      let badge = '🌱 繼續加油，多練幾次就會越畫越快！';
      if (record.score >= 160) badge = '👑 電子圖大師！速度同準確度都超晒班！';
      else if (record.score >= 110) badge = '🌟 表現超卓！你已經好熟頭 20 種元素！';
      else if (record.score >= 60) badge = '👍 做得好！記住 2, 8, 8, 2 仲可以再突破！';
      $('#resPraiseText').textContent = badge;

      const reviewWrap = $('#resWrongReview');
      reviewWrap.innerHTML = '';
      if (wrongItems.length === 0 && record.totalAnswered > 0) {
        reviewWrap.innerHTML = '<div class="review-perfect">🎉 哇！你今局作答嘅題目全部啱哂！一粒電子都冇擺錯！</div>';
      } else if (record.totalAnswered === 0) {
        reviewWrap.innerHTML = '<div class="review-empty">今局未有提交答案，下次再試試吧！</div>';
      } else {
        wrongItems.forEach(item => {
          const card = document.createElement('div');
          card.className = 'review-card';
          const reasonTag = item.overplaced ? '（曾放多電子）' : '';
          card.innerHTML = `
            <div class="review-mini-svg"></div>
            <div class="review-meta">
              <div class="review-title">原子序 ${item.atomicNumber} · ${item.nameZh} (${item.symbol})</div>
              <div class="review-ans">正確：<strong>${ElementData.formatConfig(item.expectedConfig)}</strong></div>
              <div class="review-yours">你畫：${ElementData.formatConfig(item.studentConfig)} ${reasonTag}</div>
            </div>
          `;
          const mini = new ElectronDiagram(card.querySelector('.review-mini-svg'), {
            interactive: false,
            showEmptyShells: false,
            compact: true
          });
          mini.setState({ symbol: item.symbol, shells: item.expectedConfig });
          reviewWrap.appendChild(card);
        });
      }

      lastPlayerHighlight = {
        className: record.className,
        studentNo: record.studentNo,
        score: record.score
      };

      const uploadBox = $('#resUploadStatus');
      uploadBox.className = 'upload-status is-loading';
      uploadBox.innerHTML = '⏳ 正在將成績記錄至 Google Sheet…';

      const result = await SheetAPI.submitScore(record);
      updateConnectionBanner();

      if (result.ok) {
        cachedLeaderboard = result.leaderboard;
        if (result.source === 'sheet') {
          uploadBox.className = 'upload-status is-ok';
          uploadBox.innerHTML = '✅ 成績已成功記錄到 Google Sheet！排行榜已即時更新。';
        } else {
          uploadBox.className = 'upload-status is-demo';
          uploadBox.innerHTML = '💡 已儲存至本機「示範排行榜」（尚未填寫 Google Sheet 網址）。';
        }
      } else {
        uploadBox.className = 'upload-status is-warn';
        uploadBox.innerHTML = '⚠️ 暫時未能連線 Google Sheet，成績已先暫存於本機，稍後可按「重試補傳」。';
      }
    }
  });

  function updateGameHud(snap) {
    $('#gameScoreVal').textContent = String(snap.score);
    $('#gameStreakVal').textContent = snap.streak >= 2 ? `🔥 ${snap.streak}` : String(snap.streak);
    $('#gameStreakBox').classList.toggle('is-hot', snap.streak >= 2);
    $('#gameCorrectVal').textContent = `${snap.correctCount}/${snap.totalAnswered}`;
  }

  $('#startGameBtn').addEventListener('click', () => {
    const cls = $('#classSelect').value;
    const no = $('#studentNoSelect').value;
    if (!cls || !no) {
      showToast('請先選擇班別同學號！', 'warn');
      return;
    }
    SoundFX.playClick();
    $('#gameTimerText').textContent = formatTime(GAME_DURATION_SEC);
    $('#gameTimerBar').style.width = '100%';
    $('#gameTimerBox').classList.remove('is-warn', 'is-urgent');
    game.start(cls, Number(no));
  });

  $('#gameClearBtn').addEventListener('click', () => {
    if (game.state !== 'playing') return;
    SoundFX.playRemove();
    gameDiagram.clear();
  });

  $('#gameSubmitBtn').addEventListener('click', () => {
    if (game.state !== 'playing') return;
    game.submitAnswer();
  });

  $('#gameNextBtn').addEventListener('click', () => {
    SoundFX.playClick();
    game.nextQuestion();
  });

  $('#gameEndEarlyBtn').addEventListener('click', () => {
    openConfirmModal(
      '提早交卷並計算成績？',
      `目前仲有 ${formatTime(game.timeLeft)}。提早交卷會以現時 ${game.score} 分結束挑戰並寫入紀錄。`,
      '確定交卷',
      () => game.finish(false)
    );
  });

  $('#resPlayAgainBtn').addEventListener('click', () => {
    SoundFX.playClick();
    game.resetToSetup();
    showGameScreen('setup');
  });

  $('#resGoLbBtn').addEventListener('click', () => {
    doSwitchTab('leaderboard');
  });

  $('#resGoLearnBtn').addEventListener('click', () => {
    doSwitchTab('learn');
  });

  document.addEventListener('keydown', (e) => {
    if (activeTab !== 'game') return;
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    if ($('#confirmModal').classList.contains('is-open')) return;

    if (game.state === 'playing') {
      if (e.key === 'Enter') {
        e.preventDefault();
        game.submitAnswer();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (e.shiftKey) gameDiagram.removeElectron(idx);
        else gameDiagram.addElectron(idx);
      } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'c') {
        gameDiagram.clear();
      }
    } else if (game.state === 'feedback' && e.key === 'Enter') {
      e.preventDefault();
      game.nextQuestion();
    }
  });

  // =========================================================
  // 分頁 3：排行榜（全級頭 10 ＋ 3A–3D 分班頭 10）
  // =========================================================
  function renderLeaderboardTable(data) {
    const body = $('#lbTableBody');
    const empty = $('#lbEmptyState');
    const tableWrap = $('#lbTableWrap');
    const titleEl = $('#lbCurrentTitle');
    const updatedEl = $('#lbUpdatedText');

    titleEl.textContent = activeLbTab === 'ALL' ? '全級頭 10 名' : `${activeLbTab} 班頭 10 名`;
    updatedEl.textContent = data && data.updatedAt
      ? `最後更新：${formatDateShort(data.updatedAt)}`
      : '';

    const rows = activeLbTab === 'ALL'
      ? (data && data.overallTop10 ? data.overallTop10 : [])
      : (data && data.classTop10 && data.classTop10[activeLbTab] ? data.classTop10[activeLbTab] : []);

    body.innerHTML = '';
    if (!rows.length) {
      tableWrap.classList.add('is-hidden');
      empty.classList.remove('is-hidden');
      empty.textContent = activeLbTab === 'ALL'
        ? '暫時未有任何挑戰紀錄，快去「限時挑戰」搶頭香啦！'
        : `${activeLbTab} 班暫時未有挑戰紀錄，快成為本班第一位上榜同學！`;
      return;
    }

    tableWrap.classList.remove('is-hidden');
    empty.classList.add('is-hidden');

    rows.forEach((item, index) => {
      const rank = index + 1;
      const tr = document.createElement('tr');
      if (rank <= 3) tr.classList.add(`rank-top-${rank}`);
      if (
        lastPlayerHighlight &&
        item.className === lastPlayerHighlight.className &&
        Number(item.studentNo) === Number(lastPlayerHighlight.studentNo)
      ) {
        tr.classList.add('is-me');
      }

      const rankDisplay = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
      tr.innerHTML = `
        <td class="col-rank"><span class="rank-badge">${rankDisplay}</span></td>
        <td class="col-class"><span class="class-chip chip-${item.className}">${item.className}</span></td>
        <td class="col-no">${padNo(item.studentNo)} 號</td>
        <td class="col-score"><strong>${item.score}</strong></td>
        <td class="col-correct">${item.correctCount} / ${item.totalAnswered}</td>
        <td class="col-acc">${item.accuracy}%</td>
        <td class="col-date">${formatDateShort(item.timestamp)}</td>
      `;
      body.appendChild(tr);
    });
  }

  async function loadAndRenderLeaderboard(forceRefresh = false) {
    updateConnectionBanner();
    const loading = $('#lbLoading');
    const errBox = $('#lbErrorBox');
    errBox.classList.add('is-hidden');

    if (!forceRefresh && cachedLeaderboard) {
      renderLeaderboardTable(cachedLeaderboard);
      if (!SheetAPI.isConfigured()) return;
    }

    loading.classList.remove('is-hidden');
    try {
      const data = await SheetAPI.fetchLeaderboard();
      cachedLeaderboard = data;
      renderLeaderboardTable(data);
    } catch (err) {
      errBox.classList.remove('is-hidden');
      errBox.textContent = `⚠️ 讀取排行榜失敗：${err.message || '請檢查網絡或 Google Apps Script 部署設定。'}`;
      if (cachedLeaderboard) {
        renderLeaderboardTable(cachedLeaderboard);
      }
    } finally {
      loading.classList.add('is-hidden');
    }
  }

  $$('.lb-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      SoundFX.playClick();
      activeLbTab = btn.dataset.lb;
      $$('.lb-tab-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      if (cachedLeaderboard) {
        renderLeaderboardTable(cachedLeaderboard);
      } else {
        loadAndRenderLeaderboard();
      }
    });
  });

  $('#lbRefreshBtn').addEventListener('click', () => {
    SoundFX.playClick();
    loadAndRenderLeaderboard(true);
  });

  $('#retryUploadBtn').addEventListener('click', async () => {
    SoundFX.playClick();
    const res = await SheetAPI.flushPendingQueue();
    updateConnectionBanner();
    if (res.uploaded > 0) {
      showToast(`已成功補傳 ${res.uploaded} 筆成績！`, 'ok');
      loadAndRenderLeaderboard(true);
    } else if (res.remaining > 0) {
      showToast('暫時仍未連線成功，請稍後再試。', 'warn');
    }
  });

  $('#demoResetBtn').addEventListener('click', () => {
    openConfirmModal(
      '重置示範排行榜資料？',
      '這只會重置本機預覽用的假資料，唔會影響任何 Google Sheet 內容。',
      '重置',
      () => {
        SheetAPI.resetDemoData();
        cachedLeaderboard = null;
        lastPlayerHighlight = null;
        loadAndRenderLeaderboard(true);
        showToast('已重置示範排行榜資料。', 'info');
      }
    );
  });

  // ===== 初始化 =====
  renderElementPicker();
  selectLearnElement(6, false);
  populateStudentDropdowns();
  updateConnectionBanner();

  if (SheetAPI.isConfigured() && SheetAPI.getPendingCount() > 0) {
    SheetAPI.flushPendingQueue().then((res) => {
      updateConnectionBanner();
      if (res.uploaded > 0) {
        showToast(`已自動補傳 ${res.uploaded} 筆暫存成績到 Google Sheet！`, 'ok');
      }
    });
  }
});