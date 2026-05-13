// Camera and image acquisition module

let currentImageData = null;

// Initialize camera capture
function initCamera() {
  const captureBtn = document.getElementById('btn-capture');
  const galleryBtn = document.getElementById('btn-gallery');

  captureBtn.addEventListener('click', () => openCamera());
  galleryBtn.addEventListener('click', () => openGallery());
}

// Open device camera
function openCamera() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.capture = 'environment'; // Use rear camera on mobile

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) loadImageFile(file);
  });

  input.click();
}

// Open photo gallery
function openGallery() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) loadImageFile(file);
  });

  input.click();
}

// Load selected image file
function loadImageFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      currentImageData = img;
      showCropScreen(img);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Show crop screen with the image
function showCropScreen(img) {
  navigateTo('screen-crop', '裁剪化验单区域');

  const canvas = document.getElementById('crop-canvas');
  const viewport = document.getElementById('crop-viewport');

  // Scale image to fit viewport
  const maxWidth = viewport.clientWidth;
  const maxHeight = Math.min(viewport.clientHeight, window.innerHeight * 0.6);

  let width = img.width;
  let height = img.height;

  if (width > maxWidth) {
    height = height * (maxWidth / width);
    width = maxWidth;
  }
  if (height > maxHeight) {
    width = width * (maxHeight / height);
    height = maxHeight;
  }

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  // Store for later use
  canvas._originalImg = img;
  canvas._scaleX = img.width / width;
  canvas._scaleY = img.height / height;
}

// Get the crop region as an ImageData or canvas
// Currently returns the full image; can be enhanced with interactive crop
function getCroppedImage() {
  const canvas = document.getElementById('crop-canvas');
  if (!canvas) return null;

  // For now, return the full canvas content
  // Future: implement interactive crop region selection
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = canvas.width;
  cropCanvas.height = canvas.height;
  const ctx = cropCanvas.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  return cropCanvas;
}
