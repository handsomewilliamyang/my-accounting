/**
 * 「我是有錢人」統一雲端 API v2（Google Apps Script）
 * 100% 向下相容原本 Android Tasker 自動記帳 + 支援全新極速深色 PWA 完整讀寫！
 *
 * 更新部署步驟：
 * 1. 打開你的記帳 Google 試算表 → 上方選單「擴充功能」→「Apps Script」
 * 2. 全選取代原本程式碼，將下方第 14 行 SECRET_TOKEN 改成你原本的暗號（與 Tasker 一致）
 * 3. 點右上角「部署」→「管理部署作業」→ 點原本部署旁的編輯 ✏️
 *    → 版本選擇「建立新版本」→ 點「部署」（網址維持原本 /exec，Tasker 完全不用改！）
 */

const SECRET_TOKEN = "CHANGE_ME_123456"; // 請改成與 Tasker %AUTO_ACCT_TOKEN 一致的暗號
const TZ = "Asia/Taipei";

const SHEET_FIXED = "固定支出設定";
const SHEET_BUDGET = "預算設定";
const SHEET_CAT = "分類設定";
const SHEET_CONFIG = "系統設定";
const SHEET_RULES = "自動分類規則";

const DEFAULT_EXPENSE_CATS = [
  "伙食", "飲料", "交通", "日用", "購物", "娛樂", "居家",
  "醫療", "學習", "社交", "保險", "其他支出", "每月固定費用"
];
const DEFAULT_INCOME_CATS = ["薪資", "獎金", "投資", "副業", "回饋", "其他收入"];
const DEFAULT_AUTO_RULES = [
  ["7-11,統一超商,全家,萊爾富,麥當勞,肯德基,摩斯,便當,早餐,火鍋,拉麵,餐廳,Uber Eats,foodpanda", "伙食"],
  ["星巴克,路易莎,cama,50嵐,迷客夏,清心,麻古,咖啡,手搖,飲料", "飲料"],
  ["中油,台塑石油,加油,高鐵,台鐵,捷運,Uber,悠遊卡,停車,eTag,Gogoro", "交通"],
  ["全聯,家樂福,好市多,大潤發,美廉社,寶雅,屈臣氏,康是美", "日用"],
  ["蝦皮,momo,PChome,酷澎,UNIQLO,NET,IKEA,百貨,新光三越,SOGO", "購物"],
  ["電影,威秀,秀泰,國賓,Netflix,Spotify,Steam,KTV,錢櫃", "娛樂"],
  ["藥局,診所,醫院,牙醫,眼科,掛號", "醫療"],
  ["誠品,博客來,課程,書籍", "學習"]
];

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const action = String(params.action || "").trim().toLowerCase();

  if (!action) {
    return _jsonOut({ ok: true, version: "2.0", service: "我是有錢人 PWA + Tasker 統一雲端 API 運作中" });
  }
  if (SECRET_TOKEN && String(params.token || "") !== SECRET_TOKEN) {
    return _jsonOut({ ok: false, error: "unauthorized" });
  }
  if (action === "bootstrap") {
    try {
      return _jsonOut(_handleBootstrap());
    } catch (err) {
      return _jsonOut({ ok: false, error: String(err) });
    }
  }
  return _jsonOut({ ok: false, error: "unknown_action" });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    if (SECRET_TOKEN && String(data.token || "") !== SECRET_TOKEN) {
      return _jsonOut({ ok: false, error: "unauthorized" });
    }

    const action = String(data.action || "").trim().toLowerCase();

    // 1) 無 action：100% 相容原版 Android Tasker 自動記帳 Webhook
    if (!action || action === "tasker") {
      return _jsonOut(_handleTaskerAppend(data));
    }

    // 2) PWA 讀取全部帳本與設定
    if (action === "bootstrap") {
      return _jsonOut(_handleBootstrap());
    }

    // 3) PWA 新增單筆或多筆（支援信用卡分期一次寫入）
    if (action === "add") {
      return _jsonOut(_handlePwaAdd(data));
    }

    // 4) PWA 編輯現有列（附安全比對，避免併發寫入誤改他列）
    if (action === "update") {
      return _jsonOut(_handlePwaUpdate(data));
    }

    // 5) PWA 刪除現有列（附安全比對，避免誤刪）
    if (action === "delete") {
      return _jsonOut(_handlePwaDelete(data));
    }

    // 6) PWA 更新預算上限
    if (action === "save_budget") {
      return _jsonOut(_handleSaveBudget(data));
    }

    // 7) PWA 儲存固定支出模板清單
    if (action === "save_fixed") {
      return _jsonOut(_handleSaveFixed(data));
    }

    // 8) PWA 儲存自動分類規則清單
    if (action === "save_rules") {
      return _jsonOut(_handleSaveRules(data));
    }

    // 9) PWA 儲存系統設定（預設月薪、儲蓄目標）
    if (action === "save_config") {
      return _jsonOut(_handleSaveConfig(data));
    }

    // 10) PWA 儲存自訂分類清單（支出／收入）
    if (action === "save_categories") {
      return _jsonOut(_handleSaveCategories(data));
    }

    return _jsonOut({ ok: false, error: "unknown_action" });
  } catch (err) {
    return _jsonOut({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/* ==================== Tasker 原版邏輯（完整保留） ==================== */
function _handleTaskerAppend(data) {
  const amount = Number(data.amount);
  if (!isFinite(amount) || amount <= 0) {
    return { ok: false, error: "invalid_amount" };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = ss.getSheets()[0];

  const dateStr = (data.date && /^\d{4}-\d{2}-\d{2}$/.test(String(data.date)))
    ? String(data.date)
    : Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");

  const txType = (data.type === "收入") ? "收入" : "支出";
  const payMethod = String(data.pay || "信用卡").trim();
  const note = String(data.note || "").trim();

  let category = String(data.category || "其他支出").trim() || "其他支出";
  if (txType === "支出" && category === "其他支出") {
    category = _matchSheetRule(ss, note) || "其他支出";
  }

  // 伺服器端防重複：檢查最後 15 列是否有「同日期 + 同金額 + 同備註」
  const lastRow = ws.getLastRow();
  if (lastRow >= 2) {
    const checkStart = Math.max(2, lastRow - 14);
    const recent = ws.getRange(checkStart, 1, lastRow - checkStart + 1, 6).getValues();
    for (let i = recent.length - 1; i >= 0; i--) {
      const rDate = _normDate(recent[i][0]);
      const rAmt = _toNum(recent[i][3]);
      const rNote = String(recent[i][5] || "").trim();
      if (rDate === dateStr && rAmt === amount && rNote === note) {
        return { ok: true, skipped: true, reason: "duplicate" };
      }
    }
  }

  ws.appendRow([dateStr, txType, category, amount, payMethod, note]);
  return { ok: true, date: dateStr, category: category, amount: amount, note: note };
}

/* ==================== PWA Bootstrap（一次讀取全部資料） ==================== */
function _handleBootstrap() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const mainWs = ss.getSheets()[0];

  // 主帳本
  const entries = [];
  const lastRow = mainWs.getLastRow();
  if (lastRow >= 2) {
    const values = mainWs.getRange(2, 1, lastRow - 1, 6).getValues();
    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      const dateStr = _normDate(r[0]);
      const amt = _toNum(r[3]);
      const typeStr = String(r[1] || "").trim();
      const catStr = String(r[2] || "").trim();
      if (!dateStr && !typeStr && !catStr && amt === 0) continue;
      entries.push({
        row: i + 2,
        date: dateStr,
        type: typeStr === "收入" ? "收入" : "支出",
        category: catStr || (typeStr === "收入" ? "其他收入" : "其他支出"),
        amount: amt,
        pay: String(r[4] || "現金").trim() || "現金",
        note: String(r[5] || "").trim()
      });
    }
  }

  // 預算設定
  const budgets = {};
  const budgetWs = ss.getSheetByName(SHEET_BUDGET);
  if (budgetWs && budgetWs.getLastRow() >= 2) {
    const rows = budgetWs.getRange(2, 1, budgetWs.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const k = String(rows[i][0] || "").trim();
      const v = _toNum(rows[i][1]);
      if (k && v > 0) budgets[k] = v;
    }
  }

  // 固定支出設定
  const fixed = [];
  const fixedWs = ss.getSheetByName(SHEET_FIXED);
  if (fixedWs && fixedWs.getLastRow() >= 2) {
    const rows = fixedWs.getRange(2, 1, fixedWs.getLastRow() - 1, 4).getValues();
    for (let i = 0; i < rows.length; i++) {
      const name = String(rows[i][0] || "").trim();
      const amt = _toNum(rows[i][1]);
      const pay = String(rows[i][2] || "信用卡").trim() || "信用卡";
      const day = Math.max(1, Math.min(31, parseInt(rows[i][3], 10) || 1));
      if (name && amt > 0) {
        fixed.push({ name: name, amount: amt, pay: pay, day: day });
      }
    }
  }

  // 分類設定
  const expCats = [];
  const incCats = [];
  const catWs = ss.getSheetByName(SHEET_CAT);
  if (catWs && catWs.getLastRow() >= 2) {
    const rows = catWs.getRange(2, 1, catWs.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const t = String(rows[i][0] || "").trim();
      const c = String(rows[i][1] || "").trim();
      if (!c) continue;
      if (t === "收入") { if (incCats.indexOf(c) === -1) incCats.push(c); }
      else { if (expCats.indexOf(c) === -1) expCats.push(c); }
    }
  }

  // 自動分類規則
  const rules = [];
  const ruleWs = ss.getSheetByName(SHEET_RULES);
  if (ruleWs && ruleWs.getLastRow() >= 2) {
    const rows = ruleWs.getRange(2, 1, ruleWs.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const kw = String(rows[i][0] || "").trim();
      const cat = String(rows[i][1] || "").trim();
      if (kw && cat) rules.push({ keywords: kw, category: cat });
    }
  } else {
    for (let i = 0; i < DEFAULT_AUTO_RULES.length; i++) {
      rules.push({ keywords: DEFAULT_AUTO_RULES[i][0], category: DEFAULT_AUTO_RULES[i][1] });
    }
  }

  // 系統設定
  const config = {};
  const cfgWs = ss.getSheetByName(SHEET_CONFIG);
  if (cfgWs && cfgWs.getLastRow() >= 2) {
    const rows = cfgWs.getRange(2, 1, cfgWs.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const k = String(rows[i][0] || "").trim();
      if (k) config[k] = String(rows[i][1] || "").trim();
    }
  }

  return {
    ok: true,
    serverTime: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"),
    entries: entries,
    budgets: budgets,
    fixed: fixed,
    categories: {
      expense: expCats.length ? expCats : DEFAULT_EXPENSE_CATS,
      income: incCats.length ? incCats : DEFAULT_INCOME_CATS
    },
    rules: rules,
    config: config
  };
}

/* ==================== PWA CRUD 操作 ==================== */
function _handlePwaAdd(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = ss.getSheets()[0];
  const items = Array.isArray(data.items) ? data.items : [data];
  const rowsToInsert = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const amt = _toNum(it.amount);
    if (!isFinite(amt) || amt <= 0) continue;
    const dateStr = (it.date && /^\d{4}-\d{2}-\d{2}$/.test(String(it.date)))
      ? String(it.date)
      : Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
    const txType = it.type === "收入" ? "收入" : "支出";
    const cat = String(it.category || (txType === "收入" ? "其他收入" : "其他支出")).trim();
    const pay = String(it.pay || "現金").trim() || "現金";
    const note = String(it.note || "").trim();
    rowsToInsert.push([dateStr, txType, cat, amt, pay, note]);
  }

  if (!rowsToInsert.length) {
    return { ok: false, error: "invalid_items" };
  }

  const startRow = Math.max(2, ws.getLastRow() + 1);
  ws.getRange(startRow, 1, rowsToInsert.length, 6).setValues(rowsToInsert);
  return { ok: true, startRow: startRow, count: rowsToInsert.length };
}

function _handlePwaUpdate(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = ss.getSheets()[0];
  const rowNo = _findVerifiedRow(ws, Number(data.row), data.expected);
  if (!rowNo) {
    return { ok: false, error: "row_changed_please_refresh" };
  }

  const amt = _toNum(data.amount);
  if (!isFinite(amt) || amt <= 0) {
    return { ok: false, error: "invalid_amount" };
  }
  const dateStr = (data.date && /^\d{4}-\d{2}-\d{2}$/.test(String(data.date)))
    ? String(data.date)
    : Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
  const txType = data.type === "收入" ? "收入" : "支出";
  const cat = String(data.category || "其他支出").trim();
  const pay = String(data.pay || "現金").trim();
  const note = String(data.note || "").trim();

  ws.getRange(rowNo, 1, 1, 6).setValues([[dateStr, txType, cat, amt, pay, note]]);
  return { ok: true, row: rowNo };
}

function _handlePwaDelete(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = ss.getSheets()[0];
  const rowNo = _findVerifiedRow(ws, Number(data.row), data.expected);
  if (!rowNo) {
    return { ok: false, error: "row_changed_please_refresh" };
  }
  ws.deleteRow(rowNo);
  return { ok: true, deletedRow: rowNo };
}

function _handleSaveBudget(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = _ensureSheet(ss, SHEET_BUDGET, ["分類", "每月上限"]);
  const cat = String(data.category || "").trim();
  const limit = Math.max(0, Math.round(_toNum(data.limit)));
  if (!cat) return { ok: false, error: "missing_category" };

  const lastRow = ws.getLastRow();
  if (lastRow >= 2) {
    const vals = ws.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][0] || "").trim() === cat) {
        if (limit === 0) ws.deleteRow(i + 2);
        else ws.getRange(i + 2, 2).setValue(limit);
        return { ok: true, category: cat, limit: limit };
      }
    }
  }
  if (limit > 0) ws.appendRow([cat, limit]);
  return { ok: true, category: cat, limit: limit };
}

