// Main application controller

let currentScreen = 'screen-home';
let screenHistory = [];
let pendingCropCanvas = null;
let pendingPhotoDataUrl = null;
let isAppendMode = false;

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initCamera();
  initReviewButtons();
  initExportScreen();
  initMenu();
  loadHistoryList();
  registerServiceWorker();
});

// Register Service Worker
async function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
    } catch (err) {
      console.log('SW registration skipped:', err.message);
    }
  }
}

// === Last-used patient info (localStorage) ===

function saveLastPatientInfo(data) {
  const info = {
    patientName: data.patientName || '',
    patientGender: data.patientGender || '',
    patientAge: data.patientAge || ''
  };
  try {
    localStorage.setItem('lab_last_patient', JSON.stringify(info));
  } catch (e) { /* quota exceeded, ignore */ }
}

function loadLastPatientInfo() {
  try {
    const raw = localStorage.getItem('lab_last_patient');
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return null;
}

function autoFillPatientInfo() {
  const last = loadLastPatientInfo();
  if (!last) return;
  const nameEl = document.getElementById('patient-name');
  const genderEl = document.getElementById('patient-gender');
  const ageEl = document.getElementById('patient-age');
  if (!nameEl.value && last.patientName) nameEl.value = last.patientName;
  if (!genderEl.value && last.patientGender) genderEl.value = last.patientGender;
  if (!ageEl.value && last.patientAge) ageEl.value = last.patientAge;
}

// === Navigation ===

function navigateTo(screenId, title) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(screenId);
  if (target) target.classList.add('active');

  document.getElementById('screen-title').textContent = title || '化验指标采集';

  const backBtn = document.getElementById('btn-back');
  if (screenId === 'screen-home') {
    backBtn.classList.add('hidden');
  } else {
    backBtn.classList.remove('hidden');
  }

  if (currentScreen !== screenId) {
    screenHistory.push(currentScreen);
    currentScreen = screenId;
  }
}

function goBack() {
  const prevScreen = screenHistory.pop() || 'screen-home';
  navigateTo(prevScreen, prevScreen === 'screen-home' ? '化验指标采集' : undefined);
  if (prevScreen === 'screen-home') {
    loadHistoryList();
  }
}

function initNavigation() {
  document.getElementById('btn-back').addEventListener('click', goBack);
}

// === Menu ===

function initMenu() {
  const menuBtn = document.getElementById('btn-menu');
  menuBtn.addEventListener('click', () => {
    const existing = document.querySelector('.menu-dropdown');
    if (existing) {
      existing.remove();
      return;
    }

    const menu = document.createElement('div');
    menu.className = 'menu-dropdown';
    menu.innerHTML = `
      <button id="menu-export">📊 导出Excel</button>
      <button id="menu-clear">🗑️ 清空所有记录</button>
    `;

    menu.querySelector('#menu-export').addEventListener('click', () => {
      menu.remove();
      showExportScreen();
    });

    menu.querySelector('#menu-clear').addEventListener('click', () => {
      menu.remove();
      if (confirm('确定要删除所有历史记录吗？此操作不可撤销。')) {
        db.records.clear().then(() => {
          db.indicators.clear();
          loadHistoryList();
          showToast('已清空所有记录');
        });
      }
    });

    document.getElementById('app').appendChild(menu);

    setTimeout(() => {
      document.addEventListener('click', function closeMenu(e) {
        if (!menu.contains(e.target) && e.target !== menuBtn) {
          menu.remove();
          document.removeEventListener('click', closeMenu);
        }
      });
    }, 0);
  });
}

// === History list ===

async function loadHistoryList() {
  const list = document.getElementById('history-list');
  const records = await getAllRecords();

  if (records.length === 0) {
    list.innerHTML = '<p class="empty-hint">暂无记录，拍摄第一张化验单开始使用</p>';
    return;
  }

  list.innerHTML = records.map(r => `
    <div class="history-item" data-id="${r.id}">
      ${r.photo ? `<img class="history-thumb" src="${escapeHtml(r.photo)}" alt="">` : '<div class="history-thumb-placeholder">📋</div>'}
      <div class="history-item-info">
        <h3>${r.patientName || '未命名'} · ${r.testCategory || '未分类'}</h3>
        <p>${r.testDate || ''} · ${r.sampleId ? '样本:' + r.sampleId : ''}</p>
      </div>
      <span class="history-item-badge">查看</span>
    </div>
  `).join('');

  // Click handlers
  list.querySelectorAll('.history-item').forEach(item => {
    item.addEventListener('click', async () => {
      const id = parseInt(item.dataset.id);
      const record = await getRecord(id);
      if (record) {
        reviewIndicators = record.indicators.map(ind => ({
          name: ind.name,
          value: ind.value,
          unit: ind.unit,
          refRange: ind.refRange,
          flag: ind.flag,
          confidence: ind.confidence || 'high'
        }));
        reviewOverallConfidence = 80;
        pendingPhotoDataUrl = record.photo || null;

        // Fill patient info
        document.getElementById('patient-name').value = record.patientName || '';
        document.getElementById('patient-gender').value = record.patientGender || '';
        document.getElementById('patient-age').value = record.patientAge || '';
        document.getElementById('sample-id').value = record.sampleId || '';
        document.getElementById('test-category').value = record.testCategory || '';
        document.getElementById('test-date').value = record.testDate || '';

        navigateTo('screen-review', '查看记录');
        renderReviewTable();
      }
    });
  });
}

