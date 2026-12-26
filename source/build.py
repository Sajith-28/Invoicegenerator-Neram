"""Builds the single-file app: python3 build.py"""
import base64, json, pathlib
here = pathlib.Path(__file__).parent; A = here / 'assets'
b = lambda f: base64.b64encode((A / f).read_bytes()).decode()
fonts = {'extrabold':'s-M-ExtraBold','bold':'s-M-Bold','regular':'s-M-Regular','italic':'s-M-Italic','semibolditalic':'s-M-SemiBoldItalic','foot':'s-A-Bold','footregular':'s-A-Regular'}
data = {'fonts': {k: b(v + '.ttf') for k, v in fonts.items()}, 'logo': b('logo.png')}
css = ''.join(f"@font-face{{font-family:Montserrat;font-weight:{w};src:url(data:font/ttf;base64,{data['fonts'][k]})}}" for k, w in (('regular', 400), ('bold', 700)))
js = ['const ASSETS=' + json.dumps(data)]
libs = [(A / f).read_text() for f in ('pdf-lib.min.js', 'fontkit.umd.min.js', 'fflate.js')]
src = [(here / f).read_text() for f in ('sheet.js', 'invoice.js', 'app.js')]
tags = '\n'.join('<script>' + s.replace('</script', '<\\/script') + '</script>' for s in libs + js + src)
html = (here / 'index.html').read_text().replace('/*FONTS*/', css).replace('/*LOGO*/', 'data:image/png;base64,' + data['logo']).replace('/*SCRIPTS*/', tags)
out = here.parent / 'public' / 'index.html'; out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html); print(out, len(html))
