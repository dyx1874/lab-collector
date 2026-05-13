// Excel export module using SheetJS - Wide format (one patient per row)

// Show export screen
async function showExportScreen() {
  navigateTo('screen-export', '导出Excel');
  await updateExportPreview();
}

// Update export preview count
async function updateExportPreview() {
  const mode = document.querySelector('input[name="export-mode"]:checked').value;
  let count = 0;

  if (mode === 'all') {
    count = await db.records.count();
  } else if (mode === 'recent') {
    count = Math.min(1, await db.records.count());
  } else if (mode === 'date') {
    const from = document.getElementById('export-date-from').value;
    const to = document.getElementById('export-date-to').value;
    if (from && to) {
      const records = await getRecordsByDate(from, to);
      count = records.length;
    }
  }

  document.getElementById('export-count').textContent = count;
}

// Get records filtered by export mode, sorted by patient name then date
async function getExportRecords() {
  const mode = document.querySelector('input[name="export-mode"]:checked').value;

  let records;
  if (mode === 'all') {
    records = await db.records.toArray();
  } else if (mode === 'recent') {
    records = await db.records.orderBy('createdAt').reverse().limit(1).toArray();
  } else if (mode === 'date') {
    const from = document.getElementById('export-date-from').value;
    const to = document.getElementById('export-date-to').value;
    if (!from || !to) return [];
    records = await getRecordsByDate(from, to);
  } else {
    return [];
  }

  // Sort: by patient name, then by date within same patient
  records.sort((a, b) => {
    const nameCmp = (a.patientName || '').localeCompare(b.patientName || '', 'zh');
    if (nameCmp !== 0) return nameCmp;
    return (a.testDate || '').localeCompare(b.testDate || '');
  });
  return records;
}

// Generate and download Excel file (wide format, merged by patient+date)
async function exportToExcel() {
  const records = await getExportRecords();

  if (records.length === 0) {
    showToast('没有数据可导出');
    return;
  }

  // Fetch all indicators for each record
  for (const record of records) {
    record._indicators = await db.indicators.where('recordId').equals(record.id).toArray();
  }

  // Group records by patientName + testDate, merge indicators
  const groups = new Map();
  for (const rec of records) {
    const key = `${rec.patientName || '_'}|${rec.testDate || '_'}`;
    if (!groups.has(key)) {
      groups.set(key, {
        patientName: rec.patientName || '',
        patientGender: rec.patientGender || '',
        patientAge: rec.patientAge || '',
        testDate: rec.testDate || '',
        sampleIds: [],
        categories: [],
        indicatorMap: {}
      });
    }
    const group = groups.get(key);
    if (rec.sampleId) group.sampleIds.push(rec.sampleId);
    if (rec.testCategory) group.categories.push(rec.testCategory);

    for (const ind of rec._indicators) {
      if (!ind.name) continue;
      // First occurrence wins (same indicator from different categories on same day is unlikely)
      if (!(ind.name in group.indicatorMap)) {
        group.indicatorMap[ind.name] = ind.value;
      }
    }
  }

  // Convert groups to sorted array
  const mergedRows = Array.from(groups.values());
  mergedRows.sort((a, b) => {
    const nameCmp = a.patientName.localeCompare(b.patientName, 'zh');
    if (nameCmp !== 0) return nameCmp;
    return a.testDate.localeCompare(b.testDate);
  });

  // Collect all indicator names and units across all groups
  const allIndicatorNames = new Set();
  const indicatorUnits = {};
  for (const group of mergedRows) {
    for (const [name, value] of Object.entries(group.indicatorMap)) {
      allIndicatorNames.add(name);
    }
  }
  // Also scan original records for units
  for (const rec of records) {
    for (const ind of rec._indicators) {
      if (ind.name && ind.unit && !indicatorUnits[ind.name]) {
        indicatorUnits[ind.name] = ind.unit;
      }
    }
  }

  const sortedNames = Array.from(allIndicatorNames).sort();

  // Build header
  const patientHeaders = ['患者姓名', '性别', '年龄', '样本编号', '检验类别', '检验日期'];
  const indicatorHeaders = sortedNames.map(name => {
    const unit = indicatorUnits[name];
    return unit ? `${name}(${unit})` : name;
  });
  const headers = [...patientHeaders, ...indicatorHeaders];

  // Build data rows
  const dataRows = mergedRows.map(group => {
    const patientValues = [
      group.patientName,
      group.patientGender,
      group.patientAge,
      group.sampleIds.join('/'),
      [...new Set(group.categories)].join('/'),
      group.testDate
    ];
    const indicatorValues = sortedNames.map(name => group.indicatorMap[name] || '');
    return [...patientValues, ...indicatorValues];
  });

  // Create workbook
  const wb = XLSX.utils.book_new();
  const wsData = [headers, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  const colWidths = [
    { wch: 12 },
    { wch: 5 },
    { wch: 5 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
  ];
  for (const name of sortedNames) {
    colWidths.push({ wch: Math.max(name.length * 2 + 2, 10) });
  }
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, '化验指标');

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  XLSX.writeFile(wb, `化验指标_${dateStr}.xlsx`);
  showToast('Excel下载成功');
}

// Initialize export screen events
function initExportScreen() {
  document.querySelectorAll('input[name="export-mode"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const dateRange = document.getElementById('date-range');
      dateRange.style.display = radio.value === 'date' ? 'flex' : 'none';
      updateExportPreview();
    });
  });

  document.getElementById('export-date-from')?.addEventListener('change', updateExportPreview);
  document.getElementById('export-date-to')?.addEventListener('change', updateExportPreview);
}
