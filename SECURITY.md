# Seguridad de esta demo

Esta nota es para gerencia e IT. Está en español sencillo y después en inglés.

## Qué hace el prototipo

- Una persona entra con correo y contraseña. No hay registro abierto.
- La contraseña **no se guarda en claro**. Se guarda una huella SHA-256.
- Cada escritura pasa por reglas de rol. En el teléfono las aplica `js/engine.js`. Si el Google Sheet está conectado, el Apps Script vuelve a aplicar el rol **antes de escribir**. Ocultar un botón no es el control.
- Cada acción queda en la bitácora: quién, qué, cuándo, antes y después.
- Si no hay enlace al Sheet, o el enlace no responde, la demo sigue en la memoria del navegador y muestra un aviso.
- La sesión del navegador se cierra tras unos 15 minutos sin uso.
- Los números de parte y de orden de esta demo son ficticios.

## Límites (léelos antes de publicarla)

Esto **no** es seguridad de producción.

- El acceso es de demostración. Las contraseñas están en el README a propósito, para que el equipo pueda entrar. Cualquiera con el README entra.
- La huella SHA-256 no tiene un secreto extra (no es un hash lento pensado para contraseñas reales). Sirve para no guardar el texto en claro en la demo. No resiste a un atacante.
- Si el proyecto se publica en GitHub Pages, la página y el código son públicos. El enlace del Apps Script, si alguien lo pega en un sitio público, permite hablar con el Sheet. No subas números reales.
- El Sheet hace de base de datos. Quien pueda abrir el Sheet ve los datos. Quien despliega el script actúa con la cuenta de esa persona.
- El Apps Script guarda un secreto de sesión en las propiedades del script la primera vez que alguien entra. Eso firma el token. Sigue siendo un control de demo.
- El token dura unas horas. El cierre por inactividad (15 minutos) ocurre en el navegador. Alguien con el token podría llamar al script hasta que el token venza.
- Una página web **no puede impedir capturas de pantalla**, ni que alguien copie los datos, ni que mire por encima del hombro.
- En modo sin conexión, una persona técnica puede modificar la memoria del navegador. El modo sin conexión es para enseñar el flujo, no para proteger datos.
- No hay cifrado de verdad en reposo más allá de lo que Google haga con el Sheet.
- No hay SSO de la empresa, ni MDM, ni respaldos, ni política de retención.

## Camino hacia producción

Cuando IT quiera un sistema de verdad, este prototipo no se “endurece” con parches. Se reemplaza el camino de datos:

1. **Identidad:** SSO de la empresa. Nadie comparte contraseñas de demo. Sin registro público.
2. **Servidor de la empresa:** los permisos viven en el servidor, no en el teléfono y no en un Sheet. Cada rol solo recibe los datos que le tocan. El operador solo ve la orden que tiene asignada.
3. **Base de datos de verdad**, con cifrado en reposo, respaldos y una política de retención (cuánto tiempo se guarda la bitácora y quién la consulta).
4. **Alojamiento de IT**, dentro de la red que corresponda. No GitHub Pages.
5. **Teléfonos administrados (MDM)** si el escáner y la cámara se usan en el piso.
6. El escáner USB o Bluetooth en modo teclado puede seguir igual: el campo de texto recibe el código y un Enter. Eso no depende de la marca del escáner.

Hasta entonces, usa solo datos ficticios.

---

# Security of this demo (English)

## What the prototype does

- Sign-in with email and password. No self-signup.
- The password is stored as a SHA-256 hash, not as plain text.
- Every write checks the role. The phone uses `js/engine.js`. When a Google Sheet is connected, the Apps Script checks the role again before it writes. Hiding a button is not the control.
- Every action is written to the audit log: who, what, when, before, and after.
- If the Sheet link is missing or unreachable, the demo keeps working in the browser and shows a clear offline warning.
- The browser session ends after about 15 minutes idle.
- Part numbers and order numbers in this demo are fictional.

## Limits

This is not production security.

- It is a demo login. The passwords are printed in the README on purpose. Anyone with the README can sign in.
- SHA-256 here has no extra secret and is not a slow password hash. It only avoids storing the plain password in the demo. It will not stop a determined attacker.
- A public GitHub Pages site exposes the page and the code. A published Apps Script URL can be used to talk to the Sheet. Do not load real part or order numbers.
- The Sheet is the database. Anyone who can open the Sheet can read it. The script runs as the person who deployed it.
- The script stores a session secret in Script Properties the first time someone signs in. That secret signs the demo token. It is still a demo control.
- The token lasts for hours. The 15-minute idle timeout is enforced in the browser. Someone who copies the token could call the script until the token expires.
- A web app cannot stop screenshots, copy-paste, or someone looking over a shoulder.
- In offline mode, a technical person can edit browser storage. Offline mode is there to show the flow, not to protect data.
- There is no application-level encryption at rest beyond what Google does for the Sheet.
- There is no company SSO, no MDM, no backups owned by the app, and no retention policy.

## Production path

Do not try to turn this prototype into the real system by tightening a few settings. Replace the data path:

1. Company SSO. No shared demo passwords and no public sign-up.
2. A company-hosted server. Permissions are enforced on the server. Each role receives only its own data. An operator sees only the assigned order.
3. A real database, with encryption at rest, backups, and a retention policy for the audit log.
4. Hosting by IT, on the network you choose. Not GitHub Pages.
5. Managed phones (MDM) if the camera and scanner are used on the floor.
6. A USB or Bluetooth keyboard-wedge scanner can stay as it is: it types into the scan box and sends Enter. The app does not need a new build for that scanner.
