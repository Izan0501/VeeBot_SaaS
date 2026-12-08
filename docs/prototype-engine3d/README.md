# Prototipo "VeeBot Prototipo 3D" (referencia)

Copia de solo lectura del prototipo que define el aspecto y el comportamiento de la landing (refactor M0–M8, ver `memory/01-Proyecto/Landing_Motor3D.md`).

- Origen: artifact `https://claude.ai/artifact/QCGeEwVJ4dPPu6qmSRbYkv`. Motor y estilos copiados el 2026-11-29; **diseño con fondo de partículas, Digital Twin, footer y nuevo orden de secciones (v18, aprobado el 2026-12-07) copiado el 2026-12-07**.
- Archivos:
  - `engine3d.js` (motor 3D), `veebot.css` (estilos), `Dashboard.dc.html` (dashboard) y `canvas.json`: sin cambios desde la primera copia.
  - `Main.dc.html` (landing, v18): orden **Hero → Digital Twin → Métricas → Comparador → Data → Misión → Precios → FAQ → Cierre**.
  - `particles.js`: campo de partículas de fondo y la cabeza del Digital Twin. M4 porta el campo y las formas caos, tabla y órbita (`client/src/landing/field/`); las demás formas se portan en los módulos siguientes.
  - `escenas.js` y `escenas.css`: escena del Digital Twin (CV, chat, etiquetas) y del footer.
  - `fondo.css`: secciones translúcidas sobre el canvas y "Así puntúa" / misión.
- No forma parte del build, de ESLint ni del typecheck: está fuera de `client/`.
- Los `.dc.html` necesitan el runtime del tipo de artifact "Design" (`support.js`), que no está en esta carpeta; para comparar visualmente, abrir el artifact.
