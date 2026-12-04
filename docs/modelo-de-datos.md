# Modelo de datos (en palabras simples)

Este documento explica qué guarda la demo y por qué. No usa números de parte ni órdenes reales. Todo es ficticio.

La app tiene **una sola puerta de datos**: el archivo `js/api.js`. Las pantallas no hablan con Google ni con el almacenamiento del teléfono. Si más adelante hay un servidor de verdad, se cambia `js/api.js` y las pantallas se quedan.

Las reglas (quién puede hacer qué, qué pasa al escanear, cuándo una orden cambia de estado) están en `js/engine.js`. El Google Apps Script usa una copia de esas mismas reglas (`gas/Engine.gs`) para que un botón oculto no baste: el script vuelve a revisar el rol antes de cada escritura.

## Dónde vive la información

1. **Google Sheet** (cuando David pega el enlace). Una pestaña por tabla.
2. **El teléfono o la computadora** (`localStorage`), si el enlace falta o no responde. Arriba aparece un aviso claro de que se trabaja sin conexión.

## Pestañas

### users — personas que entran

Cada fila es una persona.

- Correo (es el usuario; no hay registro abierto)
- Nombre (sale en la marca de agua)
- Rol: admin, supervisor, operator, checker, mpchecker o sap
- Huella de la contraseña (no la contraseña)
- Idioma: en o es
- Activo: yes o no

### mos — cabecera de la orden de material

Una fila es un kit (un rack o un servidor).

- Número de pick list, número de MO, código alterno (como F-DEMORACK1)
- Número del producto terminado (FG)
- Modelo / nombre del rack
- Tipo de kit: Rack o Server
- Fecha de armado y cantidad a armar
- Estado del kit
- Si está en pausa: motivo y en qué checkpoint
- Operador asignado
- Quién la creó y las horas de cada paso (creada, surtido, armada, revisada, verificada en MP, entregada)

Estados, en orden:

1. Created — creada
2. Picking — en surtido
3. Built — armada
4. Checked — revisada en checkpoint 1, u On hold — en pausa
5. MP verified — verificada en checkpoint 2, u On hold — en pausa
6. Delivered — entregada a producción

### mo_lines — renglones de la orden

Una fila es un componente.

- Número de parte (PN), HP PN si viene, descripción
- Grupo: BUILD, HV o vacío
- Cantidad por equipo y cantidad total
- Ubicación (bin) y almacén (Wh)
- Cantidad ya escaneada en surtido, en checkpoint 1 y en checkpoint 2

La app **avisa y no se cae** si ve:

- SHORTAGE o ubicación vacía (no hay bin)
- El mismo PN en dos renglones
- Varios PN distintos en la misma ubicación (se parecen)
- Una ubicación que es solo un número (no parece un lugar)
- Una línea HV
- Un total que no coincide con cantidad por equipo × cantidad a armar (se conserva el total del archivo)

### scans — cada lectura

Quién leyó qué, en qué paso (surtido, checkpoint 1, checkpoint 2 o corrección de cantidad), el lote, la cantidad, si estuvo bien, mal o de más, y la hora.

Una corrección manual de cantidad queda aquí como pendiente hasta que un supervisor la aprueba.

### movements — hoja de reubicación

Cada fila es un movimiento. Las columnas siguen la hoja de papel:

Nombre, fecha, material, descripción, número de cajas, cantidad, ubicación origen, ubicación destino, revisado físicamente, actualizado en SAP, comentarios, revisado por y fecha.

### returns — devoluciones

- Sobrante (excess): vuelve a stock. El operador puede registrarla.
- Dañada (damaged): va a la jaula de dañados. Lleva motivo y descripción. No se mueve hasta que el supervisor aprueba.

No hay foto en esta demo.

### audit_log — bitácora

Cada acción guarda: quién, qué hizo, sobre qué registro, el antes, el después y la hora. La contraseña nunca se escribe aquí; si hace falta nombrar la huella, se guarda como `[hidden]`.

### locations — lugares

No es una de las siete tablas de movimiento, pero el administrador tiene que poder editar lugares y que sobrevivan. Por eso hay una octava pestaña:

- Código y nombre
- Tipo: almacén, área de kitting, checkpoint, jaula de dañados, producción
- Activo sí o no

Lugares del flujo: bin de almacén → zona de kitting (sub-áreas) → armado del kit → checkpoint 1 (revisión de kitting) → checkpoint 2 (Material Production) → fase 1 de producción. La jaula de dañados es aparte.

### scan_rules — cómo se escanea cada parte

Una fila por número de parte. Columnas, con estos nombres: `PN`, `rule`, `reason`, `updated_by`, `updated_at`.

La regla usa el nombre en inglés: `REQUIRED_PACKAGE`, `REQUIRED_LINE` o `CONFIRM_ONLY`. Solo el supervisor y el admin la cambian. El cambio queda en la bitácora.

Si no hay fila, HV se escanea por paquete y el resto una vez por línea. Una ubicación con varias partes siempre queda en `REQUIRED_LINE`.

En `scans`, la nota guarda la ubicación y el paso (`bin:` y `step:`) cuando hay un error: parte incorrecta, cantidad corregida o diferencia en el checkpoint.

## Qué no es esto

No es SAP. No es la base definitiva. Es un puente para que gerencia e IT vean el flujo en un teléfono, con datos de mentira.
