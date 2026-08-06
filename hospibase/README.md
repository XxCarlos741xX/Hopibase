# HospiBase — Gestión hospitalaria (MVP frontend)

Prototipo funcional de gestión de citas médicas que corre **enteramente en el navegador**:
HTML5, Bootstrap 5, JavaScript vanilla y `localStorage` como única fuente de persistencia.

**Autores:** Carlos Coronel · Leandro Rodríguez

## Cómo ejecutarlo

### Desarrollo — Live Server (VS Code)

1. Instala la extensión **Live Server** (Ritwick Dey).
2. Abre en VS Code la carpeta raíz del proyecto, la que contiene `index.html`.
3. Clic derecho sobre `index.html` → **Open with Live Server**, o pulsa **Go Live** en la barra
   inferior. Se abre en `http://127.0.0.1:5500`.

### Producción — Netlify

El proyecto es estático puro: no hay compilación ni variables de entorno.

- Arrastra la carpeta del proyecto a la zona de **Deploys** en `app.netlify.com`. Netlify
  detecta `index.html` en la raíz y publica de inmediato.
- O conecta el repositorio de Git dejando vacío el comando de compilación y poniendo la raíz
  del proyecto como directorio de publicación.

### Lo que no funciona

Abrir `index.html` con doble clic desde el explorador de archivos. Con el esquema `file://` el
navegador trata el origen como opaco y puede bloquear o compartir el almacenamiento de forma
inconsistente entre vistas, con lo que la sesión se pierde al navegar de una página a otra.

## Cuentas de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@hospibase.co` | `Admin123` |
| Doctor | `julian.mesa@hospibase.co` | `Doctor123` |
| Doctor | `camila.ortiz@hospibase.co` | `Doctor123` |
| Paciente | `carlos.zapata@correo.co` | `Paciente123` |

Los datos semilla se cargan la primera vez que se abre la aplicación. Para volver al estado
inicial, ejecuta `Storage.reiniciar()` en la consola del navegador y recarga.

## Estructura

```
index.html                 login + registro de pacientes
css/styles.css             capa de estilos propia sobre Bootstrap 5
js/storage.js              acceso a localStorage, claves, semilla, hash de contraseña
js/auth.js                 login, registro, sesión y guardián de vistas por rol
js/users.js                CRUD de usuarios, validaciones, borrado en cascada
js/appointments.js         CRUD de citas, solapamiento, transiciones de estado
js/availability.js         franjas del doctor y cálculo de horarios libres
js/ui.js                   avisos, formatos de fecha/hora, escape de HTML
views/admin.html           panel administrativo
views/doctor.html          panel médico
views/patient.html         panel del paciente
HospiBase-documentacion.pdf  documentación completa: prompts, decisiones,
                             referencia de funciones y lecciones aprendidas
```

El orden de carga de los scripts es `storage → ui → users → availability → appointments → auth`
y **debe respetarse**: cada módulo usa a los anteriores.

Las vistas no contienen lógica de negocio: leen el DOM, llaman a un módulo y pintan el
resultado. Cada operación de escritura devuelve `{ ok, mensaje, datos }`, así que la interfaz
siempre reacciona igual sin conocer el detalle interno.

## Qué hace cada rol

**Administrador** — CRUD completo de usuarios con asignación de rol, vista de todas las citas
con filtros por texto, estado, doctor y rango de fechas, cambio de estado y eliminación.

**Doctor** — publica franjas de disponibilidad recurrentes por día de la semana con duración de
consulta configurable, confirma y cancela citas, y las cierra como atendidas registrando la nota
de la revisión. Su panel separa **agenda** (citas abiertas: pendientes y confirmadas) de
**historial** (citas cerradas: atendidas y canceladas), de modo que una cita sale de la agenda
en cuanto se cierra. Las citas abiertas cuya fecha ya pasó permanecen en la agenda con la marca
«sin cerrar» para que no queden en el limbo, y la nota se puede completar o corregir desde el
historial.

**Paciente** — se registra, elige doctor y fecha, ve los horarios libres calculados a partir de
la disponibilidad publicada, solicita la cita, la cancela si aún está abierta y lee la nota del
doctor una vez atendida.

## Modelo de datos

Cuatro claves en localStorage, todas con prefijo `hb_`:

| Clave | Contenido |
|---|---|
| `hb_usuarios` | `{ id, nombre, documento, email, telefono, rol, especialidad, clave, creadoEn }` |
| `hb_citas` | `{ id, pacienteId, doctorId, fecha, hora, horaFin, duracionMin, motivo, estado, notaAtencion, atendidaEn, creadaEn, historial[] }` |
| `hb_disponibilidades` | `{ id, doctorId, diaSemana (1–7), horaInicio, horaFin, duracionMin }` |
| `hb_sesion` | `{ usuarioId, rol, inicio }` |

Las fechas son cadenas `'AAAA-MM-DD'`, las horas cadenas `'HH:MM'` de 24 horas, y los
identificadores llevan prefijo por tipo (`USR-`, `CIT-`, `DIS-`).

## Funciones principales

El detalle completo de cada función está en la sección 3 del PDF. Resumen para orientarse:

