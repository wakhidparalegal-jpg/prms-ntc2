/**
 * ============================================================================
 * PRODUCTION REPORT MONITORING SYSTEM (PRMS) - BACKEND CONTROLLER (code.gs)
 * ============================================================================
 * - Index-based column mapping (COL_*) anti-pergeseran header.
 * - getDisplayValues() untuk membaca string bersih bebas distorsi timezone.
 * - SpreadsheetApp.flush() setelah setiap operasi tulis.
 * - LockService untuk penomoran ID sekuensial MAX+1 & unggah foto ke Drive.
 * - RBAC ketat: ADMIN, MANAGEMENT, GROUP LEADER (isolasi data antar GL).
 * ============================================================================
 */

var PRMS_TIMEZONE = 'Asia/Jakarta';
var MAX_IMAGE_BYTES = 1 * 1024 * 1024; // 1 MB maksimal
var ALLOWED_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

var MONTH_FOLDERS = [
  '01_JANUARY', '02_FEBRUARY', '03_MARCH', '04_APRIL',
  '05_MAY', '06_JUNE', '07_JULY', '08_AUGUST',
  '09_SEPTEMBER', '10_OCTOBER', '11_NOVEMBER', '12_DECEMBER'
];

var DAY_NAMES = {
  MON: 'MON', TUE: 'TUE', WED: 'WED', THU: 'THU',
  FRI: 'FRI', SAT: 'SAT', SUN: 'SUN'
};

// ============================================================================
// KONSTANTA PEMETAAN INDEKS KOLOM (0-BASED)
// ============================================================================
var COL_USERS = {
  USER_ID: 0, EMAIL: 1, FULL_NAME: 2, PASSWORD_HASH: 3, SALT: 4,
  ROLE: 5, GL_ID: 6, IS_ACTIVE: 7, CREATED_AT: 8, LAST_LOGIN_AT: 9,
  RESET_PASSWORD: 10
};

var COL_GL = {
  GL_ID: 0, EMPLOYEE_ID: 1, GL_CODE: 2, FULL_NAME: 3, DEPARTMENT_ID: 4,
  AREA_ID: 5, SHIFT_ID: 6, EMAIL: 7, REQUIRED_DAYS: 8, IS_ACTIVE: 9, CREATED_AT: 10,
  TARGET_PHOTOS: 11
};

var COL_DEPT = {
  DEPARTMENT_ID: 0, CODE: 1, NAME: 2, DESCRIPTION: 3, IS_ACTIVE: 4
};

var COL_AREA = {
  AREA_ID: 0, DEPARTMENT_ID: 1, CODE: 2, NAME: 3, IS_ACTIVE: 4
};

var COL_SHIFT = {
  SHIFT_ID: 0, SHIFT_CODE: 1, SHIFT_NAME: 2, START_TIME: 3, END_TIME: 4,
  DEADLINE_TIME: 5, GRACE_MINUTES: 6, IS_ACTIVE: 7
};

var COL_SCHED = {
  SCHEDULE_ID: 0, SCHEDULE_TYPE: 1, TARGET_DATE: 2, GL_ID: 3,
  SHIFT_ID: 4, IS_WORKING_DAY: 5, CUSTOM_DEADLINE: 6, NOTES: 7
};

var COL_REPORT = {
  REPORT_ID: 0, GL_ID: 1, DEPARTMENT_ID: 2, AREA_ID: 3, SHIFT_ID: 4,
  REPORT_DATE: 5, CATEGORY: 6, DESCRIPTION: 7, STATUS: 8, PHOTO_COUNT: 9,
  CREATED_AT: 10, UPLOADED_AT: 11, UPDATED_BY: 12
};

var COL_IMAGE = {
  IMAGE_ID: 0, REPORT_ID: 1, GL_ID: 2, DRIVE_FILE_ID: 3, STORAGE_PATH: 4,
  FILE_NAME: 5, MIME_TYPE: 6, FILE_SIZE: 7, UPLOADED_AT: 8
};

var COL_COMP = {
  COMPLIANCE_ID: 0, GL_ID: 1, PERIOD_MONTH: 2, REQUIRED_DAYS: 3,
  UPLOADED_DAYS: 4, LATE_DAYS: 5, COMPLIANCE_PCT: 6, RATING: 7, CALCULATED_AT: 8
};

var COL_NOTIF = {
  NOTIFICATION_ID: 0, TARGET_USER_ID: 1, TARGET_GL_ID: 2, TARGET_ROLE: 3,
  TITLE: 4, MESSAGE: 5, TYPE: 6, IS_READ: 7, RELATED_DATE: 8, CREATED_AT: 9
};

var COL_AUDIT = {
  AUDIT_ID: 0, USER_ID: 1, USER_EMAIL: 2, USER_ROLE: 3, ACTION: 4,
  TARGET_MODULE: 5, TARGET_ID: 6, DETAILS: 7, CREATED_AT: 8
};

var REQ_SS_CACHE_ = null;
var REQ_ROWS_CACHE_ = {};
var REQ_5DAY_MIGRATED_ = false;
var REQ_GL_TARGET_CHECKED_ = false;

function ensureGlTargetPhotosColumn_(glSheet) {
  if (!glSheet) return;
  var targetCol = COL_GL.TARGET_PHOTOS + 1;
  if (glSheet.getLastColumn() < targetCol) {
    var hdr = glSheet.getRange(1, targetCol);
    hdr.setValue('TargetPhotos');
    hdr.setBackground('#0F172A');
    hdr.setFontColor('#F8FAFC');
    hdr.setFontWeight('bold');
    var lastRow = glSheet.getLastRow();
    if (lastRow > 1) {
      var rng = glSheet.getRange(2, targetCol, lastRow - 1, 1);
      var vals = rng.getDisplayValues();
      var out = [];
      for (var i = 0; i < vals.length; i++) {
        var n = parseInt(String(vals[i][0] || '').trim(), 10);
        out.push([(!isNaN(n) && n >= 1) ? String(n) : '1']);
      }
      rng.setValues(out);
    }
    SpreadsheetApp.flush();
    delete REQ_ROWS_CACHE_['GroupLeaders'];
  }
}

function ensureFiveDayWorkweekMigration_() {
  if (REQ_5DAY_MIGRATED_) return;
  REQ_5DAY_MIGRATED_ = true;
  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('PRMS_MIGRATED_5DAY_V1') === '1') return;
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    try {
      if (props.getProperty('PRMS_MIGRATED_5DAY_V1') === '1') return;
      var ss = getSpreadsheet_();
      var glSheet = ss.getSheetByName('GroupLeaders');
      if (glSheet && glSheet.getLastRow() > 1) {
        var lastRow = glSheet.getLastRow();
        var range = glSheet.getRange(2, COL_GL.REQUIRED_DAYS + 1, lastRow - 1, 1);
        var vals = range.getDisplayValues();
        var changed = false;
        var out = [];
        for (var i = 0; i < vals.length; i++) {
          var cur = String(vals[i][0] || '').trim().toUpperCase();
          if (cur === 'MON,TUE,WED,THU,FRI,SAT' || cur === '') {
            out.push(['MON,TUE,WED,THU,FRI']);
            changed = true;
          } else {
            out.push([vals[i][0]]);
          }
        }
        if (changed) {
          range.setNumberFormat('@');
          range.setValues(out);
          SpreadsheetApp.flush();
          delete REQ_ROWS_CACHE_['GroupLeaders'];
          bumpDataVersion_();
        }
      }
      props.setProperty('PRMS_MIGRATED_5DAY_V1', '1');
    } finally {
      lock.releaseLock();
    }
  } catch (e) {}
}

function getDataVersion_() {
  try {
    var v = CacheService.getScriptCache().get('PRMS_DATA_VER');
    if (v) return v;
    v = '1';
    CacheService.getScriptCache().put('PRMS_DATA_VER', v, 21600);
    return v;
  } catch (e) {
    return '1';
  }
}

function bumpDataVersion_() {
  REQ_ROWS_CACHE_ = {};
  try {
    CacheService.getScriptCache().put('PRMS_DATA_VER', String(Date.now()), 21600);
  } catch (e) {}
}

function getServerCached_(key) {
  try {
    var fullKey = 'PRMS_V8_' + getDataVersion_() + '_' + key;
    if (fullKey.length > 240) fullKey = 'PRMS_V8_' + getDataVersion_() + '_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, key));
    var raw = CacheService.getScriptCache().get(fullKey);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setServerCached_(key, obj, ttlSec) {
  try {
    var json = JSON.stringify(obj);
    if (!json || json.length > 90000) return;
    var fullKey = 'PRMS_V8_' + getDataVersion_() + '_' + key;
    if (fullKey.length > 240) fullKey = 'PRMS_V8_' + getDataVersion_() + '_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, key));
    CacheService.getScriptCache().put(fullKey, json, ttlSec || 120);
  } catch (e) {}
}

function safeJsonForHtml_(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function getInitialBootstrapJson_() {
  try {
    var actor = getPublicGlActor_();
    var todayStr = nowDateStr_();
    var monthStr = todayStr.substring(0, 7);
    var bundle = {
      master: handleGetMasterData_(actor),
      notifications: handleGetNotifications_({ limit: 15 }, actor),
      dashboard: handleGetDashboardData_({ date: todayStr }, actor),
      monitoring: handleGetMonitoringData_({ date: todayStr, month: monthStr }, actor),
      history: handleGetReportHistory_({ page: 1, limit: 12 }, actor),
      analytics: handleGetComplianceAnalytics_({ month: monthStr }, actor),
      today: todayStr,
      month: monthStr
    };
    return safeJsonForHtml_(bundle);
  } catch (e) {
    return 'null';
  }
}

// ============================================================================
// HTTP ENTRYPOINTS & GOOGLE.SCRIPT.RUN WRAPPERS
// ============================================================================
function doGet(e) {
  if (e && e.parameter && e.parameter.mode === 'health') {
    return jsonOut_({
      ok: true,
      service: 'PRMS Google Apps Script Backend',
      timezone: PRMS_TIMEZONE,
      serverTime: nowDateTimeStr_()
    });
  }

  var tpl = HtmlService.createTemplateFromFile('index');
  tpl.bootstrapJson = getInitialBootstrapJson_();
  var output = tpl
    .evaluate()
    .setTitle('PRMS | Production Report Monitoring System')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  var faviconUrl = getOptionalFaviconUrl_();
  if (faviconUrl) {
    output.setFaviconUrl(faviconUrl);
  }
  return output;
}

function getOptionalFaviconUrl_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty('PRMS_FAVICON_URL');
    var url = raw ? String(raw).trim() : '';
    if (/^https:\/\/.+\.(png|ico)(\?.*)?$/i.test(url)) {
      return url;
    }
  } catch (err) {
    // Abaikan jika Script Properties belum diatur
  }
  return '';
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getPublicGlActor_() {
  return {
    userId: 'PUBLIC-GL',
    email: '',
    fullName: 'Group Leader',
    role: 'PUBLIC_GL',
    glId: ''
  };
}

function isPublicGlAllowedAction_(action, payload) {
  var allowed = [
    'getMasterData',
    'getWarmupBundle',
    'getDashboardData',
    'checkExistingReport',
    'createOrAppendReport',
    'uploadReportImage',
    'getMonitoringData',
    'getReportDetail',
    'getReportHistory',
    'getComplianceAnalytics',
    'getNotifications',
    'getDriveImage'
  ];
  if (allowed.indexOf(action) !== -1) return true;
  if (action === 'crudSchedule' && payload && payload.op === 'list') return true;
  return false;
}

function apiLogin(email, password) {
  try {
    var res = handleLogin_({ email: email, password: password, adminOnly: true });
    if (!res.ok || !res.user) {
      return res;
    }
    var token = generateRandomToken_(40);
    CacheService.getScriptCache().put('PRMS_SESS_' + token, res.user.userId, 21600);
    return {
      ok: true,
      token: token,
      user: res.user
    };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

function apiVerifySession(token) {
  try {
    if (!token) return { ok: false, user: null };
    var cache = CacheService.getScriptCache();
    var userId = cache.get('PRMS_SESS_' + token);
    if (!userId) return { ok: false, user: null };
    var actor = resolveActiveActor_(userId);
    if (!actor || actor.role !== 'ADMIN') return { ok: false, user: null };
    cache.put('PRMS_SESS_' + token, userId, 21600);
    return { ok: true, user: actor };
  } catch (err) {
    return { ok: false, user: null };
  }
}

function apiLogout(token) {
  try {
    if (token) {
      CacheService.getScriptCache().remove('PRMS_SESS_' + token);
    }
    return { ok: true };
  } catch (err) {
    return { ok: true };
  }
}

function apiCall(token, action, payload) {
  try {
    var cleanPayload = payload || {};
    var actor = null;
    if (token) {
      var cache = CacheService.getScriptCache();
      var userId = cache.get('PRMS_SESS_' + token);
      if (!userId) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Sesi Admin telah berakhir. Silakan Login Admin kembali.' };
      }
      actor = resolveActiveActor_(userId);
      if (!actor || actor.role !== 'ADMIN') {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Sesi Admin tidak valid atau akun dinonaktifkan.' };
      }
      cache.put('PRMS_SESS_' + token, userId, 21600);
    } else {
      if (!isPublicGlAllowedAction_(action, cleanPayload)) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin.' };
      }
      actor = getPublicGlActor_();
    }
    return dispatchAction_(action, cleanPayload, actor);
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : String(err)
    };
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'Payload request kosong.' });
    }

    var body = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty('PRMS_API_SECRET');

    if (expectedSecret && body.apiSecret !== expectedSecret) {
      return jsonOut_({ ok: false, error: 'Unauthorized API secret.' });
    }

    var action = body.action || '';
    var payload = body.payload || {};

    if (action === 'health') {
      return jsonOut_({ ok: true, serverTime: nowDateTimeStr_(), today: nowDateStr_() });
    }

    if (action === 'login') {
      return jsonOut_(handleLogin_(payload));
    }

    // Verifikasi aktor dari sheet Users atau mode PUBLIC-GL yang diizinkan
    var actor = null;
    if (body.actorUserId === 'PUBLIC-GL') {
      if (!isPublicGlAllowedAction_(action, payload)) {
        return jsonOut_({
          ok: false,
          error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin.',
          code: 'UNAUTHORIZED'
        });
      }
      actor = getPublicGlActor_();
    } else {
      actor = resolveActiveActor_(body.actorUserId);
    }
    if (!actor) {
      return jsonOut_({ ok: false, error: 'Sesi pengguna tidak valid atau akun telah dinonaktifkan.', code: 'UNAUTHORIZED' });
    }

    var result = dispatchAction_(action, payload, actor);
    return jsonOut_(result);
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function dispatchAction_(action, payload, actor) {
  var res;
  switch (action) {
    case 'getMasterData':
      if (payload && payload.forceRefresh === true) bumpDataVersion_();
      return handleGetMasterData_(actor);
    case 'getWarmupBundle':
      if (payload && payload.forceRefresh === true) bumpDataVersion_();
      return handleGetWarmupBundle_(payload, actor);
    case 'getDashboardData':
      return handleGetDashboardData_(payload, actor);
    case 'checkExistingReport':
      return handleCheckExistingReport_(payload, actor);
    case 'createOrAppendReport':
      res = handleCreateOrAppendReport_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'uploadReportImage':
      res = handleUploadReportImage_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'getMonitoringData':
      return handleGetMonitoringData_(payload, actor);
    case 'getReportDetail':
      return handleGetReportDetail_(payload, actor);
    case 'deleteReport':
      requireRole_(actor, ['ADMIN']);
      res = handleDeleteReport_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'getReportHistory':
      return handleGetReportHistory_(payload, actor);
    case 'getComplianceAnalytics':
      return handleGetComplianceAnalytics_(payload, actor);
    case 'crudGroupLeader':
      requireRole_(actor, ['ADMIN']);
      res = handleCrudGroupLeader_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'bulkUpsertGroupLeaders':
      requireRole_(actor, ['ADMIN']);
      res = handleBulkUpsertGroupLeaders_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'crudUser':
      requireRole_(actor, ['ADMIN']);
      res = handleCrudUser_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'crudDepartment':
      requireRole_(actor, ['ADMIN']);
      res = handleCrudDepartment_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'crudArea':
      requireRole_(actor, ['ADMIN']);
      res = handleCrudArea_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'updateShift':
      requireRole_(actor, ['ADMIN']);
      res = handleUpdateShift_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'crudSchedule':
      if (payload.op !== 'list') {
        requireRole_(actor, ['ADMIN']);
      }
      res = handleCrudSchedule_(payload, actor);
      if (payload.op !== 'list' && res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'getNotifications':
      return handleGetNotifications_(payload, actor);
    case 'markNotificationRead':
      requireRole_(actor, ['ADMIN', 'MANAGEMENT', 'GROUP LEADER']);
      res = handleMarkNotificationRead_(payload, actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'getAuditLogs':
      requireRole_(actor, ['ADMIN', 'MANAGEMENT']);
      return handleGetAuditLogs_(payload);
    case 'getDriveImage':
      return handleGetDriveImage_(payload, actor);
    case 'syncDeletedDriveImages':
      requireRole_(actor, ['ADMIN']);
      res = handleSyncDeletedDriveImages_(actor);
      if (res && res.ok !== false) bumpDataVersion_();
      return res;
    case 'downloadGlUploadsZip':
      requireRole_(actor, ['ADMIN', 'MANAGEMENT']);
      return handleDownloadGlUploadsZip_(payload, actor);
    default:
      return { ok: false, error: 'Action tidak dikenal: ' + action };
  }
}

function handleGetWarmupBundle_(payload, actor) {
  var todayStr = sanitizeDateStr_(payload && payload.date) || nowDateStr_();
  var monthStr = String((payload && payload.month) || todayStr.substring(0, 7));
  return {
    ok: true,
    master: handleGetMasterData_(actor),
    notifications: handleGetNotifications_({ limit: 15 }, actor),
    dashboard: handleGetDashboardData_({ date: todayStr }, actor),
    monitoring: handleGetMonitoringData_({ date: todayStr, month: monthStr }, actor),
    history: handleGetReportHistory_({ page: 1, limit: 12 }, actor),
    analytics: handleGetComplianceAnalytics_({ month: monthStr }, actor),
    today: todayStr,
    month: monthStr
  };
}

// ============================================================================
// AUTHENTICATION & AUTHORIZATION
// ============================================================================
function ensureUsersResetColumn_(userSheet) {
  if (!userSheet) return;
  var targetCol = COL_USERS.RESET_PASSWORD + 1;
  if (userSheet.getLastColumn() < targetCol) {
    var hdr = userSheet.getRange(1, targetCol);
    hdr.setValue('ResetPassword');
    hdr.setBackground('#0F172A');
    hdr.setFontColor('#F8FAFC');
    hdr.setFontWeight('bold');
    var maxRows = Math.max(userSheet.getMaxRows() - 1, 1);
    userSheet.getRange(2, targetCol, maxRows, 1).setNumberFormat('@');
    SpreadsheetApp.flush();
  }
}

function handleLogin_(payload) {
  var userInput = String(payload.email || '').trim().toLowerCase();
  var password = String(payload.password || '');

  if (!userInput || !password) {
    return { ok: false, error: 'User dan password wajib diisi.' };
  }

  var ss = getSpreadsheet_();
  var userSheet = ss.getSheetByName('Users');
  if (!userSheet) {
    return { ok: false, error: 'Database belum diinisialisasi. Jalankan setupPRMS() terlebih dahulu.' };
  }

  ensureUsersResetColumn_(userSheet);

  var lastRow = userSheet.getLastRow();
  var lastCol = userSheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    return { ok: false, error: 'User atau password tidak sesuai.' };
  }

  var rawRows = userSheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
  var candidates = [];
  for (var i = 0; i < rawRows.length; i++) {
    var r = rawRows[i];
    if (!r[COL_USERS.USER_ID]) continue;
    var storedUser = String(r[COL_USERS.EMAIL] || '').trim().toLowerCase();
    var atIdx = storedUser.indexOf('@');
    var storedPrefix = atIdx > 0 ? storedUser.substring(0, atIdx) : storedUser;
    var storedId = String(r[COL_USERS.USER_ID] || '').trim().toLowerCase();
    var storedName = String(r[COL_USERS.FULL_NAME] || '').trim().toLowerCase();

    var priority = 0;
    if (storedUser === userInput) priority = 1;
    else if (storedPrefix && storedPrefix === userInput) priority = 2;
    else if (storedId === userInput) priority = 3;
    else if (storedName && storedName === userInput) priority = 4;

    if (priority > 0) {
      candidates.push({ rowNum: i + 2, row: r, priority: priority });
    }
  }

  candidates.sort(function(a, b) {
    if (a.priority !== b.priority) return a.priority - b.priority;
    var aAdmin = a.row[COL_USERS.ROLE] === 'ADMIN' ? 0 : 1;
    var bAdmin = b.row[COL_USERS.ROLE] === 'ADMIN' ? 0 : 1;
    if (payload.adminOnly && aAdmin !== bAdmin) return aAdmin - bAdmin;
    return a.rowNum - b.rowNum;
  });

  var blockedNonAdmin = false;
  for (var c = 0; c < candidates.length; c++) {
    var cand = candidates[c];
    var cr = cand.row;
    var rawReset = String(cr[COL_USERS.RESET_PASSWORD] || '');
    var pendingReset = rawReset.trim();
    var usedSheetReset = false;

    if (pendingReset !== '') {
      if (password !== rawReset && password !== pendingReset) {
        continue;
      }
      if (!isTrue_(cr[COL_USERS.IS_ACTIVE])) {
        return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh Administrator.' };
      }
      if (payload.adminOnly && cr[COL_USERS.ROLE] !== 'ADMIN') {
        blockedNonAdmin = true;
        continue;
      }
      if (pendingReset.length < 6) {
        return { ok: false, error: 'Kolom ResetPassword di Data Base minimal 6 karakter.' };
      }
      usedSheetReset = true;
    } else {
      var salt = cr[COL_USERS.SALT];
      var expectedHash = cr[COL_USERS.PASSWORD_HASH];
      var actualHash = computeSha256Hex_(salt + ':' + password);
      if (actualHash !== expectedHash) {
        continue;
      }
      if (!isTrue_(cr[COL_USERS.IS_ACTIVE])) {
        return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh Administrator.' };
      }
      if (payload.adminOnly && cr[COL_USERS.ROLE] !== 'ADMIN') {
        blockedNonAdmin = true;
        continue;
      }
    }

    var nowStr = nowDateTimeStr_();
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (usedSheetReset) {
        var newSalt = generateRandomToken_(16);
        var newHash = computeSha256Hex_(newSalt + ':' + pendingReset);
        userSheet.getRange(cand.rowNum, COL_USERS.PASSWORD_HASH + 1).setValue(newHash);
        userSheet.getRange(cand.rowNum, COL_USERS.SALT + 1).setValue(newSalt);
        userSheet.getRange(cand.rowNum, COL_USERS.RESET_PASSWORD + 1).setValue('');
      }
      userSheet.getRange(cand.rowNum, COL_USERS.LAST_LOGIN_AT + 1).setValue(nowStr);
      SpreadsheetApp.flush();
      if (usedSheetReset) bumpDataVersion_();
    } finally {
      lock.releaseLock();
    }

    var userObj = {
      userId: cr[COL_USERS.USER_ID],
      email: cr[COL_USERS.EMAIL],
      fullName: cr[COL_USERS.FULL_NAME],
      role: cr[COL_USERS.ROLE],
      glId: cr[COL_USERS.GL_ID] || '',
      isActive: true
    };

    if (usedSheetReset) {
      writeAuditLog_(userObj, 'RESET_PASSWORD_SHEET', 'Users', userObj.userId, 'Reset password otomatis via kolom ResetPassword Data Base');
    }
    writeAuditLog_(userObj, 'LOGIN', 'Users', userObj.userId, 'Login berhasil ke sistem PRMS');
    return { ok: true, user: userObj };
  }

  if (blockedNonAdmin) {
    return { ok: false, error: 'Login di aplikasi ini hanya tersedia untuk akun Admin.' };
  }

  return { ok: false, error: 'User atau password tidak sesuai.' };
}

