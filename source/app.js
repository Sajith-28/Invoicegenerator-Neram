const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const pad = n => String(n).padStart(3, '0');

const FIELDS = [ // in matching order; each column is used once
  ['no', 'Invoice number', /(invoice|inv|bill)\W*(no|num|number|#|id|serial)\b|serial.*invoice/],
  ['sent', 'Invoice sent', /(invoice|inv|bill).*(sent|send|status|issued|done|generated)|sent.*(invoice|bill)|^(sent|invoice)\b/, true],
  ['method', 'Payment method', /(payment|pay|paid).*(method|mode|type|via|through|app)|^(mode|method)\b/],
  ['paid', 'Payment status', /^(?!.*(date|amount|amt|\bid\b|ref|proof)).*(payment|\bpaid\b|\bpay\b)/, true],
  ['name', 'Customer name', /^(?!.*(product|item|model|watch|file|user|brand)).*(name|customer$|client$)/, true],
  ['address', 'Address', /^(?!.*(mail|web)).*addr/, true],
  ['mobile', 'Mobile number', /^(?!.*(person|name|mail)).*(mobile|phone|whats\s*app|contact|\bcell\b|^(customer )?numbers?$)/],
  ['city', 'City', /^(city|town|district)\b/],
  ['state', 'State', /^state\b/],
  ['pin', 'Pincode', /pin\s*code|^pin\b|postal|^zip/],
  ['qty', 'Quantity', /qty|quantity|\bpcs\b|pieces|^units?$/],
  ['price', 'Unit price', /price|\brate\b|\bmrp\b|\bcost\b/],
  ['total', 'Amount', /^(?!.*(due|balance|pending)).*(amount|amt|total)/],
  ['item', 'Product', /product|item|description|model|watch/],
];
const POS = /\b(paid|yes|y|done|received|recd|complete[d]?|success(ful)?|true|ok|sent|1|cleared|credited|confirmed)\b|[✓✔✅☑]/i;
const NEG = /\b(no|n|pending|due|await(ing)?|partial(ly)?|half|advance|fail(ed)?|refund(ed)?|cancel(l?ed)?|false|0|x|processing|unpaid|unsent|not|nil|none|na)\b|[✗✘❌☐]/i;
const NOTYET = /\b(not|un|yet to|to be|no)\b[\s-]*(yet\s+)?(be\s+)?(paid|done|received|recd|complete[d]?|sent|cleared|credited|confirmed|success(ful)?)|\b(incomplete|unsuccessful)\b/i;
const blank = s => !s || /^[-–—.\s]*$/.test(s);
const isPaid = s => blank(s) || NOTYET.test(s) ? 'no' : POS.test(s) ? (NEG.test(s) ? 'unclear' : 'yes') : NEG.test(s) ? 'no' : 'unclear';
const isSent = s => !(blank(s) || NOTYET.test(s) || (NEG.test(s) && !POS.test(s)));
const num = s => { const m = String(s ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Math.round(+m[0] * 100) / 100 : null; };

let sheetId, book, sheet, map, rows = [], skipped = [], urls = [];

function detect(s) {
  let best = { score: 0 };
  s.rows.slice(0, 30).forEach((r, i) => {
    const m = {}, used = new Set();
    for (const [k, , re] of FIELDS) {
      const c = r.cells.findIndex((v, j) => v && v.length < 60 && !used.has(j) && re.test(v.toLowerCase().replace(/[_\s]+/g, ' ')));
      if (c >= 0) { m[k] = c; used.add(c); }
    }
    const score = used.size;
    if (score > best.score) best = { score, i, map: m };
  });
  return best;
}

const store = { get: k => { try { return localStorage[k] || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage[k] = v; } catch {} } };

// Reads the live Google Sheet through the server (api/sheet.js), because Google does not let a web page read it directly.
async function check() {
  const link = $('link').value.trim(), id = link.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/(?!e\/)([\w-]{20,})/)?.[1], btn = $('check');
  message(''); $('work').hidden = true; clearResult();
  if (!id) return message('Paste the full Google Sheet link from your browser. It starts with https://docs.google.com/spreadsheets/d/');
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    let res;
    try { res = await fetch('/api/sheet?id=' + id, { cache: 'no-store' }); }
    catch { throw Error(/^(localhost|)$/.test(location.hostname) ? 'The local server is not running. Start the app with start-windows.bat and keep its window open.' : 'The app could not be reached. Check your internet connection and try again.'); }
    if (res.status === 401) throw Error('Your sign-in has expired. Reload this page and enter the password again.');
    if (res.status === 403) throw Error('Google did not allow this sheet to be read. In the sheet, click Share, set General access to "Anyone with the link" as Viewer, then check again.');
    if (!res.ok) throw Error('Google Sheets could not be reached. Check the link and your internet connection, then try again.');
    book = Sheet.open(new Uint8Array(await res.arrayBuffer()));
    const ranked = book.sheets.map(s => ({ s, d: detect(s) })).sort((a, b) => b.d.score - a.d.score);
    const saved = store.get('tab:' + id), found = ranked.find(x => x.s.name === saved && x.d.score > 1) || ranked[0];
    if (!found || found.d.score < 2) throw Error('No customer table found. The sheet needs a heading row with columns such as Name, Address, Payment status and Invoice sent.');
    sheetId = id; store.set('sheetLink', link);
    $('sheet').replaceChildren(...book.sheets.map((s, i) => el('option', { value: i, textContent: s.name })));
    $('work').hidden = false;
    useSheet(found.s, found.d);
    $('read').textContent = `Read from the tab "${found.s.name}" at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  } catch (e) { $('work').hidden = true; message(e.message); }
  btn.disabled = false; btn.textContent = 'Check sheet';
}

function useSheet(s, d = detect(s)) {
  sheet = s; map = d.map || {};
  sheet.headerIndex = d.i ?? 0;
  sheet.headerRow = s.rows[sheet.headerIndex]?.n ?? 1;
  $('sheet').value = book.sheets.indexOf(s);
  const heads = s.rows[sheet.headerIndex]?.cells || [];
  $('columns').replaceChildren(...FIELDS.map(([k, label, , need]) => {
    const sel = el('select', { id: 'col-' + k, onchange: () => { sel.value === '' ? delete map[k] : map[k] = +sel.value; analyse(); } },
      el('option', { value: '', textContent: 'Not in the sheet' }),
      ...[...heads].map((h, i) => h ? el('option', { value: i, textContent: `${Sheet.colName(i)}: ${h}` }) : '').filter(Boolean));
    sel.value = map[k] ?? '';
    return el('label', {}, label + (need ? ' (needed)' : ''), sel);
  }));
  $('mapping').open = FIELDS.some(([k, , , need]) => need && map[k] === undefined);
  analyse();
}

function analyse() {
  rows = []; skipped = []; clearResult();
  const get = (r, k) => map[k] === undefined ? '' : r.cells[map[k]] || '';
  const missing = FIELDS.filter(([k, , , need]) => need && map[k] === undefined).map(f => f[1]);
  message(missing.length ? `Choose the column for: ${missing.join(', ')}.` : '');
  $('ready').hidden = !!missing.length;
  if (missing.length) return;

  let sent = 0, high = 0;
  for (const r of sheet.rows.slice(sheet.headerIndex + 1)) {
    const name = get(r, 'name'), s = get(r, 'sent'), p = get(r, 'paid');
    const no = +(get(r, 'no').match(/(\d+)\D*$/)?.[1] || 0);
    high = Math.max(high, no);
    if (!name) { if (isPaid(p) === 'yes' && !isSent(s)) skipped.push([`Row ${r.n}`, 'Paid, but the customer name is empty']); continue; }
    if (isSent(s)) { sent++; skipped.push([name, `Invoice already sent (${s})`]); continue; }
    const paid = isPaid(p);
    if (paid === 'no') { skipped.push([name, p ? `Not paid (${p})` : 'Not paid (blank)']); continue; }
    let address = get(r, 'address');
    for (const k of ['city', 'state', 'pin']) { const v = get(r, k); if (v && !address.toLowerCase().includes(v.toLowerCase())) address += (address ? (k === 'pin' ? ' ' : ', ') : '') + v; }
    const qty = num(get(r, 'qty')) ?? 1, total = num(get(r, 'total'));
    const price = num(get(r, 'price')) ?? (total !== null && qty ? Math.round(total / qty * 100) / 100 : null);
    rows.push({ n: r.n, use: paid === 'yes', status: p, unclear: paid !== 'yes', given: no, total,
      name, address, mobile: get(r, 'mobile'), item: get(r, 'item') || 'Neram - Watch', qty, price: price ?? '', method: get(r, 'method') || 'Gpay' });
  }
  $('next').value = Math.max(sent, high) + 1;
  $('counts').textContent = `${sent} already sent. ${rows.filter(r => !r.unclear).length} paid and waiting for an invoice.`;
  draw();
}

function number() {
  let n = Math.max(1, Math.floor(+$('next').value) || 1);
  const taken = new Set(rows.filter(r => r.use && r.given).map(r => r.given));
  for (const r of rows) {
    if (!r.use) r.no = '';
    else if (r.given) r.no = pad(r.given);
    else { while (taken.has(n)) n++; r.no = pad(n++); }
  }
}
function problem(r) {
  if (!r.name) return 'Name is empty';
  if (!r.address) return 'Address is empty in the sheet';
  if (!(r.qty > 0)) return 'Quantity is missing';
  if (r.price === '' || !(+r.price > 0)) return 'Price is missing';
  const bad = Invoice.badChars([r.name, r.address, $('phone').checked ? r.mobile : '', r.item, r.method].join(''));
  if (bad.length) return `The template font can't print: ${bad.join(' ')}`;
}

function draw() {
  $('list').replaceChildren(...rows.map((r, i) => {
    const input = (k, label, type = 'text') => {
      const n = el('input', { id: `${k}-${i}`, value: r[k], oninput: () => { r[k] = type === 'number' ? (n.value === '' ? '' : +n.value) : n.value; clearResult(); refresh(); } });
      if (type === 'number') Object.assign(n, { type, min: 0, step: 'any' });
      return el('label', { className: 'f-' + k }, label, n);
    };
    const tick = el('input', { type: 'checkbox', id: 'use-' + i, checked: r.use, onchange: () => { r.use = tick.checked; clearResult(); refresh(); } });
    r.ui = { li: null, no: el('strong'), note: el('p', { className: 'note' }), view: el('button', { type: 'button', className: 'plain', textContent: 'Preview', onclick: () => preview(r) }) };
    return r.ui.li = el('li', {},
      el('div', { className: 'top' }, el('label', { className: 'tick' }, tick, r.ui.no), r.ui.note, r.ui.view),
      el('dl', {}, ...[['Name', r.name], ['Mobile', r.mobile || 'Not in the sheet'], ['Address', r.address]].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })))),
      el('div', { className: 'fields' }, input('item', 'Description'), input('qty', 'Qty', 'number'), input('price', 'Unit price', 'number'), input('method', 'Payment method')));
  }));
  $('none').hidden = rows.length > 0;
  $('skippedCount').textContent = skipped.length;
  $('skipped').replaceChildren(...skipped.map(([n, why]) => el('li', {}, el('b', { textContent: n }), ' ' + why)));
  refresh();
}