function _handleSaveFixed(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = _ensureSheet(ss, SHEET_FIXED, ["項目名稱", "預設金額", "付款方式", "扣款日"]);
  const list = Array.isArray(data.fixed) ? data.fixed : [];
  const rows = [["項目名稱", "預設金額", "付款方式", "扣款日"]];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const name = String(it.name || "").trim();
    const amt = Math.round(_toNum(it.amount));
    const pay = String(it.pay || "信用卡").trim() || "信用卡";
    const day = Math.max(1, Math.min(31, parseInt(it.day, 10) || 1));
    if (name && amt > 0) rows.push([name, amt, pay, day]);
  }
  ws.clearContents();
  ws.getRange(1, 1, rows.length, 4).setValues(rows);
  return { ok: true, count: rows.length - 1 };
}

function _handleSaveRules(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = _ensureSheet(ss, SHEET_RULES, ["關鍵字", "分類"]);
  const list = Array.isArray(data.rules) ? data.rules : [];
  const rows = [["關鍵字", "分類"]];
  for (let i = 0; i < list.length; i++) {
    const kw = String(list[i].keywords || "").trim();
    const cat = String(list[i].category || "").trim();
    if (kw && cat) rows.push([kw, cat]);
  }
  ws.clearContents();
  ws.getRange(1, 1, rows.length, 2).setValues(rows);
  return { ok: true, count: rows.length - 1 };
}