function resolveActiveActor_(actorUserId) {
  if (!actorUserId) return null;
  var rows = readRowsByName_('Users');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (r[COL_USERS.USER_ID] === actorUserId && isTrue_(r[COL_USERS.IS_ACTIVE])) {
      return {
        userId: r[COL_USERS.USER_ID],
        email: r[COL_USERS.EMAIL],
        fullName: r[COL_USERS.FULL_NAME],
        role: r[COL_USERS.ROLE],
        glId: r[COL_USERS.GL_ID] || ''
      };
    }
  }
  return null;
}

function requireRole_(actor, allowedRoles) {
  if (allowedRoles.indexOf(actor.role) === -1) {
    throw new Error('Akses ditolak. Peran Anda (' + actor.role + ') tidak memiliki izin untuk aksi ini.');
  }
}

// ============================================================================
// MASTER DATA
// ============================================================================
function handleGetMasterData_(actor) {
  var cKey = 'master_' + actor.role + '_' + (actor.glId || '');
  var cached = getServerCached_(cKey);
  if (cached) {
    cached.today = nowDateStr_();
    cached.serverTime = nowDateTimeStr_();
    return cached;
  }

  var departments = mapDepartments_(readRowsByName_('Departments'));
  var areas = mapAreas_(readRowsByName_('ProductionAreas'));
  var shifts = mapShifts_(readRowsByName_('Shifts'));
  var gls = mapGroupLeaders_(readRowsByName_('GroupLeaders'));
  var schedules = mapSchedules_(readRowsByName_('ReportSchedules'));

  if (actor.role === 'GROUP LEADER') {
    gls = gls.filter(function(g) { return g.glId === actor.glId; });
  }

  var users = [];
  if (actor.role === 'ADMIN') {
    users = readRowsByName_('Users').map(function(r) {
      return {
        userId: r[COL_USERS.USER_ID],
        email: r[COL_USERS.EMAIL],
        fullName: r[COL_USERS.FULL_NAME],
        role: r[COL_USERS.ROLE],
        glId: r[COL_USERS.GL_ID] || '',
        isActive: isTrue_(r[COL_USERS.IS_ACTIVE]),
        createdAt: r[COL_USERS.CREATED_AT],
        lastLoginAt: r[COL_USERS.LAST_LOGIN_AT]
      };
    });
  }

  var res = {
    ok: true,
    departments: departments,
    areas: areas,
    shifts: shifts,
    groupLeaders: gls,
    schedules: schedules,
    users: users,
    today: nowDateStr_(),
    serverTime: nowDateTimeStr_()
  };
  setServerCached_(cKey, res, 600);
  return res;
}

// ============================================================================
// DASHBOARD & AUTOMATIC STATUS EVALUATION
// ============================================================================
function handleGetDashboardData_(payload, actor) {
  var targetDate = sanitizeDateStr_(payload.date) || nowDateStr_();
  var todayStr = nowDateStr_();
  var nowTimeStr = nowTimeHHMM_();
  var reqMatrixMonth = String((payload && payload.matrixMonth) || '').trim();
  var matrixMonth = /^\d{4}-\d{2}$/.test(reqMatrixMonth) ? reqMatrixMonth : targetDate.substring(0, 7);
  var cKey = 'dash_' + actor.role + '_' + (actor.glId || '') + '_' + targetDate + '_' + matrixMonth;
  var cached = getServerCached_(cKey);
  if (cached) {
    cached.serverTime = nowDateTimeStr_();
    return cached;
  }

  var departments = mapDepartments_(readRowsByName_('Departments'));
  var areas = mapAreas_(readRowsByName_('ProductionAreas'));
  var shifts = mapShifts_(readRowsByName_('Shifts'));
  var schedules = mapSchedules_(readRowsByName_('ReportSchedules'));
  var allGLs = mapGroupLeaders_(readRowsByName_('GroupLeaders')).filter(function(g) { return g.isActive; });
  var reports = mapReports_(readRowsByName_('ProductionReports'));
  var images = mapImages_(readRowsByName_('ReportImages'));

  // Scoped untuk GROUP LEADER
  var visibleGLs = actor.role === 'GROUP LEADER'
    ? allGLs.filter(function(g) { return g.glId === actor.glId; })
    : allGLs;

  var deptMap = indexBy_(departments, 'departmentId');
  var areaMap = indexBy_(areas, 'areaId');
  var shiftMap = indexBy_(shifts, 'shiftId');

  // Index reports by date & glId
  var reportsOnDate = {};
  var totalPhotosOnDate = 0;

  for (var i = 0; i < reports.length; i++) {
    var rep = reports[i];
    if (rep.reportDate === targetDate) {
      if (actor.role === 'GROUP LEADER' && rep.glId !== actor.glId) continue;
      if (!reportsOnDate[rep.glId]) reportsOnDate[rep.glId] = [];
      reportsOnDate[rep.glId].push(rep);
      totalPhotosOnDate += rep.photoCount;
    }
  }

  var holidayMap = buildHolidayMap_(schedules);
  var customSchedMap = buildCustomScheduleMap_(schedules);
  var globalWorkMap = buildGlobalWorkdayMap_(schedules);

  var statusRows = [];
  var uploadedCount = 0;
  var pendingCount = 0;
  var lateOrPartialCount = 0;
  var requiredTodayCount = 0;
  var totalTargetPhotosToday = 0;

  var shiftAgg = {};
  var shiftOrder = [];
  for (var shIdx = 0; shIdx < shifts.length; shIdx++) {
    var shDef = shifts[shIdx];
    if (!shDef.isActive) continue;
    shiftOrder.push(shDef.shiftId);
    shiftAgg[shDef.shiftId] = {
      shiftId: shDef.shiftId,
      shiftCode: shDef.shiftCode || '-',
      shiftName: shDef.shiftName || '-',
      totalGL: 0,
      requiredGL: 0,
      uploadedGL: 0,
      pendingGL: 0,
      photosToday: 0,
      targetPhotosToday: 0
    };
  }

  for (var gIdx = 0; gIdx < visibleGLs.length; gIdx++) {
    var gl = visibleGLs[gIdx];
    var isWorking = isWorkingDayForGL_(targetDate, gl, holidayMap, customSchedMap, globalWorkMap);
    var glReps = reportsOnDate[gl.glId] || [];
    var dept = deptMap[gl.departmentId];
    var area = areaMap[gl.areaId];
    var shift = shiftMap[gl.shiftId];
    var glTargetPhotos = normalizeTargetPhotos_(gl.targetPhotos, 1);

    var totalPhotosGL = 0;
    var latestUploadTime = '';
    var primaryReportId = '';

    for (var rIdx = 0; rIdx < glReps.length; rIdx++) {
      var rItem = glReps[rIdx];
      totalPhotosGL += rItem.photoCount;
      if (!primaryReportId) primaryReportId = rItem.reportId;
      if (rItem.uploadedAt > latestUploadTime) latestUploadTime = rItem.uploadedAt;
    }

    var uiStatus = 'PENDING';
    var indicator = 'RED';

    if (glReps.length > 0 && totalPhotosGL > 0) {
      uiStatus = 'DONE';
      indicator = 'GREEN';
      uploadedCount++;
      if (isWorking) requiredTodayCount++;
    } else if (!isWorking) {
      uiStatus = 'OFF';
      indicator = 'GRAY';
    } else {
      uiStatus = 'PENDING';
      indicator = 'RED';
      pendingCount++;
      requiredTodayCount++;
    }

    if (isWorking) {
      totalTargetPhotosToday += glTargetPhotos;
    }

    var shKey = gl.shiftId || 'UNASSIGNED';
    if (!shiftAgg[shKey]) {
      shiftOrder.push(shKey);
      shiftAgg[shKey] = {
        shiftId: shKey,
        shiftCode: shift ? shift.shiftCode : '-',
        shiftName: shift ? shift.shiftName : 'Lainnya',
        totalGL: 0,
        requiredGL: 0,
        uploadedGL: 0,
        pendingGL: 0,
        photosToday: 0,
        targetPhotosToday: 0
      };
    }
    var sa = shiftAgg[shKey];
    sa.totalGL++;
    sa.photosToday += totalPhotosGL;
    if (isWorking) {
      sa.requiredGL++;
      sa.targetPhotosToday += glTargetPhotos;
    } else if (uiStatus === 'DONE') {
      sa.requiredGL++;
    }
    if (uiStatus === 'DONE') sa.uploadedGL++;
    else if (uiStatus === 'PENDING') sa.pendingGL++;

    statusRows.push({
      no: gIdx + 1,
      glId: gl.glId,
      glCode: gl.glCode,
      employeeId: gl.employeeId,
      glName: gl.fullName,
      departmentName: dept ? dept.name : '-',
      areaName: area ? area.name : '-',
      shiftId: gl.shiftId,
      shiftName: shift ? shift.shiftName : '-',
      shiftCode: shift ? shift.shiftCode : '-',
      targetPhotos: glTargetPhotos,
      reportDate: targetDate,
      status: uiStatus,
      indicator: indicator,
      photoCount: totalPhotosGL,
      dailyAchievementPct: glTargetPhotos > 0 ? round2_((totalPhotosGL / glTargetPhotos) * 100) : 0,
      uploadTime: latestUploadTime ? latestUploadTime.substring(11, 16) : '-',
      uploadedAt: latestUploadTime || '',
      reportId: primaryReportId,
      reportIds: glReps.map(function(x) { return x.reportId; })
    });
  }

  var dailyCompliancePct = requiredTodayCount > 0
    ? round2_((uploadedCount / requiredTodayCount) * 100)
    : 0;
  var dailyPhotoAchievementPct = totalTargetPhotosToday > 0
    ? round2_((totalPhotosOnDate / totalTargetPhotosToday) * 100)
    : 0;

  // Hitung analitik bulan berjalan untuk Monthly Compliance & grafik perbandingan GL
  var currentMonth = targetDate.substring(0, 7);
  var monthStart = currentMonth + '-01';
  var monthAnalytics = computeComplianceRange_(monthStart, targetDate, visibleGLs, reports, schedules, shifts);
  var monthGlMap = indexBy_(monthAnalytics.glRankings, 'glId');

  // Lengkapi statusRows dengan capaian & kepatuhan bulanan masing-masing GL
  for (var srIdx = 0; srIdx < statusRows.length; srIdx++) {
    var sr = statusRows[srIdx];
    var mInfo = monthGlMap[sr.glId];
    sr.monthlyUploadedDays = mInfo ? mInfo.uploadedDays : 0;
    sr.monthlyRequiredDays = mInfo ? mInfo.requiredDays : 0;
    sr.monthlyCompliancePct = mInfo ? mInfo.compliancePct : 0;
    sr.monthlyPhotos = mInfo ? mInfo.totalPhotos : 0;
    sr.monthlyTargetPhotos = mInfo ? mInfo.targetTotalPhotos : 0;
    sr.monthlyAchievementPct = mInfo ? mInfo.achievementPct : 0;
  }

  // Ringkasan capaian & kepatuhan per Shift
  var shiftMonthStats = {};
  for (var mrIdx = 0; mrIdx < monthAnalytics.glRankings.length; mrIdx++) {
    var mr = monthAnalytics.glRankings[mrIdx];
    var mShKey = mr.shiftId || 'UNASSIGNED';
    if (!shiftMonthStats[mShKey]) {
      shiftMonthStats[mShKey] = { sumComp: 0, count: 0, photos: 0, targetPhotos: 0 };
    }
    shiftMonthStats[mShKey].sumComp += mr.compliancePct;
    shiftMonthStats[mShKey].count++;
    shiftMonthStats[mShKey].photos += mr.totalPhotos;
    shiftMonthStats[mShKey].targetPhotos += mr.targetTotalPhotos;
  }

  var shiftBreakdown = [];
  for (var sbIdx = 0; sbIdx < shiftOrder.length; sbIdx++) {
    var sbKey = shiftOrder[sbIdx];
    var sb = shiftAgg[sbKey];
    if (!sb || sb.totalGL === 0) continue;
    var sm = shiftMonthStats[sbKey] || { sumComp: 0, count: 0, photos: 0, targetPhotos: 0 };
    shiftBreakdown.push({
      shiftId: sb.shiftId,
      shiftCode: sb.shiftCode,
      shiftName: sb.shiftName,
      totalGL: sb.totalGL,
      requiredGL: sb.requiredGL,
      uploadedGL: sb.uploadedGL,
      pendingGL: sb.pendingGL,
      dailyCompliancePct: sb.requiredGL > 0 ? round2_((sb.uploadedGL / sb.requiredGL) * 100) : 0,
      photosToday: sb.photosToday,
      targetPhotosToday: sb.targetPhotosToday,
      dailyAchievementPct: sb.targetPhotosToday > 0 ? round2_((sb.photosToday / sb.targetPhotosToday) * 100) : 0,
      monthlyCompliancePct: sm.count > 0 ? round2_(sm.sumComp / sm.count) : 0,
      monthlyPhotos: sm.photos,
      monthlyTargetPhotos: sm.targetPhotos,
      monthlyAchievementPct: sm.targetPhotos > 0 ? round2_((sm.photos / sm.targetPhotos) * 100) : 0
    });
  }

  // Grafik 1 & 4: Tren 14 hari terakhir (Daily Compliance & Daily Upload Trend)
  var dailySeries = computeDailySeries_(targetDate, 14, visibleGLs, reports, schedules, images);

  // Grafik 2: Monthly Upload Compliance (6 bulan terakhir)
  var monthlySeries = computeMonthlySeries_(targetDate, 6, visibleGLs, reports, schedules, shifts);

  // Grafik 3: Perbandingan capaian & kepatuhan masing-masing GL
  var glComparison = monthAnalytics.glRankings.map(function(g) {
    var sh = shiftMap[g.shiftId];
    return {
      glId: g.glId,
      employeeId: g.employeeId,
      glName: g.glName,
      areaName: areaMap[g.areaId] ? areaMap[g.areaId].name : '-',
      shiftId: g.shiftId,
      shiftCode: sh ? sh.shiftCode : '-',
      shiftName: sh ? sh.shiftName : '-',
      targetPhotos: g.targetPhotos,
      compliancePct: g.compliancePct,
      uploadedDays: g.uploadedDays,
      requiredDays: g.requiredDays,
      totalPhotos: g.totalPhotos,
      monthlyTargetPhotos: g.targetTotalPhotos,
      achievementPct: g.achievementPct
    };
  });

  // Matriks Kepatuhan Upload Gambar per Tanggal (1 Bulan Penuh)
  var monthlyUploadMatrix = computeMonthlyUploadMatrix_(
    matrixMonth, todayStr, visibleGLs, reports, schedules, shifts, areaMap
  );

  // Ringkasan notifikasi terbaru
  var notifs = getFilteredNotifications_(actor, 10);

  var dashRes = {
    ok: true,
    targetDate: targetDate,
    serverTime: nowDateTimeStr_(),
    summary: {
      totalGroupLeaders: visibleGLs.length,
      uploadedToday: uploadedCount,
      pendingToday: pendingCount,
      lateOrPartialToday: lateOrPartialCount,
      photosToday: totalPhotosOnDate,
      targetPhotosToday: totalTargetPhotosToday,
      dailyPhotoAchievementPct: dailyPhotoAchievementPct,
      dailyCompliancePct: dailyCompliancePct,
      monthlyAverageCompliancePct: monthAnalytics.averageCompliance,
      monthlyAverageAchievementPct: monthAnalytics.averageAchievement
    },
    shiftBreakdown: shiftBreakdown,
    charts: {
      dailyCompliance: dailySeries,
      monthlyCompliance: monthlySeries,
      glComparison: glComparison,
      uploadBreakdown: [
        { name: 'Sudah Upload', value: uploadedCount, color: '#10B981' },
        { name: 'Belum Upload', value: pendingCount, color: '#EF4444' }
      ]
    },
    monthlyUploadMatrix: monthlyUploadMatrix,
    statusRows: statusRows,
    notifications: notifs
  };
  setServerCached_(cKey, dashRes, 90);
  return dashRes;
}