function refresh() {
  number();
  let bad = 0; const on = rows.filter(r => r.use);
  for (const r of rows) {
    const p = problem(r), notes = [];
    if (p) notes.push(p);
    if (r.unclear) notes.push(`Payment status says "${r.status}". Tick this only if they have paid`);
    if (!p && r.total !== null && Math.abs(r.total - r.qty * r.price) > .01) notes.push(`Sheet amount is ${r.total}, but this invoice totals ${Invoice.money(Math.round(r.qty * r.price * 100) / 100)}`);
    if (p && r.use) bad++;
    r.ui.no.textContent = r.use ? `Invoice ${r.no}` : 'Skipped';
    r.ui.note.textContent = notes.join('. ');
    r.ui.li.classList.toggle('off', !r.use);
    r.ui.view.disabled = !!p || !r.use;
  }
  const last = +store.get('lastInvoice') || 0;
  $('again').textContent = last && +$('next').value <= last && on.length ? `This browser has already created invoices up to ${pad(last)}. If those went out, mark them as sent in the Google Sheet and check it again, or change the next number.` : '';
  $('make').disabled = !on.length || bad > 0 || !$('date').value;
  $('make').textContent = bad ? `Fix ${bad} customer${bad > 1 ? 's' : ''} first` : `Create ${on.length} invoice${on.length === 1 ? '' : 's'}`;
}

