# Atlantic City · Sistema piloto de gestión de clientes

Proyecto del curso **Proyecto Desarrollo de los Componentes de la Capa de Vista** (IDAT, II.02.2026-III).
Autor: **Carlos Oraldo Falcon Castellano** · Docente: Mg. Daniel Arias Huallullo.

> Entrega de la Evaluación Final, actualizada para la **evaluación sustitutoria (15/12/2026)**. Todos los datos son **ficticios**.

### Cambios de la versión del sustitutorio (retroalimentación del revisor externo)

| Observación del revisor | Ajuste realizado |
|---|---|
| La fecha de cierre de las quejas no se veía en pantalla | Nueva columna **Cierre** en Atención al cliente |
| El usuario desactivado veía "Correo o contraseña incorrectos" y la otra sesión volvía al login sin explicación | El login responde **"Su usuario está desactivado. Consulte con TI"** y la pantalla de ingreso muestra el motivo del cierre de sesión |
| Para ver el mes anterior había que escribir las fechas a mano | Botón **Mes anterior** en el dashboard |
| Costó configurar MySQL al instalar | Instrucciones para crear un usuario de MySQL (abajo) |
| En las capturas, las quejas y visitas quedaron con 5 horas de diferencia (MySQL del revisor en UTC) | Cada conexión fija la hora de Lima (`SET time_zone`, variable `DB_ZONA_HORARIA`) |

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + React Router + Bootstrap 5 (Vite) |
| Backend | Node.js 20+ + Express 4 (API REST) |
| Base de datos | MySQL 8 (también probado en MariaDB 10.11) |
| Seguridad | Contraseñas con bcrypt, sesión con JWT, permisos por rol |
| Reportes | ExcelJS (exportación a Excel) e impresión a PDF desde el navegador |
| Pruebas | `node:test` + Supertest (unitarias e integración), Playwright (navegador), axe-core (accesibilidad) |

## Módulos de esta versión

| Módulo | Requerimientos |
|---|---|
| Inicio de sesión, roles y **administración de usuarios** (alta, cambio de rol, desactivación, contraseña) | RF-12 |
| Clientes: perfil único, búsqueda, detección de duplicados y **edición** | RF-01, RF-02 |
| Perfil 360° y registro de visitas | RF-03, RF-04 |
| Segmentación automática por frecuencia, gasto y **área preferida**, diaria y a pedido | RF-05, RF-10 |
| Tarea diaria: finaliza promociones vencidas y **avisa las que vencen en 7 días** | RF-10 |
| Promociones dirigidas (segmento y área, con consentimiento) y efectividad | RF-06 |
| **Promociones sugeridas** según segmento y área preferida | RF-07 |
| **Reportes**: dashboard por rango de fechas, clientes más activos, promociones más exitosas, **exportación a Excel** e impresión a PDF | RF-08, RF-09 |
| Quejas y solicitudes con responsable | RF-11 |

## Instalación y ejecución

Requisitos: **Node.js 20 o superior** y **MySQL 8** instalados.

> **Si MySQL no deja entrar con `root` y contraseña** (pasa en Linux, donde `root` usa autenticación del sistema), cree un usuario propio para el proyecto y use ese usuario en el `.env`:
>
> ```sql
> -- Entrar como administrador: sudo mysql   (en Windows: mysql -u root -p)
> CREATE USER 'atlantic'@'localhost' IDENTIFIED BY 'una-clave-segura';
> GRANT ALL PRIVILEGES ON atlantic_city.* TO 'atlantic'@'localhost';
> GRANT ALL PRIVILEGES ON atlantic_city_test.* TO 'atlantic'@'localhost';
> FLUSH PRIVILEGES;
> ```
>
> Luego, en `backend/.env`: `DB_USER=atlantic` y `DB_PASSWORD=una-clave-segura`.

```bash
# 1. Backend: dependencias y configuración
cd backend
npm install
copy .env.example .env      # en Linux/Mac: cp .env.example .env
#    Editar .env: DB_USER, DB_PASSWORD y JWT_SECRET

# 2. Crear la base de datos con datos de prueba
npm run db:init

# 3. Iniciar (sirve también el frontend ya compilado)
npm start
#    Abrir http://localhost:3000
```