// ============================================================================
// UPLOAD PRODUCTION REPORT (DUPLICATE PREVENTION + FOLLOW-UP PHOTOS)
// ============================================================================
function handleCheckExistingReport_(payload, actor) {
  var glId = actor.role === 'GROUP LEADER' ? actor.glId : String(payload.glId || '').trim();
  var reportDate = sanitizeDateStr_(payload.reportDate) || nowDateStr_();
  var shiftId = String(payload.shiftId || '').trim();
  var category = String(payload.category || '').trim();

  if (!glId || !reportDate) {
    return { ok: true, exists: false };
  }

  var reports = mapReports_(readRowsByName_('ProductionReports'));
  for (var i = 0; i < reports.length; i++) {
    var r = reports[i];
    if (
      r.glId === glId &&
      r.reportDate === reportDate &&
      (!shiftId || r.shiftId === shiftId) &&
      (!category || r.category === category)
    ) {
      return {
        ok: true,
        exists: true,
        report: r
      };
    }
  }
  return { ok: true, exists: false };
}

function handleCreateOrAppendReport_(payload, actor) {
  var glId = actor.role === 'GROUP LEADER' ? actor.glId : String(payload.glId || '').trim();
  var reportDate = sanitizeDateStr_(payload.reportDate);

  if (!glId || !reportDate) {
    return { ok: false, error: 'Tanggal laporan dan Group Leader wajib diisi.' };
  }

  var gl = findGLById_(glId);
  if (!gl || !gl.isActive) {
    return { ok: false, error: 'Group Leader tidak ditemukan atau nonaktif.' };
  }

  var hasExplicitShift = Boolean(String(payload.shiftId || '').trim());
  var hasExplicitCategory = Boolean(String(payload.category || '').trim());

  var departmentId = String(payload.departmentId || gl.departmentId || '').trim();
  var areaId = String(payload.areaId || gl.areaId || '').trim();
  var shiftId = String(payload.shiftId || gl.shiftId || '').trim();
  var category = String(payload.category || 'Progress Produksi').trim();
  var rawDesc = String(payload.description || '').trim();
  var description = rawDesc || 'Foto Laporan Produksi';

  var allowedCategories = ['Progress Produksi', 'Safety/5S', 'Quality/Problem'];
  if (allowedCategories.indexOf(category) === -1) {
    return { ok: false, error: 'Kategori laporan tidak valid.' };
  }

  var shift = shiftId ? findShiftById_(shiftId) : null;
  if (!shift) {
    var allShifts = mapShifts_(readRowsByName_('Shifts')).filter(function(s) { return s.isActive; });
    shift = allShifts[0] || null;
    if (shift) shiftId = shift.shiftId;
  }
  if (!shift) {
    return { ok: false, error: 'Master Shift tidak ditemukan.' };
  }

  var nowStr = nowDateTimeStr_();

  // Status upload hanya 2 hasil: DONE (Sudah Upload) atau PENDING (Belum Upload)
  var evaluatedStatus = 'DONE';

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('ProductionReports');
    var rows = readRows_(sheet);

    // Cek duplikasi: GL + Tanggal (plus Shift & Kategori bila dikirim eksplisit)
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (
        r[COL_REPORT.GL_ID] === glId &&
        r[COL_REPORT.REPORT_DATE] === reportDate &&
        (!hasExplicitShift || r[COL_REPORT.SHIFT_ID] === shiftId) &&
        (!hasExplicitCategory || r[COL_REPORT.CATEGORY] === category)
      ) {
        var existingDesc = r[COL_REPORT.DESCRIPTION];
        var updatedDesc = (!rawDesc || existingDesc === description)
          ? existingDesc
          : (existingDesc + ' | [Susulan] ' + description);
        var rowNum = i + 2;
        sheet.getRange(rowNum, COL_REPORT.DESCRIPTION + 1).setValue(updatedDesc);
        sheet.getRange(rowNum, COL_REPORT.STATUS + 1).setValue('DONE');
        sheet.getRange(rowNum, COL_REPORT.UPLOADED_AT + 1).setValue(nowStr);
        sheet.getRange(rowNum, COL_REPORT.UPDATED_BY + 1).setValue(actor.userId);
        SpreadsheetApp.flush();

        var existingReportId = r[COL_REPORT.REPORT_ID];
        writeAuditLog_(actor, 'APPEND_REPORT', 'ProductionReports', existingReportId, 'Menambahkan foto susulan untuk ' + gl.fullName + ' (' + reportDate + ')');

        return {
          ok: true,
          isFollowUp: true,
          reportId: existingReportId,
          status: 'DONE'
        };
      }
    }

    // Buat laporan baru dengan ID sekuensial MAX+1
    var dateToken = reportDate.replace(/-/g, '');
    var newReportId = nextSequentialId_(rows, COL_REPORT.REPORT_ID, 'RPT-' + dateToken + '-', 3);

    sheet.appendRow([
      newReportId,
      glId,
      departmentId,
      areaId,
      shiftId,
      reportDate,
      category,
      description,
      evaluatedStatus,
      '0',
      nowStr,
      nowStr,
      actor.userId
    ]);
    SpreadsheetApp.flush();

    writeAuditLog_(actor, 'CREATE_REPORT', 'ProductionReports', newReportId, 'Membuat laporan baru ' + category + ' oleh ' + gl.fullName + ' (' + reportDate + ')');

    return {
      ok: true,
      isFollowUp: false,
      reportId: newReportId,
      status: evaluatedStatus
    };
  } finally {
    lock.releaseLock();
  }
}