const longDate = () => { const [y, m, d] = $('date').value.split('-').map(Number); return `${d} ${['January','February','March','April','May','June','July','August','September','October','November','December'][m - 1]} ${y}`; };
const pdfFor = r => Invoice.make({ ...r, mobile: $('phone').checked ? r.mobile : '', date: longDate() });
const link = (bytes, type) => { const u = URL.createObjectURL(new Blob([bytes], { type })); urls.push(u); return u; };
async function preview(r) {
  if (!$('date').value) return message('Choose the invoice date first.');
  try { $('frame').src = link(await pdfFor(r), 'application/pdf'); $('viewer').showModal(); } catch (e) { message(e.message); }
}

async function create() {
  const on = rows.filter(r => r.use), btn = $('make');
  btn.disabled = true; btn.textContent = 'Creating…'; message('');
  try {
    const files = {}, items = [];
    for (const r of on) {
      const name = `Invoice ${r.no} - ${r.name.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 60)}.pdf`;
      files[name] = await pdfFor(r);
      items.push([name, link(files[name], 'application/pdf')]);
    }
    const zip = fflate.zipSync(files, { level: 6 });
    const a = (text, name, href, cls = '') => el('a', { textContent: text, download: name, href, className: cls });
    $('doneTitle').textContent = `${on.length} invoice${on.length === 1 ? '' : 's'} ready`;
    $('downloads').replaceChildren(a('Download all PDFs (ZIP)', `Invoices ${on[0].no}${on.length > 1 ? '-' + on[on.length - 1].no : ''}.zip`, link(zip, 'application/zip'), 'main'));
    $('each').replaceChildren(...items.map(([n, u]) => el('li', {}, a(n, n, u))));
    $('result').hidden = false;
    $('result').scrollIntoView({ block: 'nearest' });
    store.set('lastInvoice', Math.max(+store.get('lastInvoice') || 0, ...on.map(r => +r.no)));
  } catch (e) { message(e.message); }
  btn.disabled = false; btn.textContent = `Create ${on.length} invoice${on.length === 1 ? '' : 's'}`;
}

function message(t) { $('msg').textContent = t; $('msg').hidden = !t; }
function clearResult() { $('result').hidden = true; urls.forEach(URL.revokeObjectURL); urls = []; }

const now = new Date();
$('date').value = `${now.getFullYear()}-${pad(now.getMonth() + 1).slice(-2)}-${pad(now.getDate()).slice(-2)}`;
$('link').value = store.get('sheetLink');
$('form').onsubmit = e => { e.preventDefault(); check(); };
$('sheet').onchange = e => { const s = book.sheets[+e.target.value]; store.set('tab:' + sheetId, s.name); useSheet(s); $('read').textContent = `Read from the tab "${s.name}"`; };
for (const id of ['next', 'date', 'phone']) $(id).oninput = () => { clearResult(); refresh(); };
$('make').onclick = create;
$('closeView').onclick = () => $('viewer').close();
