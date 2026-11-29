/**
 * Events & badges (2026-11-29) — reading a delegate list in the browser (the file itself is never
 * uploaded): Excel, CSV, or rows pasted from a spreadsheet; guessing which column is which; and the
 * same checks the server makes (server/src/services/events/rows.ts).
 */
export type Field = 'name' | 'firstName' | 'lastName' | 'email' | 'phone' | 'company' | 'role' | 'nationalId' | 'ignore';
export interface Row { key: string; name: string; email?: string | null; phone?: string | null; company?: string | null; role?: string | null; nationalId?: string | null }
export interface Problem { key: string; code: string; message: string; otherKey?: string }
export interface Sheet { headers: string[]; body: string[][]; source: string; hadHeader: boolean }

export const FIELD_LABEL: Record<Field, string> = { name: 'Full name', firstName: 'First name', lastName: 'Last name', email: 'Email', phone: 'Phone', company: 'Company', role: 'Role (Speaker, VIP…)', nationalId: 'ID number', ignore: 'Leave out' };
export const MAX_ROWS = 5000;

const GUESS: [RegExp, Field][] = [
  [/^(e-?mail|emailaddress|mail)/, 'email'], [/^(first|given|fore)name|^first$/, 'firstName'], [/^(last|sur|family|second|other)names?$|^surname/, 'lastName'],
  [/^(full)?names?$|^(full|delegate|participant|attendee|guest|member|student)s?(full)?names?|^(delegate|participant|attendee|guest)s?$/, 'name'], [/phone|mobile|^tel|cell|msisdn|whatsapp/, 'phone'],
  [/company|organi[sz]ation|employer|institution|firm|affiliation/, 'company'], [/^role|badgerole|category|delegatetype|^type$/, 'role'], [/^(national)?id(no|number)?$|passport|nationalid/, 'nationalId'],
];
const squeeze = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
export function guessField(header: string): Field { const h = squeeze(header); return GUESS.find(([re]) => re.test(h))?.[1] ?? 'ignore'; }

const cell = (v: unknown): string => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).replace(/\u00a0/g, ' ').trim();
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/** A table → headers and rows. Title lines above the real header are skipped; a sheet without a header still works. */
export function toSheet(table: unknown[][], source: string): Sheet {
  const rows = table.map((r) => r.map(cell)).filter((r) => r.some(Boolean));
  if (!rows.length) return { headers: [], body: [], source, hadHeader: false };
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '');
  const score = (r: string[]) => (r.some((c) => EMAIL_LIKE.test(c)) ? 0 : r.filter((c) => guessField(c) !== 'ignore').length);
  let at = -1;
  for (let i = 0; i < Math.min(10, rows.length); i += 1) if (score(rows[i]!) >= 1 && (at < 0 || score(rows[i]!) > score(rows[at]!))) at = i;
  if (at >= 0) return { headers: pad(rows[at]!).map((h, i) => h || `Column ${i + 1}`), body: rows.slice(at + 1).map(pad), source, hadHeader: true };
  return { headers: Array.from({ length: width }, (_, i) => `Column ${i + 1}`), body: rows.map(pad), source, hadHeader: false };
}

/** Which column is which: by header, then (no header) by what is in it. Each field is used once. */
export function guessColumns(sheet: Sheet): Field[] {
  const used = new Set<Field>();
  const out = sheet.headers.map((h) => { const f = sheet.hadHeader ? guessField(h) : 'ignore'; if (f === 'ignore' || used.has(f)) return 'ignore'; used.add(f); return f; });
  const share = (i: number, re: RegExp) => { const vals = sheet.body.slice(0, 50).map((r) => r[i] ?? '').filter(Boolean); return vals.length ? vals.filter((v) => re.test(v)).length / vals.length : 0; };
  const fill = (f: Field, test: (i: number) => boolean) => { if (used.has(f)) return; const i = out.findIndex((x, k) => x === 'ignore' && test(k)); if (i >= 0) { out[i] = f; used.add(f); } };
  fill('email', (i) => share(i, EMAIL_LIKE) > 0.6);
  fill('phone', (i) => share(i, /^\+?\d[\d\s()-]{7,}$/) > 0.6);
  if (!used.has('firstName')) fill('name', (i) => (sheet.hadHeader ? /name/i.test(sheet.headers[i]!) : true) && share(i, /^[^\d@]{3,}$/) > 0.7);
  return out;
}

export function buildRows(sheet: Sheet, cols: Field[], batch: string): Row[] {
  const get = (r: string[], f: Field) => { const i = cols.indexOf(f); return i >= 0 ? (r[i] ?? '').trim() : ''; };
  return sheet.body.map((r, i) => ({
    key: `${batch}-${i}`, name: get(r, 'name') || [get(r, 'firstName'), get(r, 'lastName')].filter(Boolean).join(' '), email: get(r, 'email') || null, phone: get(r, 'phone') || null, company: get(r, 'company') || null, role: get(r, 'role') || null, nationalId: get(r, 'nationalId') || null,
  })).filter((r) => r.name || r.email || r.phone);
}