function handleUploadReportImage_(payload, actor) {
  var reportId = String(payload.reportId || '').trim();
  var base64Data = String(payload.base64Data || '').trim();
  var mimeType = String(payload.mimeType || '').trim().toLowerCase();
  var originalName = String(payload.originalName || 'photo.jpg').trim();

  if (!reportId || !base64Data) {
    return { ok: false, error: 'Data foto atau Report ID tidak lengkap.' };
  }
  if (ALLOWED_MIMES.indexOf(mimeType) === -1) {
    return { ok: false, error: 'Format file tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.' };
  }

  // Strip data URL prefix bila ada
  var cleanBase64 = base64Data.indexOf('base64,') !== -1
    ? base64Data.split('base64,')[1]
    : base64Data;

  var bytes = Utilities.base64Decode(cleanBase64);
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Ukuran foto melebihi batas maksimal 1 MB.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var repSheet = ss.getSheetByName('ProductionReports');
    var repRows = readRows_(repSheet);
    var targetRowIdx = -1;
    var targetReport = null;

    for (var i = 0; i < repRows.length; i++) {
      if (repRows[i][COL_REPORT.REPORT_ID] === reportId) {
        targetRowIdx = i;
        targetReport = repRows[i];
        break;
      }
    }

    if (!targetReport) {
      return { ok: false, error: 'Header laporan tidak ditemukan: ' + reportId };
    }

    var glId = targetReport[COL_REPORT.GL_ID];
    if (actor.role === 'GROUP LEADER' && actor.glId !== glId) {
      return { ok: false, error: 'Anda tidak memiliki izin mengunggah foto ke laporan Group Leader lain.' };
    }

    var gl = findGLById_(glId);
    if (!gl) {
      return { ok: false, error: 'Data Group Leader tidak ditemukan.' };
    }

    var reportDate = targetReport[COL_REPORT.REPORT_DATE];
    var folderInfo = ensureReportDateFolder_(gl, reportDate);

    // Hitung nomor urut file IMG_XXX pada tanggal tersebut
    var imgSheet = ss.getSheetByName('ReportImages');
    var imgRows = readRows_(imgSheet);
    var maxImgInDay = 0;
    for (var j = 0; j < imgRows.length; j++) {
      var pathStr = imgRows[j][COL_IMAGE.STORAGE_PATH];
      if (imgRows[j][COL_IMAGE.GL_ID] === glId && pathStr.indexOf(folderInfo.dateFolderPath) === 0) {
        var fName = imgRows[j][COL_IMAGE.FILE_NAME];
        var m = fName.match(/^IMG_(\d+)/);
        if (m && Number(m[1]) > maxImgInDay) {
          maxImgInDay = Number(m[1]);
        }
      }
    }

    var ext = mimeTypeToExt_(mimeType, originalName);
    var nextFileNum = padZero_(maxImgInDay + 1, 3);
    var finalFileName = 'IMG_' + nextFileNum + '.' + ext;

    var blob = Utilities.newBlob(bytes, mimeType, finalFileName);
    var driveFile = folderInfo.folder.createFile(blob);
    var storagePath = folderInfo.dateFolderPath + '/' + finalFileName;
    var nowStr = nowDateTimeStr_();

    var dateToken = reportDate.replace(/-/g, '');
    var imageId = nextSequentialId_(imgRows, COL_IMAGE.IMAGE_ID, 'IMG-' + dateToken + '-', 3);

    imgSheet.appendRow([
      imageId,
      reportId,
      glId,
      driveFile.getId(),
      storagePath,
      finalFileName,
      mimeType,
      String(bytes.length),
      nowStr
    ]);

    // Perbarui PhotoCount & UploadedAt pada ProductionReports
    var currentCount = Number(targetReport[COL_REPORT.PHOTO_COUNT] || 0);
    repSheet.getRange(targetRowIdx + 2, COL_REPORT.PHOTO_COUNT + 1).setValue(String(currentCount + 1));
    repSheet.getRange(targetRowIdx + 2, COL_REPORT.UPLOADED_AT + 1).setValue(nowStr);
    SpreadsheetApp.flush();

    return {
      ok: true,
      image: {
        imageId: imageId,
        reportId: reportId,
        glId: glId,
        driveFileId: driveFile.getId(),
        storagePath: storagePath,
        fileName: finalFileName,
        mimeType: mimeType,
        fileSize: bytes.length,
        uploadedAt: nowStr
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function ensureReportDateFolder_(gl, reportDate) {
  var parts = reportDate.split('-'); // YYYY-MM-DD
  var yearStr = parts[0];
  var monthIdx = Number(parts[1]) - 1;
  var dayStr = parts[2];
  var monthFolderName = MONTH_FOLDERS[monthIdx] || (parts[1] + '_MONTH');
  var monthNameOnly = monthFolderName.split('_')[1] || monthFolderName;
  var dayFolderName = dayStr + '_' + monthNameOnly;

  var glFolderName = gl.glCode || sanitizeFolderCode_(gl.glId, gl.fullName);

  var rootFolder = getRootDriveFolder_();
  var glFolder = getOrCreateSubfolder_(rootFolder, glFolderName);
  var yearFolder = getOrCreateSubfolder_(glFolder, yearStr);
  var monthFolder = getOrCreateSubfolder_(yearFolder, monthFolderName);
  var dateFolder = getOrCreateSubfolder_(monthFolder, dayFolderName);

  return {
    folder: dateFolder,
    dateFolderPath: 'PRODUCTION_REPORTS/' + glFolderName + '/' + yearStr + '/' + monthFolderName + '/' + dayFolderName
  };
}

function getRootDriveFolder_() {
  var props = PropertiesService.getScriptProperties();
  var rootId = props.getProperty('ROOT_FOLDER_ID');
  if (rootId) {
    try {
      var f = DriveApp.getFolderById(rootId);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }
  var folders = DriveApp.getFoldersByName('PRODUCTION_REPORTS');
  var root = folders.hasNext() ? folders.next() : DriveApp.createFolder('PRODUCTION_REPORTS');
  props.setProperty('ROOT_FOLDER_ID', root.getId());
  return root;
}

function getOrCreateSubfolder_(parentFolder, name) {
  var it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) {
    return it.next();
  }
  return parentFolder.createFolder(name);
}

// ============================================================================
// MONITORING, HISTORY & DETAIL
// ============================================================================
function handleGetMonitoringData_(payload, actor) {
  var targetDate = sanitizeDateStr_(payload.date) || nowDateStr_();
  var departmentId = String(payload.departmentId || '').trim();
  var shiftId = String(payload.shiftId || '').trim();
  var glIdFilter = String(payload.glId || '').trim();
  var statusFilter = String(payload.status || '').trim();
  var monthPrefix = payload.month ? String(payload.month) : targetDate.substring(0, 7);

  var cKey = 'mon_' + actor.role + '_' + (actor.glId || '') + '_' + targetDate + '_' + monthPrefix + '_' + departmentId + '_' + shiftId + '_' + glIdFilter + '_' + statusFilter;
  var cached = getServerCached_(cKey);
  if (cached) return cached;

  var departments = mapDepartments_(readRowsByName_('Departments'));
  var areas = mapAreas_(readRowsByName_('ProductionAreas'));
  var shifts = mapShifts_(readRowsByName_('Shifts'));
  var schedules = mapSchedules_(readRowsByName_('ReportSchedules'));
  var gls = mapGroupLeaders_(readRowsByName_('GroupLeaders')).filter(function(g) { return g.isActive; });
  var reports = mapReports_(readRowsByName_('ProductionReports'));
  var images = mapImages_(readRowsByName_('ReportImages'));

  if (actor.role === 'GROUP LEADER') {
    gls = gls.filter(function(g) { return g.glId === actor.glId; });
  } else {
    if (departmentId) gls = gls.filter(function(g) { return g.departmentId === departmentId; });
    if (shiftId) gls = gls.filter(function(g) { return g.shiftId === shiftId; });
    if (glIdFilter) gls = gls.filter(function(g) { return g.glId === glIdFilter; });
  }

  var deptMap = indexBy_(departments, 'departmentId');
  var areaMap = indexBy_(areas, 'areaId');
  var shiftMap = indexBy_(shifts, 'shiftId');
  var holidayMap = buildHolidayMap_(schedules);
  var customSchedMap = buildCustomScheduleMap_(schedules);
  var globalWorkMap = buildGlobalWorkdayMap_(schedules);

  // Hitung indikator kalender untuk bulan yang dipilih
  var calendarSummary = buildMonthCalendarIndicators_(monthPrefix, gls, reports, holidayMap, globalWorkMap);

  var rows = [];
  for (var i = 0; i < gls.length; i++) {
    var gl = gls[i];
    var isWorking = isWorkingDayForGL_(targetDate, gl, holidayMap, customSchedMap, globalWorkMap);
    var glReps = reports.filter(function(r) {
      return r.glId === gl.glId && r.reportDate === targetDate;
    });

    var photoCount = 0;
    var latestUploadedAt = '';
    var categories = [];
    var reportIds = [];

    for (var j = 0; j < glReps.length; j++) {
      photoCount += glReps[j].photoCount;
      reportIds.push(glReps[j].reportId);
      if (categories.indexOf(glReps[j].category) === -1) categories.push(glReps[j].category);
      if (glReps[j].uploadedAt > latestUploadedAt) latestUploadedAt = glReps[j].uploadedAt;
    }

    var status = 'PENDING';
    if (glReps.length > 0 && photoCount > 0) {
      status = 'DONE';
    } else if (!isWorking) {
      status = 'OFF';
    }

    if (statusFilter && status !== statusFilter) continue;

    var reportImgs = images.filter(function(img) {
      return reportIds.indexOf(img.reportId) !== -1;
    });

    rows.push({
      no: rows.length + 1,
      glId: gl.glId,
      glCode: gl.glCode,
      employeeId: gl.employeeId,
      glName: gl.fullName,
      departmentId: gl.departmentId,
      departmentName: deptMap[gl.departmentId] ? deptMap[gl.departmentId].name : '-',
      areaId: gl.areaId,
      areaName: areaMap[gl.areaId] ? areaMap[gl.areaId].name : '-',
      shiftId: gl.shiftId,
      shiftCode: shiftMap[gl.shiftId] ? shiftMap[gl.shiftId].shiftCode : '-',
      shiftName: shiftMap[gl.shiftId] ? shiftMap[gl.shiftId].shiftName : '-',
      targetPhotos: normalizeTargetPhotos_(gl.targetPhotos, 1),
      reportDate: targetDate,
      status: status,
      photoCount: photoCount,
      uploadedAt: latestUploadedAt,
      categories: categories,
      reportIds: reportIds,
      reports: glReps,
      images: reportImgs
    });
  }

  var monRes = {
    ok: true,
    date: targetDate,
    month: monthPrefix,
    rows: rows,
    calendarSummary: calendarSummary
  };
  setServerCached_(cKey, monRes, 120);
  return monRes;
}

function handleGetReportDetail_(payload, actor) {
  var reportId = String(payload.reportId || '').trim();
  if (!reportId) return { ok: false, error: 'Report ID wajib diisi.' };

  var reports = mapReports_(readRowsByName_('ProductionReports'));
  var found = null;
  for (var i = 0; i < reports.length; i++) {
    if (reports[i].reportId === reportId) {
      found = reports[i];
      break;
    }
  }
  if (!found) return { ok: false, error: 'Laporan tidak ditemukan.' };

  if (actor.role === 'GROUP LEADER' && found.glId !== actor.glId) {
    return { ok: false, error: 'Akses ditolak. Anda hanya dapat melihat laporan Anda sendiri.' };
  }

  var gl = findGLById_(found.glId);
  var depts = indexBy_(mapDepartments_(readRowsByName_('Departments')), 'departmentId');
  var areas = indexBy_(mapAreas_(readRowsByName_('ProductionAreas')), 'areaId');
  var shifts = indexBy_(mapShifts_(readRowsByName_('Shifts')), 'shiftId');
  var images = mapImages_(readRowsByName_('ReportImages')).filter(function(img) {
    return img.reportId === reportId;
  });

  return {
    ok: true,
    report: {
      reportId: found.reportId,
      glId: found.glId,
      glName: gl ? gl.fullName : '-',
      glCode: gl ? gl.glCode : '-',
      employeeId: gl ? gl.employeeId : '-',
      departmentName: depts[found.departmentId] ? depts[found.departmentId].name : '-',
      areaName: areas[found.areaId] ? areas[found.areaId].name : '-',
      shiftName: shifts[found.shiftId] ? shifts[found.shiftId].shiftName : '-',
      reportDate: found.reportDate,
      category: found.category,
      description: found.description,
      status: found.photoCount > 0 ? 'DONE' : 'PENDING',
      photoCount: found.photoCount,
      createdAt: found.createdAt,
      uploadedAt: found.uploadedAt
    },
    images: images
  };
}

function handleDeleteReport_(payload, actor) {
  var reportId = String(payload.reportId || '').trim();
  if (!reportId) return { ok: false, error: 'Report ID wajib diisi.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var repSheet = ss.getSheetByName('ProductionReports');
    var imgSheet = ss.getSheetByName('ReportImages');

    var repRows = readRows_(repSheet);
    var repRowIndex = -1;
    for (var i = 0; i < repRows.length; i++) {
      if (repRows[i][COL_REPORT.REPORT_ID] === reportId) {
        repRowIndex = i + 2;
        break;
      }
    }
    if (repRowIndex === -1) {
      return { ok: false, error: 'Laporan tidak ditemukan.' };
    }

    // Hapus file di Drive & baris ReportImages dari bawah ke atas
    var imgRows = readRows_(imgSheet);
    for (var j = imgRows.length - 1; j >= 0; j--) {
      if (imgRows[j][COL_IMAGE.REPORT_ID] === reportId) {
        var driveFileId = imgRows[j][COL_IMAGE.DRIVE_FILE_ID];
        if (driveFileId) {
          try {
            DriveApp.getFileById(driveFileId).setTrashed(true);
          } catch (e) {}
        }
        imgSheet.deleteRow(j + 2);
      }
    }

    repSheet.deleteRow(repRowIndex);
    SpreadsheetApp.flush();

    writeAuditLog_(actor, 'DELETE_REPORT', 'ProductionReports', reportId, 'Menghapus laporan dan foto terkait');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Memindai tab ReportImages dan menghapus baris foto yang file Google Drive-nya
 * sudah dihapus permanen atau berada di Trash, lalu menyelaraskan ProductionReports.
 */
function handleSyncDeletedDriveImages_(actor) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var repSheet = ss.getSheetByName('ProductionReports');
    var imgSheet = ss.getSheetByName('ReportImages');
    if (!repSheet || !imgSheet) {
      return { ok: false, error: 'Tab ProductionReports atau ReportImages tidak ditemukan.' };
    }

    var imgRows = readRows_(imgSheet);
    var affectedReportIds = {};
    var remainingCountByReport = {};
    var removedImages = 0;

    for (var j = imgRows.length - 1; j >= 0; j--) {
      var repId = imgRows[j][COL_IMAGE.REPORT_ID];
      var driveFileId = String(imgRows[j][COL_IMAGE.DRIVE_FILE_ID] || '').trim();
      var isMissingOrTrashed = false;

      if (!driveFileId) {
        isMissingOrTrashed = true;
      } else {
        try {
          var f = DriveApp.getFileById(driveFileId);
          if (!f || f.isTrashed()) {
            isMissingOrTrashed = true;
          }
        } catch (e) {
          isMissingOrTrashed = true;
        }
      }

      if (isMissingOrTrashed) {
        imgSheet.deleteRow(j + 2);
        if (repId) affectedReportIds[repId] = true;
        removedImages++;
      } else if (repId) {
        remainingCountByReport[repId] = (remainingCountByReport[repId] || 0) + 1;
      }
    }

    var repRows = readRows_(repSheet);
    var removedReports = 0;
    var updatedReports = 0;

    for (var i = repRows.length - 1; i >= 0; i--) {
      var rId = repRows[i][COL_REPORT.REPORT_ID];
      var curPhotoCount = Number(repRows[i][COL_REPORT.PHOTO_COUNT] || 0);
      var remCount = remainingCountByReport[rId] || 0;

      if (!affectedReportIds[rId] && !(curPhotoCount > 0 && remCount === 0)) {
        continue;
      }

      if (remCount <= 0) {
        repSheet.deleteRow(i + 2);
        removedReports++;
      } else if (curPhotoCount !== remCount) {
        repSheet.getRange(i + 2, COL_REPORT.PHOTO_COUNT + 1).setValue(String(remCount));
        updatedReports++;
      }
    }

    SpreadsheetApp.flush();
    writeAuditLog_(
      actor,
      'SYNC_DRIVE_IMAGES',
      'ReportImages',
      'SYNC',
      'Hapus ' + removedImages + ' foto orphan, hapus ' + removedReports + ' laporan kosong, update ' + updatedReports + ' laporan'
    );

    return {
      ok: true,
      removedImages: removedImages,
      removedReports: removedReports,
      updatedReports: updatedReports
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Fungsi utilitas yang dapat dijalankan langsung dari Google Apps Script Editor
 * untuk membersihkan catatan foto/laporan di Sheets yang file-nya sudah dihapus di Drive.
 */
function sinkronkanFotoDriveTerhapus() {
  var adminActor = { userId: 'SCRIPT-ADMIN', email: 'script-editor', role: 'ADMIN', glId: '' };
  var res = handleSyncDeletedDriveImages_(adminActor);
  if (res && res.ok !== false) bumpDataVersion_();
  Logger.log(JSON.stringify(res));
  return res;
}

function handleGetReportHistory_(payload, actor) {
  var search = String(payload.search || '').trim().toLowerCase();
  var dateFilter = String(payload.date || '').trim();
  var monthFilter = String(payload.month || '').trim(); // MM or YYYY-MM
  var yearFilter = String(payload.year || '').trim();
  var shiftId = String(payload.shiftId || '').trim();
  var areaId = String(payload.areaId || '').trim();
  var glId = String(payload.glId || '').trim();
  var page = Math.max(1, Number(payload.page || 1));
  var limit = Math.min(100, Math.max(1, Number(payload.limit || 15)));

  var cKey = 'hist_' + actor.role + '_' + (actor.glId || '') + '_' + search + '_' + dateFilter + '_' + monthFilter + '_' + yearFilter + '_' + shiftId + '_' + areaId + '_' + glId + '_' + page + '_' + limit;
  var cached = getServerCached_(cKey);
  if (cached) return cached;

  var glMap = indexBy_(mapGroupLeaders_(readRowsByName_('GroupLeaders')), 'glId');
  var deptMap = indexBy_(mapDepartments_(readRowsByName_('Departments')), 'departmentId');
  var areaMap = indexBy_(mapAreas_(readRowsByName_('ProductionAreas')), 'areaId');
  var shiftMap = indexBy_(mapShifts_(readRowsByName_('Shifts')), 'shiftId');
  var images = mapImages_(readRowsByName_('ReportImages'));

  var imagesByReport = {};
  for (var i = 0; i < images.length; i++) {
    var img = images[i];
    if (!imagesByReport[img.reportId]) imagesByReport[img.reportId] = [];
    imagesByReport[img.reportId].push(img);
  }

  var reports = mapReports_(readRowsByName_('ProductionReports'));
  // Urutkan terbaru terlebih dahulu
  reports.sort(function(a, b) {
    return a.uploadedAt < b.uploadedAt ? 1 : (a.uploadedAt > b.uploadedAt ? -1 : 0);
  });

  var filtered = [];
  for (var rIdx = 0; rIdx < reports.length; rIdx++) {
    var rep = reports[rIdx];
    if (actor.role === 'GROUP LEADER' && rep.glId !== actor.glId) continue;
    if (glId && actor.role !== 'GROUP LEADER' && rep.glId !== glId) continue;
    if (dateFilter && rep.reportDate !== dateFilter) continue;
    if (yearFilter && rep.reportDate.substring(0, 4) !== yearFilter) continue;
    if (monthFilter) {
      if (monthFilter.length === 7 && rep.reportDate.substring(0, 7) !== monthFilter) continue;
      if (monthFilter.length === 2 && rep.reportDate.substring(5, 7) !== monthFilter) continue;
    }
    if (shiftId && rep.shiftId !== shiftId) continue;
    if (areaId && rep.areaId !== areaId) continue;

    var gl = glMap[rep.glId];
    var glName = gl ? gl.fullName : '-';
    var empId = gl ? gl.employeeId : '-';

    if (search) {
      var haystack = (rep.reportId + ' ' + glName + ' ' + empId + ' ' + rep.category + ' ' + rep.description).toLowerCase();
      if (haystack.indexOf(search) === -1) continue;
    }

    filtered.push({
      reportId: rep.reportId,
      glId: rep.glId,
      glName: glName,
      employeeId: empId,
      departmentName: deptMap[rep.departmentId] ? deptMap[rep.departmentId].name : '-',
      areaName: areaMap[rep.areaId] ? areaMap[rep.areaId].name : '-',
      shiftName: shiftMap[rep.shiftId] ? shiftMap[rep.shiftId].shiftName : '-',
      reportDate: rep.reportDate,
      category: rep.category,
      description: rep.description,
      status: rep.photoCount > 0 ? 'DONE' : 'PENDING',
      photoCount: rep.photoCount,
      createdAt: rep.createdAt,
      uploadedAt: rep.uploadedAt,
      images: imagesByReport[rep.reportId] || []
    });
  }

  var total = filtered.length;
  var totalPages = Math.max(1, Math.ceil(total / limit));
  var offset = (page - 1) * limit;
  var paged = filtered.slice(offset, offset + limit);

  var histRes = {
    ok: true,
    items: paged,
    total: total,
    page: page,
    limit: limit,
    totalPages: totalPages
  };
  setServerCached_(cKey, histRes, 120);
  return histRes;
}

// ============================================================================
// COMPLIANCE ANALYTICS
// ============================================================================
function handleGetComplianceAnalytics_(payload, actor) {
  var todayStr = nowDateStr_();
  var monthParam = String(payload.month || todayStr.substring(0, 7));
  var startDate = sanitizeDateStr_(payload.startDate) || (monthParam + '-01');
  var endDate = sanitizeDateStr_(payload.endDate) || endOfMonthOrToday_(monthParam, todayStr);

  if (endDate < startDate) endDate = startDate;

  var cKey = 'comp_' + actor.role + '_' + (actor.glId || '') + '_' + monthParam + '_' + startDate + '_' + endDate + '_' + (payload.departmentId || '') + '_' + (payload.areaId || '');
  var cached = getServerCached_(cKey);
  if (cached) return cached;

  var departments = mapDepartments_(readRowsByName_('Departments'));
  var areas = mapAreas_(readRowsByName_('ProductionAreas'));
  var shifts = mapShifts_(readRowsByName_('Shifts'));
  var schedules = mapSchedules_(readRowsByName_('ReportSchedules'));
  var reports = mapReports_(readRowsByName_('ProductionReports'));
  var gls = mapGroupLeaders_(readRowsByName_('GroupLeaders')).filter(function(g) { return g.isActive; });

  if (actor.role === 'GROUP LEADER') {
    gls = gls.filter(function(g) { return g.glId === actor.glId; });
  } else {
    if (payload.departmentId) {
      gls = gls.filter(function(g) { return g.departmentId === payload.departmentId; });
    }
    if (payload.areaId) {
      gls = gls.filter(function(g) { return g.areaId === payload.areaId; });
    }
  }

  var deptMap = indexBy_(departments, 'departmentId');
  var areaMap = indexBy_(areas, 'areaId');
  var shiftMap = indexBy_(shifts, 'shiftId');

  var analytics = computeComplianceRange_(startDate, endDate, gls, reports, schedules, shifts);

  var rankings = analytics.glRankings.map(function(item, idx) {
    var sh = shiftMap[item.shiftId];
    return {
      rank: idx + 1,
      glId: item.glId,
      employeeId: item.employeeId,
      glName: item.glName,
      departmentName: deptMap[item.departmentId] ? deptMap[item.departmentId].name : '-',
      areaName: areaMap[item.areaId] ? areaMap[item.areaId].name : '-',
      shiftCode: sh ? sh.shiftCode : '-',
      shiftName: sh ? sh.shiftName : '-',
      targetPhotos: item.targetPhotos,
      requiredDays: item.requiredDays,
      uploadedDays: item.uploadedDays,
      lateDays: item.lateDays,
      missedDays: Math.max(0, item.requiredDays - item.uploadedDays),
      compliancePct: item.compliancePct,
      totalPhotos: item.totalPhotos,
      targetTotalPhotos: item.targetTotalPhotos,
      achievementPct: item.achievementPct,
      rating: item.rating
    };
  });

  // Simpan snapshot bulanan ke ComplianceRecords jika periode bulan penuh/berjalan
  if ((actor.role === 'ADMIN' || actor.role === 'MANAGEMENT') && startDate.substring(0, 7) === endDate.substring(0, 7)) {
    syncComplianceRecords_(startDate.substring(0, 7), rankings);
  }

  var dailyTrend = computeDailySeries_(endDate, 30, gls, reports, schedules, []);
  var monthlyTrend = computeMonthlySeries_(endDate, 6, gls, reports, schedules, shifts);

  var highestAch = null;
  var lowestAch = null;
  for (var aIdx = 0; aIdx < rankings.length; aIdx++) {
    var rItem = rankings[aIdx];
    if (!highestAch || rItem.achievementPct > highestAch.achievementPct) highestAch = rItem;
    if (!lowestAch || rItem.achievementPct < lowestAch.achievementPct) lowestAch = rItem;
  }

  var compRes = {
    ok: true,
    period: { startDate: startDate, endDate: endDate, month: monthParam },
    summary: {
      averageCompliance: analytics.averageCompliance,
      averageAchievement: analytics.averageAchievement,
      totalPhotos: analytics.totalPhotosPeriod,
      totalTargetPhotos: analytics.totalTargetPhotosPeriod,
      highest: rankings.length > 0 ? rankings[0] : null,
      lowest: rankings.length > 0 ? rankings[rankings.length - 1] : null,
      highestAchievement: highestAch,
      lowestAchievement: lowestAch,
      totalEvaluatedGLs: rankings.length
    },
    rankings: rankings,
    dailyTrend: dailyTrend,
    monthlyTrend: monthlyTrend
  };
  setServerCached_(cKey, compRes, 120);
  return compRes;
}

function computeComplianceRange_(startDate, endDate, gls, reports, schedules, shifts) {
  var holidayMap = buildHolidayMap_(schedules);
  var customSchedMap = buildCustomScheduleMap_(schedules);
  var globalWorkMap = buildGlobalWorkdayMap_(schedules);
  var dates = enumerateDates_(startDate, endDate);

  // Kumpulkan tanggal upload & total foto per GL (hanya laporan dengan photoCount > 0)
  var uploadedMap = {}; // glId -> { 'YYYY-MM-DD': { hasDone, hasLate, photos } }
  var totalPhotosByGl = {};
  for (var i = 0; i < reports.length; i++) {
    var rep = reports[i];
    if (rep.reportDate >= startDate && rep.reportDate <= endDate && rep.photoCount > 0) {
      if (!uploadedMap[rep.glId]) uploadedMap[rep.glId] = {};
      var cur = uploadedMap[rep.glId][rep.reportDate];
      if (!cur) {
        uploadedMap[rep.glId][rep.reportDate] = { hasDone: rep.status === 'DONE', hasLate: rep.status === 'LATE', photos: rep.photoCount };
      } else {
        if (rep.status === 'DONE') cur.hasDone = true;
        if (rep.status === 'LATE') cur.hasLate = true;
        cur.photos += rep.photoCount;
      }
      totalPhotosByGl[rep.glId] = (totalPhotosByGl[rep.glId] || 0) + Number(rep.photoCount || 0);
    }
  }

  var glRankings = [];
  var sumPct = 0;
  var sumAch = 0;
  var totalPhotosPeriod = 0;
  var totalTargetPhotosPeriod = 0;

  for (var gIdx = 0; gIdx < gls.length; gIdx++) {
    var gl = gls[gIdx];
    var reqCount = 0;
    var upCount = 0;
    var lateCount = 0;
    var glDates = uploadedMap[gl.glId] || {};
    var glTarget = normalizeTargetPhotos_(gl.targetPhotos, 1);

    for (var dIdx = 0; dIdx < dates.length; dIdx++) {
      var dStr = dates[dIdx];
      var isReq = isWorkingDayForGL_(dStr, gl, holidayMap, customSchedMap, globalWorkMap);
      if (isReq) {
        reqCount++;
        if (glDates[dStr]) {
          upCount++;
        }
      }
    }

    var pct = reqCount > 0 ? round2_((upCount / reqCount) * 100) : 0;
    if (pct > 100) pct = 100;

    var glPhotos = totalPhotosByGl[gl.glId] || 0;
    var glTargetTotal = glTarget * reqCount;
    var achPct = glTargetTotal > 0 ? round2_((glPhotos / glTargetTotal) * 100) : 0;

    sumPct += pct;
    sumAch += achPct;
    totalPhotosPeriod += glPhotos;
    totalTargetPhotosPeriod += glTargetTotal;

    glRankings.push({
      glId: gl.glId,
      employeeId: gl.employeeId,
      glName: gl.fullName,
      departmentId: gl.departmentId,
      areaId: gl.areaId,
      shiftId: gl.shiftId,
      targetPhotos: glTarget,
      requiredDays: reqCount,
      uploadedDays: upCount,
      lateDays: lateCount,
      compliancePct: pct,
      totalPhotos: glPhotos,
      targetTotalPhotos: glTargetTotal,
      achievementPct: achPct,
      rating: complianceRating_(pct)
    });
  }

  glRankings.sort(function(a, b) {
    if (b.compliancePct !== a.compliancePct) return b.compliancePct - a.compliancePct;
    if (b.achievementPct !== a.achievementPct) return b.achievementPct - a.achievementPct;
    return b.uploadedDays - a.uploadedDays;
  });

  var avg = glRankings.length > 0 ? round2_(sumPct / glRankings.length) : 0;
  var avgAch = glRankings.length > 0 ? round2_(sumAch / glRankings.length) : 0;
  return {
    glRankings: glRankings,
    averageCompliance: avg,
    averageAchievement: avgAch,
    totalPhotosPeriod: totalPhotosPeriod,
    totalTargetPhotosPeriod: totalTargetPhotosPeriod
  };
}

function syncComplianceRecords_(periodMonth, rankings) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('ComplianceRecords');
  if (!sheet) return;
  var rows = readRows_(sheet);
  var nowStr = nowDateTimeStr_();

  var existingMap = {};
  for (var i = 0; i < rows.length; i++) {
    var key = rows[i][COL_COMP.GL_ID] + '|' + rows[i][COL_COMP.PERIOD_MONTH];
    existingMap[key] = i + 2;
  }

  for (var j = 0; j < rankings.length; j++) {
    var r = rankings[j];
    var key = r.glId + '|' + periodMonth;
    var values = [
      '', r.glId, periodMonth, String(r.requiredDays),
      String(r.uploadedDays), String(r.lateDays),
      String(r.compliancePct), r.rating, nowStr
    ];
    if (existingMap[key]) {
      var rowNum = existingMap[key];
      values[0] = rows[rowNum - 2][COL_COMP.COMPLIANCE_ID];
      sheet.getRange(rowNum, 1, 1, 9).setValues([values]);
    } else {
      var compId = nextSequentialId_(rows, COL_COMP.COMPLIANCE_ID, 'CMP-' + periodMonth.replace('-', '') + '-', 3);
      values[0] = compId;
      sheet.appendRow(values);
      rows.push(values);
    }
  }
  SpreadsheetApp.flush();
}

// ============================================================================
// CRUD MASTER & USER MANAGEMENT
// ============================================================================
function handleCrudGroupLeader_(payload, actor) {
  var op = payload.op;
  var d = payload.data || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('GroupLeaders');
    ensureGlTargetPhotosColumn_(sheet);
    var rows = readRows_(sheet);

    if (op === 'create') {
      var employeeId = normalizeNik_(d.employeeId);
      var fullName = String(d.fullName || '').trim();
      var deptId = String(d.departmentId || '').trim();
      var areaId = String(d.areaId || '').trim();
      var shiftId = String(d.shiftId || '').trim();
      var targetPhotos = normalizeTargetPhotos_(d.targetPhotos, 1);
      if (!employeeId || !fullName || !deptId || !areaId || !shiftId) {
        return { ok: false, error: 'NIK, Nama, Department, Area, dan Shift Group Leader wajib diisi.' };
      }

      var nikLower = employeeId.toLowerCase();
      for (var k = 0; k < rows.length; k++) {
        if (normalizeNik_(rows[k][COL_GL.EMPLOYEE_ID]).toLowerCase() === nikLower) {
          return { ok: false, error: 'NIK "' + employeeId + '" sudah terdaftar pada Group Leader lain.' };
        }
      }

      var newGlId = nextSequentialId_(rows, COL_GL.GL_ID, 'GL-', 3);
      var glCode = sanitizeFolderCode_(newGlId, fullName);
      var reqDays = String(d.requiredDays || 'MON,TUE,WED,THU,FRI');
      var emailVal = String(d.email || '').trim().toLowerCase();
      var nowStr = nowDateTimeStr_();

      var nextRow = sheet.getLastRow() + 1;
      sheet.getRange(nextRow, COL_GL.EMPLOYEE_ID + 1).setNumberFormat('@');
      sheet.getRange(nextRow, 1, 1, 12).setValues([[
        newGlId, employeeId, glCode, fullName, deptId,
        areaId, shiftId, emailVal,
        reqDays, d.isActive === false ? 'FALSE' : 'TRUE', nowStr,
        String(targetPhotos)
      ]]);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'CREATE_GL', 'GroupLeaders', newGlId, 'Menambahkan Group Leader: ' + fullName + ' (' + employeeId + ', target ' + targetPhotos + ' foto/hari)');
      return { ok: true, glId: newGlId };
    }

    var glId = String(d.glId || '').trim();
    var rowIndex = findRowIndexByCol_(rows, COL_GL.GL_ID, glId);
    if (rowIndex === -1) return { ok: false, error: 'Group Leader tidak ditemukan.' };
    var rowNum = rowIndex + 2;

    if (op === 'update') {
      var cur = rows[rowIndex];
      var nextEmpId = normalizeNik_(d.employeeId !== undefined ? d.employeeId : cur[COL_GL.EMPLOYEE_ID]);
      var updatedName = String(d.fullName !== undefined ? d.fullName : cur[COL_GL.FULL_NAME]).trim();
      var updatedTargetPhotos = normalizeTargetPhotos_(
        d.targetPhotos !== undefined ? d.targetPhotos : cur[COL_GL.TARGET_PHOTOS],
        normalizeTargetPhotos_(cur[COL_GL.TARGET_PHOTOS], 1)
      );
      if (!nextEmpId || !updatedName) {
        return { ok: false, error: 'NIK dan Nama Group Leader tidak boleh kosong.' };
      }
      var nextEmpLower = nextEmpId.toLowerCase();
      for (var u = 0; u < rows.length; u++) {
        if (u !== rowIndex && normalizeNik_(rows[u][COL_GL.EMPLOYEE_ID]).toLowerCase() === nextEmpLower) {
          return { ok: false, error: 'NIK "' + nextEmpId + '" sudah digunakan Group Leader lain.' };
        }
      }

      var updatedCode = cur[COL_GL.GL_CODE] || sanitizeFolderCode_(glId, updatedName);
      var updatedEmail = d.email !== undefined ? String(d.email).trim().toLowerCase() : cur[COL_GL.EMAIL];
      sheet.getRange(rowNum, COL_GL.EMPLOYEE_ID + 1).setNumberFormat('@');
      sheet.getRange(rowNum, 1, 1, 12).setValues([[
        glId,
        nextEmpId,
        updatedCode,
        updatedName,
        String(d.departmentId || cur[COL_GL.DEPARTMENT_ID]),
        String(d.areaId || cur[COL_GL.AREA_ID]),
        String(d.shiftId || cur[COL_GL.SHIFT_ID]),
        updatedEmail,
        String(d.requiredDays || cur[COL_GL.REQUIRED_DAYS]),
        d.isActive === false ? 'FALSE' : 'TRUE',
        cur[COL_GL.CREATED_AT],
        String(updatedTargetPhotos)
      ]]);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'UPDATE_GL', 'GroupLeaders', glId, 'Memperbarui data Group Leader: ' + updatedName + ' (' + nextEmpId + ', target ' + updatedTargetPhotos + ' foto/hari)');
      return { ok: true };
    }

    if (op === 'toggle') {
      var nextState = !isTrue_(rows[rowIndex][COL_GL.IS_ACTIVE]);
      sheet.getRange(rowNum, COL_GL.IS_ACTIVE + 1).setValue(nextState ? 'TRUE' : 'FALSE');
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'TOGGLE_GL', 'GroupLeaders', glId, 'Mengubah status aktif GL menjadi ' + nextState);
      return { ok: true, isActive: nextState };
    }

    if (op === 'delete') {
      var repRows = readRows_(ss.getSheetByName('ProductionReports'));
      for (var r = 0; r < repRows.length; r++) {
        if (repRows[r][COL_REPORT.GL_ID] === glId) {
          return {
            ok: false,
            error: 'Group Leader tidak dapat dihapus permanen karena sudah memiliki riwayat laporan produksi. Gunakan tombol Nonaktifkan.'
          };
        }
      }
      var imgRows = readRows_(ss.getSheetByName('ReportImages'));
      for (var im = 0; im < imgRows.length; im++) {
        if (imgRows[im][COL_IMAGE.GL_ID] === glId) {
          return {
            ok: false,
            error: 'Group Leader tidak dapat dihapus permanen karena masih memiliki arsip foto laporan. Gunakan tombol Nonaktifkan.'
          };
        }
      }
      var userRows = readRows_(ss.getSheetByName('Users'));
      for (var usr = 0; usr < userRows.length; usr++) {
        if (userRows[usr][COL_USERS.GL_ID] === glId) {
          return {
            ok: false,
            error: 'Group Leader masih tertaut ke akun pengguna (' + userRows[usr][COL_USERS.EMAIL] + '). Lepas tautan akun terlebih dahulu atau gunakan tombol Nonaktifkan.'
          };
        }
      }

      var deletedName = String(rows[rowIndex][COL_GL.FULL_NAME] || '').trim();
      var deletedNik = normalizeNik_(rows[rowIndex][COL_GL.EMPLOYEE_ID]);
      sheet.deleteRow(rowNum);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'DELETE_GL', 'GroupLeaders', glId, 'Menghapus permanen Group Leader: ' + deletedName + ' (' + deletedNik + ')');
      return { ok: true };
    }

    return { ok: false, error: 'Operasi GL tidak didukung.' };
  } finally {
    lock.releaseLock();
  }
}

