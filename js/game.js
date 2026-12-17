/**
 * game.js
 * 固定 2 分鐘限時挑戰（頭 20 種元素隨機洗牌循環）
 * 支援：班別 3A-3D / 學號 1-40、放多電子或放滿再按即時中斷連擊、修正答對照常加分並觸發答對特效
 */

const GAME_DURATION_SEC = 120; // 固定 2 分鐘

class TimedGameController {
  constructor(diagram, callbacks = {}) {
    this.diagram = diagram;
    this.callbacks = callbacks;

    this.state = 'setup'; // 'setup' | 'playing' | 'feedback' | 'ended'
    this.className = '';
    this.studentNo = 0;

    this.timeLeft = GAME_DURATION_SEC;
    this.timerId = null;
    this.feedbackTimerId = null;
    this.startedAt = 0;

    this.deck = [];
    this.deckIndex = 0;
    this.roundNo = 1;
    this.currentElement = null;

    // 追蹤本題是否曾經按多電子（即時中斷連擊；若時間到仍未修正則記為答錯，修正答對則可加基本分）
    this.currentQuestionOverplaced = false;
    this.currentOverplaceEntry = null;

    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.correctCount = 0;
    this.totalAnswered = 0;
    this.history = []; // { atomicNumber, symbol, nameZh, expectedConfig, studentConfig, isCorrect, points, overplaced }

    this._lastTickSecond = -1;
  }

  shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  _refillDeck(avoidSymbol = null) {
    const next = this.shuffle(ElementData.ELEMENTS);
    if (avoidSymbol && next.length > 1 && next[0].symbol === avoidSymbol) {
      const swapIdx = 1 + Math.floor(Math.random() * (next.length - 1));
      [next[0], next[swapIdx]] = [next[swapIdx], next[0]];
    }
    this.deck = next;
    this.deckIndex = 0;
  }

