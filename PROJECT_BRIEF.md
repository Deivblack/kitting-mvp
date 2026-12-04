# Cómo se escanea en esta demo

Los números son ficticios. No se escanea pieza por pieza. Se escanea donde es fácil equivocarse.

Cada parte tiene una regla. El nombre de la regla se deja en inglés, para que la hoja y la app usen la misma palabra.

## REQUIRED_PACKAGE

Partes HV (`PN_Grp = HV`).

El operador escanea el número de parte y el código de cantidad de **cada paquete**. Una caja chica de tornillos no usa esta regla.

## REQUIRED_LINE

Es la regla normal. También es obligatoria cuando varias partes distintas comparten la misma ubicación en la orden (se parecen).

El operador escanea el número de parte **una vez** en esa línea. La cantidad que pide la orden ya aparece en la pantalla. Pulsa OK, o la corrige. También puede escanear el código de cantidad de la caja completa.

Si alguien guardó una regla más suelta (`CONFIRM_ONLY`) y la ubicación tiene varias partes, la app igual usa `REQUIRED_LINE`.

## CONFIRM_ONLY

Solo para consumibles baratos, y solo si un supervisor la pone.

El operador pulsa **Ya lo tomé**. No escanea.

## Si no hay fila en la hoja

- HV → `REQUIRED_PACKAGE`
- Todo lo demás → `REQUIRED_LINE`
- Ubicación compartida → siempre `REQUIRED_LINE`

## Quién cambia la regla

Supervisor y admin, en la orden. El cambio queda en la bitácora: quién, qué parte, la regla anterior y la nueva.

La pestaña del Sheet se llama `scan_rules`. Columnas, sin traducirlas: `PN`, `rule`, `reason`, `updated_by`, `updated_at`.

## Checkpoint

El checker escribe o escanea el número del kit. La lista pide volver a escanear solo:

- líneas HV
- líneas de ubicación compartida
- 2 o 3 líneas más, siempre las mismas para ese kit

El resto se ve, pero no hay que escanearlo. Luego marca bien, o pausa con motivo. Puede imprimir una etiqueta simple con el número del MO.

## Errores

Cada parte equivocada, cada cantidad corregida y cada diferencia del checkpoint se guarda con número de parte, ubicación, paso, persona y hora. El tablero muestra las partes y las ubicaciones con más errores en los últimos 7 días.