function resolveShiftFromInput_(rawShift, shifts) {
  var val = String(rawShift || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!val) return null;
  for (var i = 0; i < shifts.length; i++) {
    var s = shifts[i];
    if (!s.isActive) continue;
    var sId = String(s.shiftId || '').trim().toUpperCase();
    var sCode = String(s.shiftCode || '').trim().toUpperCase();
    var sName = String(s.shiftName || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (val === sId || val === sCode || val === sName) return s;
    if ((val === 'SHIFT BLUE' || val === 'BLUE') && (sCode === 'BLUE' || sName.indexOf('BLUE') !== -1)) return s;
    if ((val === 'SHIFT RED' || val === 'RED') && (sCode === 'RED' || sName.indexOf('RED') !== -1)) return s;
  }
  return null;
}

function handleBulkUpsertGroupLeaders_(payload, actor) {
  var items = payload && Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) {
    return { ok: false, error: 'Tidak ada data Group Leader yang dikirim untuk diimpor.' };
  }
  if (items.length > 500) {
    return { ok: false, error: 'Maksimal 500 baris per sekali import Excel.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var glSheet = ss.getSheetByName('GroupLeaders');
    ensureGlTargetPhotosColumn_(glSheet);
    var rows = readRows_(glSheet);
    var shifts = mapShifts_(readRows_(ss.getSheetByName('Shifts')));
    var depts = mapDepartments_(readRows_(ss.getSheetByName('Departments'))).filter(function(d) { return d.isActive; });
    var areas = mapAreas_(readRows_(ss.getSheetByName('ProductionAreas'))).filter(function(a) { return a.isActive; });

    var defDeptId = depts.length ? depts[0].departmentId : 'DEPT-01';
    var defAreaId = areas.length ? areas[0].areaId : 'AREA-01';

    var existingByNik = {};
    for (var i = 0; i < rows.length; i++) {
      var eNik = normalizeNik_(rows[i][COL_GL.EMPLOYEE_ID]).toLowerCase();
      if (eNik && existingByNik[eNik] === undefined) {
        existingByNik[eNik] = i;
      }
    }

    var seenFileNiks = {};
    var normalized = [];
    for (var idx = 0; idx < items.length; idx++) {
      var item = items[idx] || {};
      var nik = normalizeNik_(item.nik || item.employeeId);
      var fullName = String(item.fullName || item.nama || '').trim();
      var shiftObj = resolveShiftFromInput_(item.shift || item.shiftId, shifts);
      var rawTarget = item.targetPhotos !== undefined ? item.targetPhotos : (item.targetFoto !== undefined ? item.targetFoto : item.target);
      var hasExplicitTarget = rawTarget !== undefined && rawTarget !== null && String(rawTarget).trim() !== '';
      var parsedTarget = hasExplicitTarget ? parseInt(String(rawTarget).trim(), 10) : null;

      if (!nik) {
        return { ok: false, error: 'Baris ' + (idx + 1) + ': NIK wajib diisi.' };
      }
      if (!fullName) {
        return { ok: false, error: 'Baris ' + (idx + 1) + ' (' + nik + '): Nama Group Leader wajib diisi.' };
      }
      if (!shiftObj) {
        return { ok: false, error: 'Baris ' + (idx + 1) + ' (' + nik + '): Shift "' + String(item.shift || '') + '" tidak valid. Gunakan RED atau BLUE.' };
      }
      if (hasExplicitTarget && (isNaN(parsedTarget) || parsedTarget < 1)) {
        return { ok: false, error: 'Baris ' + (idx + 1) + ' (' + nik + '): Target Foto harus angka minimal 1.' };
      }
      var nikKey = nik.toLowerCase();
      if (seenFileNiks[nikKey]) {
        return { ok: false, error: 'Baris ' + (idx + 1) + ': NIK "' + nik + '" duplikat di dalam file Excel.' };
      }
      seenFileNiks[nikKey] = true;
      normalized.push({
        nik: nik,
        nikKey: nikKey,
        fullName: fullName,
        shiftId: shiftObj.shiftId,
        shiftName: shiftObj.shiftName,
        hasExplicitTarget: hasExplicitTarget,
        targetPhotos: parsedTarget
      });
    }

    var nowStr = nowDateTimeStr_();
    var createdCount = 0;
    var updatedCount = 0;
    var skippedCount = 0;

    for (var n = 0; n < normalized.length; n++) {
      var rec = normalized[n];
      var matchIdx = existingByNik[rec.nikKey];

      if (matchIdx !== undefined) {
        var cur = rows[matchIdx];
        var curTarget = normalizeTargetPhotos_(cur[COL_GL.TARGET_PHOTOS], 1);
        var nextTarget = rec.hasExplicitTarget ? rec.targetPhotos : curTarget;
        var sameName = String(cur[COL_GL.FULL_NAME] || '').trim() === rec.fullName;
        var sameShift = String(cur[COL_GL.SHIFT_ID] || '').trim() === rec.shiftId;
        var sameNikCase = String(cur[COL_GL.EMPLOYEE_ID] || '').trim() === rec.nik;
        var sameTarget = curTarget === nextTarget;

        if (sameName && sameShift && sameNikCase && sameTarget) {
          skippedCount++;
          continue;
        }

        var rowNum = matchIdx + 2;
        var keepCode = cur[COL_GL.GL_CODE] || sanitizeFolderCode_(cur[COL_GL.GL_ID], rec.fullName);
        glSheet.getRange(rowNum, COL_GL.EMPLOYEE_ID + 1).setNumberFormat('@');
        glSheet.getRange(rowNum, 1, 1, 12).setValues([[
          cur[COL_GL.GL_ID],
          rec.nik,
          keepCode,
          rec.fullName,
          cur[COL_GL.DEPARTMENT_ID] || defDeptId,
          cur[COL_GL.AREA_ID] || defAreaId,
          rec.shiftId,
          cur[COL_GL.EMAIL] || '',
          cur[COL_GL.REQUIRED_DAYS] || 'MON,TUE,WED,THU,FRI',
          cur[COL_GL.IS_ACTIVE] || 'TRUE',
          cur[COL_GL.CREATED_AT] || nowStr,
          String(nextTarget)
        ]]);
        rows[matchIdx][COL_GL.EMPLOYEE_ID] = rec.nik;
        rows[matchIdx][COL_GL.FULL_NAME] = rec.fullName;
        rows[matchIdx][COL_GL.SHIFT_ID] = rec.shiftId;
        rows[matchIdx][COL_GL.TARGET_PHOTOS] = String(nextTarget);
        updatedCount++;
      } else {
        var newGlId = nextSequentialId_(rows, COL_GL.GL_ID, 'GL-', 3);
        var glCode = sanitizeFolderCode_(newGlId, rec.fullName);
        var initTarget = rec.hasExplicitTarget ? rec.targetPhotos : 1;
        var newRow = [
          newGlId,
          rec.nik,
          glCode,
          rec.fullName,
          defDeptId,
          defAreaId,
          rec.shiftId,
          '',
          'MON,TUE,WED,THU,FRI',
          'TRUE',
          nowStr,
          String(initTarget)
        ];
        var insertRowNum = glSheet.getLastRow() + 1;
        glSheet.getRange(insertRowNum, COL_GL.EMPLOYEE_ID + 1).setNumberFormat('@');
        glSheet.getRange(insertRowNum, 1, 1, 12).setValues([newRow]);
        rows.push(newRow);
        existingByNik[rec.nikKey] = rows.length - 1;
        createdCount++;
      }
    }

    SpreadsheetApp.flush();
    writeAuditLog_(
      actor,
      'BULK_UPSERT_GL',
      'GroupLeaders',
      'EXCEL_IMPORT',
      'Import Excel GL: ' + createdCount + ' ditambah, ' + updatedCount + ' diubah, ' + skippedCount + ' tidak berubah'
    );

    return {
      ok: true,
      createdCount: createdCount,
      updatedCount: updatedCount,
      skippedCount: skippedCount
    };
  } finally {
    lock.releaseLock();
  }
}

function handleCrudUser_(payload, actor) {
  var op = payload.op;
  var d = payload.data || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Users');
    var rows = readRows_(sheet);

    if (op === 'create') {
      var email = String(d.email || '').trim().toLowerCase();
      var fullName = String(d.fullName || '').trim();
      var password = String(d.password || '');
      var role = String(d.role || 'GROUP LEADER').trim();
      var glId = role === 'GROUP LEADER' ? String(d.glId || '').trim() : '';

      if (!email || !fullName || !password) {
        return { ok: false, error: 'User, nama lengkap, dan password wajib diisi.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password minimal 6 karakter.' };
      }
      if (role === 'GROUP LEADER' && !glId) {
        return { ok: false, error: 'Akun dengan peran GROUP LEADER wajib ditautkan ke data Group Leader.' };
      }
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][COL_USERS.EMAIL]).trim().toLowerCase() === email) {
          return { ok: false, error: 'User sudah terdaftar.' };
        }
      }

      var newUserId = nextSequentialId_(rows, COL_USERS.USER_ID, 'USR-', 3);
      var salt = generateRandomToken_(16);
      var hash = computeSha256Hex_(salt + ':' + password);
      var nowStr = nowDateTimeStr_();

      sheet.appendRow([newUserId, email, fullName, hash, salt, role, glId, 'TRUE', nowStr, '', '']);
      if (sheet.getLastColumn() >= COL_USERS.RESET_PASSWORD + 1) {
        sheet.getRange(sheet.getLastRow(), COL_USERS.RESET_PASSWORD + 1).setNumberFormat('@');
      }
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'CREATE_USER', 'Users', newUserId, 'Membuat user ' + email + ' (' + role + ')');
      return { ok: true, userId: newUserId };
    }

    var userId = String(d.userId || '').trim();
    var rowIndex = findRowIndexByCol_(rows, COL_USERS.USER_ID, userId);
    if (rowIndex === -1) return { ok: false, error: 'User tidak ditemukan.' };
    var rowNum = rowIndex + 2;
    var cur = rows[rowIndex];

    if (op === 'update') {
      var nextRole = String(d.role || cur[COL_USERS.ROLE]);
      var nextGlId = nextRole === 'GROUP LEADER' ? String(d.glId || '') : '';
      sheet.getRange(rowNum, COL_USERS.EMAIL + 1).setValue(String(d.email || cur[COL_USERS.EMAIL]).trim().toLowerCase());
      sheet.getRange(rowNum, COL_USERS.FULL_NAME + 1).setValue(String(d.fullName || cur[COL_USERS.FULL_NAME]).trim());
      sheet.getRange(rowNum, COL_USERS.ROLE + 1).setValue(nextRole);
      sheet.getRange(rowNum, COL_USERS.GL_ID + 1).setValue(nextGlId);
      if (typeof d.isActive === 'boolean') {
        sheet.getRange(rowNum, COL_USERS.IS_ACTIVE + 1).setValue(d.isActive ? 'TRUE' : 'FALSE');
      }
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'UPDATE_USER', 'Users', userId, 'Memperbarui profil user ' + userId);
      return { ok: true };
    }

    if (op === 'resetPassword') {
      var newPass = String(d.password || '');
      if (newPass.length < 6) return { ok: false, error: 'Password baru minimal 6 karakter.' };
      var newSalt = generateRandomToken_(16);
      var newHash = computeSha256Hex_(newSalt + ':' + newPass);
      sheet.getRange(rowNum, COL_USERS.PASSWORD_HASH + 1).setValue(newHash);
      sheet.getRange(rowNum, COL_USERS.SALT + 1).setValue(newSalt);
      if (sheet.getLastColumn() >= COL_USERS.RESET_PASSWORD + 1) {
        sheet.getRange(rowNum, COL_USERS.RESET_PASSWORD + 1).setValue('');
      }
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'RESET_PASSWORD', 'Users', userId, 'Reset password untuk user ' + cur[COL_USERS.EMAIL]);
      return { ok: true };
    }

    if (op === 'toggle') {
      if (userId === actor.userId) {
        return { ok: false, error: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.' };
      }
      var nextActive = !isTrue_(cur[COL_USERS.IS_ACTIVE]);
      sheet.getRange(rowNum, COL_USERS.IS_ACTIVE + 1).setValue(nextActive ? 'TRUE' : 'FALSE');
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'TOGGLE_USER', 'Users', userId, 'Status aktif user diubah menjadi ' + nextActive);
      return { ok: true, isActive: nextActive };
    }

    return { ok: false, error: 'Operasi user tidak dikenali.' };
  } finally {
    lock.releaseLock();
  }
}

