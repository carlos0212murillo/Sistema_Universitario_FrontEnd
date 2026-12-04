document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("estudiante");
  if (!sesion) return;

  renderizarNavegacionEstudiante("inicio");

  const perfil = sesion.perfil;
  const listaAsignaturas = document.getElementById("listaAsignaturas");

  document.getElementById("fechaHoy").textContent = fechaHoyLarga();
  if (perfil) {
    document.getElementById("tituloBienvenida").textContent = `${perfil.nombre} ${perfil.apellido}`;
    const carrera = perfil.carrera_id && perfil.carrera_id.nombre ? ` · ${perfil.carrera_id.nombre}` : "";
    document.getElementById("subtituloBienvenida").textContent = `Cuenta ${perfil.cuenta}${carrera}`;
  }

  // ---------------------------------------------------------------------------
  // Carga de datos reales: matrícula del período activo y lista de espera
  // ---------------------------------------------------------------------------
  async function cargarPanel() {
    listaAsignaturas.innerHTML = htmlCargando("Cargando tu matrícula...");
    ocultarAlerta();

    try {
      const [respuestaMatricula, respuestaEspera] = await Promise.all([
        api.get("/enrollments/me"),
        api.get("/waitlist")
      ]);

      renderizarPanel(respuestaMatricula.data, respuestaEspera.data);

    } catch (error) {
      mostrarErrorEn(listaAsignaturas, error, cargarPanel);
      mostrarAlerta(error.message, "danger");
    }
  }

  function renderizarPanel({ periodo, matricula }, esperas) {
    const inscritas = matricula
      ? matricula.clases.filter((c) => c.estado === "inscrita" && c.seccion_id)
      : [];
    const creditos = inscritas.reduce((total, c) => total + c.seccion_id.clase_id.creditos, 0);
    const maxCreditos = periodo ? periodo.max_creditos : 0;

    // Indicadores
    document.getElementById("kpiCreditos").textContent = creditos;
    document.getElementById("kpiCreditosMax").textContent = maxCreditos ? `/ ${maxCreditos}` : "";
    document.getElementById("barraCreditos").style.width = maxCreditos
      ? `${Math.min(100, Math.round((creditos / maxCreditos) * 100))}%`
      : "0%";
    document.getElementById("kpiAsignaturas").textContent = inscritas.length;
    document.getElementById("kpiEstadoMatricula").textContent = matricula
      ? `Matrícula ${matricula.codigo}`
      : "Aún no has confirmado tu matrícula";
    document.getElementById("kpiEspera").textContent = esperas.length;

    // Período
    const badgePeriodo = document.getElementById("badgePeriodo");
    const tarjetaEstado = document.getElementById("tarjetaEstadoPeriodo");

    if (!periodo) {
      badgePeriodo.innerHTML = `<i class="bi bi-calendar-x text-body-secondary me-1"></i> Sin período activo`;
      document.getElementById("subtituloAsignaturas").textContent = "No hay un período académico activo";
      tarjetaEstado.innerHTML = `<p class="text-body-secondary mb-0">El administrador aún no ha activado un período de matrícula.</p>`;
    } else {
      const ahora = new Date();
      const abierta = ahora >= new Date(periodo.inicio_matricula) && ahora <= new Date(periodo.fin_matricula);
      const retiroVigente = ahora <= new Date(periodo.fecha_limite_retiro);

      badgePeriodo.innerHTML = `<i class="bi bi-calendar3 text-body-secondary me-1"></i> ${escaparHTML(periodo.codigo)}`;
      document.getElementById("subtituloAsignaturas").textContent = `${periodo.nombre} · Período ${periodo.codigo}`;

      tarjetaEstado.innerHTML = `
        <div class="d-flex justify-content-between align-items-center border-bottom pb-2 mb-2">
          <span class="text-body-secondary">Matrícula</span>
          <span class="badge ${abierta ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"} rounded-pill">${abierta ? "Abierta" : "Cerrada"}</span>
        </div>
        <div class="d-flex justify-content-between border-bottom pb-2 mb-2">
          <span class="text-body-secondary">Fechas</span>
          <span class="fw-semibold text-body text-end">${formatearFecha(periodo.inicio_matricula)} – ${formatearFecha(periodo.fin_matricula)}</span>
        </div>
        <div class="d-flex justify-content-between align-items-center">
          <span class="text-body-secondary">Retiros hasta</span>
          <span class="fw-semibold ${retiroVigente ? "text-body" : "text-danger"}">${formatearFecha(periodo.fecha_limite_retiro)}</span>
        </div>`;
    }

    // Lista de asignaturas
    document.getElementById("badgeCantidad").textContent =
      `${inscritas.length} ${inscritas.length === 1 ? "asignatura" : "asignaturas"}`;

    if (inscritas.length === 0) {
      listaAsignaturas.innerHTML = htmlVacio(
        "bi-journal-x",
        "No tienes asignaturas matriculadas",
        `Ve a la <a href="./oferta-academica.html" class="text-success fw-semibold">oferta académica</a> para seleccionar tus secciones.`
      );
      return;
    }

    listaAsignaturas.innerHTML = inscritas
      .map(({ seccion_id: seccion }) => `
        <div class="list-group-item bg-body px-2 py-3 border-bottom d-flex align-items-center justify-content-between gap-2">
          <div class="d-flex align-items-center gap-3 col-sm-7">
            <div class="border border-success text-success bg-body rounded-3 d-flex align-items-center justify-content-center flex-shrink-0" style="width: 40px; height: 40px;">
              <i class="bi bi-journal-bookmark"></i>
            </div>
            <div>
              <div class="fw-semibold text-body small">${escaparHTML(seccion.clase_id.nombre)}</div>
              <div class="text-body-secondary" style="font-size: 0.75rem;">
                ${escaparHTML(seccion.clase_id.codigo)} · Sección ${escaparHTML(seccion.numero_seccion)} · ${escaparHTML(nombreDocente(seccion.maestro_id))}
              </div>
            </div>
          </div>
          <div class="text-center text-body-secondary small fw-semibold col-sm-1 d-none d-sm-block">${seccion.clase_id.creditos}</div>
          <div class="text-end col-sm-4">
            <div class="text-body fw-medium" style="font-size: 0.78rem;">${escaparHTML(textoHorarios(seccion.horarios))}</div>
            <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(seccion.aula)}</div>
          </div>
        </div>`)
      .join("");
  }

  cargarPanel();
});
