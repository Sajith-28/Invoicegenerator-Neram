// Reads the workbook that Google Sheets exports. It never writes to the sheet.
const Sheet = (() => {
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const kids = (n, t) => [...n.children].filter(c => c.localName === t);
  const parse = b => {
    const d = new DOMParser().parseFromString(fflate.strFromU8(b), 'application/xml');
    if (d.querySelector('parsererror')) throw Error('The sheet could not be read. Try again.');
    return d;
  };
  const colNo = ref => { let n = 0; for (const c of ref.match(/^[A-Z]+/)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const text = n => all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');

  function open(bytes) {
    let zip;
    try { zip = fflate.unzipSync(bytes); } catch { throw Error('Google sent back something that is not a sheet. Check the link and try again.'); }
    if (!zip['xl/workbook.xml']) throw Error('This link does not open a Google Sheet.');
    const strings = zip['xl/sharedStrings.xml'] ? kids(parse(zip['xl/sharedStrings.xml']).documentElement, 'si').map(text) : [];
    const rels = Object.fromEntries(all(parse(zip['xl/_rels/workbook.xml.rels']), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const sheets = all(parse(zip['xl/workbook.xml']), 'sheet').map(s => {
      const id = [...s.attributes].find(a => a.localName === 'id' && a.prefix)?.value;
      const target = rels[id] || '';
      const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
      return { name: s.getAttribute('name'), path };
    }).filter(s => zip[s.path] && /worksheets\//.test(s.path));

    for (const s of sheets) {
      s.doc = parse(zip[s.path]);
      s.rows = [];
      let rn = 0;
      for (const r of all(s.doc, 'row')) {
        rn = +(r.getAttribute('r') || rn + 1);
        const row = { n: rn, cells: [] };
        let ci = -1;
        for (const c of kids(r, 'c')) {
          ci = c.getAttribute('r') ? colNo(c.getAttribute('r')) : ci + 1;
          const t = c.getAttribute('t'), v = kids(c, 'v')[0]?.textContent ?? '';
          let val = t === 's' ? strings[+v] ?? '' : t === 'inlineStr' ? text(c) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t === 'e' ? '' : v;
          if ((!t || t === 'n') && v !== '' && isFinite(v)) val = String(+(+v).toPrecision(15));
          row.cells[ci] = val.trim();
        }
        s.rows.push(row);
      }
    }
    return { zip, sheets };
  }

  return { open, colName };
})();