function handleCrudDepartment_(payload, actor) {
  var op = payload.op;
  var d = payload.data || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSpreadsheet_().getSheetByName('Departments');
    var rows = readRows_(sheet);
    if (op === 'create') {
      if (!d.code || !d.name) return { ok: false, error: 'Kode & Nama Department wajib diisi.' };
      var id = nextSequentialId_(rows, COL_DEPT.DEPARTMENT_ID, 'DEPT-', 2);
      sheet.appendRow([id, String(d.code).toUpperCase(), String(d.name).trim(), String(d.description || ''), 'TRUE']);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'CREATE_DEPT', 'Departments', id, 'Menambah Department ' + d.name);
      return { ok: true, departmentId: id };
    }
    var idx = findRowIndexByCol_(rows, COL_DEPT.DEPARTMENT_ID, d.departmentId);
    if (idx === -1) return { ok: false, error: 'Department tidak ditemukan.' };
    var rowNum = idx + 2;
    if (op === 'update') {
      sheet.getRange(rowNum, 2, 1, 4).setValues([[
        String(d.code || rows[idx][COL_DEPT.CODE]).toUpperCase(),
        String(d.name || rows[idx][COL_DEPT.NAME]).trim(),
        String(d.description !== undefined ? d.description : rows[idx][COL_DEPT.DESCRIPTION]),
        d.isActive === false ? 'FALSE' : 'TRUE'
      ]]);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    if (op === 'toggle') {
      var nextVal = !isTrue_(rows[idx][COL_DEPT.IS_ACTIVE]);
      sheet.getRange(rowNum, COL_DEPT.IS_ACTIVE + 1).setValue(nextVal ? 'TRUE' : 'FALSE');
      SpreadsheetApp.flush();
      return { ok: true };
    }
    return { ok: false, error: 'Operasi tidak didukung.' };
  } finally {
    lock.releaseLock();
  }
}

function handleCrudArea_(payload, actor) {
  var op = payload.op;
  var d = payload.data || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSpreadsheet_().getSheetByName('ProductionAreas');
    var rows = readRows_(sheet);
    if (op === 'create') {
      if (!d.departmentId || !d.code || !d.name) return { ok: false, error: 'Department, Kode, & Nama Area wajib diisi.' };
      var id = nextSequentialId_(rows, COL_AREA.AREA_ID, 'AREA-', 2);
      sheet.appendRow([id, d.departmentId, String(d.code).toUpperCase(), String(d.name).trim(), 'TRUE']);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'CREATE_AREA', 'ProductionAreas', id, 'Menambah Area ' + d.name);
      return { ok: true, areaId: id };
    }
    var idx = findRowIndexByCol_(rows, COL_AREA.AREA_ID, d.areaId);
    if (idx === -1) return { ok: false, error: 'Area tidak ditemukan.' };
    var rowNum = idx + 2;
    if (op === 'update') {
      sheet.getRange(rowNum, 2, 1, 4).setValues([[
        String(d.departmentId || rows[idx][COL_AREA.DEPARTMENT_ID]),
        String(d.code || rows[idx][COL_AREA.CODE]).toUpperCase(),
        String(d.name || rows[idx][COL_AREA.NAME]).trim(),
        d.isActive === false ? 'FALSE' : 'TRUE'
      ]]);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    if (op === 'toggle') {
      var nextVal = !isTrue_(rows[idx][COL_AREA.IS_ACTIVE]);
      sheet.getRange(rowNum, COL_AREA.IS_ACTIVE + 1).setValue(nextVal ? 'TRUE' : 'FALSE');
      SpreadsheetApp.flush();
      return { ok: true };
    }
    return { ok: false, error: 'Operasi tidak didukung.' };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateShift_(payload, actor) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSpreadsheet_().getSheetByName('Shifts');
    var rows = readRows_(sheet);
    var idx = findRowIndexByCol_(rows, COL_SHIFT.SHIFT_ID, payload.shiftId);
    if (idx === -1) return { ok: false, error: 'Shift tidak ditemukan.' };
    var cur = rows[idx];
    sheet.getRange(idx + 2, 1, 1, 8).setValues([[
      cur[COL_SHIFT.SHIFT_ID],
      cur[COL_SHIFT.SHIFT_CODE],
      String(payload.shiftName || cur[COL_SHIFT.SHIFT_NAME]),
      String(payload.startTime || cur[COL_SHIFT.START_TIME]),
      String(payload.endTime || cur[COL_SHIFT.END_TIME]),
      String(payload.deadlineTime || cur[COL_SHIFT.DEADLINE_TIME]),
      String(payload.graceMinutes !== undefined ? payload.graceMinutes : cur[COL_SHIFT.GRACE_MINUTES]),
      payload.isActive === false ? 'FALSE' : 'TRUE'
    ]]);
    SpreadsheetApp.flush();
    writeAuditLog_(actor, 'UPDATE_SHIFT', 'Shifts', cur[COL_SHIFT.SHIFT_ID], 'Update deadline shift: ' + payload.deadlineTime);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function handleCrudSchedule_(payload, actor) {
  var op = payload.op || 'list';
  var d = payload.data || {};
  var sheet = getSpreadsheet_().getSheetByName('ReportSchedules');
  var rows = readRows_(sheet);

  if (op === 'list') {
    return { ok: true, schedules: mapSchedules_(rows) };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    rows = readRows_(sheet);
    if (op === 'toggleDate') {
      var tDate = sanitizeDateStr_(d.targetDate);
      if (!tDate) return { ok: false, error: 'Tanggal kalender wajib valid (YYYY-MM-DD).' };

      var tParts = tDate.split('-');
      var tObj = new Date(Number(tParts[0]), Number(tParts[1]) - 1, Number(tParts[2]), 12, 0, 0);
      var tDayCode = Utilities.formatDate(tObj, PRMS_TIMEZONE, 'EEE').toUpperCase();
      var defaultWorking = (tDayCode !== 'SAT' && tDayCode !== 'SUN');
      var wantWorking = Boolean(d.isWorkingDay);
      var notesStr = String(d.notes || '').trim();

      // Hapus seluruh override global lama untuk tanggal ini agar tidak duplikat
      for (var rIdx = rows.length - 1; rIdx >= 0; rIdx--) {
        if (!String(rows[rIdx][COL_SCHED.GL_ID] || '').trim() && rows[rIdx][COL_SCHED.TARGET_DATE] === tDate) {
          sheet.deleteRow(rIdx + 2);
        }
      }

      var isOverride = (wantWorking !== defaultWorking);
      var createdId = '';
      if (isOverride) {
        var freshRows = readRows_(sheet);
        var tToken = tDate.replace(/-/g, '');
        createdId = nextSequentialId_(freshRows, COL_SCHED.SCHEDULE_ID, 'SCH-' + tToken + '-', 3);
        var sType = wantWorking ? 'WORKDAY' : 'HOLIDAY';
        sheet.appendRow([
          createdId,
          sType,
          tDate,
          '',
          '',
          wantWorking ? 'TRUE' : 'FALSE',
          '',
          notesStr
        ]);
      }

      SpreadsheetApp.flush();
      writeAuditLog_(
        actor,
        'TOGGLE_SCHEDULE',
        'ReportSchedules',
        createdId || tDate,
        (wantWorking ? 'Masuk Kerja' : 'Libur') + ' pada ' + tDate + (notesStr ? ' (' + notesStr + ')' : '')
      );
      return {
        ok: true,
        targetDate: tDate,
        isWorkingDay: wantWorking,
        isOverride: isOverride,
        schedules: mapSchedules_(readRows_(sheet))
      };
    }

    if (op === 'create') {
      var targetDate = sanitizeDateStr_(d.targetDate);
      if (!targetDate) return { ok: false, error: 'Tanggal jadwal wajib valid (YYYY-MM-DD).' };
      var dateToken = targetDate.replace(/-/g, '');
      var id = nextSequentialId_(rows, COL_SCHED.SCHEDULE_ID, 'SCH-' + dateToken + '-', 3);
      var schedType = String(d.scheduleType || 'HOLIDAY');
      var isWork = schedType === 'HOLIDAY' ? 'FALSE' : (schedType === 'WORKDAY' ? 'TRUE' : (d.isWorkingDay ? 'TRUE' : 'FALSE'));
      sheet.appendRow([
        id,
        schedType,
        targetDate,
        String(d.glId || ''),
        String(d.shiftId || ''),
        isWork,
        String(d.customDeadline || ''),
        String(d.notes || '')
      ]);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'CREATE_SCHEDULE', 'ReportSchedules', id, schedType + ' pada ' + targetDate);
      return { ok: true, scheduleId: id };
    }

    if (op === 'delete') {
      var idx = findRowIndexByCol_(rows, COL_SCHED.SCHEDULE_ID, d.scheduleId);
      if (idx === -1) return { ok: false, error: 'Jadwal tidak ditemukan.' };
      sheet.deleteRow(idx + 2);
      SpreadsheetApp.flush();
      writeAuditLog_(actor, 'DELETE_SCHEDULE', 'ReportSchedules', d.scheduleId, 'Menghapus jadwal/libur');
      return { ok: true };
    }
    return { ok: false, error: 'Operasi jadwal tidak dikenali.' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// NOTIFICATIONS, AUDIT LOGS & SECURE IMAGE FETCH
// ============================================================================
function handleGetNotifications_(payload, actor) {
  var limit = Math.min(50, Math.max(1, Number(payload.limit || 20)));
  return {
    ok: true,
    notifications: getFilteredNotifications_(actor, limit)
  };
}

function getFilteredNotifications_(actor, limit) {
  var rows = readRowsByName_('Notifications');
  var list = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var targetRole = r[COL_NOTIF.TARGET_ROLE];
    var targetGl = r[COL_NOTIF.TARGET_GL_ID];
    var targetUser = r[COL_NOTIF.TARGET_USER_ID];

    var visible = false;
    if (actor.role === 'ADMIN' || actor.role === 'MANAGEMENT') {
      visible = true;
    } else if (actor.role === 'GROUP LEADER') {
      visible = (targetGl && targetGl === actor.glId) || (targetUser && targetUser === actor.userId);
    } else if (actor.role === 'PUBLIC_GL') {
      visible = targetRole === 'GROUP LEADER';
    }

    if (visible) {
      list.push({
        notificationId: r[COL_NOTIF.NOTIFICATION_ID],
        targetGlId: targetGl,
        targetRole: targetRole,
        title: r[COL_NOTIF.TITLE],
        message: r[COL_NOTIF.MESSAGE],
        type: r[COL_NOTIF.TYPE],
        isRead: isTrue_(r[COL_NOTIF.IS_READ]),
        relatedDate: r[COL_NOTIF.RELATED_DATE],
        createdAt: r[COL_NOTIF.CREATED_AT]
      });
      if (list.length >= limit) break;
    }
  }
  return list;
}

function handleMarkNotificationRead_(payload, actor) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Notifications');
  var rows = readRows_(sheet);
  var markAll = Boolean(payload.markAll);
  var notifId = String(payload.notificationId || '');

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var isOwner = actor.role === 'ADMIN' || actor.role === 'MANAGEMENT' || r[COL_NOTIF.TARGET_GL_ID] === actor.glId;
    if (!isOwner) continue;
    if (markAll || r[COL_NOTIF.NOTIFICATION_ID] === notifId) {
      sheet.getRange(i + 2, COL_NOTIF.IS_READ + 1).setValue('TRUE');
    }
  }
  SpreadsheetApp.flush();
  return { ok: true };
}