function _handleSaveConfig(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = _ensureSheet(ss, SHEET_CONFIG, ["項目", "值"]);
  const pairs = data.config && typeof data.config === "object" ? data.config : {};
  const existing = {};
  const lastRow = ws.getLastRow();
  if (lastRow >= 2) {
    const vals = ws.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < vals.length; i++) {
      const k = String(vals[i][0] || "").trim();
      if (k) existing[k] = i + 2;
    }
  }
  Object.keys(pairs).forEach(function (k) {
    const v = String(pairs[k] === undefined || pairs[k] === null ? "" : pairs[k]);
    if (existing[k]) ws.getRange(existing[k], 2).setValue(v);
    else ws.appendRow([k, v]);
  });
  return { ok: true };
}

function _handleSaveCategories(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ws = _ensureSheet(ss, SHEET_CAT, ["類型", "分類"]);
  const cats = data.categories && typeof data.categories === "object" ? data.categories : {};
  const exp = Array.isArray(cats.expense) ? cats.expense : DEFAULT_EXPENSE_CATS;
  const inc = Array.isArray(cats.income) ? cats.income : DEFAULT_INCOME_CATS;
  const rows = [["類型", "分類"]];
  const seenExp = {};
  for (let i = 0; i < exp.length; i++) {
    const c = String(exp[i] || "").trim();
    if (c && !seenExp[c]) { seenExp[c] = true; rows.push(["支出", c]); }
  }
  const seenInc = {};
  for (let i = 0; i < inc.length; i++) {
    const c = String(inc[i] || "").trim();
    if (c && !seenInc[c]) { seenInc[c] = true; rows.push(["收入", c]); }
  }
  ws.clearContents();
  ws.getRange(1, 1, rows.length, 2).setValues(rows);
  return { ok: true, count: rows.length - 1 };
}

