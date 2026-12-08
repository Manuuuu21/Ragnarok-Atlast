<?php
require __DIR__ . '/includes/builder-session.php';
$saveToken = builder_save_token();
header('Cache-Control: no-store');
require __DIR__ . '/includes/layout.php';
page_start('Data builder','builder.php');
?>
<input type="hidden" id="builder-save-token" value="<?= htmlspecialchars($saveToken, ENT_QUOTES, 'UTF-8') ?>">
<section class="page-intro"><div><p class="eyebrow">WORKSPACE / DATA BUILDER</p><h1>From server files to searchable data.</h1><p>Combine Renewal databases, client descriptions, map names, and NPC scripts. Export clean JavaScript tables, ready for your website.</p></div><span class="format-label">YAML + LUA + TXT → JS</span></section>
<div class="workspace-grid">
<section class="panel"><div class="panel-heading"><h2><span class="step">01</span> Source files</h2><span id="file-count" class="muted">No files selected</span></div>
<div id="source-drop-zone" class="upload-zone" aria-labelledby="source-drop-title"><span class="drop-overlay" aria-hidden="true">Drop files or folders to add sources</span><span class="upload-symbol">↥</span><h3 id="source-drop-title">Bring your database together</h3><p>Select iteminfo.lua, item_db_equip.yml, item_db_usable.yml,<br>item_db_etc.yml, mob_db.yml, and your custom overrides.<br>Add num2cardillustnametable.txt for card illustration filenames.<br>Select your <strong>map/</strong> BMP folder, <strong>mapnametable.txt</strong>, or <strong>map_cache.dat</strong> / <strong>.gat</strong> for <strong>map-data.js</strong>,<br>or your <strong>npc/</strong> folders / script <strong>.txt</strong> files to create <strong>npc-data.js</strong>.</p><div class="actions"><label class="button primary file-label">Choose files<input id="data-files" type="file" multiple accept=".lua,.lub,.yml,.yaml,.txt,.conf,.bmp,.dat,.gat,.json" aria-label="Choose files"></label><label class="button file-label">Choose folder<input id="data-folder" type="file" multiple webkitdirectory aria-label="Choose folder"></label></div><small>Text Lua, rAthena YAML, NPC scripts, monster spawns, card mappings, map BMPs, map_cache.dat / GAT sizes, map names, and legacy TXT · up to 64 MB per file</small><p id="source-upload-status" class="upload-status" role="status">Drag files or folders here, or use the buttons above.</p></div>
<section id="upload-checklist" class="upload-checklist" aria-labelledby="upload-checklist-title">
<h3 id="upload-checklist-title">Upload checklist</h3>
<p id="upload-checklist-summary" class="checklist-summary" role="status" aria-live="polite" aria-atomic="true">Select files to check for missing uploads.</p>
<div id="upload-checklist-groups"></div>
<p class="hint">Check the data sets you want to build. Missing guide files are reminders; partial builds are allowed. Selection is checked by filename; file contents are checked when you build.</p>
<p class="hint"><code>scripts_monsters.conf</code> is optional. It lists enabled spawn files; it does not upload them. Select the <code>mob/</code> or <code>mobs/</code> folder too. Without the config, all selected spawn TXT files are used. With it, missing referenced files are reported after building.</p>
</section>
<div class="toolbar"><label>Default text encoding <select id="encoding"><option value="auto">Auto (UTF-8 / legacy)</option></select></label><button id="clear-files" class="text-button">Clear files</button></div>
<p class="hint">Auto reads each file separately, trying UTF-8 first and reporting any legacy fallback. If text looks garbled, set the correct encoding next to that file. Your Lua and YAML files can use different encodings.</p>
<p class="hint">For Lua/LUB and num2cardillustnametable.txt, Auto reads legacy bytes as Western (Windows-1252). All Korean text in parsed Lua fields is converted to its CP949 bytes displayed as Western filename characters, including Unicode sources and explicit Korean decoding. This is filename conversion, not English translation.</p>
<p class="hint">Files merge from top to bottom. Put custom overrides last. Nested maps merge; lists such as drops are replaced. Include referenced files explicitly.</p>
<p id="builder-save-hint" class="hint">Direct saving is enabled by default. Change it in <strong>Settings</strong>. A successful build saves each populated table to <code>search-app/lib/</code>, replacing its previous file. Empty tables leave existing files untouched. Downloads remain available.</p>
<p class="hint">For <code>map-data.js</code>, use <strong>Choose folder</strong> to select your <code>map/</code> folder containing <code>&lt;mapname&gt;.bmp</code> files, then click <strong>Build data tables</strong> and <strong>Download map-data.js</strong>. For example, <code>prontera.bmp</code> creates <code>id: "prontera", name: "prontera", image: "prontera.bmp"</code>. Only filenames are indexed; keep the BMP images on your website separately. A parent folder containing <code>map/</code> or individually selected BMPs also work.</p>
<p class="hint">You can also import <code>mapnametable.txt</code> alone or together with the BMPs, and add one or more rAthena <code>map_cache.dat</code> files (e.g. <code>db/map_cache.dat</code> and <code>db/import/map_cache.dat</code>), client <code>.gat</code> files, or GRF Extractor’s <code>map/map-sizes.json</code> to include exact map <code>width</code> and <code>height</code> for NPC coordinate markers in Data Search. Matching map codes merge top to bottom.</p>
<p class="hint">For monster artwork, add text/decompiled <code>npcidentity.lub</code> and <code>jobname.lub</code> from your client alongside <code>mob_db.yml</code>. The builder joins client IDs to sprite filenames and exports <code>spriteName</code> and <code>gif</code> in monster-data.js. NPC identity alone contains IDs, not filenames. Convert the matching ACT/SPR pairs to GIFs in Sprite studio.</p>
<p class="hint">For spawn maps and quantities, choose your server’s <code>npc/re</code> folder, then add <code>db/re/mob_db.yml</code>. All <code>mobs/**/*.txt</code> files are read; <code>scripts_monsters.conf</code> limits counts to enabled files. Selecting only the <code>mobs</code> folder imports every selected spawn file. Exports include <code>spawns: [{ map: "prt_fild01", count: 42, spawnTime: { baseSeconds: 5, randomSeconds: null } }]</code> per matching monster. Timing is in seconds; <code>null</code> means omitted in the source. The random delay is added to the base delay. Server timing settings are not applied. Counts combine static declarations per map and timing; script-controlled events and live populations are not evaluated.</p>
<p class="hint">For <code>npc-data.js</code>, use <strong>Choose folder</strong> (or drag and drop) to select your server’s <code>npc/</code> folder, a subfolder like <code>npc/cities/</code>, or individual NPC script <code>.txt</code> files. Placed <code>script</code>, <code>duplicate</code>, and shop declarations are parsed for <code>location</code>, <code>x</code>, <code>y</code>, <code>name</code>, and <code>npcid</code> (ignoring <code>pre-re/</code>, floating scripts, warps, and invisible dummy triggers). Add text <code>npcidentity.lub</code> and <code>jobname.lub</code> to resolve numeric sprite IDs (such as <code>84</code>) into <code>spriteName</code> and <code>gif</code> filenames matching the <code>npc/</code> GIFs exported by GRF Extractor.</p>
<ol id="source-list" class="source-list"></ol>
<div class="panel-bottom actions"><button id="build" class="button primary" disabled>Build data tables <span>→</span></button><span id="build-status" role="status">Select files to begin.</span></div>
</section>
<aside class="panel"><div class="panel-heading"><h2><span class="step">02</span> Export & inspect</h2></div><div class="panel-body"><div class="count-grid builder-counts"><div><strong id="item-count">0</strong><span>Items</span></div><div><strong id="monster-count">0</strong><span>Monsters</span></div><div><strong id="map-count">0</strong><span>Maps</span></div><div><strong id="npc-count">0</strong><span>NPCs</span></div></div><p>Items and monsters use numeric IDs. Maps use the map code for both id and name. NPCs export location, coordinates, display name, and sprite ID.</p><pre class="code-sample">const itemDATA = {
  "501": {
    id: 501,
    name: "…",
    server: { /* stats */ },
    client: { /* descriptions */ }
  }
};

