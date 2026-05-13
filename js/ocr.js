// OCR module using Tesseract.js v5

let ocrWorker = null;
let tesseractReady = false;

// Initialize Tesseract worker
async function initOCR() {
  if (tesseractReady && ocrWorker) return ocrWorker;

  updateProcessingStatus('正在初始化OCR引擎...');
  updateProgress(5);

  ocrWorker = await Tesseract.createWorker('chi_sim+eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        const pct = Math.round(m.progress * 100);
        updateProgress(20 + pct * 0.75); // 20% to 95%
        updateProcessingStatus(`正在识别文字... ${pct}%`);
      } else if (m.status === 'loading tesseract core') {
        updateProgress(8);
        updateProcessingStatus('加载OCR核心引擎...');
      } else if (m.status === 'initializing tesseract') {
        updateProgress(10);
      } else if (m.status === 'loading language traineddata') {
        updateProgress(12);
        updateProcessingStatus('加载中文语言包...');
      }
    }
  });

  tesseractReady = true;
  return ocrWorker;
}

// Run OCR on a canvas element
async function runOCR(canvas) {
  const worker = await initOCR();

  updateProcessingStatus('正在进行文字识别...');

  try {
    const { data } = await worker.recognize(canvas);
    updateProgress(100);
    updateProcessingStatus('识别完成！');
    return data;
  } catch (err) {
    console.error('OCR error:', err);
    throw new Error('OCR识别失败：' + err.message);
  }
}

// Terminate worker to free memory
async function terminateOCR() {
  if (ocrWorker) {
    await ocrWorker.terminate();
    ocrWorker = null;
    tesseractReady = false;
  }
}

// Helpers - called from processing screen
function updateProcessingStatus(text) {
  const el = document.getElementById('processing-status');
  if (el) el.textContent = text;
}

function updateProgress(pct) {
  const bar = document.getElementById('progress-bar');
  if (bar) bar.style.width = Math.min(100, pct) + '%';
}
