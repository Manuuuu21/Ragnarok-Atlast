const MAX_MAP_DIMENSION = 4096;
const FORBIDDEN_MAP_IDS = new Set(['__proto__', 'prototype', 'constructor']);
const MAP_ID_PATTERN = /^[\w@-]+$/;
const MAP_CACHE_LAYOUTS = [
  { headerSize: 8, nameSize: 12 }, // Standard rAthena struct main_header (4+2+2 pad) + MAP_NAME_LENGTH 12
  { headerSize: 6, nameSize: 12 }, // Packed struct main_header (4+2) + MAP_NAME_LENGTH 12
  { headerSize: 8, nameSize: 16 }, // Extended MAP_NAME_LENGTH 16 with padded main_header
  { headerSize: 6, nameSize: 16 }  // Extended MAP_NAME_LENGTH 16 with packed main_header
];

export const isMapNameTable = filename => /(?:^|[\\/])mapnametable\.txt$/i.test(filename);
export const isMapCache = filename => /(?:^|[\\/])[^\\/]*map_?cache[^\\/]*\.dat$/i.test(filename);
export const isMapSizesJson = filename => /(?:^|[\\/])map-sizes\.json$/i.test(filename);
export function isMapGat(filename) {
  const path = String(filename).replace(/\\/g, '/');
  return /\.gat$/i.test(path);
}
export function isMapBitmap(filename, folder = false) {
  const path = String(filename).replace(/\\/g, '/');
  return /\.bmp$/i.test(path) && (!folder || /(?:^|\/)map\//i.test(path));
}

function validateMapId(rawId, label = 'map code') {
  const id = String(rawId || '').toLowerCase();
  if (!MAP_ID_PATTERN.test(id) || FORBIDDEN_MAP_IDS.has(id)) {
    throw new Error(`Invalid ${label} ${rawId}.`);
  }
  return id;
}

function validateDimensions(width, height, id) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width > MAX_MAP_DIMENSION || height > MAX_MAP_DIMENSION) {
    throw new Error(`Map ${id}: invalid cell dimensions (${width}x${height}).`);
  }
}

// Only index the filename; BMP contents are not read, decoded, or embedded.
export function parseMapBitmap(filename) {
  const parts = String(filename).replace(/\\/g, '/').split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[:\x00-\x1f\x7f]/.test(part))) {
    throw new Error('Map bitmaps require a relative path without parent-directory segments.');
  }
  const match = parts.at(-1).match(/^([\w@-]+)\.bmp$/i);
  if (!match) throw new Error('Expected a map bitmap named <mapcode>.bmp.');
  const id = validateMapId(match[1]);
  const root = parts.findIndex(part => part.toLowerCase() === 'map');
  const image = parts.slice(root < 0 ? 0 : root + 1).join('/');
  return { kind: 'maps', entries: [{ id, name: id, image }], warnings: [] };
}

// GAT header is 14 bytes: "GRAT" (4) + version (2) + uint32 width (4) + uint32 height (4).
export function parseMapGatHeader(bytes, mapName = '') {
  const viewBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (viewBytes.byteLength < 14) throw new Error('Truncated GAT header (expected at least 14 bytes).');
  if (viewBytes[0] !== 0x47 || viewBytes[1] !== 0x52 || viewBytes[2] !== 0x41 || viewBytes[3] !== 0x54) {
    throw new Error('Invalid GAT signature (expected "GRAT").');
  }
  const view = new DataView(viewBytes.buffer, viewBytes.byteOffset, viewBytes.byteLength);
  const width = view.getUint32(6, true);
  const height = view.getUint32(10, true);
  validateDimensions(width, height, mapName || 'GAT');
  return { width, height };
}

export function parseMapGat(filename, buffer) {
  const parts = String(filename).replace(/\\/g, '/').split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[:\x00-\x1f\x7f]/.test(part))) {
    throw new Error('Map GAT files require a relative path without parent-directory segments.');
  }
  const match = parts.at(-1).match(/^([\w@-]+)\.gat$/i);
  if (!match) throw new Error('Expected a map GAT file named <mapcode>.gat.');
  const id = validateMapId(match[1]);
  const { width, height } = parseMapGatHeader(buffer, id);
  return { kind: 'maps', entries: [{ id, name: id, width, height }], warnings: [] };
}

