# Pruebas funcionales en el navegador (Chrome) del sistema Atlantic City CRM.
# Requiere el sistema en ejecución en http://localhost:3000 con la base recién inicializada (npm run db:init).
# Uso: python3 funcionales.py   -> imprime un resultado por caso y guarda capturas en ../capturas
import json, os, re, sys, time
from playwright.sync_api import sync_playwright, expect

URL = 'http://localhost:3000'
CLAVE = 'Atlantic2026!'
CAPTURAS = os.path.join(os.path.dirname(__file__), 'resultados', 'capturas')
os.makedirs(CAPTURAS, exist_ok=True)
resultados = []
errores_consola = []


def caso(codigo, rol, descripcion):
    def deco(fn):
        def ejecutar(*a):
            try:
                fn(*a)
                resultados.append((codigo, rol, descripcion, 'Aprobado', ''))
                print(f'{codigo} Aprobado  · {descripcion}')
            except Exception as e:  # noqa
                resultados.append((codigo, rol, descripcion, 'Fallido', str(e)[:300]))
                print(f'{codigo} FALLIDO   · {descripcion}\n   {str(e)[:300]}')
        return ejecutar
    return deco


def foto(pagina, nombre, completa=True):
    pagina.wait_for_timeout(250)
    pagina.screenshot(path=os.path.join(CAPTURAS, nombre + '.png'), full_page=completa)


def nueva_pagina(nav, ancho=1366, alto=800):
    ctx = nav.new_context(viewport={'width': ancho, 'height': alto}, locale='es-PE', timezone_id='America/Lima',
                          accept_downloads=True)
    p = ctx.new_page()
    p.on('console', lambda m: errores_consola.append(f'{p.url}: {m.text}') if m.type == 'error' else None)
    p.on('pageerror', lambda e: errores_consola.append(f'{p.url}: {e}'))
    return p


def elegir(p, selector, inicio):
    # Elige la opción de un <select> cuyo texto empieza con "inicio" (p. ej. "VIP (3)")
    valor = p.locator(f'{selector} option').filter(has_text=re.compile('^' + re.escape(inicio))).first.get_attribute('value')
    p.select_option(selector, valor)


def entrar(p, rol, clave=CLAVE, correo=None):
    p.goto(URL + '/login')
    p.fill('#correo', correo or f'{rol}@atlanticcity.test')
    p.fill('#clave', clave)
    p.click('button:has-text("Ingresar")')


