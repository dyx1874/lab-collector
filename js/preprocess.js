// Image preprocessing - enhance OCR accuracy

// Pre-process canvas image for better OCR results
function preprocessImage(sourceCanvas) {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  // Create output canvas
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const ctx = output.getContext('2d');

  // Get source image data
  const srcCtx = sourceCanvas.getContext('2d');
  const imageData = srcCtx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Step 1: Convert to grayscale
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    data[i] = data[i + 1] = data[i + 2] = gray;
  }

  // Step 2: Increase contrast using histogram stretching
  let min = 255, max = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < min) min = data[i];
    if (data[i] > max) max = data[i];
  }

  const range = max - min || 1;
  for (let i = 0; i < data.length; i += 4) {
    const stretched = ((data[i] - min) / range) * 255;
    data[i] = data[i + 1] = data[i + 2] = stretched;
  }

  // Step 3: Apply slight sharpening via unsharp mask
  // (simplified: enhance edges by amplifying differences from blurred version)
  const copy = new Uint8ClampedArray(data);
  const blurRadius = 1;
  for (let y = blurRadius; y < height - blurRadius; y++) {
    for (let x = blurRadius; x < width - blurRadius; x++) {
      const idx = (y * width + x) * 4;
      let sum = 0, count = 0;
      for (let dy = -blurRadius; dy <= blurRadius; dy++) {
        for (let dx = -blurRadius; dx <= blurRadius; dx++) {
          sum += copy[(y + dy) * width * 4 + (x + dx) * 4];
          count++;
        }
      }
      const blurred = sum / count;
      const sharpened = copy[idx] + (copy[idx] - blurred) * 0.3;
      data[idx] = data[idx + 1] = data[idx + 2] = Math.max(0, Math.min(255, sharpened));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return output;
}

// Downscale image if too large (reduces OCR memory usage)
function scaleForOCR(sourceCanvas, maxDimension) {
  maxDimension = maxDimension || 2000;
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  if (width <= maxDimension && height <= maxDimension) {
    return sourceCanvas;
  }

  const ratio = Math.min(maxDimension / width, maxDimension / height);
  const output = document.createElement('canvas');
  output.width = Math.round(width * ratio);
  output.height = Math.round(height * ratio);
  const ctx = output.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0, output.width, output.height);
  return output;
}
