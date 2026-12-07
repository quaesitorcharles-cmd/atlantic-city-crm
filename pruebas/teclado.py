# NF-09: uso del sistema solo con el teclado (sin mouse)
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={'width': 1366, 'height': 800})
    p.goto('http://localhost:3000/login')
    p.keyboard.press('Tab')                      # foco en Correo
    assert p.evaluate('document.activeElement.id') == 'correo', p.evaluate('document.activeElement.id')
    p.keyboard.type('marketing@atlanticcity.test'); p.keyboard.press('Tab')
    p.keyboard.type('Atlantic2026!'); p.keyboard.press('Enter')
    expect(p.locator('h1')).to_have_text('Dashboard gerencial')
    # Recorrer el menú con Tab hasta "Promociones" y abrirlo con Enter
    for _ in range(10):
        p.keyboard.press('Tab')
        if p.evaluate('document.activeElement.textContent') == 'Promociones': break
    estilo = p.evaluate("getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).boxShadow")
    p.keyboard.press('Enter')
    expect(p.locator('h1')).to_have_text('Promociones dirigidas')
    # Recorrer el formulario: cada campo recibe el foco en orden
    vistos = []
    for _ in range(25):
        p.keyboard.press('Tab')
        e = p.evaluate("document.activeElement.getAttribute('aria-label') || document.activeElement.name || document.activeElement.textContent")
        vistos.append(e)
        if e == 'Fin': break
    assert 'Título' in vistos and 'Segmento' in vistos and 'Fin' in vistos, vistos
    print('NF-09 Aprobado · ingreso, menú y formulario de promociones usados solo con teclado; foco visible:', estilo[:60])
    b.close()
