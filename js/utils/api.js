// =============================================================================
// Módulo de comunicación con la API y utilidades compartidas
// Requiere js/config.js cargado antes.
// =============================================================================

const CLAVE_SESION = "sesionMatricula";

// -----------------------------------------------------------------------------
// SESIÓN (token JWT y datos del usuario). Se guarda en sessionStorage:
// al cerrar la pestaña la sesión termina. Solo guarda el token, no datos académicos.
// -----------------------------------------------------------------------------
const Sesion = {
  guardar(token, usuario, perfil) {
    sessionStorage.setItem(CLAVE_SESION, JSON.stringify({ token, usuario, perfil }));
  },

  obtener() {
    try {
      return JSON.parse(sessionStorage.getItem(CLAVE_SESION));
    } catch (error) {
      return null;
    }
  },

  token() {
    const sesion = this.obtener();
    return sesion ? sesion.token : null;
  },

  actualizarPerfil(perfil) {
    const sesion = this.obtener();
    if (sesion) {
      sesion.perfil = perfil;
      sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    }
  },

  limpiar() {
    sessionStorage.removeItem(CLAVE_SESION);
  },

  cerrar() {
    this.limpiar();
    window.location.href = RAIZ_FRONT + "index.html";
  },

  rutaPanel(rol) {
    return RAIZ_FRONT + (rol === "administrador"
      ? "pages/admin/panel-admin.html"
      : "pages/estudiante/panel-estudiante.html");
  },

  // Protege una página privada: exige sesión y rol. Devuelve la sesión o null (y redirige).
  exigir(rolRequerido) {
    const sesion = this.obtener();

    // Freno de seguridad: si la página se redirige muchas veces seguidas, se corta el ciclo
    try {
      const ahora = Date.now();
      const marcas = JSON.parse(sessionStorage.getItem("marcasRedireccion") || "[]").filter((t) => ahora - t < 5000);
      marcas.push(ahora);
      sessionStorage.setItem("marcasRedireccion", JSON.stringify(marcas));
      if (marcas.length > 6) {
        sessionStorage.clear();
        document.body.innerHTML = '<div style="padding:2rem;font-family:sans-serif">Se detectó un ciclo de redirección y se cerró la sesión. <a href="' + RAIZ_FRONT + 'index.html">Volver al inicio de sesión</a></div>';
        return null;
      }
    } catch (error) {
      // sin sessionStorage: se continúa normal
    }

    if (!sesion || !sesion.token) {
      window.location.href = RAIZ_FRONT + "index.html";
      return null;
    }
    if (sesion.usuario.rol !== "estudiante" && sesion.usuario.rol !== "administrador") {
      // Rol sin panel en este frontend (evita redirecciones en bucle)
      this.cerrar();
      return null;
    }
    if (sesion.usuario.rol !== rolRequerido) {
      window.location.href = this.rutaPanel(sesion.usuario.rol);
      return null;
    }
    return sesion;
  }
};

