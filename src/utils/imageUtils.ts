export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  preserveTransparency?: boolean;
  maxDataUrlLength?: number;
}

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
};

const loadImageElement = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao processar a imagem.'));
    img.src = src;
  });
};

const renderScaledToDataUrl = (
  img: HTMLImageElement,
  dim: number,
  q: number,
  mime: string
): string => {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) return '';

  const scale = Math.min(1, dim / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return mime === 'image/png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', q);
};

async function compressLoadedImageToBudget(
  img: HTMLImageElement,
  initialDim: number,
  initialQuality: number,
  initialMime: string,
  maxDataUrlLength: number
): Promise<string> {
  let currentDim = initialDim;
  let currentQuality = initialQuality;
  let currentMime = initialMime;

  let result = renderScaledToDataUrl(img, currentDim, currentQuality, currentMime);
  if (!result) return '';

  let guard = 0;
  while (result.length > maxDataUrlLength && guard < 18) {
    guard++;
    currentMime = 'image/jpeg';
    if (currentQuality > 0.35) {
      currentQuality = Math.max(0.32, Number((currentQuality - 0.1).toFixed(2)));
    }
    if (currentDim > 320) {
      currentDim = Math.max(320, Math.round(currentDim * 0.78));
    } else if (currentQuality <= 0.32) {
      break;
    }
    const next = renderScaledToDataUrl(img, currentDim, currentQuality, currentMime);
    if (!next) break;
    result = next;
  }

  return result;
}

export async function shrinkDataUrlToBudget(
  dataUrl: string,
  maxDataUrlLength: number
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length <= maxDataUrlLength) {
    return dataUrl;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }
  try {
    const img = await loadImageElement(dataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const startDim = Math.min(1280, Math.max(width, height) || 1280);
    const compressed = await compressLoadedImageToBudget(
      img,
      startDim,
      0.76,
      'image/jpeg',
      maxDataUrlLength
    );
    if (compressed && compressed.length < dataUrl.length) {
      return compressed;
    }
    return dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const {
    maxDimension = 1400,
    quality = 0.8,
    preserveTransparency = false,
    maxDataUrlLength = 260000,
  } = options;

  // Keep SVG and very small icons untouched when under budget
  if (file.type === 'image/svg+xml' || file.size < 40 * 1024) {
    const raw = await readFileAsDataUrl(file);
    if (raw.length <= maxDataUrlLength || file.type === 'image/svg+xml') {
      return raw;
    }
  }

  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await loadImageElement(objectUrl);

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (!width || !height) {
      return readFileAsDataUrl(file);
    }

    const isPngOrWebp = file.type === 'image/png' || file.type === 'image/webp';
    const outputType =
      preserveTransparency && isPngOrWebp ? 'image/png' : 'image/jpeg';

    const result = await compressLoadedImageToBudget(
      img,
      maxDimension,
      quality,
      outputType,
      maxDataUrlLength
    );
    if (!result) {
      return readFileAsDataUrl(file);
    }

    // If original small image was somehow smaller and under limit, keep original
    if (file.size < 180 * 1024 && maxDimension >= Math.max(width, height)) {
      const originalDataUrl = await readFileAsDataUrl(file);
      if (originalDataUrl.length < result.length && originalDataUrl.length <= maxDataUrlLength) {
        return originalDataUrl;
      }
    }

    return result;
  } catch {
    return readFileAsDataUrl(file);
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
