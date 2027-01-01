// "Download everything": one zip with what the signed-in person can see, made in the browser. Loaded only when somebody asks for it.
const enc = new TextEncoder(), low = (s) => String(s ?? '').trim().toLowerCase();
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (u) => { let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function zip(files, type) { // [{ path, data: text or bytes }], stored as they are, because photos do not get smaller
  const now = new Date(), day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), out = [], list = [];
  let at = 0;
  for (const f of files) {
    const name = enc.encode(f.path), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, sum = crc(data);
    const head = (n, central) => { const v = new DataView(new ArrayBuffer(n)); let i = 0; const s = (x) => { v.setUint16(i, x, true); i += 2; }, l = (x) => { v.setUint32(i, x, true); i += 4; };
      l(central ? 0x02014b50 : 0x04034b50); if (central) s(20); s(20); s(0x800); s(0); s(time); s(day); l(sum); l(data.length); l(data.length); s(name.length); s(0); if (central) { s(0); s(0); s(0); l(0); l(at); } return new Uint8Array(v.buffer); };
    list.push(head(46, true), name); out.push(head(30, false), name, data); at += 30 + name.length + data.length;
  }
  const size = list.reduce((n, x) => n + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...out, ...list, new Uint8Array(end.buffer)], { type });
}

// ---------- a workbook with one sheet for each table ----------
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const col = (n) => (n > 25 ? col(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
function cell(v, ref) { // dates and numbers as such, so that they sort and add up. "~640" stays an estimate to the eye
  const d = v.match(/^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?$/), n = v.match(/^(~?)(-?\d{1,12}(?:\.\d+)?)$/);
  if (d) return `<c r="${ref}" s="${d[4] ? 3 : 2}"><v>${Date.UTC(d[1], d[2] - 1, d[3], d[4] ?? 0, d[5] ?? 0) / 864e5 + 25569}</v></c>`;
  if (n) return `<c r="${ref}"${n[1] ? ' s="4"' : ''}><v>${Number(n[2])}</v></c>`;
  return v ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>` : '';
}
export async function workbook(sheets) { // [{ name, rows: [[text]] }], the first row being the headings
  const used = new Set(), names = sheets.map((s) => { const base = s.name.replace(/[\\/?*[\]:']/g, ' ').slice(0, 28).trim(); let name = base; for (let n = 2; used.has(low(name)); n++) name = base + ' ' + n; used.add(low(name)); return name; });
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const sheet = ({ rows }) => { const wide = rows[0].map((_, i) => Math.min(60, Math.max(...rows.map((r) => (r[i] ?? '').length)) + 3));
    return `${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => (y ? cell(v, col(x) + (y + 1)) : `<c r="${col(x)}1" s="1" t="inlineStr"><is><t>${xml(v)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`; };
  const files = [
    { path: '[Content_Types].xml', data: `${X}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { path: '_rels/.rels', data: `${X}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { path: 'xl/workbook.xml', data: `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { path: 'xl/_rels/workbook.xml.rels', data: `${X}<Relationships xmlns="${P}relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>` },
    { path: 'xl/styles.xml', data: `${X}<styleSheet xmlns="${M}"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/><numFmt numFmtId="166" formatCode="&quot;~&quot;0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    ...sheets.map((s, i) => ({ path: `xl/worksheets/sheet${i + 1}.xml`, data: sheet(s) })),
  ];
  return new Uint8Array(await zip(files).arrayBuffer());
}

// ---------- notes as people read them ----------
const words = (s) => s.replace(/!\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, 'Photo: $1').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<br\s*\/?>/gi, ', ').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\\\|/g, '|');
export function tables(text) { // every table with rows in it: [{ title, rows }], where title is the heading above it
  const out = [], all = text.split(/\r?\n/).map((l) => l.replace(/^\s*>\s?/, '')), cells = (l) => (/^\s*\|/.test(l ?? '') ? l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => words(c).trim()) : null);
  let title = '';
  for (let i = 0; i < all.length; i++) {
    const h = all[i].match(/^#{1,6}\s+(.*)/); if (h) title = h[1].trim();
    const head = cells(all[i]); if (!head || !cells(all[i + 1])?.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    const rows = [head]; for (i += 2; cells(all[i]); i++) rows.push(cells(all[i])); i--;
    const keep = head.map((c, n) => c || rows.some((r) => r[n])), slim = rows.map((r) => keep.flatMap((k, n) => (k ? [r[n] ?? ''] : []))).filter((r, n) => !n || r.some(Boolean));
    if (slim.length > 1) out.push({ title, rows: slim });
  }
  return out;
}
export function read(text, name = '') { // a note as plain text, with its properties as lines at the top
  const top = text.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n?/), props = [];
  for (const l of top?.[1].split(/\r?\n/) ?? []) { const item = l.match(/^\s+-\s+(.*)/), p = l.match(/^([^:\s][^:]*):\s*(.*)$/); if (item && props.length) props.at(-1)[1] += (props.at(-1)[1] ? ', ' : '') + item[1]; else if (p) props.push([p[1], p[2].replace(/^(["'])(.*)\1$/, '$2')]); }
  const bare = (l) => /^\s*$/.test(l), body = text.slice(top?.[0].length ?? 0).replace(/^\s*>?\s*```[\s\S]*?^\s*>?\s*```\s*$/gm, '').split(/\r?\n/).map((l) => l.replace(/^\s*>\s?/, '')).filter((l) => !/^\s*(\[!|insert image\s*$|---\s*$)/.test(l) && low(l.replace(/^#+/, '')) !== (low(name) || '-'))
    .filter((l, i, a) => { if (!/^#{4,6}\s/.test(l)) return true; const next = a.slice(i + 1).find((x) => !bare(x)); return next && !/^#/.test(next); }) // a heading with nothing under it
    .map((l) => words(l).replace(/^#{1,3}\s+(.*)/, (_, t) => '\n' + t.toUpperCase()).replace(/^#{4,6}\s+/, '\n').replace(/^(\s*)[-*+] \[( |x)\] /i, (_, s, x) => s + (x === ' ' ? '[ ] ' : '[x] ')));
  return (props.filter(([, v]) => v).map(([k, v]) => k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v).join('\n') + '\n\n' + body.join('\n')).replace(/\n{3,}/g, '\n\n').trim().replace(/\n/g, '\r\n') + '\r\n';
}
export function hush(text, me) { // a surprise dinner of somebody else stays one, also in here, and the budget is only for the two who share it
  let part = ''; return text.split('\n').filter((l) => { const h = l.match(/^##\s+(.*)/); if (h) part = low(h[1]); if (part === 'budget') return ['ryan', 'micaela'].includes(low(me)); const s = part === 'surprises' && l.match(/^\s*[-*]?\s*\d{4}-\d\d-\d\d:\s*([^,]+),/); return !s || low(s[1]) === low(me); }).join('\n');
}

export async function pack({ call, key, me, tell }) { // { blob, name, recipes, photos, missing }
  tell('Reading the recipes and lists');
  const { readWeeks, daysOf, iso } = await import('./dates.js'), { readPlan } = await import('./vault.js');
  const got = await call({ action: 'sync', key, have: {} }), notes = got.files.map((f) => ({ ...f, text: f.kind === 'people' ? hush(f.text, me) : f.text }));
  const owner = new Map([['abby', 'Abby'], ['leandre', 'Leandre'], ['micaela', 'Micaela'], ...(got.people ?? []).map((p) => [p.slug, p.name])]), whose = (kind) => owner.get(kind.split('-')[1]) ?? '';
  const files = [], used = new Set(), safe = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/[. ]+$/, '') || 'Untitled';
  const add = (folder, name, end, data) => { let path = `${folder}${safe(name)}${end}`; for (let n = 2; used.has(low(path)); n++) path = `${folder}${safe(name)} ${n}${end}`; used.add(low(path)); files.push({ path, data }); };
  const recipes = notes.filter((n) => /^recipe(-|$)/.test(n.kind)), lists = notes.filter((n) => !recipes.includes(n)), sheets = [], today = iso(new Date());

  for (const r of recipes) { const o = whose(r.kind), name = o && low(r.name).endsWith(` (${low(o)})`) ? r.name.slice(0, -o.length - 3) : r.name; add(`Recipes/${o || 'Ryan and Micaela'}/`, name, '.txt', name + '\r\n\r\n' + read(r.text, name)); }
  for (const p of lists.filter((n) => /^plan(-|$)/.test(n.kind))) { // the week in the plan has day names only. Here it joins the dated weeks
    const w = readWeeks(lists.find((n) => n.kind === p.kind.replace('plan', 'weeks'))?.text ?? ''), plan = readPlan(p.text) ?? [], rows = new Map([...w.days].map(([d, x]) => [d, [d, x.name, x.said]]));
    for (const d of daysOf(0, { plan, weeks: w, today })) if (d.name) rows.set(d.date ?? d.day, [d.date ?? d.day, d.name, rows.get(d.date)?.[2] ?? '']);
    if (rows.size) sheets.push({ name: 'Dinners planned ' + whose(p.kind), rows: [['Date', 'Dinner', 'Cooked'], ...[...rows.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1))] });
  }
  for (const n of lists) {
    if (/^(plan|weeks)(-|$)/.test(n.kind)) continue;
    const found = tables(n.text); for (const t of found) sheets.push({ name: found.length > 1 && t.title ? (/^goals/.test(n.kind) && t.title !== 'Weight' ? 'Goals ' : '') + t.title : n.name, rows: t.rows });
    if (!found.length) { const text = read(n.text).trim(); if (text) add('Lists/', n.name === 'Master Shopping List' ? 'Shopping List' : n.name, '.txt', text + '\r\n'); }
  }
  if (sheets.length) add('', 'Plans, history and meals', '.xlsx', await workbook(sheets));

  const names = new Map(); for (const n of notes) for (const m of n.text.matchAll(/\[\[([^\]|#]+\.(?:jpe?g|png|webp|gif))/gi)) { const name = m[1].split('/').pop().trim(); names.set(low(name), name); }
  const all = [...names.values()]; let done = 0, missing = 0;
  const fetchAll = async (part) => { let r = { images: {} }; for (let n = 0; ; n++) try { r = await call({ action: 'images', key, names: part }); break; } catch (e) { if (n > 1) throw e; await new Promise((d) => setTimeout(d, 1500)); }
    const lack = part.filter((n) => !r.images[n]?.data); if (lack.length) Object.assign(r.images, (await call({ action: 'images', key, names: lack, small: true })).images);
    for (const n of part) { const p = r.images[n]; if (!p?.data) { missing++; continue; } const raw = atob(p.data), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i); const dot = n.lastIndexOf('.'); add('Photos/', n.slice(0, dot), n.slice(dot), u); }
    done += part.length; tell(`Photos: ${done} of ${all.length}`); };
  const parts = []; for (let i = 0; i < all.length; i += 6) parts.push(all.slice(i, i + 6));
  tell(`Photos: 0 of ${all.length}`); await Promise.all([0, 1, 2].map(async () => { while (parts.length) await fetchAll(parts.shift()); }));

  for (const n of notes) add('Originals/' + (recipes.includes(n) ? 'Recipes/' : ''), n.name, '.md', n.text);
  files.unshift({ path: 'Read me.txt', data: [`Dinners, saved for ${me} on ${today}.`, '', 'Recipes: every recipe as a text file.', 'Photos: the photos of the recipes and of dinners you cooked.', 'Plans, history and meals.xlsx: opens in Excel, Google Sheets or Numbers. One sheet for each list.', 'Lists: the lists that are not tables, such as the shopping list and dinner ideas.', 'Originals: the notes exactly as the site keeps them. These are the ones to use to put everything back.', '', ...(missing ? [`Photos that could not be found: ${missing}.`, ''] : []), 'It holds what you can see on the site, and nothing of what others keep to themselves.'].join('\r\n') });
  tell('Making the file'); return { blob: zip(files, 'application/zip'), name: `Dinners ${today}.zip`, recipes: recipes.length, photos: all.length - missing, missing };
}
