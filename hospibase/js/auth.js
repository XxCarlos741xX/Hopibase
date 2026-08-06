/* ===========================================================
   auth.js — Inicio de sesión, registro de pacientes, manejo de la
   sesión activa y protección de vistas por rol.
   =========================================================== */

// A dónde va cada rol después de iniciar sesión.
const RUTAS_POR_ROL = {
  administrador: 'views/admin.html',
  doctor: 'views/doctor.html',
  paciente: 'views/patient.html'
};

const Auth = {
  /** Devuelve el usuario autenticado o null si no hay sesión válida. */
  usuarioActual() {
    const sesion = Storage.leer(CLAVES.SESION, null);
    if (!sesion || !sesion.usuarioId) return null;
    const usuario = Usuarios.porId(sesion.usuarioId);
    if (!usuario) {
      // La cuenta fue eliminada mientras la sesión seguía abierta.
      Storage.eliminar(CLAVES.SESION);
      return null;
    }
    return usuario;
  },

  iniciarSesion(email, clave) {
    const correo = String(email || '').trim().toLowerCase();
    if (!correo || !clave) return { ok: false, mensaje: 'Escribe tu correo y tu contraseña.' };

    const usuario = Usuarios.porEmail(correo);
    // Mismo mensaje para usuario inexistente y clave incorrecta: no se
    // revela qué correos están registrados.
    if (!usuario || usuario.clave !== hashClave(String(clave))) {
      return { ok: false, mensaje: 'Correo o contraseña incorrectos.' };
    }

    Storage.guardar(CLAVES.SESION, {
      usuarioId: usuario.id,
      rol: usuario.rol,
      inicio: new Date().toISOString()
    });

    return { ok: true, mensaje: `Bienvenido, ${usuario.nombre}.`, datos: usuario };
  },

  /** Registro público: siempre crea cuentas con rol paciente. */
  registrarPaciente(datos) {
    return Usuarios.crear({ ...datos, rol: 'paciente', especialidad: '' });
  },

  cerrarSesion() {
    Storage.eliminar(CLAVES.SESION);
  },

  /** Ruta de la vista principal del rol, relativa a la carpeta indicada. */
  rutaDe(rol, base = '') {
    return base + (RUTAS_POR_ROL[rol] || 'index.html');
  },

  /**
   * Guardián de vistas. Se llama al inicio de cada panel:
   *   const usuario = Auth.proteger(['doctor']);
   * Si no hay sesión manda al login; si el rol no coincide, manda al
   * panel que sí le corresponde.
   */
  proteger(rolesPermitidos) {
    const usuario = this.usuarioActual();
    if (!usuario) {
      window.location.replace('../index.html');
      return null;
    }
    if (!rolesPermitidos.includes(usuario.rol)) {
      window.location.replace('../' + this.rutaDe(usuario.rol));
      return null;
    }
    return usuario;
  }
};