def main():
    with sync_playwright() as pw:
        nav = pw.chromium.launch(args=['--lang=es-PE'])

        # ---------- Marketing ----------
        m = nueva_pagina(nav)

        @caso('PF-01', 'Marketing', 'Clave errada: se muestra el mensaje de error')
        def pf01():
            entrar(m, 'marketing', 'equivocada')
            expect(m.locator('.alert-danger')).to_contain_text('Correo o contraseña incorrectos')
        pf01()

        @caso('PF-02', 'Marketing', 'Ingreso correcto: abre el dashboard con indicadores del periodo')
        def pf02():
            entrar(m, 'marketing')
            expect(m.locator('h1')).to_have_text('Dashboard gerencial')
            expect(m.locator('.ac-kpi').first).to_be_visible()
            expect(m.get_by_text('Clientes más activos del periodo')).to_be_visible()
            foto(m, '01_dashboard')
        pf02()

        @caso('PF-03', 'Marketing', 'Al elegir el segmento, indica a cuántos clientes llegará la promoción')
        def pf03():
            m.click('a:has-text("Promociones")')
            elegir(m, 'select[name=segmento_id]', 'VIP')
            expect(m.get_by_text(re.compile(r'Llegará a \d+ de \d+ cliente'))).to_be_visible()
        pf03()

        @caso('PF-04', 'Marketing', 'Crear y enviar una promoción: mensaje con enviados y excluidos')
        def pf04():
            m.fill('input[name=titulo]', 'Brunch de fin de año')
            m.fill('input[name=descripcion]', 'Brunch con 15 % de descuento')
            m.fill('input[name=descuento]', '15')
            m.fill('input[name=fecha_inicio]', '2026-12-01')
            m.fill('input[name=fecha_fin]', '2026-12-31')
            m.click('button:has-text("Crear")')
            expect(m.locator('.alert-success')).to_contain_text('Promoción creada en borrador')
            m.locator('tr:has-text("Brunch de fin de año") button:has-text("Enviar")').click()
            expect(m.locator('.alert-success')).to_contain_text(re.compile(r'enviada a \d+ cliente\(s\)\. Excluidos sin consentimiento'))
        pf04()

        @caso('PF-16', 'Marketing', 'Filtrar clientes por área preferida: todas las filas son de esa área')
        def pf16():
            m.click('a:has-text("Clientes")')
            m.select_option('select[aria-label="Filtrar por área preferida"]', 'casino')
            m.wait_for_timeout(700)
            celdas = m.locator('tbody tr td:nth-child(5)').all_inner_texts()
            assert len(celdas) > 0, 'sin filas'
            assert all(c == 'Casino' for c in celdas), celdas
            foto(m, '02_clientes_filtro_area')
        pf16()

        @caso('PF-17', 'Marketing', 'Usar una promoción sugerida: llena el formulario y, al crearla, sale de la lista de sugerencias')
        def pf17():
            m.click('a:has-text("Promociones")')
            fila = m.locator('table').first.locator('tbody tr').first
            expect(fila).to_be_visible()
            titulo = fila.locator('strong').inner_text()
            foto(m, '03_promociones_sugeridas')
            fila.locator('button:has-text("Usar")').click()
            expect(m.locator('input[name=titulo]')).to_have_value(titulo)
            assert m.locator('input[name=fecha_inicio]').input_value() != ''
            expect(m.get_by_text(re.compile(r'Llegará a \d+ de \d+'))).to_be_visible()
            m.click('button:has-text("Crear")')
            expect(m.locator('.alert-success')).to_contain_text('Promoción creada')
            m.wait_for_timeout(500)
            sugeridas = m.locator('table').first.locator('tbody strong').all_inner_texts()
            assert titulo not in sugeridas, f'"{titulo}" sigue sugerida'
        pf17()

        @caso('PF-19', 'Marketing', 'Promoción para un área: llega exactamente a la cantidad que anticipó la pantalla')
        def pf19():
            m.fill('input[name=titulo]', 'Martes de restaurante')
            m.fill('input[name=descripcion]', '10 % en el restaurante')
            elegir(m, 'select[name=segmento_id]', 'Ocasional')
            m.select_option('select[name=area]', 'restaurante')
            m.fill('input[name=descuento]', '10')
            m.fill('input[name=fecha_inicio]', '2026-12-01')
            m.fill('input[name=fecha_fin]', '2026-12-15')
            anticipado = int(re.search(r'Llegará a (\d+)', m.get_by_text(re.compile('Llegará a')).inner_text()).group(1))
            m.click('button:has-text("Crear")')
            expect(m.locator('.alert-success')).to_contain_text('Promoción creada')
            m.locator('tr:has-text("Martes de restaurante") button:has-text("Enviar")').click()
            expect(m.locator('.alert-success')).to_contain_text('enviada a')
            enviados = int(re.search(r'enviada a (\d+)', m.locator('.alert-success').inner_text()).group(1))
            assert enviados == anticipado, (enviados, anticipado)
            foto(m, '04_promociones_lista')
        pf19()

        @caso('PF-26', 'Marketing', 'Una promoción que vence en 2 días aparece en el aviso de promociones por vencer')
        def pf26():
            from datetime import date, timedelta
            hoy = date.today()
            m.fill('input[name=titulo]', 'Fin de semana VIP')
            m.fill('input[name=descripcion]', '20 % en el hotel')
            elegir(m, 'select[name=segmento_id]', 'VIP')
            m.fill('input[name=descuento]', '20')
            m.fill('input[name=fecha_inicio]', hoy.isoformat())
            m.fill('input[name=fecha_fin]', (hoy + timedelta(days=2)).isoformat())
            m.click('button:has-text("Crear")')
            expect(m.locator('.alert-warning')).to_contain_text('Fin de semana VIP — vence en 2 día(s)')
            foto(m, '10_aviso_por_vencer', completa=False)
        pf26()

        @caso('PF-18', 'Marketing', 'Desde el perfil de un cliente, la promoción sugerida se lleva al formulario de promociones')
        def pf18():
            m.click('a:has-text("Clientes")')
            m.select_option('select[aria-label="Filtrar por segmento"]', 'FRECUENTE')
            m.wait_for_timeout(700)
            filas = m.locator('tbody tr')
            # el primer cliente frecuente que acepta promociones
            for i in range(filas.count()):
                if filas.nth(i).locator('td').nth(5).inner_text() == 'Sí':
                    filas.nth(i).locator('a').click()
                    break
            expect(m.get_by_text('Promoción sugerida para este cliente')).to_be_visible()
            titulo = m.locator('.border-warning strong').inner_text()
            foto(m, '05_perfil360_sugerencia')
            m.click('button:has-text("Crear promoción con esta sugerencia")')
            expect(m.locator('input[name=titulo]')).to_have_value(titulo)
        pf18()

        # ---------- Operaciones ----------
        o = nueva_pagina(nav)

        @caso('PF-05', 'Operaciones', 'El menú no muestra Dashboard, Promociones ni Usuarios')
        def pf05():
            entrar(o, 'operaciones')
            expect(o.locator('h1')).to_have_text('Clientes')
            menu = o.locator('nav').inner_text()
            assert 'Dashboard' not in menu and 'Promociones' not in menu and 'Usuarios' not in menu, menu
        pf05()

        @caso('PF-06', 'Operaciones', 'Buscar "Quispe" filtra la lista')
        def pf06():
            o.fill('input[aria-label="Buscar cliente"]', 'Quispe')
            o.wait_for_timeout(700)
            filas = o.locator('tbody tr td:first-child').all_inner_texts()
            assert filas and all('Quispe' in f for f in filas), filas
            o.fill('input[aria-label="Buscar cliente"]', '')
        pf06()

        @caso('PF-07', 'Operaciones', 'Guardar el formulario vacío muestra qué falta, sin llamar al servidor')
        def pf07():
            o.click('a:has-text("+ Nuevo cliente")')
            llamadas = []
            o.on('request', lambda r: llamadas.append(r.url) if '/api/clientes' in r.url and r.method == 'POST' else None)
            o.click('button:has-text("Guardar cliente")')
            expect(o.locator('.alert-danger')).to_contain_text('Los nombres son obligatorios')
            assert not llamadas
        pf07()

        @caso('PF-08', 'Operaciones', 'Registrar un cliente completo abre su perfil 360°')
        def pf08():
            o.fill('#numero_documento', '72345678')
            o.fill('#nombres', 'Mariana')
            o.fill('#apellidos', 'Lozano Huamán')
            o.fill('#correo', 'mariana.lozano@correo.test')
            o.fill('#telefono', '987111222')
            o.fill('#fecha_nacimiento', '1994-06-21')
            o.check('#cd')
            o.check('#cm')
            o.click('button:has-text("Guardar cliente")')
            expect(o.locator('h1')).to_have_text('Mariana Lozano Huamán')
        pf08()

        @caso('PF-09', 'Operaciones', 'Registrar una visita de S/ 350 actualiza la actividad y el área preferida')
        def pf09():
            o.select_option('select[aria-label="Área"]', 'hotel')
            o.fill('input[aria-label="Monto"]', '350')
            o.click('button:has-text("Registrar")')
            expect(o.locator('.ac-kpi').nth(1)).to_have_text('S/ 350.00')
            expect(o.locator('dd').filter(has_text='Hotel')).to_be_visible()
        pf09()

        @caso('PF-15', 'Operaciones', 'Editar los datos de un cliente desde su perfil')
        def pf15():
            o.click('a:has-text("Editar datos")')
            expect(o.locator('h1')).to_have_text('Editar cliente')
            expect(o.locator('#nombres')).to_have_value('Mariana')
            o.fill('#telefono', '999000111')
            foto(o, '06_editar_cliente')
            o.click('button:has-text("Guardar cambios")')
            expect(o.locator('.alert-success')).to_contain_text('Datos del cliente actualizados')
            expect(o.locator('dd').filter(has_text='999000111')).to_be_visible()
            foto(o, '07_perfil360')
        pf15()

        @caso('PF-10', 'Operaciones', 'Mismo nombre y fecha con otro DNI: aviso de posible duplicado')
        def pf10():
            o.goto(URL + '/clientes/nuevo')
            o.fill('#numero_documento', '72345679')
            o.fill('#nombres', 'MARIANA')
            o.fill('#apellidos', 'Lozano Huaman')
            o.fill('#fecha_nacimiento', '1994-06-21')
            o.check('#cd')
            o.click('button:has-text("Guardar cliente")')
            expect(o.locator('.alert-warning')).to_contain_text('Posible duplicado')
        pf10()

        @caso('PF-11', 'Operaciones', 'DNI ya registrado: bloqueo con mensaje')
        def pf11():
            o.fill('#numero_documento', '72345678')
            o.click('button:has-text("Guardar cliente")')
            expect(o.locator('.alert-danger')).to_contain_text('ya está registrado')
        pf11()

        # ---------- Atención ----------
        a = nueva_pagina(nav)

        @caso('PF-12', 'Atención', 'Registrar una solicitud con responsable: aparece en la lista')
        def pf12():
            entrar(a, 'atencion')
            a.click('a:has-text("Atención al cliente")')
            a.select_option('select[name=cliente_id]', index=1)
            a.select_option('select[name=tipo]', 'solicitud')
            a.fill('input[name=descripcion]', 'Solicita copia de su estado de puntos')
            a.select_option('select[name=responsable_id]', index=1)
            a.click('button:has-text("Crear")')
            expect(a.get_by_text('Solicita copia de su estado de puntos')).to_be_visible()
        pf12()

        @caso('PF-25', 'Atención', 'Marcar como usada una promoción recibida por el cliente')
        def pf25():
            # busca, con la sesión de Atención, un cliente que tenga una promoción sin usar
            id_cliente = a.evaluate('''async () => {
                const h = { Authorization: 'Bearer ' + JSON.parse(sessionStorage.ac_sesion).token };
                const lista = await fetch('/api/clientes', { headers: h }).then(r => r.json());
                for (const c of lista) {
                  const p = await fetch('/api/clientes/' + c.id, { headers: h }).then(r => r.json());
                  if (p.promociones.some(x => !x.usado_en)) return c.id;
                }
                return null; }''')
            assert id_cliente, 'ningún cliente con promociones sin usar'
            a.goto(f'{URL}/clientes/{id_cliente}')
            antes = a.get_by_text(re.compile(r'— usada \d{4}-')).count()
            a.locator('button:has-text("Marcar como usada")').first.click()
            expect(a.locator('.alert-success')).to_contain_text('Se registró el uso')
            expect(a.get_by_text(re.compile(r'— usada \d{4}-'))).to_have_count(antes + 1)
        pf25()

        @caso('PF-13', 'Atención', 'Vista de celular (390 px): ninguna pantalla se desplaza a los lados')
        def pf13():
            cel = nueva_pagina(nav, 390, 844)
            entrar(cel, 'admin')
            cel.wait_for_timeout(500)
            for ruta in ['/dashboard', '/clientes', '/clientes/1', '/clientes/1/editar', '/promociones', '/incidencias', '/usuarios']:
                cel.goto(URL + ruta)
                cel.wait_for_timeout(700)
                ancho = cel.evaluate('document.documentElement.scrollWidth')
                assert ancho <= 390, f'{ruta}: {ancho}px'
            cel.goto(URL + '/clientes/1')
            cel.wait_for_timeout(500)
            foto(cel, '08_celular_perfil', completa=False)
        pf13()

        # ---------- Gerencia ----------
        g = nueva_pagina(nav)

        @caso('PF-20', 'Gerencia', 'Filtrar el dashboard por fechas; un rango invertido muestra un mensaje claro')
        def pf20():
            entrar(g, 'gerencia')
            g.fill('#desde', '2020-01-01')
            g.fill('#hasta', '2020-01-31')
            g.click('button:has-text("Aplicar")')
            expect(g.get_by_text('Periodo: del 2020-01-01 al 2020-01-31')).to_be_visible()
            expect(g.get_by_text('Sin visitas en el periodo.').first).to_be_visible()
            g.fill('#desde', '2026-12-31')
            g.fill('#hasta', '2026-01-01')
            g.click('button:has-text("Aplicar")')
            expect(g.locator('.alert-danger')).to_contain_text('no puede ser posterior')
            g.click('button:has-text("Últimos 30 días")')
            expect(g.locator('.alert-danger')).to_have_count(0)
        pf20()

        @caso('PF-21', 'Gerencia', 'Exportar el reporte de clientes a Excel: el archivo tiene una fila por cliente')
        def pf21():
            with g.expect_download() as d:
                g.click('button:has-text("Clientes")')
            ruta = os.path.join(CAPTURAS, '..', 'reporte_clientes_prueba.xlsx')
            d.value.save_as(ruta)
            assert d.value.suggested_filename.endswith('.xlsx')
            import openpyxl
            hoja = openpyxl.load_workbook(ruta).active
            filas = hoja.max_row - 5
            total = g.evaluate("fetch('/api/clientes',{headers:{Authorization:'Bearer '+JSON.parse(sessionStorage.ac_sesion).token}}).then(r=>r.json()).then(x=>x.length)")
            assert filas == total, (filas, total)
            assert hoja['A5'].value == 'Apellidos'
        pf21()

        @caso('PF-22', 'Gerencia', 'Imprimir / guardar PDF: la versión impresa oculta el menú y los botones')
        def pf22():
            g.emulate_media(media='print')
            assert g.locator('nav.ac-lateral').is_hidden()
            assert g.locator('button:has-text("Aplicar")').is_hidden()
            expect(g.get_by_text('Clientes por segmento (hoy)')).to_be_visible()
            g.pdf(path=os.path.join(CAPTURAS, '..', 'dashboard_impreso_prueba.pdf'), format='A4', print_background=True)
            g.emulate_media(media='screen')
        pf22()

        # ---------- Administrador ----------
        ad = nueva_pagina(nav)

        @caso('PF-23', 'Admin TI', 'Crear un usuario; al desactivarlo, su sesión abierta se cierra')
        def pf23():
            entrar(ad, 'admin')
            ad.click('a:has-text("Usuarios")')
            ad.fill('input[aria-label="Nombre"]', 'Diego Recepción')
            ad.fill('input[aria-label="Correo"]', 'diego.recepcion@atlanticcity.test')
            ad.select_option('select[aria-label="Rol"]', 'operaciones')
            ad.fill('input[aria-label="Contraseña inicial"]', 'corta')
            ad.click('button:has-text("Crear")')
            expect(ad.locator('.alert-danger')).to_contain_text('al menos 8 caracteres')
            ad.fill('input[aria-label="Contraseña inicial"]', 'Recepcion2026')
            ad.click('button:has-text("Crear")')
            expect(ad.locator('.alert-success')).to_contain_text('creado')
            foto(ad, '09_usuarios')
            nuevo = nueva_pagina(nav)
            entrar(nuevo, None, 'Recepcion2026', 'diego.recepcion@atlanticcity.test')
            expect(nuevo.locator('h1')).to_have_text('Clientes')
            ad.locator('tr:has-text("Diego Recepción") button:has-text("Desactivar")').click()
            expect(ad.locator('.alert-success')).to_contain_text('ya no puede ingresar')
            nuevo.click('a:has-text("+ Nuevo cliente")')
            nuevo.goto(URL + '/clientes')
            expect(nuevo.locator('#clave')).to_be_visible(timeout=5000)
            # Sustitutorio: la pantalla de ingreso explica el motivo y el login informa la desactivación
            expect(nuevo.locator('.alert-warning')).to_contain_text('desactivado')
            nuevo.fill('#correo', 'diego.recepcion@atlanticcity.test')
            nuevo.fill('#clave', 'Recepcion2026')
            nuevo.click('button:has-text("Ingresar")')
            expect(nuevo.locator('.alert-danger')).to_contain_text('Su usuario está desactivado')
        pf23()

        @caso('PF-24', 'Admin TI', 'El administrador no puede desactivarse ni cambiarse el rol a sí mismo')
        def pf24():
            fila = ad.locator('tr:has(.badge:has-text("usted"))')
            expect(fila.locator('button:has-text("Desactivar")')).to_have_count(0)
            expect(fila.locator('select')).to_be_disabled()
        pf24()

        @caso('PF-14', 'Todos', 'Sin errores inesperados en la consola del navegador')
        def pf14():
            # Los 4xx provocados a propósito (clave errada, duplicados, rango inválido, sesión desactivada) se muestran
            # en la consola como "Failed to load resource"; cualquier otro error hace fallar el caso.
            otros = [e for e in errores_consola if 'Failed to load resource' not in e]
            assert not otros, otros
        pf14()

        nav.close()

    with open(os.path.join(CAPTURAS, '..', 'resultados_funcionales.json'), 'w', encoding='utf8') as f:
        json.dump({'fecha': time.strftime('%Y-%m-%d %H:%M'), 'resultados': resultados}, f, ensure_ascii=False, indent=1)
    aprobados = sum(1 for r in resultados if r[3] == 'Aprobado')
    print(f'\n{aprobados} de {len(resultados)} aprobados')
    return 0 if aprobados == len(resultados) else 1


if __name__ == '__main__':
    sys.exit(main())
