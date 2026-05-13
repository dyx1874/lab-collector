// Review and edit screen - show parsed indicators for verification

let reviewIndicators = [];
let reviewOverallConfidence = 0;

// Show review screen with parsed data
function showReviewScreen(parseResult) {
  reviewIndicators = parseResult.indicators || [];
  reviewOverallConfidence = parseResult.confidence || 0;

  if (reviewIndicators.length === 0) {
    // No indicators found, add one empty row for manual entry
    reviewIndicators.push({
      name: '', value: '', unit: '', refRange: '', flag: '', confidence: 'low'
    });
  }

  navigateTo('screen-review', '审核修正');

  // Set today's date as default
  const dateInput = document.getElementById('test-date');
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  // Auto-fill patient info from last use (only for new records, not existing ones)
  autoFillPatientInfo();

  // Show photo thumbnail if available
  updatePhotoPreview();

  renderReviewTable();
}

// Append OCR results to existing review (追加拍照 mode)
function appendToReview(parseResult) {
  const newIndicators = parseResult.indicators || [];
  if (newIndicators.length === 0) {
    showToast('未识别到新指标');
    navigateTo('screen-review', '审核修正');
    return;
  }

  // Merge: add new indicators, avoid exact duplicates by name
  for (const newInd of newIndicators) {
    const exists = reviewIndicators.some(old =>
      old.name && newInd.name && old.name === newInd.name
    );
    if (!exists) {
      reviewIndicators.push(newInd);
    }
  }

  // Update overall confidence
  if (parseResult.confidence) {
    reviewOverallConfidence = Math.round((reviewOverallConfidence + parseResult.confidence) / 2);
  }

  showToast(`已追加 ${newIndicators.length} 项指标`);
  navigateTo('screen-review', '审核修正');
  renderReviewTable();
}

// Render the editable indicators table
function renderReviewTable() {
  const tbody = document.getElementById('review-tbody');
  tbody.innerHTML = '';

  reviewIndicators.forEach((ind, idx) => {
    const row = document.createElement('tr');
    if (ind.confidence === 'low') {
      row.classList.add('low-confidence');
    }

    const flagClass = ind.flag === '↑' ? 'flag-abnormal-high'
      : ind.flag === '↓' ? 'flag-abnormal-low'
      : ind.flag === '正常' ? 'flag-normal' : '';

    row.innerHTML = `
      <td><input type="text" value="${escapeHtml(ind.name)}" data-idx="${idx}" data-field="name" placeholder="项目名称"></td>
      <td><input type="text" value="${escapeHtml(ind.value)}" data-idx="${idx}" data-field="value" placeholder="结果"></td>
      <td><input type="text" value="${escapeHtml(ind.unit)}" data-idx="${idx}" data-field="unit" placeholder="单位" style="width:60px"></td>
      <td><input type="text" value="${escapeHtml(ind.refRange)}" data-idx="${idx}" data-field="refRange" placeholder="参考范围" style="width:100px"></td>
      <td>
        <span class="${flagClass}">${ind.flag || '—'}</span>
        ${ind.confidence === 'low' ? '<span class="confidence-dot low" title="低置信度"></span>' : ''}
      </td>
      <td><button class="btn-delete-row" data-idx="${idx}" title="删除">✕</button></td>
    `;

    tbody.appendChild(row);
  });

  // Update count
  document.getElementById('result-count').textContent = `${reviewIndicators.length} 项指标`;

  // Attach event listeners
  attachReviewEvents();
}

function attachReviewEvents() {
  // Input changes
  document.querySelectorAll('#review-tbody input').forEach(input => {
    input.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.idx);
      const field = e.target.dataset.field;
      if (!isNaN(idx) && field && reviewIndicators[idx]) {
        reviewIndicators[idx][field] = e.target.value;
        // Re-evaluate flag when value or refRange changes
        if (field === 'value' || field === 'refRange') {
          reviewIndicators[idx].flag = determineFlag(
            reviewIndicators[idx].value,
            reviewIndicators[idx].refRange
          );
          renderReviewTable();
        }
      }
    });
  });

  // Delete row buttons
  document.querySelectorAll('.btn-delete-row').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.idx);
      if (!isNaN(idx)) {
        reviewIndicators.splice(idx, 1);
        if (reviewIndicators.length === 0) {
          reviewIndicators.push({
            name: '', value: '', unit: '', refRange: '', flag: '', confidence: 'low'
          });
        }
        renderReviewTable();
      }
    });
  });
}

// Add new empty row
function addReviewRow() {
  reviewIndicators.push({
    name: '', value: '', unit: '', refRange: '', flag: '', confidence: 'manual'
  });
  renderReviewTable();
}

// Collect patient info and indicators from the form
function collectReviewData() {
  return {
    patientName: document.getElementById('patient-name').value.trim(),
    patientGender: document.getElementById('patient-gender').value,
    patientAge: document.getElementById('patient-age').value,
    sampleId: document.getElementById('sample-id').value.trim(),
    testCategory: document.getElementById('test-category').value.trim(),
    testDate: document.getElementById('test-date').value,
    indicators: reviewIndicators.filter(ind => ind.name.trim() || ind.value.trim()),
    overallConfidence: reviewOverallConfidence
  };
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// Show photo thumbnail preview in review screen
function updatePhotoPreview() {
  const container = document.getElementById('review-photo-preview');
  if (!container) return;
  if (window.pendingPhotoDataUrl) {
    container.innerHTML = `
      <img src="${pendingPhotoDataUrl}" alt="化验单照片" class="photo-thumbnail">
      <button class="btn-delete-photo" id="btn-remove-photo" title="移除照片">✕</button>
    `;
    container.style.display = 'block';
    document.getElementById('btn-remove-photo')?.addEventListener('click', () => {
      pendingPhotoDataUrl = null;
      container.style.display = 'none';
      container.innerHTML = '';
    });
  } else {
    container.style.display = 'none';
    container.innerHTML = '';
  }
}