const mapDATA = {
  "prontera": {
    id: "prontera",
    name: "prontera",
    image: "prontera.bmp",
    width: 312,
    height: 384,
    sources: ["map/prontera.bmp", "db/map_cache.dat"]
  }
};

const npcDATA = {
  "alberta:97,51:Fabian": {
    id: "alberta:97,51:Fabian",
    name: "Fabian",
    location: "alberta",
    x: 97,
    y: 51,
    npcid: 84,
    gif: "4_m_02.gif"
  }
};</pre><div class="stack"><button id="export-items" class="button" disabled>Download item-data.js</button><button id="export-monsters" class="button" disabled>Download monster-data.js</button><button id="export-maps" class="button" disabled>Download map-data.js</button><button id="export-npcs" class="button" disabled>Download npc-data.js</button><button id="export-data-zip" class="button primary" disabled>Download tables as ZIP</button></div><p class="hint">The ZIP includes each nonempty table and the import report. Add the generated JavaScript files to your website.</p></div></aside>
</div>
<section class="panel report-panel"><div class="panel-heading report-heading"><span class="terminal-prompt" aria-hidden="true">&gt;_</span><h2 class="report-title">Import report</h2><span class="muted">Errors, overrides &amp; missing references</span></div><div id="import-report" class="panel-body report-output" role="status" tabindex="0" aria-label="Import report output">Your import report will appear here. Files containing unsupported expressions are reported, never executed.</div></section>
<?php page_end('builder.js'); ?>
