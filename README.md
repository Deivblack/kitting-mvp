# Kitting — seguimiento de material (demo)

Prototipo para que gerencia e IT vean un puente: hoy el teléfono lee el código con la cámara; mañana un escáner USB o Bluetooth (modo teclado) escribe en el mismo cuadro y manda Enter. **No hay que cambiar la app.**

Hoy, entre el resurtido de kitting y el escaneo de producción, no hay visibilidad. Esta demo muestra ese tramo con **datos ficticios**.

No es el sistema final. No usa números de parte ni órdenes reales.

## English summary

Mobile-first static prototype. One data door: `js/api.js`. Google Sheet as the database (one tab per table) plus an Apps Script web app. If the Sheet URL is empty or unreachable, the app keeps working on this device and shows an offline warning. Demo login only. Passwords are listed once, below. Read `SECURITY.md` before any publish. Do not load real part numbers or order numbers.

## Cómo abrirlo en esta computadora

Hace falta un servidor local pequeño. Si abres el archivo directo, el navegador bloquea los diccionarios de idioma.

En la carpeta `kitting-mvp`:

```bash
python3 -m http.server 8080
```

En el navegador: [http://127.0.0.1:8080](http://127.0.0.1:8080)

En el teléfono, en la misma red Wi-Fi, usa la IP de la computadora y el puerto 8080. Si el Sheet no está conectado, la demo igual funciona.

La hoja de etiquetas de prueba (código de barras Code 128, datos ficticios) está en [http://127.0.0.1:8080/test-labels/](http://127.0.0.1:8080/test-labels/).

## Usuarios de prueba

No hay registro. Entras con uno de estos correos. La contraseña está **solo aquí**.

| Correo | Contraseña | Rol | Para qué |
| --- | --- | --- | --- |
| admin@demo | Demo-Admin-17 | Admin | Personas, roles, lugares, reiniciar la demo |
| supervisor@demo | Demo-Super-17 | Supervisor / líder | Cargar órdenes, aprobar, soltar pausas, tablero |
| operator@demo | Demo-Oper-17 | Operador de kitting | Surtir y armar la orden asignada, sobrantes, resurtido |
| checker@demo | Demo-Check-17 | Checker | Solo checkpoint 1 |
| mpchecker@demo | Demo-Mp-17 | Checker de MP | Solo checkpoint 2 |
| sap@demo | Demo-Sap-17 | SAP / consulta | Ver movimientos, exportar lo pendiente, marcar SAP |

El idioma de cada persona empieza en inglés. En la entrada puedes cambiar EN / ES. Se guarda en su perfil.

## Guion de 5 minutos

Está en español, para gerencia e IT: `docs/guion-demo-es.md`.

## Pantallas

1. **Entrada** — correo y contraseña. EN / ES.
2. **Inicio** — botones grandes. Solo lo que ese rol puede hacer.
3. **Cargar orden** — supervisor. Pega o sube un CSV, o carga el ejemplo.
4. **Surtir / armar** — operador. Orden de caminata por ubicación. No se escanea pieza por pieza. Cada línea muestra su regla: `REQUIRED_PACKAGE`, `REQUIRED_LINE` o `CONFIRM_ONLY`.
5. **Checkpoint 1 y 2** — se abre el kit con su número. Solo se vuelven a escanear HV, ubicaciones compartidas y 2 o 3 líneas más. Falta, sobra o bien. OK, o pausa con motivo. Se puede imprimir una etiqueta con el número del MO.
6. **Devoluciones** — sobrante (vuelve a stock) o dañada (jaula, con aprobación).
7. **Movimientos** — la hoja de reubicación. El clerk de SAP marca “Actualizado SAP” y descarga el CSV pendiente.
8. **Tablero** — supervisor. Estados, pausas, diferencias de hoy, tiempo por kit, faltantes, y las partes y ubicaciones con más errores en 7 días.
9. **Admin** — personas, roles, lugares.

En cada pantalla, el nombre de quien entró queda como marca de agua suave.

Las tres reglas de escaneo están explicadas en `PROJECT_BRIEF.md`. Los nombres se dejan en inglés: `REQUIRED_PACKAGE`, `REQUIRED_LINE`, `CONFIRM_ONLY`.

## Formato de la orden (CSV)

Puedes subir `data/sample-mo-rack.csv` o `data/sample-mo-server.csv`.

La primera parte es la cabecera (un dato por renglón). Luego una línea en blanco no es obligatoria. Después va la tabla.

```text
pick_list_no,PULK6DEMO0001
mo_no,MO:100099990001
mo_alt,F-DEMORACK1
fg_pn,5R90FG0009001
model_rack,"900-101, RACK DEMO"
kit_type,Rack
build_date,2026-12-04
build_qty,4
component_pn,hp_pn,description,pn_grp,qty_per,total_qty,bin_no,warehouse
6060B0000101,HP-DEMO-2101,DEMO bracket left,BUILD,2,8,1A-2,H71
```

Nombres aceptados, entre otros: Component, PN, HP_PN, Description, PN_Grp, Qty per unit, Total QTY, Bin_No, Wh.

Si Excel en español separa con punto y coma, también sirve.

Dos tipos de kit: **Rack** y **Server**.

La app avisa, y no se detiene, si hay SHORTAGE, un PN repetido, varios PN en la misma ubicación, una ubicación que es solo un número, o una línea HV.

## Etiquetas

Cada etiqueta de parte lleva el PN en Code 128. También hay etiquetas de cantidad (`QTY-4`) y de lote (`LOT-DEMO-A1`).

En la app: primero se escanea el PN. Si ese PN no está en la orden, la pantalla se pone roja, vibra y suena un error: la parte no entra. Si sí está, se escanea la cantidad y esa cantidad se suma al renglón. Si la ubicación tiene varias partes, sale un aviso ámbar de “se parecen”.

El cuadro de escaneo también sirve para el escáner de teclado: el foco está en el cuadro, el escáner escribe el código y manda Enter.

## Qué solo debe hacer David

El prototipo no crea cuentas ni servicios de pago. Estas tres cosas las haces tú (o IT), cuando quieras:

### 1. Crear el Google Sheet

1. Entra a [Google Sheets](https://sheets.google.com) y crea un libro en blanco. Ponle de nombre `Kitting MVP DEMO`.
2. La primera hoja debe llamarse `users`. Crea las otras pestañas con estos nombres exactos: `mos`, `mo_lines`, `scans`, `movements`, `returns`, `audit_log`, `locations`, `scan_rules`.
3. En cada pestaña: Archivo → Importar → Subir, y elige el CSV de `data/sheet/` con el mismo nombre. Opción: **reemplazar la hoja actual**. Separador: coma.
4. Selecciona todas las columnas y pon formato **Texto sin formato** (Formato → Número → Texto sin formato). Así un bin como `104` no se convierte en número.

### 2. Pegar el Apps Script y publicarlo

1. En el Sheet: Extensiones → Apps Script.
2. Borra el código de ejemplo.
3. Pega todo el archivo `gas/Code.gs`. El nombre del archivo en el proyecto puede ser `Code.gs`.
4. Agrega un archivo (el botón +) llamado `Engine.gs` y pega ahí todo `gas/Engine.gs`. Tiene que ser el mismo contenido que `js/engine.js`.
5. Engrane → Configuración del proyecto → marca **Mostrar el archivo de manifiesto**. Abre `appsscript.json` y déjalo como `gas/appsscript.json` (zona America/Chicago y runtime V8).
6. Implementar → Nueva implementación → tipo **Aplicación web**.
   - Descripción: `Kitting MVP demo`
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
7. Autoriza el acceso cuando Google lo pida (es tu Sheet de demo).
8. Copia la URL que termina en `/exec`.
9. En la pantalla de entrada de la app, abre **Conexión con Google (opcional)** y pega esa URL. Se guarda en este navegador. No la pongas en el código ni en GitHub.

Si la URL falta o no abre, la app sigue en el teléfono y lo dice arriba.

El script espera POST con `Content-Type: text/plain` y un JSON adentro. Así el navegador no hace una petición previa (preflight) de CORS.

Esto es seguridad de **demo**, no de producción. El detalle está en `SECURITY.md`.

### 3. GitHub Pages (solo si quieres una liga)

1. Crea un repositorio y sube esta carpeta.
2. Settings → Pages → rama `cursor/kitting-mvp-8e65` (o `main` si la copiaste ahí) → carpeta raíz.
3. Cualquiera con la liga puede abrirla. No subas datos reales. Lee `SECURITY.md`.

No actives Pages si solo la van a ver en una computadora de la sala.

## Cómo reiniciar los datos de demo

1. Entra como `admin@demo`.
2. Abre **Admin**.
3. Escribe `RESET` en el cuadro.
4. Pulsa **Reiniciar datos de demostración**.

Vuelven las dos órdenes de ejemplo y las personas de esta tabla. Lo que hayas cargado en la demo se borra.

- Si el Sheet **está** conectado, también se limpian las pestañas del Sheet y se vuelven a escribir las filas de ejemplo.
- Si solo quieres limpiar el teléfono: en el navegador, borra los datos del sitio y recarga. El Sheet no cambia.

## Carpetas

| Ruta | Qué es |
| --- | --- |
| `index.html` | La app |
| `js/api.js` | Única puerta de datos |
| `js/engine.js` | Reglas de negocio |
| `js/ui.js` | Pantallas |
| `locales/en.json`, `locales/es.json` | Textos |
| `gas/` | Apps Script para pegar en Google |
| `data/sheet/` | CSV para importar al Sheet |
| `data/sample-mo-*.csv` | Órdenes de ejemplo para cargar |
| `test-labels/` | Etiquetas Code 128 para imprimir |
| `docs/guion-demo-es.md` | Guion de 5 minutos |
| `PROJECT_BRIEF.md` | Reglas de escaneo, en palabras simples |
| `docs/modelo-de-datos.md` | Tablas en palabras simples |
| `SECURITY.md` | Límites y camino a producción |

## Roles (también los exige el script)

- **Admin:** personas, roles, lugares y el reinicio. Ve todo.
- **Supervisor:** carga órdenes, aprueba diferencias y devoluciones dañadas, suelta pausas, tablero, bitácora y la regla de escaneo de una parte.
- **Operador:** resurtido, surtido y armado de **sus** órdenes, devolución de sobrante. No aprueba, no suelta pausas, no exporta y no ve el resto de las órdenes.
- **Checker y checker MP:** solo su checkpoint. OK, o pausa con motivo.
- **SAP / consulta:** ve movimientos, descarga lo que falta por actualizar en SAP y marca Actualizado SAP.

Una pausa, una devolución dañada y un cambio manual de cantidad piden aprobación del supervisor.

## Sonido, vibración y tiempo

Acierto: tono corto. Aviso: dos tonos. Error: tono grave, pantalla roja y vibración (si el teléfono la permite). A los 15 minutos sin toques, hay que entrar otra vez.

Los horarios de la bitácora se muestran en hora de Chicago.