function ensurePendingNotification_(gl, shift, dateStr, deadline) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Notifications');
  var rows = readRows_(sheet);
  var titleKey = 'Pengingat Upload ' + shift.shiftName;

  for (var i = 0; i < rows.length; i++) {
    if (
      rows[i][COL_NOTIF.TARGET_GL_ID] === gl.glId &&
      rows[i][COL_NOTIF.RELATED_DATE] === dateStr &&
      rows[i][COL_NOTIF.TITLE] === titleKey
    ) {
      return; // Sudah ada notifikasi hari ini
    }
  }

  var dateToken = dateStr.replace(/-/g, '');
  var notifId = nextSequentialId_(rows, COL_NOTIF.NOTIFICATION_ID, 'NTF-' + dateToken + '-', 3);
  sheet.appendRow([
    notifId,
    '',
    gl.glId,
    'GROUP LEADER',
    titleKey,
    'Group Leader ' + gl.fullName + ' belum mengunggah laporan ' + dateStr + ' (batas ' + deadline + ' WIB).',
    'WARNING',
    'FALSE',
    dateStr,
    nowDateTimeStr_()
  ]);
  SpreadsheetApp.flush();
}

function handleGetAuditLogs_(payload) {
  var search = String(payload.search || '').trim().toLowerCase();
  var page = Math.max(1, Number(payload.page || 1));
  var limit = Math.min(100, Math.max(1, Number(payload.limit || 25)));

  var rows = readRowsByName_('AuditLogs');
  var list = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var item = {
      auditId: r[COL_AUDIT.AUDIT_ID],
      userId: r[COL_AUDIT.USER_ID],
      userEmail: r[COL_AUDIT.USER_EMAIL],
      userRole: r[COL_AUDIT.USER_ROLE],
      action: r[COL_AUDIT.ACTION],
      targetModule: r[COL_AUDIT.TARGET_MODULE],
      targetId: r[COL_AUDIT.TARGET_ID],
      details: r[COL_AUDIT.DETAILS],
      createdAt: r[COL_AUDIT.CREATED_AT]
    };
    if (search) {
      var hay = (item.userEmail + ' ' + item.action + ' ' + item.targetModule + ' ' + item.details).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }
    list.push(item);
  }

  var total = list.length;
  var offset = (page - 1) * limit;
  return {
    ok: true,
    items: list.slice(offset, offset + limit),
    total: total,
    page: page,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}

function handleGetDriveImage_(payload, actor) {
  var fileId = String(payload.fileId || '').trim();
  if (!fileId) return { ok: false, error: 'File ID wajib diisi.' };

  var images = mapImages_(readRowsByName_('ReportImages'));
  var found = null;
  for (var i = 0; i < images.length; i++) {
    if (images[i].driveFileId === fileId) {
      found = images[i];
      break;
    }
  }
  if (!found) return { ok: false, error: 'Metadata gambar tidak ditemukan.' };

  if (actor.role === 'GROUP LEADER' && found.glId !== actor.glId) {
    return { ok: false, error: 'Akses gambar ditolak.' };
  }

  var file;
  try {
    file = DriveApp.getFileById(fileId);
  } catch (e) {
    return { ok: false, notFoundInDrive: true, error: 'File gambar tidak ditemukan di Google Drive.' };
  }
  if (!file || file.isTrashed()) {
    return { ok: false, notFoundInDrive: true, error: 'File gambar sudah dihapus atau berada di Trash Google Drive.' };
  }
  var blob = file.getBlob();
  return {
    ok: true,
    fileName: found.fileName,
    mimeType: blob.getContentType() || found.mimeType,
    base64: Utilities.base64Encode(blob.getBytes())
  };
}

function handleDownloadGlUploadsZip_(payload, actor) {
  var mode = String(payload.mode || 'gl_all');
  var glId = String(payload.glId || '').trim();
  var reportDate = sanitizeDateStr_(payload.reportDate || '');
  var monthFilter = String(payload.month || '').trim();

  if (!glId) {
    return { ok: false, error: 'Silakan pilih Group Leader terlebih dahulu.' };
  }
  if (mode === 'gl_date' && !reportDate) {
    return { ok: false, error: 'Silakan pilih tanggal laporan terlebih dahulu.' };
  }

  var gl = findGLById_(glId);
  if (!gl) {
    return { ok: false, error: 'Data Group Leader tidak ditemukan.' };
  }

  var reports = mapReports_(readRowsByName_('ProductionReports'));
  var matchingReportIds = {};
  for (var i = 0; i < reports.length; i++) {
    var r = reports[i];
    if (r.glId !== glId) continue;
    if (mode === 'gl_date' && r.reportDate !== reportDate) continue;
    if (mode === 'gl_all' && monthFilter && r.reportDate.indexOf(monthFilter) !== 0) continue;
    matchingReportIds[r.reportId] = true;
  }

  var images = mapImages_(readRowsByName_('ReportImages'));
  var targetImages = images.filter(function(img) {
    return img.glId === glId && Boolean(matchingReportIds[img.reportId]) && Boolean(img.driveFileId);
  });

  if (targetImages.length === 0) {
    return { ok: false, error: 'Tidak ada foto hasil upload ditemukan untuk Group Leader & periode tersebut.' };
  }

  var blobs = [];
  var usedNames = {};
  for (var j = 0; j < targetImages.length; j++) {
    var item = targetImages[j];
    try {
      var driveFile = DriveApp.getFileById(item.driveFileId);
      var blob = driveFile.getBlob();
      var relPath = String(item.storagePath || item.fileName).replace(/^PRODUCTION_REPORTS\//, '');
      if (usedNames[relPath]) {
        relPath = item.imageId + '_' + relPath;
      }
      usedNames[relPath] = true;
      blob.setName(relPath);
      blobs.push(blob);
    } catch (e) {
      // Lewati jika file sudah terhapus manual di Drive
    }
  }

  if (blobs.length === 0) {
    return { ok: false, error: 'File foto tidak dapat diakses di Data Base.' };
  }

  var glSlug = gl.glCode || sanitizeFolderCode_(gl.glId, gl.fullName);
  var suffix = mode === 'gl_date' ? reportDate : (monthFilter || 'ALL_DATES');
  var zipFileName = 'PRMS_WLD2_' + glSlug + '_' + suffix + '.zip';
  var zipBlob = Utilities.zip(blobs, zipFileName);
  var zipBytes = zipBlob.getBytes();

  writeAuditLog_(
    actor,
    'DOWNLOAD_ZIP',
    'ReportImages',
    glId,
    'Unduh arsip ZIP (' + mode + ', ' + blobs.length + ' foto): ' + zipFileName
  );

  // Batas aman payload google.script.run (<= 20 MB langsung via base64, > 20 MB via Drive URL)
  if (zipBytes.length <= 20 * 1024 * 1024) {
    return {
      ok: true,
      delivery: 'base64',
      fileName: zipFileName,
      totalFiles: blobs.length,
      totalBytes: zipBytes.length,
      base64: Utilities.base64Encode(zipBytes)
    };
  }

  var rootFolder = getRootDriveFolder_();
  var exportFolder = getOrCreateSubfolder_(rootFolder, '_PRMS_EXPORTS');
  var zipDriveFile = exportFolder.createFile(zipBlob);
  zipDriveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    ok: true,
    delivery: 'drive_url',
    fileName: zipFileName,
    totalFiles: blobs.length,
    totalBytes: zipBytes.length,
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + zipDriveFile.getId()
  };
}

function writeAuditLog_(actor, action, targetModule, targetId, details) {
  try {
    var sheet = getSpreadsheet_().getSheetByName('AuditLogs');
    if (!sheet) return;
    var rows = readRows_(sheet);
    var dateToken = nowDateStr_().replace(/-/g, '');
    var auditId = nextSequentialId_(rows, COL_AUDIT.AUDIT_ID, 'AUD-' + dateToken + '-', 3);
    sheet.appendRow([
      auditId,
      actor.userId || '',
      actor.email || '',
      actor.role || '',
      action,
      targetModule,
      targetId || '',
      details || '',
      nowDateTimeStr_()
    ]);
    SpreadsheetApp.flush();
  } catch (e) {}
}

// ============================================================================
// COMPUTATION & UTILITY HELPERS
// ============================================================================
function computeDailySeries_(endDateStr, numDays, gls, reports, schedules, images) {
  var dates = [];
  var endParts = endDateStr.split('-');
  var endD = new Date(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]), 12, 0, 0);
  for (var i = numDays - 1; i >= 0; i--) {
    var d = new Date(endD.getTime() - i * 86400000);
    dates.push(Utilities.formatDate(d, PRMS_TIMEZONE, 'yyyy-MM-dd'));
  }

  var holidayMap = buildHolidayMap_(schedules);
  var customSchedMap = buildCustomScheduleMap_(schedules);
  var globalWorkMap = buildGlobalWorkdayMap_(schedules);

  var series = [];
  for (var idx = 0; idx < dates.length; idx++) {
    var dStr = dates[idx];
    var reqGLs = 0;
    var uploadedGLs = 0;
    var totalPhotos = 0;
    var totalReports = 0;

    var dayReports = reports.filter(function(r) { return r.reportDate === dStr && r.photoCount > 0; });
    var uploadedGlSet = {};
    for (var r = 0; r < dayReports.length; r++) {
      uploadedGlSet[dayReports[r].glId] = true;
      totalPhotos += dayReports[r].photoCount;
      totalReports++;
    }

    for (var g = 0; g < gls.length; g++) {
      if (isWorkingDayForGL_(dStr, gls[g], holidayMap, customSchedMap, globalWorkMap)) {
        reqGLs++;
        if (uploadedGlSet[gls[g].glId]) uploadedGLs++;
      }
    }

    var pct = reqGLs > 0 ? round2_((uploadedGLs / reqGLs) * 100) : 0;
    series.push({
      date: dStr,
      label: dStr.substring(8, 10) + '/' + dStr.substring(5, 7),
      compliancePct: pct,
      uploadedGLs: uploadedGLs,
      requiredGLs: reqGLs,
      reportsCount: totalReports,
      photosCount: totalPhotos
    });
  }
  return series;
}

function computeMonthlySeries_(endDateStr, numMonths, gls, reports, schedules, shifts) {
  var parts = endDateStr.split('-');
  var year = Number(parts[0]);
  var month = Number(parts[1]); // 1..12
  var todayStr = nowDateStr_();

  var series = [];
  for (var i = numMonths - 1; i >= 0; i--) {
    var m = month - i;
    var y = year;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    var mStr = y + '-' + padZero_(m, 2);
    var startD = mStr + '-01';
    var endD = endOfMonthOrToday_(mStr, todayStr);
    if (endD < startD) {
      series.push({ month: mStr, label: mStr, compliancePct: 0 });
      continue;
    }
    var res = computeComplianceRange_(startD, endD, gls, reports, schedules, shifts);
    series.push({
      month: mStr,
      label: MONTH_FOLDERS[m - 1].substring(3, 6) + ' ' + String(y).substring(2),
      compliancePct: res.averageCompliance
    });
  }
  return series;
}

function computeMonthlyUploadMatrix_(monthStr, todayStr, gls, reports, schedules, shifts, areaMap) {
  var parts = monthStr.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var lastDayObj = new Date(y, m, 0, 12, 0, 0);
  var monthStart = monthStr + '-01';
  var monthEnd = Utilities.formatDate(lastDayObj, PRMS_TIMEZONE, 'yyyy-MM-dd');
  var dates = enumerateDates_(monthStart, monthEnd);

  var holidayMap = buildHolidayMap_(schedules);
  var customSchedMap = buildCustomScheduleMap_(schedules);
  var globalWorkMap = buildGlobalWorkdayMap_(schedules);
  var shiftMap = indexBy_(shifts || [], 'shiftId');

  var dayIdMap = { MON: 'Sen', TUE: 'Sel', WED: 'Rab', THU: 'Kam', FRI: 'Jum', SAT: 'Sab', SUN: 'Min' };

  // Index laporan selama bulan berjalan per GL -> Tanggal
  var reportIndex = {};
  for (var i = 0; i < reports.length; i++) {
    var rep = reports[i];
    if (rep.reportDate >= monthStart && rep.reportDate <= monthEnd) {
      if (!reportIndex[rep.glId]) reportIndex[rep.glId] = {};
      var cur = reportIndex[rep.glId][rep.reportDate];
      if (!cur) {
        cur = {
          photoCount: 0,
          hasDone: false,
          hasLate: false,
          hasAnyReport: false,
          latestTime: '',
          primaryReportId: ''
        };
        reportIndex[rep.glId][rep.reportDate] = cur;
      }
      cur.hasAnyReport = true;
      cur.photoCount += Number(rep.photoCount || 0);
      if (!cur.primaryReportId) cur.primaryReportId = rep.reportId;
      if (rep.photoCount > 0) {
        if (rep.status === 'DONE') cur.hasDone = true;
        if (rep.status === 'LATE') cur.hasLate = true;
      }
      var upTime = rep.uploadedAt ? String(rep.uploadedAt).substring(11, 16) : '';
      if (upTime > cur.latestTime) cur.latestTime = upTime;
    }
  }

  var daysMeta = [];
  var dailyTotals = [];
  for (var dIdx = 0; dIdx < dates.length; dIdx++) {
    var dStr = dates[dIdx];
    var dParts = dStr.split('-');
    var dObj = new Date(Number(dParts[0]), Number(dParts[1]) - 1, Number(dParts[2]), 12, 0, 0);
    var dayCodeEn = Utilities.formatDate(dObj, PRMS_TIMEZONE, 'EEE').toUpperCase();
    var isWeekend = (dayCodeEn === 'SAT' || dayCodeEn === 'SUN');
    daysMeta.push({
      d: dStr,
      num: Number(dParts[2]),
      day: dayIdMap[dayCodeEn] || dayCodeEn,
      hol: Boolean(holidayMap[dStr]) || (isWeekend && !globalWorkMap[dStr]),
      fut: dStr > todayStr
    });
    dailyTotals.push({ u: 0, q: 0, m: 0, l: 0 });
  }

  var rows = [];
  for (var gIdx = 0; gIdx < gls.length; gIdx++) {
    var gl = gls[gIdx];
    var shift = shiftMap[gl.shiftId];
    var glDates = reportIndex[gl.glId] || {};
    var cells = [];
    var uploadedDays = 0;
    var requiredDays = 0;
    var missedDays = 0;
    var lateDays = 0;
    var totalPhotos = 0;
    var glTarget = normalizeTargetPhotos_(gl.targetPhotos, 1);

    for (var k = 0; k < dates.length; k++) {
      var dt = dates[k];
      var isWork = isWorkingDayForGL_(dt, gl, holidayMap, customSchedMap, globalWorkMap);
      var info = glDates[dt];
      var sCode = 'F';
      var pCount = 0;
      var uTime = '';
      var rId = '';

      if (info && info.photoCount > 0) {
        pCount = info.photoCount;
        totalPhotos += pCount;
        uTime = info.latestTime;
        rId = info.primaryReportId;
        sCode = 'D';
        uploadedDays++;
        dailyTotals[k].u++;
        if (isWork) {
          requiredDays++;
          dailyTotals[k].q++;
        }
      } else if (!isWork) {
        sCode = 'O';
      } else if (dt > todayStr) {
        sCode = 'F';
      } else {
        sCode = 'X';
        if (info && info.primaryReportId) rId = info.primaryReportId;
        requiredDays++;
        missedDays++;
        dailyTotals[k].q++;
        dailyTotals[k].m++;
      }

      var cellObj = { s: sCode };
      if (pCount > 0) cellObj.p = pCount;
      if (uTime) cellObj.t = uTime;
      if (rId) cellObj.r = rId;
      cells.push(cellObj);
    }

    var pct = requiredDays > 0 ? round2_((uploadedDays / requiredDays) * 100) : 0;
    if (pct > 100) pct = 100;
    var monthlyTargetPhotos = glTarget * requiredDays;
    var achPct = monthlyTargetPhotos > 0 ? round2_((totalPhotos / monthlyTargetPhotos) * 100) : 0;

    rows.push({
      glId: gl.glId,
      employeeId: gl.employeeId,
      glName: gl.fullName,
      shiftId: gl.shiftId,
      shiftCode: shift ? shift.shiftCode : '-',
      shiftName: shift ? shift.shiftName : '-',
      areaName: areaMap[gl.areaId] ? areaMap[gl.areaId].name : '-',
      targetPhotos: glTarget,
      uploadedDays: uploadedDays,
      requiredDays: requiredDays,
      missedDays: missedDays,
      lateDays: lateDays,
      compliancePct: pct,
      totalPhotos: totalPhotos,
      monthlyTargetPhotos: monthlyTargetPhotos,
      achievementPct: achPct,
      cells: cells
    });
  }

  rows.sort(function(a, b) {
    if (b.missedDays !== a.missedDays) return b.missedDays - a.missedDays;
    if (a.compliancePct !== b.compliancePct) return a.compliancePct - b.compliancePct;
    return String(a.glName).localeCompare(String(b.glName));
  });

  return {
    month: monthStr,
    today: todayStr,
    days: daysMeta,
    dailyTotals: dailyTotals,
    rows: rows
  };
}