/** CSV or pasted cells: tabs from a spreadsheet, otherwise commas or semicolons; quoted cells may hold them. */
export function parseText(text: string): string[][] {
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const firstLine = clean.slice(0, clean.indexOf('\n') < 0 ? undefined : clean.indexOf('\n'));
  const sep = clean.includes('\t') ? '\t' : (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const out: string[][] = []; let row: string[] = []; let cur = ''; let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (quoted) { if (ch === '"') { if (clean[i + 1] === '"') { cur += '"'; i += 1; } else quoted = false; } else cur += ch; continue; }
    if (ch === '"' && !cur.trim()) { quoted = true; cur = ''; } else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); out.push(row); row = []; cur = ''; } else cur += ch;
  }
  row.push(cur); out.push(row);
  return out;
}

export async function readFile(file: File): Promise<Sheet> {
  if (file.size > 10 * 1024 * 1024) throw new Error('This file is over 10 MB. Keep only the delegate list in it.');
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) {
    const { default: read } = await import('read-excel-file/browser');
    let sheets: { sheet: string; data: unknown[][] }[];
    try { sheets = await read(file) as unknown as { sheet: string; data: unknown[][] }[]; } catch { throw new Error('This Excel file could not be read. Open it in Excel, save it again as .xlsx and try once more.'); }
    // The sheet with the most rows is the list (the first may be a cover page).
    const best = sheets.map((s) => toSheet(s.data, `${file.name} · ${s.sheet}`)).sort((a, b) => b.body.length - a.body.length)[0];
    if (!best || !best.body.length) throw new Error('No rows were found in this file.');
    return best;
  }
  if (name.endsWith('.xls')) throw new Error('This is an old Excel file (.xls). Open it in Excel and save it as .xlsx, then upload that.');
  if (name.endsWith('.csv') || name.endsWith('.txt') || name.endsWith('.tsv')) {
    const buf = await file.arrayBuffer();
    // Excel on Windows often saves CSV as Windows-1252; a wrong guess would spoil names like Wanjirũ.
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(buf);
    const s = toSheet(parseText(text), file.name);
    if (!s.body.length) throw new Error('No rows were found in this file.');
    return s;
  }
  throw new Error('Upload an Excel file (.xlsx) or a CSV file.');
}

const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:".]{2,}$/;
export const isEmail = (e: string) => e.length <= 200 && EMAIL.test(e);
export const nameKey = (n: string) => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function checkRows(rows: Row[]): Problem[] {
  const out: Problem[] = []; const byName = new Map<string, Row>(); const byEmail = new Map<string, Row>();
  for (const raw of rows) {
    const name = raw.name.replace(/\s+/g, ' ').trim(); const email = raw.email?.trim().toLowerCase() || null; const phone = raw.phone?.trim() || null;
    if (name.length < 2) { out.push({ key: raw.key, code: 'NO_NAME', message: 'No name' }); continue; }
    if (email && !isEmail(email)) out.push({ key: raw.key, code: 'BAD_EMAIL', message: 'Not an email address' });
    if (phone && !/^[+\d][\d\s\-().]{6,19}$/.test(phone)) out.push({ key: raw.key, code: 'BAD_PHONE', message: 'Not a phone number' });
    if (name.length > 80) out.push({ key: raw.key, code: 'LONG', message: 'Too long for a badge (80 letters at most)' });
    const nk = nameKey(name) || name.toLowerCase();
    const r = { ...raw, name, email };
    const se = email ? byEmail.get(email) : undefined; const sn = byName.get(nk);
    const dup = se && nameKey(se.name) === nk ? se : sn && (!email || !sn.email || sn.email === email) ? sn : undefined;
    if (dup) out.push({ key: raw.key, otherKey: dup.key, code: 'DUPLICATE', message: 'On the list twice' });
    if (!byName.has(nk)) byName.set(nk, r);
    if (email && !byEmail.has(email)) byEmail.set(email, r);
  }
  return out;
}

/** The two rows of one person as one: what the first is missing comes from the second. */
export function mergeRows(a: Row, b: Row): Row {
  return { ...a, email: a.email || b.email, phone: a.phone || b.phone, company: a.company || b.company, role: a.role || b.role, nationalId: a.nationalId || b.nationalId };
}

export async function downloadTemplate() {
  const { default: write } = await import('write-excel-file/browser');
  const head = (value: string, hint?: string) => ({ value: hint ? `${value}` : value, fontWeight: 'bold' as const, backgroundColor: '#E8EEF8' });
  const rows = [
    [head('Name'), head('Email'), head('Phone'), head('Company'), head('Role')],
    [{ value: 'Wanjiru Kariuki' }, { value: 'wanjiru@example.com' }, { value: '0712345678' }, { value: 'Example Ltd' }, { value: '' }],
    [{ value: 'Dr. Brian Otieno' }, { value: 'brian@example.com' }, { value: '' }, { value: '' }, { value: 'Speaker' }],
  ];
  await write(rows as never, { columns: [{ width: 28 }, { width: 30 }, { width: 16 }, { width: 24 }, { width: 16 }] } as never).toFile('Delegate list template.xlsx');
}