// -----------------------------------------------------------------------------
// PETICIONES (fetch con async/await, igual que en los ejemplos de clase)
// Lanza un Error con el mensaje del backend. error.esRed = true si no hubo conexión.
// -----------------------------------------------------------------------------
async function peticion(metodo, ruta, cuerpo) {
  const headers = { "x-api-key": API_KEY };
  const token = Sesion.token();

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (cuerpo !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let respuesta;
  try {
    respuesta = await fetch(API_URL + ruta, {
      method: metodo,
      headers,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
    });
  } catch (error) {
    const errorRed = new Error("No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.");
    errorRed.esRed = true;
    throw errorRed;
  }

  let data = null;
  try {
    data = await respuesta.json();
  } catch (error) {
    data = null;
  }

  if (!respuesta.ok || !data || data.success !== true) {
    // Token vencido o inválido: se vuelve al login
    if (respuesta.status === 401 && token) {
      Sesion.limpiar();
      window.location.href = RAIZ_FRONT + "index.html?sesion=expirada";
    }

    const errorApi = new Error((data && data.message) || "Ocurrió un error inesperado en el servidor.");
    errorApi.status = respuesta.status;
    throw errorApi;
  }

  return data;
}

const api = {
  get: (ruta) => peticion("GET", ruta),
  post: (ruta, cuerpo) => peticion("POST", ruta, cuerpo === undefined ? {} : cuerpo),
  put: (ruta, cuerpo) => peticion("PUT", ruta, cuerpo),
  patch: (ruta, cuerpo) => peticion("PATCH", ruta, cuerpo),
  delete: (ruta) => peticion("DELETE", ruta)
};

// -----------------------------------------------------------------------------
// UTILIDADES DE INTERFAZ
// -----------------------------------------------------------------------------

// Evita inyectar HTML con datos que vienen de la base de datos
function escaparHTML(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Alerta global de la página (div#alertaPagina). tipo: danger | success | warning | info
function mostrarAlerta(mensaje, tipo = "danger", idAlerta = "alertaPagina") {
  const alerta = document.getElementById(idAlerta);
  if (!alerta) return;

  alerta.className = `alert alert-${tipo} alert-dismissible py-2 small mb-4`;
  alerta.innerHTML = `<span>${escaparHTML(mensaje)}</span><button type="button" class="btn-close btn-sm" aria-label="Cerrar"></button>`;
  alerta.querySelector(".btn-close").addEventListener("click", () => alerta.classList.add("d-none"));
}

function ocultarAlerta(idAlerta = "alertaPagina") {
  const alerta = document.getElementById(idAlerta);
  if (alerta) alerta.classList.add("d-none");
}

// Botón con estado de carga (evita doble clic mientras espera a la API)
function botonCargando(boton, cargando, textoCargando = "Procesando...") {
  if (!boton) return;

  if (cargando) {
    boton.dataset.htmlOriginal = boton.innerHTML;
    boton.disabled = true;
    boton.innerHTML = `<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>${textoCargando}`;
  } else {
    boton.disabled = false;
    if (boton.dataset.htmlOriginal) {
      boton.innerHTML = boton.dataset.htmlOriginal;
    }
  }
}

// Bloques de estado para listas y tablas
function htmlCargando(texto = "Cargando...") {
  return `
    <div class="text-center py-5 text-body-secondary">
      <div class="spinner-border spinner-border-sm text-success me-2" role="status" aria-hidden="true"></div>
      <span class="small">${escaparHTML(texto)}</span>
    </div>`;
}

function htmlVacio(icono, titulo, detalle = "") {
  return `
    <div class="text-center py-5">
      <i class="bi ${icono} fs-1 text-body-secondary"></i>
      <p class="fw-semibold text-body mt-2 mb-1">${escaparHTML(titulo)}</p>
      ${detalle ? `<p class="text-body-secondary small mb-0">${detalle}</p>` : ""}
    </div>`;
}

function htmlError(mensaje) {
  return `
    <div class="text-center py-5">
      <i class="bi bi-wifi-off fs-1 text-danger"></i>
      <p class="fw-semibold text-body mt-2 mb-1">No se pudo cargar la información</p>
      <p class="text-body-secondary small mb-3">${escaparHTML(mensaje)}</p>
      <button type="button" class="btn btn-outline-success btn-sm btn-reintentar">
        <i class="bi bi-arrow-clockwise me-1"></i> Reintentar
      </button>
    </div>`;
}

// Muestra el error dentro de un contenedor y conecta el botón "Reintentar"
function mostrarErrorEn(contenedor, error, reintentar, colspan) {
  const html = htmlError(error.message);
  contenedor.innerHTML = colspan ? `<tr><td colspan="${colspan}">${html}</td></tr>` : html;

  const boton = contenedor.querySelector(".btn-reintentar");
  if (boton && reintentar) {
    boton.addEventListener("click", reintentar);
  }
}

function filaMensaje(colspan, html) {
  return `<tr><td colspan="${colspan}">${html}</td></tr>`;
}

// -----------------------------------------------------------------------------
// FORMATO DE FECHAS Y HORARIOS
// -----------------------------------------------------------------------------
const ABREVIATURA_DIA = {
  lunes: "Lun", martes: "Mar", miercoles: "Mié", jueves: "Jue",
  viernes: "Vie", sabado: "Sáb", domingo: "Dom"
};

const ORDEN_DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

function formatearFecha(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatearFechaHora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-HN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
}

function fechaHoyLarga() {
  return new Date()
    .toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .toUpperCase();
}

// Convierte "2027-01-30" (input date) a ISO usando la hora local del navegador.
// finDelDia = true para fechas de cierre (23:59:59), así el último día cuenta completo.
function fechaLocalAISO(valor, finDelDia = false) {
  if (!valor) return "";
  return new Date(`${valor}T${finDelDia ? "23:59:59" : "00:00:00"}`).toISOString();
}

// Convierte un ISO del backend a "YYYY-MM-DD" local para un input date
function isoAFechaLocal(iso) {
  if (!iso) return "";
  const fecha = new Date(iso);
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

// "Lun · Jue 08:00–10:00" (agrupa los días que comparten la misma hora)
function textoHorarios(horarios) {
  if (!Array.isArray(horarios) || horarios.length === 0) return "Sin horario";

  const grupos = new Map();
  [...horarios]
    .sort((a, b) => ORDEN_DIAS.indexOf(a.dia) - ORDEN_DIAS.indexOf(b.dia))
    .forEach((h) => {
      const clave = `${h.hora_inicio}–${h.hora_fin}`;
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push(ABREVIATURA_DIA[h.dia] || h.dia);
    });

  return [...grupos.entries()].map(([horas, dias]) => `${dias.join(" · ")} ${horas}`).join(" / ");
}

function nombreDocente(maestro) {
  return maestro ? `${maestro.nombre} ${maestro.apellido}` : "Sin docente";
}

function capitalizar(texto) {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : "";
}

// Choque entre dos listas de horarios (mismo criterio que el backend):
// terminar a las 10:00 y empezar a las 10:00 NO es choque
function aMinutos(hora) {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

function horariosChocan(horariosA, horariosB) {
  return horariosA.some((a) =>
    horariosB.some((b) =>
      a.dia === b.dia &&
      aMinutos(a.hora_inicio) < aMinutos(b.hora_fin) &&
      aMinutos(b.hora_inicio) < aMinutos(a.hora_fin)
    )
  );
}

// Retardo para búsquedas mientras se escribe
function retardar(funcion, milisegundos = 350) {
  let temporizador;
  return (...argumentos) => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => funcion(...argumentos), milisegundos);
  };
}
