# NF-08: auditoría automática de accesibilidad (WCAG 2.2 A y AA) con axe-core en cada pantalla.
import json, os, sys
from playwright.sync_api import sync_playwright
URL = 'http://localhost:3000'
AXE = open(os.path.join(os.path.dirname(__file__), 'node_modules/axe-core/axe.min.js'), encoding='utf8').read()
PANTALLAS = ['/login', '/dashboard', '/clientes', '/clientes/nuevo', '/clientes/1', '/clientes/1/editar', '/promociones', '/incidencias', '/usuarios']
total = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={'width': 1366, 'height': 800})
    for ruta in PANTALLAS:
        if ruta != '/login' and 'logueado' not in total:
            p.goto(URL + '/login'); p.fill('#correo', 'admin@atlanticcity.test'); p.fill('#clave', 'Atlantic2026!')
            p.click('button:has-text("Ingresar")'); p.wait_for_timeout(800); total['logueado'] = True
        p.goto(URL + ruta); p.wait_for_timeout(900)
        p.add_script_tag(content=AXE)
        r = p.evaluate("axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})")
        v = [(x['id'], x['impact'], len(x['nodes']), x['nodes'][0]['target'][0] if x['nodes'] else '') for x in r['violations']]
        total[ruta] = v
        print(ruta, 'violaciones:', len(v), v)
    b.close()
os.makedirs(os.path.join(os.path.dirname(__file__), 'resultados'), exist_ok=True)
json.dump({k: v for k, v in total.items() if k != 'logueado'}, open(os.path.join(os.path.dirname(__file__), 'resultados', 'accesibilidad.json'), 'w'), ensure_ascii=False, indent=1)