Para modificar el frontend en modo desarrollo:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (redirige /api al backend)
npm run build      # genera frontend/dist, que sirve el backend
```

### Usuarios de prueba

Contraseña de todos: `Atlantic2026!`

| Correo | Rol |
|---|---|
| admin@atlanticcity.test | Administrador TI |
| marketing@atlanticcity.test | Marketing |
| atencion@atlanticcity.test | Servicio al Cliente |
| operaciones@atlanticcity.test | Operaciones |
| gerencia@atlanticcity.test | Gerencia |

## Pruebas

```bash
cd backend
npm test                 # unitarias + integración
npm run test:unit        # 13 pruebas de reglas de negocio (sin base de datos)
npm run test:integration # 16 pruebas de la API con MySQL (crea la base atlantic_city_test)
```

Las pruebas en el navegador (26 flujos), de accesibilidad, de teclado y de carga están en la carpeta
[`pruebas/`](pruebas/README.md) y se ejecutan con el sistema en marcha.

El detalle de los casos y sus resultados está en el **Plan de Pruebas** (documento Word).

## Estructura

```
atlantic-city-crm/
├── database/
│   ├── schema.sql        # DDL: 7 tablas, llaves, restricciones e índices
│   └── seed.sql          # datos ficticios (30 clientes, 175 visitas, 3 promociones pasadas)
├── backend/
│   ├── src/
│   │   ├── app.js        # configuración de Express y rutas
│   │   ├── server.js     # inicio + segmentación diaria
│   │   ├── config/db.js  # pool de conexiones MySQL
│   │   ├── middleware/   # autenticación, roles y errores
│   │   ├── reglas/       # reglas de negocio puras (probadas con unitarias)
│   │   ├── servicios/    # procesos con base de datos (segmentación)
│   │   └── rutas/        # endpoints REST
│   ├── scripts/          # crear base y generar datos de prueba
│   └── tests/            # unit/ e integration/
├── frontend/
│   └── src/              # App.jsx, api.js, paginas/
└── pruebas/              # pruebas con el sistema en ejecución (navegador, accesibilidad, carga)
```

## API (resumen)

| Método | Ruta | Rol |
|---|---|---|
| POST | /api/auth/login | público |
| GET | /api/clientes/:id (perfil 360°) | todos |
| GET | /api/clientes?buscar=&segmento=&area= | todos |
| POST / PUT | /api/clientes · /api/clientes/:id | operaciones, atención, marketing |
| POST | /api/clientes/:id/visitas | operaciones, atención |
| GET | /api/segmentos | todos |
| POST | /api/segmentos/recalcular | marketing |
| GET / POST | /api/promociones | marketing |
| GET | /api/promociones/sugeridas · /api/promociones/avisos | marketing |
| POST | /api/promociones/:id/enviar · /:id/uso | marketing · operaciones, atención |
| GET / POST / PATCH | /api/incidencias | atención |
| GET | /api/reportes/resumen?desde=&hasta= | gerencia, marketing, atención |
| GET | /api/reportes/excel?tipo=clientes\|visitas\|promociones\|incidencias&desde=&hasta= | gerencia, marketing, atención |
| GET | /api/usuarios | todos (lista para asignar responsables) |
| GET · POST · PATCH · PUT | /api/usuarios/admin · /api/usuarios · /:id · /:id/clave | admin |

El rol **admin** tiene acceso a todo.

## Control de versiones

El historial de cambios está en este repositorio (`git log`). Cada versión agrupa una parte del trabajo:
la versión del final preliminar, el backend de la entrega definitiva, el frontend y las pruebas con sus correcciones.

## Limitaciones conocidas

- Piloto probado en un equipo local con datos ficticios; en producción falta HTTPS, respaldo diario y monitoreo.
- Los umbrales de los segmentos y los descuentos sugeridos son valores iniciales para validar con Marketing.
- No incluido en el piloto: fusionar registros duplicados ya existentes (hoy se evita crear nuevos),
  eliminar los datos de un cliente a su pedido y bitácora de accesos (Ley N.° 29733), y envío real de las
  promociones por correo o SMS (el sistema registra a quién se dirigen).
