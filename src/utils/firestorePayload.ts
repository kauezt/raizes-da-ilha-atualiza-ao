export interface DataUrlLocation {
  path: Array<string | number>;
  length: number;
}

const DEFAULT_MAX_FIRESTORE_DOC_BYTES = 860_000;

/**
 * Recursively removes `undefined` object properties and array elements,
 * and replaces non-finite numbers (NaN / Infinity) with 0 so Firestore
 * writes never fail with "Unsupported field value: undefined".
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }

  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .filter((entry) => entry !== undefined)
      .map((entry) => stripUndefinedDeep(entry)) as unknown as T;
  }

  if (typeof value === 'object') {
    // Preserve Firestore FieldValue / Date / non-plain sentinel objects intact
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && proto !== Object.prototype) {
      return value;
    }

    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === undefined) continue;
      output[key] = stripUndefinedDeep(entry);
    }
    return output as T;
  }

  return value;
}

export function estimateUtf8Bytes(input: string): number {
  let bytes = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Estimates Firestore serialized document byte size with headroom for field paths
 * and Timestamp metadata.
 */
export function estimateFirestoreDocBytes(docObj: unknown): number {
  const safeJson = JSON.stringify(docObj, (_key, val) => {
    if (val !== null && typeof val === 'object') {
      const proto = Object.getPrototypeOf(val);
      if (proto !== null && proto !== Object.prototype) {
        return '__TIMESTAMP__';
      }
    }
    return val;
  });
  return estimateUtf8Bytes(safeJson || '{}') + 1024;
}

export function isImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

export function collectDataUrlEntries(
  value: unknown,
  path: Array<string | number> = [],
  acc: DataUrlLocation[] = []
): DataUrlLocation[] {
  if (isImageDataUrl(value)) {
    acc.push({ path, length: value.length });
    return acc;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectDataUrlEntries(item, [...path, index], acc);
    });
    return acc;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && proto !== Object.prototype) {
      return acc;
    }
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      collectDataUrlEntries(entry, [...path, key], acc);
    }
  }
  return acc;
}

export interface DataUrlBudgetTarget {
  path: Array<string | number>;
  maxLength: number;
}

/**
 * If a document exceeds `maxDocBytes`, computes per-image character budgets
 * proportional to current DataURL sizes (flooring at 18_000 chars so every image stays valid).
 */
export function computeProportionalDataUrlBudgets(
  docObj: unknown,
  maxDocBytes: number = DEFAULT_MAX_FIRESTORE_DOC_BYTES
): DataUrlBudgetTarget[] {
  const totalBytes = estimateFirestoreDocBytes(docObj);
  if (totalBytes <= maxDocBytes) {
    return [];
  }

  const entries = collectDataUrlEntries(docObj);
  if (entries.length === 0) {
    return [];
  }

  const totalDataUrlChars = entries.reduce((sum, item) => sum + item.length, 0);
  const nonImageBytes = Math.max(0, totalBytes - totalDataUrlChars);
  const availableImageChars = Math.max(
    entries.length * 18_000,
    maxDocBytes - nonImageBytes - entries.length * 256
  );

  const scale = Math.min(0.85, availableImageChars / Math.max(1, totalDataUrlChars));

  return entries
    .filter((entry) => entry.length > 24_000)
    .map((entry) => ({
      path: entry.path,
      maxLength: Math.max(18_000, Math.floor(entry.length * scale)),
    }));
}

export function getAtPath(obj: unknown, path: Array<string | number>): unknown {
  let curr: any = obj;
  for (const seg of path) {
    if (curr === null || curr === undefined) return undefined;
    curr = curr[seg];
  }
  return curr;
}

export function setAtPath(
  obj: unknown,
  path: Array<string | number>,
  nextValue: unknown
): void {
  if (!obj || typeof obj !== 'object' || path.length === 0) return;
  let curr: any = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const seg = path[i];
    if (curr[seg] === null || typeof curr[seg] !== 'object') return;
    curr = curr[seg];
  }
  curr[path[path.length - 1]] = nextValue;
}

/**
 * Extracts a clean, user-friendly Portuguese error message from raw Firestore JSON
 * `FirestoreErrorInfo` strings, Firebase SDK errors, Express JSON errors, or generic errors.
 */
export function formatSaveErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let coreMessage = raw;
  let pathInfo = '';

  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; path?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        coreMessage = parsed.error.trim();
      }
      if (typeof parsed.path === 'string' && parsed.path.trim()) {
        pathInfo = parsed.path.trim();
      }
    } catch {
      // Keep raw string
    }
  }

  const lower = coreMessage.toLowerCase();

  if (
    lower.includes('maximum size') ||
    lower.includes('exceeds the maximum') ||
    lower.includes('too large') ||
    lower.includes('payload too large') ||
    lower.includes('1048576')
  ) {
    return 'As imagens ou textos desta seção ultrapassam o limite de tamanho (1 MB). Reduza a quantidade ou o tamanho das fotos e tente novamente.';
  }

  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Limite diário de uso do banco de dados atingido (Quota exceeded). Tente novamente após a renovação diária.';
  }

  if (lower.includes('permission') || lower.includes('insufficient') || lower.includes('permission-denied')) {
    const ctx = pathInfo ? ` (${pathInfo})` : '';
    return `Permissão negada ao salvar no banco de dados${ctx}. Verifique se você entrou com a conta Google autorizada do proprietário.`;
  }

  if (lower.includes('unauthenticated') || lower.includes('sessão inválida') || lower.includes('token')) {
    return 'Sua sessão expirou. Saia e entre novamente com a conta Google do proprietário para salvar.';
  }

  if (lower.includes('offline') || lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Sem conexão com a internet ou servidor indisponível no momento. Verifique sua rede e tente novamente.';
  }

  if (lower.includes('unsupported field value') || lower.includes('invalid data')) {
    return `Dados inválidos ao salvar${pathInfo ? ` em ${pathInfo}` : ''}. Verifique campos obrigatórios ou valores numéricos.`;
  }

  if (coreMessage.trim()) {
    return coreMessage.trim();
  }

  return 'Não foi possível salvar as alterações. Tente novamente.';
}