function buildMonthCalendarIndicators_(monthPrefix, gls, reports, holidayMap, globalWorkMap) {
  var summary = {};
  for (var i = 0; i < reports.length; i++) {
    var rep = reports[i];
    if (rep.reportDate.indexOf(monthPrefix) === 0 && rep.photoCount > 0) {
      var matchGl = gls.some(function(g) { return g.glId === rep.glId; });
      if (!matchGl) continue;
      if (!summary[rep.reportDate]) summary[rep.reportDate] = { uploadedGLs: {}, photos: 0 };
      summary[rep.reportDate].uploadedGLs[rep.glId] = true;
      summary[rep.reportDate].photos += rep.photoCount;
    }
  }
  var out = {};
  var mp = monthPrefix.split('-');
  var lastDay = new Date(Number(mp[0]), Number(mp[1]), 0, 12, 0, 0).getDate();
  for (var d = 1; d <= lastDay; d++) {
    var dd = (d < 10 ? '0' : '') + d;
    var dt = monthPrefix + '-' + dd;
    var dObj = new Date(Number(mp[0]), Number(mp[1]) - 1, d, 12, 0, 0);
    var dayCode = Utilities.formatDate(dObj, PRMS_TIMEZONE, 'EEE').toUpperCase();
    var isWeekend = (dayCode === 'SAT' || dayCode === 'SUN');
    var isHol = Boolean(holidayMap[dt]) || (isWeekend && !(globalWorkMap && globalWorkMap[dt]));
    var sInfo = summary[dt];
    if (sInfo || isHol) {
      out[dt] = {
        uploadedCount: sInfo ? Object.keys(sInfo.uploadedGLs).length : 0,
        totalGLs: gls.length,
        photos: sInfo ? sInfo.photos : 0,
        isHoliday: isHol
      };
    }
  }
  return out;
}

function isWorkingDayForGL_(dateStr, gl, holidayMap, customSchedMap, globalWorkMap) {
  // 1. Cek override khusus untuk GL pada tanggal ini
  var specificKey = dateStr + '|' + gl.glId;
  if (customSchedMap[specificKey]) {
    return customSchedMap[specificKey].isWorkingDay;
  }
  // 2. Cek override global Libur (Libur nasional / pabrik)
  if (holidayMap[dateStr]) return false;
  // 3. Cek override global Masuk Kerja (Sabtu/Minggu masuk kerja/lembur)
  if (globalWorkMap && globalWorkMap[dateStr]) return true;

  var parts = dateStr.split('-');
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  var dayCode = Utilities.formatDate(d, PRMS_TIMEZONE, 'EEE').toUpperCase();
  var reqList = String(gl.requiredDays || 'MON,TUE,WED,THU,FRI').split(',');
  return reqList.indexOf(dayCode) !== -1;
}

function getEffectiveDeadline_(dateStr, glId, shift, customSchedMap) {
  var specificKey = dateStr + '|' + glId;
  var baseTime = (customSchedMap[specificKey] && customSchedMap[specificKey].customDeadline)
    ? customSchedMap[specificKey].customDeadline
    : shift.deadlineTime;

  var grace = Number(shift.graceMinutes || 0);
  if (!grace) return baseTime;
  var parts = baseTime.split(':');
  var mins = Number(parts[0]) * 60 + Number(parts[1]) + grace;
  mins = mins % (24 * 60);
  return padZero_(Math.floor(mins / 60), 2) + ':' + padZero_(mins % 60, 2);
}

function buildHolidayMap_(schedules) {
  var map = {};
  for (var i = 0; i < schedules.length; i++) {
    var s = schedules[i];
    if (!s.glId && !s.isWorkingDay) {
      map[s.targetDate] = s;
    }
  }
  return map;
}

function buildGlobalWorkdayMap_(schedules) {
  var map = {};
  for (var i = 0; i < schedules.length; i++) {
    var s = schedules[i];
    if (!s.glId && s.isWorkingDay) {
      map[s.targetDate] = s;
    }
  }
  return map;
}

function buildCustomScheduleMap_(schedules) {
  var map = {};
  for (var i = 0; i < schedules.length; i++) {
    var s = schedules[i];
    if (s.glId) {
      map[s.targetDate + '|' + s.glId] = s;
    }
  }
  return map;
}

function enumerateDates_(startStr, endStr) {
  var sParts = startStr.split('-');
  var eParts = endStr.split('-');
  var cur = new Date(Number(sParts[0]), Number(sParts[1]) - 1, Number(sParts[2]), 12, 0, 0);
  var end = new Date(Number(eParts[0]), Number(eParts[1]) - 1, Number(eParts[2]), 12, 0, 0);
  var res = [];
  while (cur.getTime() <= end.getTime()) {
    res.push(Utilities.formatDate(cur, PRMS_TIMEZONE, 'yyyy-MM-dd'));
    cur = new Date(cur.getTime() + 86400000);
  }
  return res;
}

function endOfMonthOrToday_(monthStr, todayStr) {
  var parts = monthStr.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var lastDay = new Date(y, m, 0, 12, 0, 0);
  var lastStr = Utilities.formatDate(lastDay, PRMS_TIMEZONE, 'yyyy-MM-dd');
  if (monthStr === todayStr.substring(0, 7)) {
    return todayStr;
  }
  return lastStr > todayStr ? todayStr : lastStr;
}

function complianceRating_(pct) {
  if (pct >= 95) return 'EXCELLENT';
  if (pct >= 90) return 'GOOD';
  if (pct >= 80) return 'WARNING';
  return 'POOR';
}

function isPastTime_(nowHHMM, deadlineHHMM) {
  return nowHHMM > deadlineHHMM;
}

// ============================================================================
// DATA READERS & MAPPERS (INDEX-BASED MAPPING)
// ============================================================================
function getSpreadsheet_() {
  if (REQ_SS_CACHE_) return REQ_SS_CACHE_;
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    REQ_SS_CACHE_ = active;
    return active;
  }
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID belum diset. Jalankan setupPRMS() dahulu.');
  REQ_SS_CACHE_ = SpreadsheetApp.openById(id);
  return REQ_SS_CACHE_;
}

function readRowsByName_(sheetName) {
  if (sheetName === 'GroupLeaders') {
    ensureFiveDayWorkweekMigration_();
    if (!REQ_GL_TARGET_CHECKED_) {
      REQ_GL_TARGET_CHECKED_ = true;
      ensureGlTargetPhotosColumn_(getSpreadsheet_().getSheetByName('GroupLeaders'));
    }
  }
  if (REQ_ROWS_CACHE_[sheetName]) return REQ_ROWS_CACHE_[sheetName];
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) return [];
  var rows = readRows_(sheet);
  REQ_ROWS_CACHE_[sheetName] = rows;
  return rows;
}

function readRows_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
  return values.filter(function(r) {
    return r[0] !== '';
  });
}

function mapDepartments_(rows) {
  return rows.map(function(r) {
    return {
      departmentId: r[COL_DEPT.DEPARTMENT_ID],
      code: r[COL_DEPT.CODE],
      name: r[COL_DEPT.NAME],
      description: r[COL_DEPT.DESCRIPTION],
      isActive: isTrue_(r[COL_DEPT.IS_ACTIVE])
    };
  });
}

function mapAreas_(rows) {
  return rows.map(function(r) {
    return {
      areaId: r[COL_AREA.AREA_ID],
      departmentId: r[COL_AREA.DEPARTMENT_ID],
      code: r[COL_AREA.CODE],
      name: r[COL_AREA.NAME],
      isActive: isTrue_(r[COL_AREA.IS_ACTIVE])
    };
  });
}

function mapShifts_(rows) {
  return rows.map(function(r) {
    return {
      shiftId: r[COL_SHIFT.SHIFT_ID],
      shiftCode: r[COL_SHIFT.SHIFT_CODE],
      shiftName: r[COL_SHIFT.SHIFT_NAME],
      startTime: r[COL_SHIFT.START_TIME],
      endTime: r[COL_SHIFT.END_TIME],
      deadlineTime: r[COL_SHIFT.DEADLINE_TIME],
      graceMinutes: Number(r[COL_SHIFT.GRACE_MINUTES] || 0),
      isActive: isTrue_(r[COL_SHIFT.IS_ACTIVE])
    };
  });
}

function mapGroupLeaders_(rows) {
  return rows.map(function(r) {
    return {
      glId: r[COL_GL.GL_ID],
      employeeId: normalizeNik_(r[COL_GL.EMPLOYEE_ID]),
      glCode: r[COL_GL.GL_CODE],
      fullName: r[COL_GL.FULL_NAME],
      departmentId: r[COL_GL.DEPARTMENT_ID],
      areaId: r[COL_GL.AREA_ID],
      shiftId: r[COL_GL.SHIFT_ID],
      email: r[COL_GL.EMAIL],
      requiredDays: r[COL_GL.REQUIRED_DAYS],
      isActive: isTrue_(r[COL_GL.IS_ACTIVE]),
      createdAt: r[COL_GL.CREATED_AT],
      targetPhotos: normalizeTargetPhotos_(r[COL_GL.TARGET_PHOTOS], 1)
    };
  });
}

function mapSchedules_(rows) {
  return rows.map(function(r) {
    return {
      scheduleId: r[COL_SCHED.SCHEDULE_ID],
      scheduleType: r[COL_SCHED.SCHEDULE_TYPE],
      targetDate: r[COL_SCHED.TARGET_DATE],
      glId: r[COL_SCHED.GL_ID],
      shiftId: r[COL_SCHED.SHIFT_ID],
      isWorkingDay: isTrue_(r[COL_SCHED.IS_WORKING_DAY]),
      customDeadline: r[COL_SCHED.CUSTOM_DEADLINE],
      notes: r[COL_SCHED.NOTES]
    };
  });
}

function mapReports_(rows) {
  return rows.map(function(r) {
    return {
      reportId: r[COL_REPORT.REPORT_ID],
      glId: r[COL_REPORT.GL_ID],
      departmentId: r[COL_REPORT.DEPARTMENT_ID],
      areaId: r[COL_REPORT.AREA_ID],
      shiftId: r[COL_REPORT.SHIFT_ID],
      reportDate: r[COL_REPORT.REPORT_DATE],
      category: r[COL_REPORT.CATEGORY],
      description: r[COL_REPORT.DESCRIPTION],
      status: r[COL_REPORT.STATUS],
      photoCount: Number(r[COL_REPORT.PHOTO_COUNT] || 0),
      createdAt: r[COL_REPORT.CREATED_AT],
      uploadedAt: r[COL_REPORT.UPLOADED_AT],
      updatedBy: r[COL_REPORT.UPDATED_BY]
    };
  });
}

function mapImages_(rows) {
  return rows.map(function(r) {
    return {
      imageId: r[COL_IMAGE.IMAGE_ID],
      reportId: r[COL_IMAGE.REPORT_ID],
      glId: r[COL_IMAGE.GL_ID],
      driveFileId: r[COL_IMAGE.DRIVE_FILE_ID],
      storagePath: r[COL_IMAGE.STORAGE_PATH],
      fileName: r[COL_IMAGE.FILE_NAME],
      mimeType: r[COL_IMAGE.MIME_TYPE],
      fileSize: Number(r[COL_IMAGE.FILE_SIZE] || 0),
      uploadedAt: r[COL_IMAGE.UPLOADED_AT]
    };
  });
}

function findGLById_(glId) {
  var list = mapGroupLeaders_(readRowsByName_('GroupLeaders'));
  for (var i = 0; i < list.length; i++) {
    if (list[i].glId === glId) return list[i];
  }
  return null;
}

function findShiftById_(shiftId) {
  var list = mapShifts_(readRowsByName_('Shifts'));
  for (var i = 0; i < list.length; i++) {
    if (list[i].shiftId === shiftId) return list[i];
  }
  return null;
}

function findRowIndexByCol_(rows, colIdx, val) {
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][colIdx] === val) return i;
  }
  return -1;
}

function nextSequentialId_(rows, colIdx, prefix, padLen) {
  var maxNum = 0;
  for (var i = 0; i < rows.length; i++) {
    var val = String(rows[i][colIdx] || '');
    if (val.indexOf(prefix) === 0) {
      var suffix = val.substring(prefix.length);
      var num = parseInt(suffix, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }
  return prefix + padZero_(maxNum + 1, padLen);
}

function sanitizeFolderCode_(glId, fullName) {
  var numPart = glId.replace(/[^0-9]/g, '') || '001';
  var firstWord = String(fullName || 'USER').trim().split(/\s+/)[0]
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return 'GL_' + padZero_(Number(numPart), 3) + '_' + (firstWord || 'GL');
}

function sanitizeDateStr_(str) {
  if (!str) return '';
  var m = String(str).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? (m[1] + '-' + m[2] + '-' + m[3]) : '';
}

function mimeTypeToExt_(mime, origName) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (origName && origName.toLowerCase().indexOf('.png') !== -1) return 'png';
  return 'jpg';
}

function nowDateTimeStr_() {
  return Utilities.formatDate(new Date(), PRMS_TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function nowDateStr_() {
  return Utilities.formatDate(new Date(), PRMS_TIMEZONE, 'yyyy-MM-dd');
}

function nowTimeHHMM_() {
  return Utilities.formatDate(new Date(), PRMS_TIMEZONE, 'HH:mm');
}

function indexBy_(arr, key) {
  var map = {};
  for (var i = 0; i < arr.length; i++) {
    map[arr[i][key]] = arr[i];
  }
  return map;
}

function isTrue_(val) {
  return String(val).trim().toUpperCase() === 'TRUE';
}

function round2_(num) {
  return Math.round(num * 100) / 100;
}

function padZero_(num, size) {
  var s = String(num);
  while (s.length < size) s = '0' + s;
  return s;
}

function normalizeNik_(rawNik) {
  var s = String(rawNik === undefined || rawNik === null ? '' : rawNik).trim();
  if (!s) return '';
  if (/^\d+$/.test(s)) {
    while (s.length < 5) s = '0' + s;
  }
  return s;
}

function normalizeTargetPhotos_(rawVal, fallback) {
  var fb = (typeof fallback === 'number' && fallback >= 1) ? Math.floor(fallback) : 1;
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return fb;
  var n = parseInt(String(rawVal).trim(), 10);
  if (isNaN(n) || n < 1) return fb;
  return n;
}

function computeSha256Hex_(input) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < raw.length; i++) {
    var b = raw[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    if (h.length === 1) hex += '0';
    hex += h;
  }
  return hex;
}

function generateRandomToken_(length) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  var res = '';
  for (var i = 0; i < length; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
