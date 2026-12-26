// Draws one invoice. Every position, size and font below is measured from the company template.
const Invoice = (() => {
  const { PDFDocument, rgb } = PDFLib;
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const LEFT = 59.527557, RIGHT = 535.74803, BLACK = rgb(0, 0, 0);
  const clean = s => String(s ?? '').normalize('NFC').replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const money = n => Number.isInteger(+n) ? String(+n) : (+n).toFixed(2);

  let charset;
  function badChars(s) {
    charset ||= new Set(fontkit.create(un64(ASSETS.fonts.regular)).characterSet);
    return [...new Set([...clean(s)])].filter(c => !charset.has(c.codePointAt(0)));
  }

  async function make(d) {
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const F = {};
    for (const [k, v] of Object.entries(ASSETS.fonts)) F[k] = await pdf.embedFont(un64(v), { subset: false });
    const page = pdf.addPage([595.2756, 841.8898]);

    // The template kerns only the upright Montserrat text. pdf-lib measures kerning but does not draw it.
    const KERNED = ['extrabold', 'bold', 'regular'];
    const run = (s, font, size) => {
      const { glyphs, positions } = F[font].embedder.font.layout(s);
      const upm = F[font].embedder.font.unitsPerEm, parts = [];
      let x = 0, cur = null;
      glyphs.forEach((g, i) => {
        if (!cur) parts.push(cur = { x, s: '' });
        cur.s += String.fromCodePoint(...g.codePoints);
        const adv = KERNED.includes(font) ? positions[i].xAdvance : g.advanceWidth;
        x += adv / upm * size;
        if (adv !== g.advanceWidth) cur = null;
      });
      return { parts, width: x };
    };
    const width = (s, font, size) => run(s, font, size).width;
    const put = (s, font, size, x, y, align = 'left') => {
      const r = run(s, font, size);
      if (align === 'right') x -= r.width;
      if (align === 'center') x -= r.width / 2;
      for (const p of r.parts) page.drawText(p.s, { x: x + p.x, y, size, font: F[font], color: BLACK });
    };
    const fit = (s, font, size, max, min) => { while (size > min && width(s, font, size) > max) size -= .25; return size; };
    const wrap = (s, font, size, max) => {
      const out = [];
      for (let w of clean(s).split(' ')) {
        const joined = out.length ? out[out.length - 1] + ' ' + w : w;
        if (out.length && width(joined, font, size) <= max) { out[out.length - 1] = joined; continue; }
        while (width(w, font, size) > max) {
          let n = w.length; while (n > 1 && width(w.slice(0, n), font, size) > max) n--;
          out.push(w.slice(0, n)); w = w.slice(n);
        }
        if (w) out.push(w);
      }
      return out;
    };
    const line = (x1, x2, y, solid) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: solid ? 1.5 : .75, color: BLACK, ...(solid ? {} : { dashArray: [.75, .75] }) });

    put('INVOICE', 'extrabold', 55.995, 56.692917, 729.4621);
    put('Bill To', 'bold', 13.995, LEFT, 680.522);

    const name = clean(d.name);
    put(name, 'regular', fit(name, 'regular', 12, 470, 7), LEFT, 654.1321);
    // Address: same width as the template; long ones use more lines, then more width, then smaller type.
    // Line breaks typed in the Excel cell are kept. The mobile number, if printed, takes the line after the address.
    const block = () => [...String(d.address).split(/\r?\n/).flatMap(l => wrap(l, 'regular', size, max)), ...(d.mobile ? wrap(d.mobile, 'regular', size, max) : [])];
    let size = 12, max = 240, lead = 16.5, lines = block();
    if (lines.length > 4) { max = 335; lines = block(); }
    while (lines.length * lead > 66.5 && size > 5) { size -= .5; lead = size * 1.375; lines = block(); }
    lines.forEach((l, i) => put(l, 'regular', size, LEFT, 635.2049 - i * lead));

    put(d.date, 'italic', 12, RIGHT, 620.4873, 'right');
    put('Invoice No. ' + d.no, 'semibolditalic', 12, RIGHT, 602.9549, 'right');

    line(LEFT, RIGHT, 567.0299);
    line(LEFT, RIGHT, 534.4049, true);
    put('DESCRIPTION', 'bold', 12, LEFT, 513.85486);
    put('QTY', 'bold', 12, 262.83234, 513.85486);
    put('UNIT PRICE', 'bold', 12, 333.48535, 513.85486);
    put('AMOUNT', 'bold', 12, 443.6615, 513.85486);
    line(LEFT, RIGHT, 501.4049, true);

    const total = money(Math.round(d.qty * d.price * 100) / 100), item = clean(d.item);
    const s = fit(item, 'regular', 9.9975, 190, 7.5);
    if (width(item, 'regular', s) <= 190) put(item, 'regular', s, LEFT, 481.27988);
    else {
      let t = 7.5, w; while ((w = wrap(item, 'regular', t, 195)).length > 2 && t > 4) t -= .25;
      w.forEach((l, i) => put(l, 'regular', t, LEFT, 486.5 - i * (t + 1.5)));
    }
    put(money(d.qty), 'regular', 9.9975, 274.837, 481.27988, 'center');
    put(money(d.price), 'regular', 9.9975, 366.9376, 481.27988, 'center');
    put(total, 'regular', 9.9975, 472.1301, 481.27988, 'center');
    line(LEFT, RIGHT, 468.40488);

    line(LEFT, RIGHT, 438.73358, true);
    put('TOTAL', 'bold', 12, 325.00247, 416.6836);
    put(total, 'bold', 12, 472.1301, 415.4154, 'center');
    line(308.97638, RIGHT, 404.07224);

    put('Payment Method:', 'foot', 12, 33.52784, 105.37659);
    put(clean(d.method), 'footregular', 12, 138.55301, 105.37659);
    put('Thank You', 'footregular', 12, 33.52784, 84.09094);
    page.drawImage(await pdf.embedPng(un64(ASSETS.logo)), { x: 475.1732, y: 15.285889, width: 101.64067, height: 101.64067 });

    pdf.setTitle(`Invoice ${d.no} - ${name}`);
    return pdf.save();
  }
  return { make, badChars, clean, money };
})();
