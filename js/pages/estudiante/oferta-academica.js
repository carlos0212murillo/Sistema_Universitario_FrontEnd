document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("estudiante");
  if (!sesion) return;

  renderizarNavegacionEstudiante("matricula");

  // ---------------------------------------------------------------------------
  // Estado de la pantalla
  // ---------------------------------------------------------------------------
  let periodo = null;                 // período activo
  let matricula = null;               // matrícula actual (si existe)
  let inscritas = [];                 // clases con estado "inscrita"
  let esperas = [];                   // lista de espera del estudiante
  let secciones = [];                 // secciones del resultado actual (con filtros)
  const cacheSecciones = new Map();   // id -> sección (para poder mostrar la selección)
  const materiasPorId = new Map();    // id -> asignatura (para prerrequisitos)
  const abiertas = new Set();         // asignaturas con secciones desplegadas
  let aprobadas = new Set();          // ids de asignaturas ya aprobadas (historial académico)

  const idUsuario = sesion.usuario._id || sesion.usuario.id || sesion.usuario.cuenta || "estudiante";
  const CLAVE_SELECCION = `seleccionMatricula_${idUsuario}`;
  let seleccion = leerSeleccion();    // ids de secciones seleccionadas

  const contenedor = document.getElementById("contenedorAsignaturas");
  const inputBusqueda = document.getElementById("inputBusqueda");
  const filtroModalidad = document.getElementById("filtroModalidad");
  const checkSoloCupos = document.getElementById("checkSoloCupos");
  const btnVerSeleccion = document.getElementById("btnVerSeleccion");
  const btnConfirmar = document.getElementById("btnConfirmarMatriculaFinal");

  const modalConfirmar = new bootstrap.Modal(document.getElementById("modalConfirmarMatricula"));
  const modalExito = new bootstrap.Modal(document.getElementById("modalMatriculaExitosa"));

  function leerSeleccion() {
    try {
      const guardado = JSON.parse(sessionStorage.getItem(CLAVE_SELECCION));
      return Array.isArray(guardado) ? guardado : [];
    } catch (error) {
      return [];
    }
  }

  function guardarSeleccion() {
    try {
      sessionStorage.setItem(CLAVE_SELECCION, JSON.stringify(seleccion));
    } catch (error) {
      // sin almacenamiento: la selección sigue funcionando en memoria
    }
  }

  // ---------------------------------------------------------------------------
  // Utilidades de estado
  // ---------------------------------------------------------------------------
  function maxCreditos() {
    return periodo ? periodo.max_creditos : 0;
  }

  function creditosInscritos() {
    return inscritas.reduce((total, c) => total + c.seccion_id.clase_id.creditos, 0);
  }

  function seccionesSeleccionadas() {
    return seleccion.map((id) => cacheSecciones.get(id)).filter(Boolean);
  }

  function creditosSeleccionados() {
    return seccionesSeleccionadas().reduce((total, s) => total + s.clase_id.creditos, 0);
  }

  function matriculaAbierta() {
    if (!periodo) return false;
    const ahora = new Date();
    return ahora >= new Date(periodo.inicio_matricula) && ahora <= new Date(periodo.fin_matricula);
  }

  function claseInscrita(claseId) {
    return inscritas.some((c) => c.seccion_id.clase_id._id === claseId);
  }

  // Códigos de los prerrequisitos que aún no están aprobados
  function requisitosPendientes(clase) {
    return (clase.requisitos || [])
      .map((r) => (typeof r === "object" ? r._id : r))
      .filter((id) => !aprobadas.has(id))
      .map((id) => {
        const materia = materiasPorId.get(id);
        return materia ? materia.codigo : "—";
      });
  }

  function esperaDeSeccion(seccionId) {
    return esperas.find((e) => e.seccion_id && e.seccion_id._id === seccionId);
  }

  // ---------------------------------------------------------------------------
  // Carga de datos
  // ---------------------------------------------------------------------------
  async function cargarContexto() {
    contenedor.innerHTML = htmlCargando("Cargando oferta académica...");
    ocultarAlerta();

    try {
      const [respuestaMatricula, respuestaEspera] = await Promise.all([
        api.get("/enrollments/me"),
        api.get("/waitlist")
      ]);

      periodo = respuestaMatricula.data.periodo;
      matricula = respuestaMatricula.data.matricula;
      esperas = respuestaEspera.data;
      inscritas = matricula
        ? matricula.clases.filter((c) => c.estado === "inscrita" && c.seccion_id)
        : [];

      pintarEncabezado();

      if (!periodo) {
        contenedor.innerHTML = htmlVacio("bi-calendar-x", "No hay un período activo", "Cuando la administración active un período podrás ver la oferta.");
        actualizarResumen();
        return;
      }

      // El historial sirve para avisar de asignaturas ya aprobadas o con prerrequisitos pendientes.
      // Si falla, el servidor igual valida al matricular.
      try {
        const respuestaHistorial = await api.get("/history");
        aprobadas = new Set(
          respuestaHistorial.data.registros
            .filter((r) => r.resultado === "aprobada")
            .map((r) => r.clase_id._id)
        );
      } catch (error) {
        aprobadas = new Set();
      }

      // Las asignaturas solo sirven para mostrar los prerrequisitos: si fallan, no se bloquea la pantalla
      try {
        const respuestaMaterias = await api.get("/subjects");
        respuestaMaterias.data.forEach((m) => materiasPorId.set(m._id, m));
      } catch (error) {
        // se mostrará "—" en prerrequisitos
      }

      await cargarSecciones(true);
    } catch (error) {
      mostrarErrorEn(contenedor, error, cargarContexto);
    }
  }

  async function cargarSecciones(primeraCarga = false) {
    if (!primeraCarga) contenedor.innerHTML = htmlCargando("Buscando...");

    const parametros = new URLSearchParams();
    const texto = inputBusqueda.value.trim();
    if (texto) parametros.set("buscar", texto);
    if (checkSoloCupos.checked) parametros.set("disponibles", "true");
    const consulta = parametros.toString();

    try {
      const respuesta = await api.get(`/sections${consulta ? "?" + consulta : ""}`);
      secciones = respuesta.data;
      secciones.forEach((s) => cacheSecciones.set(s._id, s));

      if (primeraCarga) {
        // Se descartan ids guardados que ya no existen en la oferta
        seleccion = seleccion.filter((id) => cacheSecciones.has(id));
        guardarSeleccion();
      }

      renderizarOferta();
      actualizarResumen();
    } catch (error) {
      mostrarErrorEn(contenedor, error, () => cargarSecciones(primeraCarga));
    }
  }

  function pintarEncabezado() {
    const badge = document.getElementById("badgeEstadoMatricula");

    if (!periodo) {
      badge.textContent = "Sin período activo";
      return;
    }

    document.getElementById("etiquetaPeriodo").textContent = `MATRÍCULA · ${periodo.nombre}`;
    document.getElementById("subtituloModalPeriodo").textContent = `Período ${periodo.codigo} · Revisa tus secciones antes de confirmar`;

    if (matriculaAbierta()) {
      badge.className = "badge bg-success-subtle text-success border border-success-subtle rounded-3 px-3 py-2 fw-semibold";
      badge.textContent = `Matrícula abierta hasta ${formatearFecha(periodo.fin_matricula)}`;
    } else {
      badge.className = "badge bg-danger-subtle text-danger border border-danger-subtle rounded-3 px-3 py-2 fw-semibold";
      badge.textContent = "Matrícula cerrada";
      mostrarAlerta(
        `La matrícula del período ${periodo.codigo} está abierta del ${formatearFecha(periodo.inicio_matricula)} al ${formatearFecha(periodo.fin_matricula)}. Puedes explorar la oferta, pero no matricular.`,
        "warning"
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Render de la oferta (agrupada por asignatura)
  // ---------------------------------------------------------------------------
  function renderizarOferta() {
    const modalidad = filtroModalidad.value;
    const visibles = modalidad === "todas"
      ? secciones
      : secciones.filter((s) => (s.modalidad || "").toLowerCase() === modalidad);

    // Agrupar por asignatura
    const grupos = new Map();
    visibles.forEach((s) => {
      if (!s.clase_id) return;
      if (!grupos.has(s.clase_id._id)) grupos.set(s.clase_id._id, { clase: s.clase_id, secciones: [] });
      grupos.get(s.clase_id._id).secciones.push(s);
    });

    document.getElementById("badgeTotalMaterias").textContent =
      `${grupos.size} ${grupos.size === 1 ? "asignatura" : "asignaturas"}`;
    document.getElementById("textoPaginacion").textContent =
      `${visibles.length} ${visibles.length === 1 ? "sección" : "secciones"} encontradas`;

    if (grupos.size === 0) {
      contenedor.innerHTML = htmlVacio("bi-search", "Sin resultados", "Prueba con otro texto o quita los filtros.");
      return;
    }

    contenedor.innerHTML = [...grupos.values()].map(htmlAsignatura).join("");
  }

  function textoRequisitos(clase) {
    if (!clase.requisitos || clase.requisitos.length === 0) return "Ninguno";
    return clase.requisitos
      .map((id) => {
        const materia = materiasPorId.get(typeof id === "object" ? id._id : id);
        return materia ? materia.codigo : "—";
      })
      .join(", ");
  }

  function htmlAsignatura({ clase, secciones: lista }) {
    const abierta = abiertas.has(clase._id);
    const yaInscrita = claseInscrita(clase._id);
    const seleccionadaClase = seccionesSeleccionadas().some((s) => s.clase_id._id === clase._id);

    let marca = "";
    if (aprobadas.has(clase._id)) marca = `<span class="badge bg-success text-white rounded-pill ms-2">Aprobada</span>`;
    else if (yaInscrita) marca = `<span class="badge bg-success-subtle text-success rounded-pill ms-2">Matriculada</span>`;
    else if (seleccionadaClase) marca = `<span class="badge bg-warning-subtle text-warning-emphasis rounded-pill ms-2">Seleccionada</span>`;

    return `
      <div class="border rounded-3 bg-body">
        <div class="row align-items-center g-2 p-3 mx-0" role="button" data-accion="desplegar" data-clase="${clase._id}">
          <div class="col-12 col-md-5">
            <div class="fw-semibold text-body small">${escaparHTML(clase.nombre)}${marca}</div>
            <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(clase.codigo)}</div>
          </div>
          <div class="col-4 col-md-1 text-md-center small fw-semibold text-body-secondary">${clase.creditos} cr.</div>
          <div class="col-8 col-md-3 small text-body-secondary">${escaparHTML(textoRequisitos(clase))}</div>
          <div class="col-12 col-md-3 text-md-end small text-body-secondary">
            ${lista.length} ${lista.length === 1 ? "sección" : "secciones"}
            <i class="bi ${abierta ? "bi-chevron-up" : "bi-chevron-down"} ms-1"></i>
          </div>
        </div>
        <div class="${abierta ? "" : "d-none"} border-top bg-body-tertiary p-3">
          ${lista.map((s) => htmlSeccion(s, yaInscrita)).join("")}
        </div>
      </div>`;
  }

  function htmlSeccion(s, claseYaInscrita) {
    const estaSeleccionada = seleccion.includes(s._id);
    const inscritaAqui = inscritas.some((c) => c.seccion_id._id === s._id);
    const espera = esperaDeSeccion(s._id);
    const llena = s.cupos_disponibles <= 0;
    const abierta = matriculaAbierta();
    const pendientes = requisitosPendientes(s.clase_id);

    let boton;
    if (inscritaAqui) {
      boton = `<span class="badge bg-success rounded-pill">Matriculada</span>`;
    } else if (claseYaInscrita) {
      boton = `<button class="btn btn-sm btn-outline-secondary" disabled>Ya matriculada</button>`;
    } else if (aprobadas.has(s.clase_id._id)) {
      boton = `<button class="btn btn-sm btn-outline-secondary" disabled>Ya aprobada</button>`;
    } else if (pendientes.length > 0) {
      boton = `<button class="btn btn-sm btn-outline-secondary" disabled title="Te falta aprobar: ${escaparHTML(pendientes.join(", "))}">
                 Requisitos pendientes
               </button>`;
    } else if (espera) {
      boton = `<button class="btn btn-sm btn-outline-danger" data-accion="salir-espera" data-id="${espera._id}">
                 Salir de la lista (puesto ${espera.posicion})
               </button>`;
    } else if (estaSeleccionada) {
      boton = `<button class="btn btn-sm btn-outline-danger" data-accion="quitar" data-id="${s._id}">
                 <i class="bi bi-x-lg me-1"></i>Quitar
               </button>`;
    } else if (llena) {
      boton = `<button class="btn btn-sm btn-outline-warning" data-accion="espera" data-id="${s._id}" ${abierta ? "" : "disabled"}>
                 <i class="bi bi-hourglass-split me-1"></i>Lista de espera
               </button>`;
    } else {
      boton = `<button class="btn btn-sm btn-success" data-accion="seleccionar" data-id="${s._id}" ${abierta ? "" : "disabled"}>
                 <i class="bi bi-plus-lg me-1"></i>Seleccionar
               </button>`;
    }

    const claseCupo = llena ? "text-danger" : "text-success";

    return `
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 bg-body border rounded-3 p-3 mb-2">
        <div class="small">
          <div class="fw-semibold text-body">Sección ${escaparHTML(s.numero_seccion)} · ${escaparHTML(nombreDocente(s.maestro_id))}</div>
          <div class="text-body-secondary">
            <i class="bi bi-clock me-1"></i>${escaparHTML(textoHorarios(s.horarios))}
            · <i class="bi bi-geo-alt me-1"></i>${escaparHTML(s.aula || "Sin aula")}
            · ${escaparHTML(capitalizar(s.modalidad || ""))}
          </div>
          ${pendientes.length > 0 && !aprobadas.has(s.clase_id._id) ? `<div class="text-warning-emphasis" style="font-size: 0.78rem;"><i class="bi bi-lock me-1"></i>Te falta aprobar: ${escaparHTML(pendientes.join(", "))}</div>` : ""}
          <div class="${claseCupo} fw-semibold" style="font-size: 0.78rem;">
            ${llena ? "Sin cupos" : `${s.cupos_disponibles} de ${s.cantidad_alumnos_maxima} cupos disponibles`}
          </div>
        </div>
        <div class="text-md-end">${boton}</div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Selección provisional (validaciones preventivas; el servidor vuelve a validar)
  // ---------------------------------------------------------------------------
  function intentarSeleccionar(seccionId) {
    const nueva = cacheSecciones.get(seccionId);
    if (!nueva) return;
    ocultarAlerta();

    if (!matriculaAbierta()) {
      mostrarAlerta("La matrícula no está abierta.", "warning");
      return;
    }

    if (claseInscrita(nueva.clase_id._id)) {
      mostrarAlerta(`Ya estás matriculado en ${nueva.clase_id.nombre}.`, "warning");
      return;
    }

    const elegidas = seccionesSeleccionadas();

    if (elegidas.some((s) => s.clase_id._id === nueva.clase_id._id)) {
      mostrarAlerta(`Ya seleccionaste otra sección de ${nueva.clase_id.nombre}. Quítala primero para cambiar de sección.`, "warning");
      return;
    }

    const totalCreditos = creditosInscritos() + creditosSeleccionados() + nueva.clase_id.creditos;
    if (totalCreditos > maxCreditos()) {
      mostrarAlerta(`Superarías el máximo de ${maxCreditos()} créditos (llegarías a ${totalCreditos}).`, "warning");
      return;
    }

    const existentes = [...inscritas.map((c) => c.seccion_id), ...elegidas];
    const choque = existentes.find((s) => horariosChocan(s.horarios, nueva.horarios));
    if (choque) {
      mostrarAlerta(`El horario de ${nueva.clase_id.nombre} choca con ${choque.clase_id.nombre} (${textoHorarios(choque.horarios)}).`, "warning");
      return;
    }

    seleccion.push(seccionId);
    guardarSeleccion();
    renderizarOferta();
    actualizarResumen();
  }

  function quitarSeleccion(seccionId) {
    seleccion = seleccion.filter((id) => id !== seccionId);
    guardarSeleccion();
    renderizarOferta();
    actualizarResumen();
  }

  // ---------------------------------------------------------------------------
  // Lista de espera
  // ---------------------------------------------------------------------------
  async function recargarEsperas() {
    const respuesta = await api.get("/waitlist");
    esperas = respuesta.data;
  }

  async function unirseEspera(seccionId, boton) {
    ocultarAlerta();
    botonCargando(boton, true, "Anotando...");
    try {
      await api.post("/waitlist", { seccion_id: seccionId });
      await recargarEsperas();
      mostrarAlerta("Quedaste en la lista de espera. Si se libera un cupo, serás matriculado automáticamente.", "success");
      renderizarOferta();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  }

  async function salirEspera(esperaId, boton) {
    ocultarAlerta();
    botonCargando(boton, true, "Saliendo...");
    try {
      await api.delete(`/waitlist/${esperaId}`);
      await recargarEsperas();
      mostrarAlerta("Saliste de la lista de espera.", "success");
      renderizarOferta();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  }

  // ---------------------------------------------------------------------------
  // Resumen inferior y modal de confirmación
  // ---------------------------------------------------------------------------
  function actualizarResumen() {
    const elegidas = seccionesSeleccionadas();
    const total = creditosInscritos() + creditosSeleccionados();
    const max = maxCreditos();

    document.getElementById("resumenCantidadSeleccion").textContent =
      `${elegidas.length} ${elegidas.length === 1 ? "asignatura seleccionada" : "asignaturas seleccionadas"}`;
    document.getElementById("resumenCreditosSeleccion").textContent =
      `${total} de ${max} créditos · Seleccionar no confirma tu matrícula.`;

    btnVerSeleccion.innerHTML = `Ver selección (${elegidas.length}) <i class="bi bi-arrow-right ms-1"></i>`;
    btnVerSeleccion.disabled = elegidas.length === 0;

    // Contenido del modal
    document.getElementById("modalTextoCreditos").textContent = `${total} / ${max} créditos`;
    const barra = document.getElementById("modalBarraCreditos");
    barra.style.width = max ? `${Math.min(100, Math.round((total / max) * 100))}%` : "0%";

    document.getElementById("listaModalMatricular").innerHTML = elegidas.length === 0
      ? `<div class="list-group-item text-body-secondary small">No hay asignaturas seleccionadas.</div>`
      : elegidas.map((s) => `
          <div class="list-group-item d-flex justify-content-between align-items-center gap-2">
            <div class="small">
              <div class="fw-semibold text-body">${escaparHTML(s.clase_id.nombre)} <span class="text-body-secondary fw-normal">(${escaparHTML(s.clase_id.codigo)})</span></div>
              <div class="text-body-secondary">Sección ${escaparHTML(s.numero_seccion)} · ${escaparHTML(textoHorarios(s.horarios))} · ${s.clase_id.creditos} créditos</div>
            </div>
            <button class="btn btn-sm btn-outline-danger" data-accion="quitar-modal" data-id="${s._id}" aria-label="Quitar">
              <i class="bi bi-trash"></i>
            </button>
          </div>`).join("");

    document.getElementById("alertaModalMatricula").classList.add("d-none");
  }

  async function confirmarMatricula() {
    const alertaModal = document.getElementById("alertaModalMatricula");
    alertaModal.classList.add("d-none");

    if (seleccion.length === 0) return;

    botonCargando(btnConfirmar, true, "Matriculando...");

    try {
      const respuesta = await api.post("/enrollments", { secciones: seleccion });

      seleccion = [];
      guardarSeleccion();
      modalConfirmar.hide();

      document.getElementById("detalleMatriculaExitosa").textContent =
        respuesta.message || "Tus asignaturas fueron registradas correctamente.";
      modalExito.show();

      await cargarContexto();
    } catch (error) {
      alertaModal.textContent = error.message;
      alertaModal.classList.remove("d-none");

      // Si falló por cupos u otros cambios, se refresca la oferta para mostrar datos reales
      if (!error.esRed) {
        try { await cargarSecciones(); } catch (e) { /* se ignora */ }
      }
    } finally {
      botonCargando(btnConfirmar, false);
    }
  }

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------
  contenedor.addEventListener("click", (e) => {
    const elemento = e.target.closest("[data-accion]");
    if (!elemento) return;

    const { accion, id, clase } = elemento.dataset;

    if (accion === "desplegar") {
      if (abiertas.has(clase)) abiertas.delete(clase);
      else abiertas.add(clase);
      renderizarOferta();
    } else if (accion === "seleccionar") {
      intentarSeleccionar(id);
    } else if (accion === "quitar") {
      quitarSeleccion(id);
    } else if (accion === "espera") {
      unirseEspera(id, elemento);
    } else if (accion === "salir-espera") {
      salirEspera(id, elemento);
    }
  });

  document.getElementById("listaModalMatricular").addEventListener("click", (e) => {
    const boton = e.target.closest('[data-accion="quitar-modal"]');
    if (!boton) return;
    quitarSeleccion(boton.dataset.id);
    if (seleccion.length === 0) modalConfirmar.hide();
  });

  inputBusqueda.addEventListener("input", retardar(() => cargarSecciones(), 350));
  checkSoloCupos.addEventListener("change", () => cargarSecciones());
  filtroModalidad.addEventListener("change", renderizarOferta);

  document.getElementById("btnLimpiarFiltros").addEventListener("click", () => {
    inputBusqueda.value = "";
    filtroModalidad.value = "todas";
    checkSoloCupos.checked = false;
    cargarSecciones();
  });

  btnConfirmar.addEventListener("click", confirmarMatricula);

  cargarContexto();
});
