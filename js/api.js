/**
 * api.js
 * 負責與 Google Sheet (Apps Script Web App) 通訊
 * 若未填入 GAS_URL，會自動啟用「示範模式」，使用瀏覽器 localStorage 保存成績方便預覽
 */

const API_CONFIG = {
  // ★ 請將部署 Google Apps Script 後取得的 Web App 網址貼入下面引號內：
  // 範例：'https://script.google.com/macros/s/AKfycbxxxxxxxx/exec'
  GAS_URL: 'https://script.google.com/macros/s/AKfycbzLdRzUoslW5knm954t3xo-kFt3Il3wU0hJ7G2G-NdZeEQhl8CokIBUbAms7D3yaqQ/exec',

  CLASSES: ['3A', '3B', '3C', '3D'],
  TOP_LIMIT: 10,
  REQUEST_TIMEOUT_MS: 12000
};

const STORAGE_KEYS = {
  DEMO_RECORDS: 'electron_demo_records_v1',
  PENDING_QUEUE: 'electron_pending_uploads_v1'
};

/** 首次打開未連 Sheet 時用的預設示範成績（清楚標示為示範資料） */
function createSeedDemoRecords() {
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
  return [
    { timestamp: hoursAgo(26), className: '3A', studentNo: 5, score: 185, correctCount: 12, totalAnswered: 12, accuracy: 100, maxStreak: 12, elapsedSec: 180, wrongElements: [] },
    { timestamp: hoursAgo(24), className: '3B', studentNo: 14, score: 172, correctCount: 11, totalAnswered: 12, accuracy: 92, maxStreak: 8, elapsedSec: 180, wrongElements: ['K'] },
    { timestamp: hoursAgo(22), className: '3C', studentNo: 21, score: 164, correctCount: 11, totalAnswered: 13, accuracy: 85, maxStreak: 6, elapsedSec: 180, wrongElements: ['Si', 'Ca'] },
    { timestamp: hoursAgo(20), className: '3D', studentNo: 8, score: 158, correctCount: 10, totalAnswered: 11, accuracy: 91, maxStreak: 7, elapsedSec: 180, wrongElements: ['Ar'] },
    { timestamp: hoursAgo(18), className: '3A', studentNo: 19, score: 148, correctCount: 10, totalAnswered: 12, accuracy: 83, maxStreak: 5, elapsedSec: 180, wrongElements: ['K', 'Mg'] },
    { timestamp: hoursAgo(16), className: '3B', studentNo: 3, score: 136, correctCount: 9, totalAnswered: 11, accuracy: 82, maxStreak: 5, elapsedSec: 180, wrongElements: ['S', 'Cl'] },
    { timestamp: hoursAgo(14), className: '3C', studentNo: 11, score: 128, correctCount: 9, totalAnswered: 12, accuracy: 75, maxStreak: 4, elapsedSec: 180, wrongElements: ['P', 'K', 'Ca'] },
    { timestamp: hoursAgo(12), className: '3D', studentNo: 27, score: 118, correctCount: 8, totalAnswered: 10, accuracy: 80, maxStreak: 4, elapsedSec: 180, wrongElements: ['Al', 'Ar'] },
    { timestamp: hoursAgo(10), className: '3A', studentNo: 32, score: 110, correctCount: 8, totalAnswered: 11, accuracy: 73, maxStreak: 3, elapsedSec: 180, wrongElements: ['Na', 'Si', 'K'] },
    { timestamp: hoursAgo(8), className: '3B', studentNo: 28, score: 98, correctCount: 7, totalAnswered: 10, accuracy: 70, maxStreak: 3, elapsedSec: 180, wrongElements: ['O', 'P', 'Ca'] },
    { timestamp: hoursAgo(7), className: '3C', studentNo: 2, score: 92, correctCount: 7, totalAnswered: 9, accuracy: 78, maxStreak: 3, elapsedSec: 180, wrongElements: ['F', 'S'] },
    { timestamp: hoursAgo(5), className: '3D', studentNo: 16, score: 86, correctCount: 6, totalAnswered: 8, accuracy: 75, maxStreak: 3, elapsedSec: 180, wrongElements: ['Cl', 'K'] }
  ];
}

