/**
 * 電子圖小教室｜Google Apps Script 後端程式
 * 功用：
 *   1. 把每位學生每次作答成績寫入「Records」工作表（完整保留全部作答紀錄）
 *   2. 自動整理並回傳「全級頭 10 名」及「3A–3D 分班頭 10 名」排行榜
 *   3. 同時在 Google Sheet 產生一張漂亮的「Leaderboard」工作表，方便老師直接查閱
 *
 * 使用方式：
 *   1. 開啟一個全新的 Google Sheet
 *   2. 按頂部選單「擴充功能」→「Apps Script」
 *   3. 清空編輯器原本內容，完整貼上本檔案程式碼並儲存
 *   4. （建議）上方函式下拉選單選擇「setupSheets」按「執行」，授權一次建立工作表標題
 *   5. 按右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *      - 執行身分：「我」
 *      - 誰可以存取：「所有人」
 *   6. 複製取得的 Web App 網址（https://script.google.com/macros/s/.../exec），
 *      貼入專案 js/api.js 入面嘅 GAS_URL 即可！
 */

const CONFIG = {
  RECORDS_SHEET: 'Records',
  LEADERBOARD_SHEET: 'Leaderboard',
  CLASSES: ['3A', '3B', '3C', '3D'],
  TOP_LIMIT: 10,
  TIMEZONE: 'Asia/Hong_Kong',

  // true  = 每位學生（班別＋學號）只取最高分參與排行榜（Records 仍保存全部作答）
  // false = 每次作答紀錄都直接參與排行榜
  BEST_PER_STUDENT: true
};

/** 避免試算表公式注入 */
function sanitizeText(val) {
  const s = String(val == null ? '' : val).trim();
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

/** 取得或自動建立工作表 */
function getOrCreateSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let recSheet = ss.getSheetByName(CONFIG.RECORDS_SHEET);
  if (!recSheet) {
    recSheet = ss.insertSheet(CONFIG.RECORDS_SHEET);
  }
  if (recSheet.getLastRow() === 0) {
    const headers = [
      '提交時間', '班別', '學號', '總分',
      '答對題數', '總作答題數', '準確率(%)',
      '最高連擊', '用時(秒)', '答錯元素', '作答明細'
    ];
    recSheet.appendRow(headers);
    const headerRange = recSheet.getRange(1, 1, 1, headers.length);
    headerRange
      .setBackground('#26B394')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    recSheet.setFrozenRows(1);
    recSheet.setColumnWidth(1, 165);
    recSheet.setColumnWidth(10, 150);
    recSheet.setColumnWidth(11, 320);
  }

  let lbSheet = ss.getSheetByName(CONFIG.LEADERBOARD_SHEET);
  if (!lbSheet) {
    lbSheet = ss.insertSheet(CONFIG.LEADERBOARD_SHEET);
  }

  return { ss, recSheet, lbSheet };
}

/** 老師可以手動執行一次，先建立好兩張漂亮工作表 */
function setupSheets() {
  const { recSheet, lbSheet } = getOrCreateSheets();
  refreshLeaderboardSheet(recSheet, lbSheet);
}

/** GET：回傳最新排行榜 JSON */
function doGet(e) {
  try {
    const { recSheet } = getOrCreateSheets();
    const leaderboard = computeLeaderboard(recSheet);
    return jsonResponse(leaderboard);
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  }
}

/** POST：接收學生作答成績並寫入 Records（使用 LockService 防止多人同時交卷撞車） */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (body.action !== 'submitScore' || !body.record) {
      return jsonResponse({ ok: false, error: '無效的請求格式' });
    }

    const r = body.record;
    const className = String(r.className || '').trim().toUpperCase();
    const studentNo = Number(r.studentNo);
    const score = Math.max(0, Math.min(5000, Math.round(Number(r.score) || 0)));
    const totalAnswered = Math.max(0, Math.min(300, Math.round(Number(r.totalAnswered) || 0)));
    const correctCount = Math.max(0, Math.min(totalAnswered, Math.round(Number(r.correctCount) || 0)));
    const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    const maxStreak = Math.max(0, Math.min(totalAnswered, Math.round(Number(r.maxStreak) || 0)));
    const elapsedSec = Math.max(0, Math.min(185, Math.round(Number(r.elapsedSec) || 0)));

    if (CONFIG.CLASSES.indexOf(className) === -1) {
      return jsonResponse({ ok: false, error: '無效班別' });
    }
    if (!Number.isInteger(studentNo) || studentNo < 1 || studentNo > 40) {
      return jsonResponse({ ok: false, error: '學號必須介乎 1 至 40' });
    }

    const wrongStr = Array.isArray(r.wrongElements)
      ? r.wrongElements.join(', ')
      : String(r.wrongElements || '');
    const detailsStr = String(r.details || '').slice(0, 1000);
    const nowFormatted = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

    const { recSheet, lbSheet } = getOrCreateSheets();
    recSheet.appendRow([
      nowFormatted,
      className,
      studentNo,
      score,
      correctCount,
      totalAnswered,
      accuracy,
      maxStreak,
      elapsedSec,
      sanitizeText(wrongStr),
      sanitizeText(detailsStr)
    ]);

    const leaderboard = refreshLeaderboardSheet(recSheet, lbSheet);
    return jsonResponse({ ok: true, leaderboard });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