function tryParseMapCacheLayout(bytes, view, fileSize, mapCount, { headerSize, nameSize }) {
  const entries = [];
  const decoder = new TextDecoder('ascii');
  let offset = headerSize;
  for (let i = 0; i < mapCount; i++) {
    if (offset + nameSize + 8 > bytes.byteLength) return null;
    const rawName = bytes.subarray(offset, offset + nameSize);
    const nul = rawName.indexOf(0);
    const nameSlice = nul >= 0 ? rawName.subarray(0, nul) : rawName;
    const rawText = decoder.decode(nameSlice).trim().replace(/\.gat$/i, '');
    const id = rawText.toLowerCase();
    if (!MAP_ID_PATTERN.test(id) || FORBIDDEN_MAP_IDS.has(id)) return null;
    const width = view.getUint16(offset + nameSize, true);
    const height = view.getUint16(offset + nameSize + 2, true);
    const compressedLength = view.getUint32(offset + nameSize + 4, true);
    if (width <= 0 || width > MAX_MAP_DIMENSION || height <= 0 || height > MAX_MAP_DIMENSION) return null;
    offset += nameSize + 8 + compressedLength;
    if (offset > bytes.byteLength) return null;
    entries.push({ id, name: id, width, height });
  }
  if (offset !== bytes.byteLength && offset !== fileSize) return null;
  return entries;
}

export function parseMapCache(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < 8) throw new Error('map_cache.dat is too small to contain a valid header.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fileSize = view.getUint32(0, true);
  const mapCount = view.getUint16(4, true);
  if (mapCount === 0) return { kind: 'maps', entries: [], warnings: ['No maps found in map_cache.dat.'] };
  for (const layout of MAP_CACHE_LAYOUTS) {
    const entries = tryParseMapCacheLayout(bytes, view, fileSize, mapCount, layout);
    if (entries) return { kind: 'maps', entries, warnings: [] };
  }
  throw new Error('Unrecognized or corrupted map_cache.dat format.');
}

export function parseMapSizesJson(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`Invalid map-sizes.json: ${error.message}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Expected map-sizes.json to be an object mapping map codes to { width, height }.');
  }
  const entries = [], warnings = [];
  for (const [key, value] of Object.entries(data)) {
    const id = validateMapId(key);
    if (!value || typeof value !== 'object') throw new Error(`Map ${id}: expected { width, height } object.`);
    const width = Number(value.width), height = Number(value.height);
    validateDimensions(width, height, id);
    entries.push({ id, name: id, width, height });
  }
  if (!entries.length) warnings.push('No map dimensions found in map-sizes.json.');
  return { kind: 'maps', entries, warnings };
}

// Client records are map.rsw#display name#. Export the map code as name;
// localized display labels are intentionally omitted from the generated data.
export function parseMapNames(text) {
  const entries = [], warnings = [];
  for (const [index, line] of text.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    if (!line.trim() || line.trimStart().startsWith('//')) continue;
    const match = line.match(/^\s*([\w@-]+\.rsw)\s*#([^#\r\n]*)#\s*(?:\/\/.*)?$/i);
    if (!match) throw new Error(`Line ${index+1}: invalid map name entry; expected map.rsw#Display name#.`);
    const rsw = match[1], id = validateMapId(rsw.slice(0, -4));
    entries.push({ id, name: id, rsw });
  }
  if (!entries.length) warnings.push('No map names found.');
  return { kind: 'maps', entries, warnings };
}

export function buildMapTable(parsed, warnings) {
  const maps = new Map();
  for (const file of parsed.filter(file => file.kind === 'maps')) {
    for (const entry of file.entries) {
      const previous = maps.get(entry.id);
      if (previous) {
        const overridden = ['rsw', 'image'].some(key => Object.hasOwn(previous, key) && Object.hasOwn(entry, key))
          || ['width', 'height'].some(key => Object.hasOwn(previous, key) && Object.hasOwn(entry, key) && previous[key] !== entry[key]);
        if (overridden) {
          warnings.push(`${file.name}: map ${entry.id} overrides an earlier map entry.`);
        }
      }
      maps.set(entry.id, { ...previous, ...entry, sources: [...new Set([...(previous?.sources || []), file.name])] });
    }
  }
  return Object.fromEntries([...maps].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}
