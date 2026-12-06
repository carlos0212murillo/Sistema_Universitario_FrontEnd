document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("panel-admin");

  document.getElementById("fechaHoy").textContent = fechaHoyLarga();

  const ESTADOS = {
    programado: { texto: "Programado", clase: "bg-warning-subtle text-warning-emphasis" },
    activo: { texto: "Activo", clase: "bg-success-subtle text-success" },
    finalizado: { texto: "Finalizado", clase: "bg-secondary-subtle text-secondary" },
    cancelado: { texto: "Cancelado", clase: "bg-danger-subtle text-danger" }
  };

  function tarjeta(titulo, valor, detalle) {
    return `
      <div class="col-12 col-sm-6 col-xl-3">
        <div class="card border rounded-4 p-4 h-100 bg-body shadow-sm">
          <div class="text-body-secondary small fw-semibold mb-2">${titulo}</div>
          <div class="display-6 fw-bold text-body mb-1">${valor}</div>
          <div class="small text-body-secondary">${detalle}</div>
        </div>
      </div>`;
  }

  async function cargar() {
    ocultarAlerta();
    document.getElementById("kpis").innerHTML = "";
    document.getElementById("listaDemanda").innerHTML = htmlCargando("Cargando...");
    document.getElementById("listaPeriodos").innerHTML = htmlCargando("Cargando...");

    try {
      const [resumen, detalle, periodos] = await Promise.all([
        api.get("/admin/reports/summary"),
        api.get("/admin/reports/sections"),
        api.get("/periodos")
      ]);
      pintarPeriodos(periodos.data);
      pintarResumen(resumen.data, detalle.data);
    } catch (error) {
      mostrarErrorEn(document.getElementById("listaDemanda"), error, cargar);
      mostrarAlerta(error.message, "danger");
    }
  }

  function pintarPeriodos(periodos) {
    document.getElementById("listaPeriodos").innerHTML = periodos.length === 0
      ? htmlVacio("bi-calendar-range", "No hay períodos", `<a href="./periodos.html" class="text-success fw-semibold">Crea el primero</a>`)
      : periodos.map((p) => {
          const estado = ESTADOS[p.estado] || ESTADOS.programado;
          return `
            <div class="d-flex justify-content-between align-items-center border-bottom py-2">
              <div>
                <div class="fw-bold text-body small">${escaparHTML(p.codigo)}</div>
                <div class="text-body-secondary" style="font-size: 0.75rem;">Matrícula: ${formatearFecha(p.inicio_matricula)} – ${formatearFecha(p.fin_matricula)}</div>
              </div>
              <span class="badge ${estado.clase} rounded-pill">${estado.texto}</span>
            </div>`;
        }).join("");
  }

  function pintarResumen(resumen, detalle) {
    if (!resumen.periodo) {
      document.getElementById("subtituloPanel").textContent = "No hay un período activo.";
      document.getElementById("kpis").innerHTML = "";
      document.getElementById("listaDemanda").innerHTML = htmlVacio("bi-calendar-x", "No hay un período activo", `Actívalo en <a href="./periodos.html" class="text-success fw-semibold">Períodos</a>.`);
      return;
    }

    document.getElementById("subtituloPanel").textContent = `Período activo: ${resumen.periodo.codigo} · ${resumen.periodo.nombre}`;

    const cupos = detalle.secciones.reduce((t, s) => t + s.cupo_maximo, 0);
    const ocupados = detalle.secciones.reduce((t, s) => t + s.matriculados, 0);
    const ocupacion = cupos ? Math.round((ocupados / cupos) * 100) : 0;

    document.getElementById("kpis").innerHTML =
      tarjeta("Estudiantes matriculados", resumen.estudiantes_matriculados, `de ${resumen.estudiantes_activos} activos`) +
      tarjeta("Secciones", resumen.total_secciones, `${resumen.secciones_llenas.length} llenas`) +
      tarjeta("Cupos disponibles", cupos - ocupados, `de ${cupos} ofertados`) +
      tarjeta("Ocupación", `${ocupacion} %`, "del total de cupos");

    const demanda = resumen.asignaturas_mayor_demanda || [];
    document.getElementById("listaDemanda").innerHTML = demanda.length === 0
      ? htmlVacio("bi-bar-chart", "Aún no hay matrículas")
      : demanda.map((d) => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2 small">
            <span>${escaparHTML(d.nombre)} <span class="text-body-secondary">(${escaparHTML(d.codigo)})</span></span>
            <span class="text-body-secondary">${d.matriculados} matric. · ${d.en_espera} en espera</span>
          </div>`).join("");
  }

  cargar();
});