/** 讀取 Records 並計算全級頭 10 及分班頭 10 */
function computeLeaderboard(recSheet) {
  const lastRow = recSheet.getLastRow();
  const records = [];

  if (lastRow > 1) {
    const values = recSheet.getRange(2, 1, lastRow - 1, 9).getValues();
    values.forEach((row) => {
      const cls = String(row[1] || '').trim().toUpperCase();
      const no = Number(row[2]);
      if (CONFIG.CLASSES.indexOf(cls) === -1 || !no) return;

      const rawDate = row[0];
      const isoDate = rawDate instanceof Date
        ? rawDate.toISOString()
        : String(rawDate || '');

      records.push({
        timestamp: isoDate,
        className: cls,
        studentNo: no,
        score: Number(row[3]) || 0,
        correctCount: Number(row[4]) || 0,
        totalAnswered: Number(row[5]) || 0,
        accuracy: Number(row[6]) || 0,
        maxStreak: Number(row[7]) || 0,
        elapsedSec: Number(row[8]) || 0
      });
    });
  }

  const compare = (a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return String(a.timestamp).localeCompare(String(b.timestamp));
  };

  let pool = records;
  if (CONFIG.BEST_PER_STUDENT) {
    const bestMap = {};
    records.forEach((rec) => {
      const key = rec.className + '-' + rec.studentNo;
      if (!bestMap[key] || compare(rec, bestMap[key]) < 0) {
        bestMap[key] = rec;
      }
    });
    pool = Object.keys(bestMap).map((k) => bestMap[k]);
  }

  pool.sort(compare);

  const overallTop10 = pool.slice(0, CONFIG.TOP_LIMIT);
  const classTop10 = {};
  CONFIG.CLASSES.forEach((cls) => {
    classTop10[cls] = pool.filter((r) => r.className === cls).slice(0, CONFIG.TOP_LIMIT);
  });

  return {
    ok: true,
    bestPerStudent: CONFIG.BEST_PER_STUDENT,
    updatedAt: new Date().toISOString(),
    totalRecords: records.length,
    overallTop10,
    classTop10
  };
}

/** 同步更新 Google Sheet 內的「Leaderboard」總覽頁方便老師查閱 */
function refreshLeaderboardSheet(recSheet, lbSheet) {
  const data = computeLeaderboard(recSheet);
  lbSheet.clear();

  const cols = ['名次', '班別', '學號', '總分', '答對', '總作答', '準確率(%)', '最高連擊'];
  let curRow = 1;

  const writeSection = (title, items, colorHex) => {
    lbSheet.getRange(curRow, 1, 1, cols.length).merge()
      .setValue(title)
      .setBackground(colorHex)
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setFontSize(11)
      .setHorizontalAlignment('left');
    curRow++;

    lbSheet.getRange(curRow, 1, 1, cols.length)
      .setValues([cols])
      .setBackground('#F1F5F9')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    curRow++;

    if (items.length === 0) {
      lbSheet.getRange(curRow, 1, 1, cols.length).merge()
        .setValue('（暫未有紀錄）')
        .setFontColor('#94A3B8')
        .setHorizontalAlignment('center');
      curRow += 2;
      return;
    }

    const rows = items.map((item, idx) => [
      idx + 1,
      item.className,
      item.studentNo,
      item.score,
      item.correctCount,
      item.totalAnswered,
      item.accuracy,
      item.maxStreak
    ]);
    lbSheet.getRange(curRow, 1, rows.length, cols.length)
      .setValues(rows)
      .setHorizontalAlignment('center');
    curRow += rows.length + 1;
  };

  writeSection('全級頭 10 名（總共作答：' + data.totalRecords + ' 次）', data.overallTop10, '#3B8EEA');
  writeSection('3A 班頭 10 名', data.classTop10['3A'], '#2568BC');
  writeSection('3B 班頭 10 名', data.classTop10['3B'], '#16836B');
  writeSection('3C 班頭 10 名', data.classTop10['3C'], '#6344C7');
  writeSection('3D 班頭 10 名', data.classTop10['3D'], '#CF5F21');

  lbSheet.setColumnWidth(1, 60);
  lbSheet.setColumnWidth(2, 65);
  lbSheet.setColumnWidth(3, 65);
  return data;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