**`storage.js`** — `Storage.leer/guardar/eliminar/reiniciar` encapsulan localStorage;
`Storage.disponible()` verifica que el navegador lo permita; `Storage.nuevoId(prefijo)` genera
identificadores; `hashClave(texto)` evita guardar contraseñas en texto plano;
`sembrarDatosIniciales()` carga los datos de ejemplo una sola vez.

**`ui.js`** — `UI.aviso()` es el canal único de retroalimentación al usuario; `UI.escapar()` es
obligatorio antes de insertar datos del usuario en `innerHTML`; `UI.aMinutos()/UI.aHora()`
convierten horas para poder compararlas; `UI.fechaLocal()` parsea fechas a mano porque
`new Date(iso)` resta un día en Colombia.

**`users.js`** — `Usuarios.validar(datos, idActual)` devuelve el arreglo de errores y es donde
se agregan reglas nuevas; `crear/actualizar/eliminar` completan el CRUD; `eliminar` borra en
cascada las citas y disponibilidades del usuario.

**`availability.js`** — `Disponibilidad.franjasDeFecha(doctorId, fecha)` es la función central
del flujo del paciente: traduce las franjas recurrentes a horas concretas, descarta las
pasadas y marca las ocupadas.

**`appointments.js`** — la matriz `TRANSICIONES` declara qué estados puede fijar cada rol;
`Citas.buscar(filtros)` garantiza el aislamiento por doctor y paciente; `Citas.haySolape()`
impide cruces; `Citas.transicionesPosibles()` permite que las vistas dibujen sólo los botones
permitidos; `Citas.cambiarEstado(id, estado, usuario, { nota })` guarda la nota de la revisión
cuando el estado destino es `atendida`; `Citas.guardarNota()` la corrige después sin tocar el
estado.

**`auth.js`** — `Auth.proteger(roles)` abre cada vista y redirige si no hay sesión o el rol no
corresponde; `Auth.registrarPaciente()` fuerza el rol para que el registro público nunca cree
doctores ni administradores.

**Controladores de vista** — `doctor.html` → `abrirNota(citaId, modo)` es el único punto que
marca una cita como atendida: el botón de la tarjeta abre el modal de la nota, no cambia el
estado directamente. Cada HTML lleva al final su propio script. Todos exponen
`pintarTodo()`, que se llama después de cualquier escritura en lugar de actualizar el DOM a
mano.

## Dónde tocar según el cambio

| Si hay que… | Archivo y punto de entrada |
|---|---|
| Cambiar quién puede cambiar un estado | `appointments.js` → matriz `TRANSICIONES` |
| Agregar una regla de validación de usuarios | `users.js` → `Usuarios.validar()` |
| Cambiar duraciones de consulta permitidas | `availability.js` → `Disponibilidad.crear()` y el selector de `doctor.html` |
| Permitir festivos o excepciones de un día | `availability.js` → `Disponibilidad.franjasDeFecha()` |
| Cambiar colores o tipografías | `css/styles.css` → variables `:root` |
| Cambiar qué citas ve la agenda del doctor | `doctor.html` → constantes `ESTADOS_ABIERTOS` y `ESTADOS_CERRADOS` |
| Hacer obligatoria la nota de atención | `appointments.js` → `cambiarEstado()`, rechazar nota vacía |
| Cambiar el largo máximo de la nota | `appointments.js` → `LIMITE_NOTA`, y el `maxlength` en `doctor.html` |
| Agregar un campo a la cita | `appointments.js` → `Citas.crear()` y el HTML que la muestra |
| Migrar a una API real | `storage.js` completo, y volver asíncronas las llamadas |

## Reglas de negocio

- **Estados**: `pendiente` → `confirmada` → `atendida`, con `cancelada` como salida.
- **Transiciones por rol**: el paciente sólo cancela; el doctor confirma, cancela y marca
  atendida; el administrador puede cualquier transición permitida.
- **Sin solapamiento**: al crear una cita se verifica que ni el doctor ni el paciente tengan
  otra cita activa en ese rango. Las citas canceladas liberan el cupo.
- **Sin fechas pasadas**: no se agenda hacia atrás, y hoy sólo aparecen las horas que aún no
  han pasado.
- **Aislamiento**: un paciente sólo ve y modifica sus citas; un doctor, sólo las asignadas a él.
- **Agenda vs. historial**: en el panel del doctor el corte es por estado, no por fecha. Una
  cita abandona la agenda en cuanto se cierra (atendida o cancelada).
- **Nota de la revisión**: al marcar una cita como atendida el doctor puede registrar una nota
  (máximo 500 caracteres, opcional). La escribe sólo el doctor asignado, la ven el paciente en
  su historial y el administrador en la tabla general, y se conserva si la cita se reabre.

## Limitaciones conocidas

La protección de vistas es una guía de navegación, no un control de acceso: sin servidor,
cualquiera puede reescribir `hb_sesion` desde la consola. El hash de contraseña evita guardarlas
en texto plano, pero no es seguridad real. Publicado en Netlify el sitio es accesible desde
cualquier parte, pero **cada visitante tiene su propia copia de los datos**: quien agenda desde
su celular no aparece en la agenda que ve el doctor desde otro equipo. El detalle está en el PDF.