// === Processing workflow ===

async function startProcessing(canvas) {
  pendingCropCanvas = canvas;

  // Generate compressed thumbnail for storage (JPEG, max 800px)
  const photoCanvas = document.createElement('canvas');
  const maxThumb = 800;
  const ratio = Math.min(maxThumb / canvas.width, maxThumb / canvas.height, 1);
  photoCanvas.width = Math.round(canvas.width * ratio);
  photoCanvas.height = Math.round(canvas.height * ratio);
  photoCanvas.getContext('2d').drawImage(canvas, 0, 0, photoCanvas.width, photoCanvas.height);
  pendingPhotoDataUrl = photoCanvas.toDataURL('image/jpeg', 0.6);

  navigateTo('screen-processing', '识别中...');
  updateProgress(0);
  updateProcessingStatus('准备预处理...');

  try {
    updateProcessingStatus('图像预处理...');
    updateProgress(3);
    const scaled = scaleForOCR(canvas, 2000);
    const processed = preprocessImage(scaled);
    updateProgress(15);

    const ocrResult = await runOCR(processed);
    updateProgress(98);

    updateProcessingStatus('结构化解析...');
    const parseResult = parseOCRText(ocrResult);
    updateProgress(100);

    if (isAppendMode) {
      isAppendMode = false;
      setTimeout(() => appendToReview(parseResult), 300);
    } else {
      setTimeout(() => showReviewScreen(parseResult), 300);
    }
  } catch (err) {
    const wasAppend = isAppendMode;
    isAppendMode = false;
    console.error('Processing error:', err);
    showToast('识别失败: ' + err.message);
    navigateTo(wasAppend ? 'screen-review' : 'screen-home', wasAppend ? '审核修正' : '化验指标采集');
  }
}

// === Review screen buttons ===

function initReviewButtons() {
  document.getElementById('btn-crop-confirm')?.addEventListener('click', () => {
    const canvas = getCroppedImage();
    if (canvas) {
      pendingCropCanvas = canvas;
      startProcessing(canvas);
    }
  });

  document.getElementById('btn-crop-cancel')?.addEventListener('click', () => {
    if (isAppendMode) {
      isAppendMode = false;
      navigateTo('screen-review', '审核修正');
    } else {
      navigateTo('screen-home', '化验指标采集');
    }
  });

  document.getElementById('btn-add-row')?.addEventListener('click', addReviewRow);

  document.getElementById('btn-append-photo')?.addEventListener('click', () => {
    isAppendMode = true;
    openCamera();
  });

  document.getElementById('btn-re-ocr')?.addEventListener('click', () => {
    if (pendingCropCanvas) {
      startProcessing(pendingCropCanvas);
    } else {
      showToast('请先拍摄或选择图片');
    }
  });

  document.getElementById('btn-review-cancel')?.addEventListener('click', () => {
    if (confirm('确定放弃当前记录吗？未保存的数据将丢失。')) {
      navigateTo('screen-home', '化验指标采集');
      loadHistoryList();
    }
  });

  document.getElementById('btn-review-save')?.addEventListener('click', async () => {
    const data = collectReviewData();
    if (data.indicators.length === 0) {
      showToast('请至少添加一项指标');
      return;
    }
    data.photo = pendingPhotoDataUrl || null;
    try {
      await saveRecord(data);
      saveLastPatientInfo(data);
      pendingPhotoDataUrl = null;
      showToast('保存成功');
      navigateTo('screen-home', '化验指标采集');
      loadHistoryList();
    } catch (err) {
      showToast('保存失败: ' + err.message);
    }
  });

  // Export screen buttons
  document.getElementById('btn-export-all')?.addEventListener('click', showExportScreen);
  document.getElementById('btn-export-cancel')?.addEventListener('click', () => {
    navigateTo('screen-home', '化验指标采集');
  });
  document.getElementById('btn-export-do')?.addEventListener('click', exportToExcel);
}

// === Toast ===

let toastTimer;
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2000);
}
