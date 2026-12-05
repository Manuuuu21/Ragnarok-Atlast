const dangerous = new Set(['__proto__', 'prototype', 'constructor']);
const normalize = path => String(path).replace(/\\/g, '/');

// Non-NPC sprite constants/IDs used for invisible warps, triggers, and controller scripts.
const DUMMY_SPRITES = new Set(['-1', 'FAKE_NPC', 'FAKENPC', '45', 'WARPNPC', '139', 'HIDDEN_WARP_NPC', '32767', 'INVISIBLE']);
// Named clickable objects (books, signs, doors) that use invisible sprites and have no GIF.
const NO_SPRITE_NPCS = new Set(['111', 'HIDDEN_NPC', '844', 'CLEAR_NPC']);

// Keep line numbers and quoted strings intact while removing script comments.
function uncomment(text) {
  return text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    token => token.startsWith('"') ? token : token.replace(/[^\r\n]/g, ' '));
}

export function isExcludedFolderTxt(path) {
  const normalized = normalize(path);
  return /(?:^|\/)(?:readme|license|changelog|export-report|guide|map_index|status_disabled|skill_damage_db|skill_changematerial_db)\.txt$/i.test(normalized)
    || /table\.txt$/i.test(normalized)
    || /(?:^|\/)db\/(?!import\/)/i.test(normalized);
}

export function hasMonsterSpawnLines(text) {
  let depth = 0;
  for (const line of uncomment(text.replace(/^\uFEFF/, '')).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (depth === 0 && /^\S+\s+(?:boss_monster|monster)\s/.test(trimmed)) return true;
    const code = line.replace(/"(?:\\.|[^"\\])*"/g, '""');
    for (const char of code) {
      if (char === '{') depth++;
      else if (char === '}') depth = Math.max(0, depth - 1);
    }
  }
  return false;
}

function classifyNpcKeyword(keyword) {
  const lower = keyword.trim().toLowerCase();
  if (/^script(?:\([^)]*\))?$/.test(lower)) return 'script';
  if (/^duplicate\(.+\)$/.test(lower)) return 'duplicate';
  if (['shop', 'cashshop', 'itemshop', 'pointshop', 'marketshop', 'barter'].includes(lower)) return lower;
  return null;
}

function displayNameOf(scriptName) {
  return scriptName.split('::')[0].split('#')[0].trim();
}

function gifFilename(spriteName) {
  const base = String(spriteName).split(/[\\/]/).pop().replace(/\.(?:spr|act|gif)$/i, '');
  if (!base) return null;
  // Preserve non-ASCII bytes while lowercasing ASCII to match GRF npc/ sprite filenames.
  return `${base.replace(/[A-Z]/g, letter => letter.toLowerCase())}.gif`;
}

export function parseNpcScripts(text) {
  const entries = [], warnings = [];
  let depth = 0, skippedHidden = 0;
  for (const line of uncomment(text.replace(/^\uFEFF/, '')).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (depth === 0 && trimmed && trimmed.includes('\t')) {
      const parts = trimmed.split(/\t+/);
      if (parts.length >= 4) {
        const locPart = parts[0].trim();
        const type = classifyNpcKeyword(parts[1]);
        if (type && locPart !== '-' && locPart.toLowerCase() !== 'function') {
          const locFields = locPart.split(',').map(value => value.trim());
          const location = (locFields[0] || '').toLowerCase();
          const xRaw = locFields[1] || '', yRaw = locFields[2] || '', facingRaw = locFields[3];
          const scriptName = parts[2].trim();
          const spriteToken = parts[3].split(',')[0].replace(/\{.*$/, '').trim();
          const validLocation = locFields.length >= 3 && locFields.length <= 5 && /^[\w@-]+$/.test(location) && !dangerous.has(location)
            && /^\d+$/.test(xRaw) && /^\d+$/.test(yRaw)
            && (facingRaw === undefined || facingRaw === '' || /^\d+$/.test(facingRaw));
          const validSprite = /^(?:-1|\d+|[A-Za-z0-9_]+)$/.test(spriteToken);
          if (validLocation && validSprite && scriptName) {
            const name = displayNameOf(scriptName);
            if (!name || DUMMY_SPRITES.has(spriteToken.toUpperCase())) {
              skippedHidden++;
            } else {
              const x = Number(xRaw), y = Number(yRaw);
              const facing = facingRaw !== undefined && facingRaw !== '' ? Number(facingRaw) : undefined;
              const npcid = /^\d+$/.test(spriteToken) ? Number(spriteToken) : spriteToken;
              if (Number.isSafeInteger(x) && Number.isSafeInteger(y) && (typeof npcid !== 'number' || Number.isSafeInteger(npcid))) {
                entries.push({ location, x, y, ...(facing !== undefined ? { facing } : {}), name, scriptName, npcid, type });
              }
            }
          }
        }
      }
    }
    const code = line.replace(/"(?:\\.|[^"\\])*"/g, '""');
    for (const char of code) {
      if (char === '{') depth++;
      else if (char === '}') depth = Math.max(0, depth - 1);
    }
  }
  return { kind: 'npcs', entries, warnings, skippedHidden };
}

