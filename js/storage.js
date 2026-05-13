// IndexedDB storage layer using Dexie.js
const db = new Dexie('LabCollectorDB');

db.version(1).stores({
  records: '++id, patientName, testCategory, testDate, createdAt',
  indicators: '++id, recordId, name, value'
});

// Save a complete record with all indicators
async function saveRecord(recordData) {
  const { patientName, patientGender, patientAge, sampleId, testCategory, testDate, indicators, photo } = recordData;
  const now = new Date().toISOString();

  const recordId = await db.records.add({
    patientName: patientName || '',
    patientGender: patientGender || '',
    patientAge: patientAge || '',
    sampleId: sampleId || '',
    testCategory: testCategory || '',
    testDate: testDate || now.slice(0, 10),
    photo: photo || null,
    createdAt: now
  });

  // Bulk add indicators
  if (indicators && indicators.length > 0) {
    await db.indicators.bulkAdd(
      indicators.map(ind => ({
        recordId,
        name: ind.name || '',
        value: ind.value || '',
        unit: ind.unit || '',
        refRange: ind.refRange || '',
        flag: ind.flag || '',
        confidence: ind.confidence || 'high'
      }))
    );
  }

  return recordId;
}

// Get all records (summary, without indicators)
async function getAllRecords() {
  return db.records.orderBy('createdAt').reverse().toArray();
}

// Get a single record with its indicators
async function getRecord(recordId) {
  const record = await db.records.get(recordId);
  if (!record) return null;
  const indicators = await db.indicators.where('recordId').equals(recordId).toArray();
  return { ...record, indicators };
}

// Delete a record and its indicators
async function deleteRecord(recordId) {
  await db.indicators.where('recordId').equals(recordId).delete();
  await db.records.delete(recordId);
}

// Get records within a date range
async function getRecordsByDate(from, to) {
  return db.records
    .where('testDate')
    .between(from, to, true, true)
    .toArray();
}

// Get all indicators grouped by record
async function getAllDataForExport(dateFrom, dateTo) {
  let records;
  if (dateFrom && dateTo) {
    records = await getRecordsByDate(dateFrom, dateTo);
  } else {
    records = await db.records.orderBy('testDate').toArray();
  }

  const result = [];
  for (const record of records) {
    const indicators = await db.indicators.where('recordId').equals(record.id).toArray();
    for (const ind of indicators) {
      result.push({
        // Record info
        recordId: record.id,
        patientName: record.patientName,
        patientGender: record.patientGender,
        patientAge: record.patientAge,
        sampleId: record.sampleId,
        testCategory: record.testCategory,
        testDate: record.testDate,
        // Indicator info
        indicatorName: ind.name,
        indicatorValue: ind.value,
        indicatorUnit: ind.unit,
        refRange: ind.refRange,
        flag: ind.flag
      });
    }
  }
  return result;
}

// Get record count
async function getRecordCount() {
  return db.records.count();
}