const SheetAPI = (() => {
  function isConfigured() {
    return typeof API_CONFIG.GAS_URL === 'string' && API_CONFIG.GAS_URL.trim().startsWith('https://');
  }

  function loadDemoRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DEMO_RECORDS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    const seeded = createSeedDemoRecords();
    saveDemoRecords(seeded);
    return seeded;
  }

  function saveDemoRecords(records) {
    try {
      localStorage.setItem(STORAGE_KEYS.DEMO_RECORDS, JSON.stringify(records));
    } catch (_) {}
  }

  function loadPendingQueue() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PENDING_QUEUE);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function savePendingQueue(queue) {
    try {
      localStorage.setItem(STORAGE_KEYS.PENDING_QUEUE, JSON.stringify(queue));
    } catch (_) {}
  }

  function sortRecords(records) {
    return [...records].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    });
  }

  function pickBestPerStudent(records) {
    const map = new Map();
    records.forEach((rec) => {
      const key = `${rec.className}-${rec.studentNo}`;
      const existing = map.get(key);
      if (!existing || sortRecords([rec, existing])[0] === rec) {
        map.set(key, rec);
      }
    });
    return Array.from(map.values());
  }

  function buildLeaderboardFromRecords(records) {
    const rankedPool = sortRecords(pickBestPerStudent(records));
    const overallTop10 = rankedPool.slice(0, API_CONFIG.TOP_LIMIT);
    const classTop10 = {};
    API_CONFIG.CLASSES.forEach((cls) => {
      classTop10[cls] = rankedPool
        .filter((r) => r.className === cls)
        .slice(0, API_CONFIG.TOP_LIMIT);
    });
    return {
      ok: true,
      source: 'demo',
      bestPerStudent: true,
      updatedAt: new Date().toISOString(),
      totalRecords: records.length,
      overallTop10,
      classTop10
    };
  }

  async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_CONFIG.REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    isConfigured,

    getPendingCount() {
      return loadPendingQueue().length;
    },

    /** 提交成績至 Google Sheet（若未設定網址則寫入示範 localStorage） */
    async submitScore(record) {
      if (!isConfigured()) {
        const records = loadDemoRecords();
        records.push({
          ...record,
          timestamp: record.timestamp || new Date().toISOString()
        });
        saveDemoRecords(records);
        return {
          ok: true,
          source: 'demo',
          leaderboard: buildLeaderboardFromRecords(records)
        };
      }

      try {
        // 使用 text/plain 避開瀏覽器 CORS preflight 檢查（Apps Script 必備技巧）
        const res = await fetchWithTimeout(API_CONFIG.GAS_URL.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'submitScore',
            record
          })
        });
        const data = await res.json();
        if (!data || !data.ok) {
          throw new Error(data && data.error ? data.error : '伺服器未能成功儲存成績');
        }
        return {
          ok: true,
          source: 'sheet',
          leaderboard: { ...data.leaderboard, source: 'sheet' }
        };
      } catch (err) {
        // 暫存至本機隊列，避免學校 Wi-Fi 斷線遺失成績
        const queue = loadPendingQueue();
        queue.push({ ...record, queuedAt: new Date().toISOString() });
        savePendingQueue(queue);
        return {
          ok: false,
          queued: true,
          error: err && err.message ? err.message : '連線失敗'
        };
      }
    },

    /** 重試上傳暫存在本機的成績 */
    async flushPendingQueue() {
      if (!isConfigured()) return { uploaded: 0, remaining: 0 };
      const queue = loadPendingQueue();
      if (queue.length === 0) return { uploaded: 0, remaining: 0 };

      const remaining = [];
      let uploaded = 0;

      for (const rec of queue) {
        try {
          const res = await fetchWithTimeout(API_CONFIG.GAS_URL.trim(), {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submitScore', record: rec })
          });
          const data = await res.json();
          if (data && data.ok) {
            uploaded++;
          } else {
            remaining.push(rec);
          }
        } catch (_) {
          remaining.push(rec);
        }
      }
      savePendingQueue(remaining);
      return { uploaded, remaining: remaining.length };
    },

    /** 讀取全級頭 10 與分班頭 10 排行榜 */
    async fetchLeaderboard() {
      if (!isConfigured()) {
        const records = loadDemoRecords();
        return buildLeaderboardFromRecords(records);
      }

      const sep = API_CONFIG.GAS_URL.includes('?') ? '&' : '?';
      const url = `${API_CONFIG.GAS_URL.trim()}${sep}action=leaderboard&_t=${Date.now()}`;
      const res = await fetchWithTimeout(url, { method: 'GET' });
      const data = await res.json();
      if (!data || !data.ok) {
        throw new Error(data && data.error ? data.error : '無法讀取排行榜');
      }
      return { ...data, source: 'sheet' };
    },

    /** 僅限示範模式下重置範例成績 */
    resetDemoData() {
      saveDemoRecords(createSeedDemoRecords());
    }
  };
})();

window.API_CONFIG = API_CONFIG;
window.SheetAPI = SheetAPI;