export function buildNpcTable(parsed, npcMappings, warnings) {
  const npcFiles = parsed.filter(file => file.kind === 'npcs');
  if (!npcFiles.length) return Object.create(null);
  const byId = npcMappings?.byId || new Map();
  const byConstant = npcMappings?.byConstant || new Map();
  const npcs = new Map();
  let overrides = 0, unmappedNumeric = 0, skippedHidden = 0, filesWithNpcs = 0;

  for (const file of npcFiles) {
    skippedHidden += file.skippedHidden || 0;
    if (file.entries.length) filesWithNpcs++;
    for (const entry of file.entries) {
      const id = `${entry.location}:${entry.x},${entry.y}:${entry.scriptName}`;
      const previous = npcs.get(id);
      if (previous) {
        overrides++;
        if (overrides <= 10) warnings.push(`${file.name}: NPC ${id} overrides an earlier definition.`);
      }
      const record = {
        id,
        name: entry.name,
        scriptName: entry.scriptName,
        location: entry.location,
        x: entry.x,
        y: entry.y,
        ...(entry.facing !== undefined ? { facing: entry.facing } : {}),
        npcid: entry.npcid,
        type: entry.type,
        sources: [...new Set([...(previous?.sources || []), file.name])]
      };

      const upperId = String(entry.npcid).toUpperCase();
      if (!NO_SPRITE_NPCS.has(upperId)) {
        if (typeof entry.npcid === 'number') {
          const mapping = byId.get(entry.npcid);
          if (mapping) {
            record.spriteId = entry.npcid;
            record.spriteName = mapping.spriteName;
            const gif = gifFilename(mapping.spriteName);
            if (gif) record.gif = gif;
            record.sources = [...new Set([...record.sources, ...mapping.sources])];
          } else {
            unmappedNumeric++;
          }
        } else {
          const constantKey = upperId.replace(/^JT_/, '');
          const mapping = byConstant.get(constantKey);
          if (mapping) {
            if (mapping.id !== undefined) record.spriteId = mapping.id;
            if (mapping.spriteName) {
              record.spriteName = mapping.spriteName;
              const gif = gifFilename(mapping.spriteName);
              if (gif) record.gif = gif;
            } else {
              const gif = gifFilename(constantKey);
              if (gif) record.gif = gif;
            }
            record.sources = [...new Set([...record.sources, ...mapping.sources])];
          } else {
            const gif = gifFilename(constantKey);
            if (gif) record.gif = gif;
          }
        }
      }
      npcs.set(id, record);
    }
  }

  if (overrides > 10) warnings.push(`${overrides - 10} additional duplicate NPC definitions overrode earlier entries.`);
  if (!npcs.size) {
    warnings.push(`NPC import: scanned ${npcFiles.length} script file${npcFiles.length === 1 ? '' : 's'} and found no placed NPC declarations.`);
    return Object.create(null);
  }
  const emptyFiles = npcFiles.length - filesWithNpcs;
  if (emptyFiles || skippedHidden) {
    const details = [];
    if (emptyFiles) details.push(`${emptyFiles} file${emptyFiles === 1 ? '' : 's'} had no placed NPCs (such as warps, mapflags, or functions)`);
    if (skippedHidden) details.push(`${skippedHidden} invisible/warp/dummy trigger declarations skipped`);
    warnings.push(`NPC import: extracted ${npcs.size} NPCs from ${filesWithNpcs} of ${npcFiles.length} script files (${details.join('; ')}).`);
  }
  if (unmappedNumeric) {
    warnings.push(`${unmappedNumeric} NPC${unmappedNumeric === 1 ? '' : 's'} use numeric sprite IDs without a client mapping. Add npcidentity.lub and jobname.lub to resolve their spriteName and gif filenames.`);
  }

  const sorted = [...npcs.values()].sort((a, b) =>
    a.location.localeCompare(b.location) || a.x - b.x || a.y - b.y || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  );
  const out = Object.create(null);
  for (const record of sorted) out[record.id] = record;
  return out;
}
