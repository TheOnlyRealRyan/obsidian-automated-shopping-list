import { timeText } from './import.js';

// Loaded only after the user chooses a scan. All recognition happens in this tab.
let loading;
async function recognize(file, report) {
  const root = new URL('./ocr/', import.meta.url).href;
  if (!window.Tesseract) {
    loading ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = root + 'tesseract.min.js';
      script.onload = resolve;
      script.onerror = () => { loading = undefined; reject(Error('Could not load the text reader.')); };
      document.head.append(script);
    });
    await loading;
  }
  const worker = await window.Tesseract.createWorker('eng', 1, {
    workerPath: root + 'worker.min.js', workerBlobURL: false,
    corePath: root + 'tesseract-core-lstm.wasm.js', langPath: root.slice(0, -1),
    logger: ({ status, progress }) => {
      if (status === 'recognizing text') report('Reading text ' + Math.round(progress * 100) + '%');
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text.trim();
  } finally { await worker.terminate(); }
}

export async function scanRecipe(file, report) {
  report('Loading the free English text reader…');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 3000 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return recognize(canvas, report);
}

export function parseScan(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const ingredients = [], directions = [];
  let name = '', time = '', servings = '', cuisine = '', section = '';
  for (const raw of lines) {
    const s = raw.replace(/^[•▪●*—-]\s*/, '');
    if (/^ingredients?\s*[:.]?$/i.test(s)) { section = 'ingredients'; continue; }
    if (/^(?:directions?|instructions?|method|steps?|preparation|how to (?:make|cook)(?: .*)?)\s*[:.]?$/i.test(s)) { section = 'directions'; continue; }
    if (/^(?:nutrition(?: facts| information)?|notes?|reviews?|tips?)\s*[:.]?$/i.test(s)) break;
    const yieldMatch = s.match(/^(?:serves|servings?|yield|makes)\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
    if (yieldMatch) { servings = yieldMatch[1]; continue; }
    if (/^cuisine\s*:/i.test(s)) { cuisine = s.split(':')[1].trim(); continue; }
    if (/^(?:(?:total|cook|prep)\s+)?time\b/i.test(s)) {
      const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*m/i);
      if (!time || /^total/i.test(s)) time = timeText(Number(h?.[1] || 0) * 60 + Number(m?.[1] || 0));
      continue;
    }
    if (!section && /^[\d¼½¾⅓⅔⅛]/.test(s)) section = 'ingredients';
    if (section === 'ingredients' && /^(?:step\s+)?\d+[.) :]\s*[A-Z][a-z]+\b/.test(s) && /^(?:step |\d+[.)])/.test(s)) section = 'directions';
    if (section === 'ingredients') ingredients.push(s);
    else if (section === 'directions') {
      const step = s.replace(/^(?:step\s+)?\d+[.):]\s*/i, '');
      if (directions.length && step === s && !/[.!?]$/.test(directions.at(-1))) directions[directions.length - 1] += ' ' + s;
      else if (step) directions.push(step);
    } else if (!name) name = s;
  }
  return { name, time, servings, cuisine, ingredients: ingredients.join('\n'), directions: directions.join('\n') };
}