  start(className, studentNo) {
    this.clearTimers();

    this.className = className;
    this.studentNo = Number(studentNo);
    this.state = 'playing';

    this.timeLeft = GAME_DURATION_SEC;
    this._lastTickSecond = GAME_DURATION_SEC;
    this.startedAt = Date.now();

    this.roundNo = 1;
    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.correctCount = 0;
    this.totalAnswered = 0;
    this.history = [];
    this.currentQuestionOverplaced = false;
    this.currentOverplaceEntry = null;

    this._refillDeck();
    this._loadNextQuestion();

    this.timerId = setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
      const remaining = Math.max(0, GAME_DURATION_SEC - elapsed);
      if (remaining !== this._lastTickSecond) {
        this._lastTickSecond = remaining;
        this.timeLeft = remaining;

        if (remaining > 0 && remaining <= 10) {
          SoundFX.playTick(remaining <= 5);
        }
        if (this.callbacks.onTick) {
          this.callbacks.onTick(this.timeLeft, GAME_DURATION_SEC);
        }
        if (remaining <= 0) {
          this.finish(true);
        }
      }
    }, 200);

    if (this.callbacks.onStart) {
      this.callbacks.onStart(this.getSnapshot());
    }
  }

  _loadNextQuestion() {
    if (this.state === 'ended') return;
    if (this.deckIndex >= this.deck.length) {
      const prevSym = this.currentElement ? this.currentElement.symbol : null;
      this.roundNo += 1;
      this._refillDeck(prevSym);
    }

    this.currentElement = this.deck[this.deckIndex++];
    this.currentQuestionOverplaced = false;
    this.currentOverplaceEntry = null;
    this.state = 'playing';

    this.diagram.setDisabled(false);
    this.diagram.setState({
      symbol: this.currentElement.symbol,
      shells: [0, 0, 0, 0],
      newestElectron: null
    });

    if (this.callbacks.onQuestion) {
      this.callbacks.onQuestion(this.currentElement, this.getSnapshot());
    }
  }

  /**
   * 當某個電子層已經放滿，但學生仍然點擊該層嘗試加電子時：
   * 立即中斷連擊，並播放錯誤音效及觸發警告。
   */
  handleShellLimitReached(shellIndex, max) {
    if (this.state !== 'playing' || !this.currentElement) return;
    const hadStreak = this.streak > 0;
    this.streak = 0;
    SoundFX.playWrong();

    if (this.callbacks.onShellLimitViolation) {
      this.callbacks.onShellLimitViolation({
        shellIndex,
        max,
        hadStreak,
        element: this.currentElement,
        snapshot: this.getSnapshot()
      });
    }
  }

  /**
   * 監聽遊戲中每次增刪電子：
   * 若加入電子後總數超過該元素原子序，立即警告並中斷連擊；容許學生刪除多餘電子後繼續完成該題。
   * @returns {boolean} 本次操作是否觸發放多電子警告
   */
  handleDiagramChange(shells, info) {
    if (this.state !== 'playing' || !this.currentElement) return false;

    const total = shells.reduce((sum, n) => sum + n, 0);
    const limit = this.currentElement.atomicNumber;

    if (info && info.action === 'add' && total > limit) {
      const firstTime = !this.currentQuestionOverplaced;
      this.streak = 0;
      SoundFX.playWrong();

      if (firstTime) {
        this.currentQuestionOverplaced = true;
        this.totalAnswered += 1;
        const expectedConfig = ElementData.normalizeConfig(this.currentElement.config);
        this.currentOverplaceEntry = {
          atomicNumber: this.currentElement.atomicNumber,
          symbol: this.currentElement.symbol,
          nameZh: this.currentElement.nameZh,
          expectedConfig,
          studentConfig: [...shells],
          isCorrect: false,
          points: 0,
          overplaced: true
        };
        this.history.push(this.currentOverplaceEntry);
      } else if (this.currentOverplaceEntry) {
        this.currentOverplaceEntry.studentConfig = [...shells];
      }

      if (this.callbacks.onOverplace) {
        this.callbacks.onOverplace({
          element: this.currentElement,
          shells: [...shells],
          total,
          firstTime,
          snapshot: this.getSnapshot()
        });
      }
      return true;
    }

    // 學生刪除了多餘電子，降回原子序以內時更新提示
    if (this.currentQuestionOverplaced && total <= limit && info && (info.action === 'remove' || info.action === 'clear')) {
      if (this.callbacks.onOverplaceCleared) {
        this.callbacks.onOverplaceCleared({
          element: this.currentElement,
          shells: [...shells],
          snapshot: this.getSnapshot()
        });
      }
    }

    return false;
  }

  submitAnswer() {
    if (this.state !== 'playing' || !this.currentElement) return;

    const studentConfig = this.diagram.getShells();
    const expectedConfig = ElementData.normalizeConfig(this.currentElement.config);
    const matchesExpected = ElementData.isConfigEqual(studentConfig, expectedConfig);

    // 若本題早前曾放多電子（totalAnswered 與 history 紀錄已建立）
    if (this.currentQuestionOverplaced) {
      let basePoints = 0;
      let comboBonus = 0;
      let points = 0;

      if (matchesExpected) {
        // 修正後答對：加基本分（+10 或 +15）、記為答對、重啟連擊為 1 並播放答對音效
        this.correctCount += 1;
        this.streak = 1;
        if (this.streak > this.maxStreak) this.maxStreak = this.streak;

        basePoints = this.currentElement.atomicNumber >= 11 ? 15 : 10;
        comboBonus = 0;
        points = basePoints;
        this.score += points;

        if (this.currentOverplaceEntry) {
          this.currentOverplaceEntry.isCorrect = true;
          this.currentOverplaceEntry.points = points;
          this.currentOverplaceEntry.studentConfig = studentConfig;
        }

        SoundFX.playCorrect(1);
      } else {
        this.streak = 0;
        if (this.currentOverplaceEntry) {
          this.currentOverplaceEntry.isCorrect = false;
          this.currentOverplaceEntry.points = 0;
          this.currentOverplaceEntry.studentConfig = studentConfig;
        }
        SoundFX.playWrong();
      }

      this.state = 'feedback';
      this.diagram.setDisabled(true);

      if (this.callbacks.onFeedback) {
        this.callbacks.onFeedback({
          isCorrect: matchesExpected,
          fixedAfterOverplace: matchesExpected,
          overplaced: true,
          element: this.currentElement,
          expectedConfig,
          studentConfig,
          basePoints,
          comboBonus,
          points,
          streak: this.streak,
          snapshot: this.getSnapshot()
        });
      }

      const autoDelay = matchesExpected ? 1200 : 3600;
      this.feedbackTimerId = setTimeout(() => {
        this.nextQuestion();
      }, autoDelay);
      return;
    }

    // 正常作答流程（未曾放多電子）
    this.totalAnswered += 1;
    let basePoints = 0;
    let comboBonus = 0;
    let points = 0;

    if (matchesExpected) {
      this.correctCount += 1;
      this.streak += 1;
      if (this.streak > this.maxStreak) this.maxStreak = this.streak;

      basePoints = this.currentElement.atomicNumber >= 11 ? 15 : 10;
      comboBonus = this.streak >= 2 ? Math.min((this.streak - 1) * 2, 10) : 0;
      points = basePoints + comboBonus;
      this.score += points;

      SoundFX.playCorrect(this.streak);
    } else {
      this.streak = 0;
      SoundFX.playWrong();
    }

    this.history.push({
      atomicNumber: this.currentElement.atomicNumber,
      symbol: this.currentElement.symbol,
      nameZh: this.currentElement.nameZh,
      expectedConfig,
      studentConfig,
      isCorrect: matchesExpected,
      points,
      overplaced: false
    });

    this.state = 'feedback';
    this.diagram.setDisabled(true);

    if (this.callbacks.onFeedback) {
      this.callbacks.onFeedback({
        isCorrect: matchesExpected,
        fixedAfterOverplace: false,
        overplaced: false,
        element: this.currentElement,
        expectedConfig,
        studentConfig,
        basePoints,
        comboBonus,
        points,
        streak: this.streak,
        snapshot: this.getSnapshot()
      });
    }

    const autoDelay = matchesExpected ? 1000 : 3600;
    this.feedbackTimerId = setTimeout(() => {
      this.nextQuestion();
    }, autoDelay);
  }

  nextQuestion() {
    if (this.feedbackTimerId) {
      clearTimeout(this.feedbackTimerId);
      this.feedbackTimerId = null;
    }
    if (this.state === 'feedback') {
      this._loadNextQuestion();
    }
  }

  finish(isTimeUp = false) {
    if (this.state === 'ended' || this.state === 'setup') return;
    this.clearTimers();
    this.state = 'ended';
    this.diagram.setDisabled(true);

    const elapsedSec = isTimeUp
      ? GAME_DURATION_SEC
      : Math.min(GAME_DURATION_SEC, Math.max(1, Math.round((Date.now() - this.startedAt) / 1000)));

    const accuracy = this.totalAnswered > 0
      ? Math.round((this.correctCount / this.totalAnswered) * 100)
      : 0;

    const wrongItems = this.history.filter(h => !h.isCorrect);
    const record = {
      timestamp: new Date().toISOString(),
      className: this.className,
      studentNo: this.studentNo,
      score: this.score,
      correctCount: this.correctCount,
      totalAnswered: this.totalAnswered,
      accuracy,
      maxStreak: this.maxStreak,
      elapsedSec,
      wrongElements: wrongItems.map(item => item.symbol),
      details: this.history
        .map(h => `${h.symbol}:${h.isCorrect ? (h.overplaced ? 'O*' : 'O') : (h.overplaced ? 'X*' : 'X')}(${ElementData.formatConfig(h.studentConfig)})`)
        .join(' | ')
    };

    SoundFX.playFinish();

    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({
        isTimeUp,
        record,
        history: [...this.history],
        wrongItems,
        snapshot: this.getSnapshot()
      });
    }
  }

  resetToSetup() {
    this.clearTimers();
    this.state = 'setup';
    this.timeLeft = GAME_DURATION_SEC;
    this.currentQuestionOverplaced = false;
    this.currentOverplaceEntry = null;
  }

  clearTimers() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.feedbackTimerId) {
      clearTimeout(this.feedbackTimerId);
      this.feedbackTimerId = null;
    }
  }

  getSnapshot() {
    return {
      state: this.state,
      className: this.className,
      studentNo: this.studentNo,
      timeLeft: this.timeLeft,
      score: this.score,
      streak: this.streak,
      maxStreak: this.maxStreak,
      correctCount: this.correctCount,
      totalAnswered: this.totalAnswered,
      roundNo: this.roundNo,
      questionIndexInRound: Math.min(this.deckIndex, this.deck.length || 20)
    };
  }
}

window.GAME_DURATION_SEC = GAME_DURATION_SEC;
window.TimedGameController = TimedGameController;