/* ==================== 輔助工具 ==================== */
function _ensureSheet(ss, title, header) {
  let ws = ss.getSheetByName(title);
  if (!ws) {
    ws = ss.insertSheet(title);
    ws.getRange(1, 1, 1, header.length).setValues([header]);
  }
  return ws;
}

function _rowMatchesExpected(rowVals, expected) {
  if (!expected) return true;
  const rDate = _normDate(rowVals[0]);
  const rAmt = _toNum(rowVals[3]);
  const rNote = String(rowVals[5] || "").trim();
  return rDate === String(expected.date || "") &&
         rAmt === _toNum(expected.amount) &&
         rNote === String(expected.note || "").trim();
}

function _findVerifiedRow(ws, hintRow, expected) {
  const lastRow = ws.getLastRow();
  if (lastRow < 2) return 0;
  if (hintRow >= 2 && hintRow <= lastRow) {
    const vals = ws.getRange(hintRow, 1, 1, 6).getValues()[0];
    if (_rowMatchesExpected(vals, expected)) return hintRow;
  }
  if (!expected) return 0;
  // 若試算表列號因刪增移動，從下往上找完全符合的那一列
  const all = ws.getRange(2, 1, lastRow - 1, 6).getValues();
  for (let i = all.length - 1; i >= 0; i--) {
    if (_rowMatchesExpected(all[i], expected)) return i + 2;
  }
  return 0;
}

function _toNum(v) {
  const n = Number(String(v === undefined || v === null ? "" : v).replace(/,/g, "").trim());
  return isFinite(n) ? n : 0;
}

function _normDate(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TZ, "yyyy-MM-dd");
  }
  const s = String(val || "").trim().replace(/\//g, "-");
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  }
  return s.slice(0, 10);
}

function _matchSheetRule(ss, note) {
  if (!note) return null;
  const ruleWs = ss.getSheetByName(SHEET_RULES);
  if (!ruleWs || ruleWs.getLastRow() < 2) return null;
  const rows = ruleWs.getRange(2, 1, ruleWs.getLastRow() - 1, 2).getValues();
  const low = note.toLowerCase();
  for (let i = 0; i < rows.length; i++) {
    const kws = String(rows[i][0] || "").split(/[,，、;/|]+/);
    const cat = String(rows[i][1] || "").trim();
    if (!cat) continue;
    for (let j = 0; j < kws.length; j++) {
      const kw = kws[j].trim().toLowerCase();
      if (kw && low.indexOf(kw) !== -1) return cat;
    }
  }
  return null;
}

function _jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
