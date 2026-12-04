# Guion de demostración (5 minutos)

Para gerencia e IT. Una persona, un teléfono o una laptop. Los números son ficticios. Las contraseñas están solo en el README.

Abre la app con:

```bash
python3 -m http.server 8080
```

En el navegador: `http://127.0.0.1:8080`

Ten a la mano dos etiquetas de `test-labels/`:

- `6060B0000199` — se parece a una parte del rack, pero **no** está en la orden.
- `6060B0000101` — sí está, y comparte ubicación con otras dos.

Si no hay cámara, escribe el código en el cuadro de escaneo y pulsa Enter. Un escáner USB o Bluetooth hará eso solo. No hay que cambiar la app.

## 0:00 — Supervisor carga la orden

1. Entra como `supervisor@demo`.
2. Inicio → **Cargar una orden** → **Cargar el rack de ejemplo**.
3. Si ya estaba cargada, la app la abre.
4. Señala los avisos, sin que la app se caiga:
   - faltante (`SHORTAGE`, sin ubicación)
   - varias partes en la misma ubicación
   - una ubicación que es solo un número (`104`)
   - líneas HV
   - una cantidad que no cuadra con “por equipo × cantidad a armar”

## 1:30 — Operador escanea y arma

1. Salir. Entra como `operator@demo`.
2. **Mi kit** → la orden del rack → **Surtir y armar**.
3. Escanea `6060B0000199`.
   - La pantalla se pone roja.
   - Suena un error y, si el teléfono puede, vibra.
   - El texto dice que esa parte no está en la orden. No se suma nada.
4. Escanea `6060B0000101`.
   - Sale el aviso ámbar: en ese bin hay otras partes parecidas.
   - Confirma “Tengo la parte correcta”.
   - La cantidad de la línea ya está escrita. Pulsa OK. No se escanea tornillo por tornillo.
5. Busca los tornillos `8W10N0001302` (tapa). La regla dice `CONFIRM_ONLY`.
   - Pulsa **Ya lo tomé**. Un toque. No hay escaneo.
6. Pulsa **Atajo de demo: marcar el resto como listo**.
   - Di en voz alta: en el piso cada línea es un escaneo o un toque, no cada pieza. El atajo es solo para esta presentación.
   - La línea `SHORTAGE` queda abierta.
7. **Marcar el kit como armado** y confirma que el faltante sigue visible.

## 3:00 — Checker pone pausa y el supervisor suelta

1. Salir. Entra como `checker@demo`.
2. **Checkpoint 1**. Escribe o escanea `PULK6DEMO0001` y abre el kit.
3. La lista marca **Volver a escanear** solo en HV, en ubicaciones compartidas y en 2 o 3 líneas más. El resto dice que no entra en esta revisión.
4. Vuelve a escanear una línea HV, por ejemplo `9N22E0000501`, y la cantidad del paquete. Luego `6060B0000101`: la cantidad ya está llena, pulsa OK.
5. Deja otra línea marcada para re-escanear sin tocarla. **Marcar bien** no deja. **Poner en pausa** → **Falta una parte**.
6. Si quieres, pulsa **Imprimir etiqueta del kit**. Sale el número del MO.
7. Salir. Entra otra vez como `supervisor@demo`.
8. Abre la orden. **Soltar la pausa**.
9. **Entregar a producción**.

## 4:00 — SAP y el tablero

1. Entra como `sap@demo`.
2. **Movimientos**.
3. Muestra origen y destino. SAP sigue en “no”.
4. **Descargar pendientes de SAP (CSV)**. Cada fila es un movimiento.
5. Entra como `supervisor@demo`.
6. **Tablero**. Muestra:
   - kits por estado
   - diferencias de hoy (el escaneo incorrecto y la pausa siguen contando, aunque la pausa ya se soltó)
   - tiempo del kit, desde que se creó hasta que se entregó
   - el faltante
   - partes y ubicaciones con más errores en los últimos 7 días (el escaneo bloqueado sale ahí)

## Cierre para IT (medio minuto)

- El rol no se controla solo ocultando botones. El Apps Script vuelve a revisarlo antes de cada escritura. En el teléfono, sin Sheet, las mismas reglas viven en `js/engine.js`.
- Si no hay enlace, o el enlace no responde, la demo sigue y lo dice arriba. Los datos se quedan en ese navegador.
- Esta demo **no** es seguridad de producción. Lean `SECURITY.md`: SSO de la empresa, base de datos de verdad, cifrado, respaldos, retención, y teléfonos administrados.
- Una página web no puede impedir una captura de pantalla.

## Qué solo hace David

Está en el README, en “Qué solo debe hacer David”: crear el Sheet, pegar el Apps Script, y —si quieren una liga— activar GitHub Pages. Para volver a los datos de ejemplo: entra como admin, escribe `RESET` y pulsa reiniciar.
