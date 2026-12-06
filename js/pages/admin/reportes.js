document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("reportes");

  const tabla = document.getElementById("tablaBody");
  document.getElementById("btnImprimir").addEventListener("click", () => window.print());

  function tarjeta(titulo, valor, detalle) {
    return `
      <div class="col-6 col-xl-3">
        <div class="card border rounded-4 p-4 h-100 bg-body shadow-sm">
          <div class="text-body-secondary small fw-semibold mb-2">${titulo}</div>
          <div class="display-6 fw-bold text-body mb-1">${valor}</div>
          <div class="small text-body-secondary">${detalle}</div>
        </div>
      </div>`;
  }

  async function cargar() {
    tabla.innerHTML = filaMensaje(7, htmlCargando("Cargando reportes..."));
    ocultarAlerta();

    try {
      const [resumen, detalle] = await Promise.all([
        api.get("/admin/reports/summary"),
        api.get("/admin/reports/sections")
      ]);
      pintar(resumen.data, detalle.data);
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 7);
      mostrarAlerta(error.message, "danger");
    }
  }

  function pintar(resumen, detalle) {
    if (!resumen.periodo) {
      document.getElementById("kpis").innerHTML = "";
      document.getElementById("listaDemanda").innerHTML = htmlVacio("bi-calendar-x", "No hay un período activo");
      document.getElementById("listaLlenas").innerHTML = "";
      tabla.innerHTML = filaMensaje(7, htmlVacio("bi-calendar-x", "No hay un período activo", "Activa un período para ver los reportes."));
      return;
    }

    document.getElementById("etiquetaPeriodo").textContent = `REPORTES · PERÍODO ${resumen.periodo.codigo}`;

    const secciones = detalle.secciones;
    const cupos = secciones.reduce((t, s) => t + s.cupo_maximo, 0);
    const ocupados = secciones.reduce((t, s) => t + s.matriculados, 0);
    const ocupacion = cupos ? Math.round((ocupados / cupos) * 100) : 0;

    document.getElementById("kpis").innerHTML =
      tarjeta("Estudiantes matriculados", resumen.estudiantes_matriculados, `de ${resumen.estudiantes_activos} estudiantes activos`) +
      tarjeta("Secciones", resumen.total_secciones, `${resumen.secciones_llenas.length} llenas`) +
      tarjeta("Cupos ocupados", `${ocupados}`, `de ${cupos} cupos ofertados`) +
      tarjeta("Ocupación", `${ocupacion} %`, "del total de cupos");

    // Demanda
    const demanda = resumen.asignaturas_mayor_demanda || [];
    document.getElementById("listaDemanda").innerHTML = demanda.length === 0
      ? htmlVacio("bi-bar-chart", "Aún no hay matrículas")
      : `<ol class="list-group list-group-flush list-group-numbered">${demanda.map((d) => `
          <li class="list-group-item bg-transparent d-flex justify-content-between align-items-center px-0">
            <span class="ms-2 small">${escaparHTML(d.nombre || d.codigo)} <span class="text-body-secondary">(${escaparHTML(d.codigo || "")})</span></span>
            <span class="small text-body-secondary">${d.matriculados} matric. · ${d.en_espera} en espera <span class="badge bg-success rounded-pill ms-1">${d.demanda}</span></span>
          </li>`).join("")}</ol>`;

    // Llenas
    const llenas = resumen.secciones_llenas || [];
    document.getElementById("listaLlenas").innerHTML = llenas.length === 0
      ? htmlVacio("bi-check-circle", "Ninguna sección está llena")
      : `<ul class="list-group list-group-flush">${llenas.map((s) => `
          <li class="list-group-item bg-transparent px-0 small">
            ${escaparHTML(s.nombre || s.codigo)} <span class="text-body-secondary">· sección ${escaparHTML(s.seccion || s.numero_seccion || "")}</span>
          </li>`).join("")}</ul>`;

    // Tabla
    tabla.innerHTML = secciones.length === 0
      ? filaMensaje(7, htmlVacio("bi-mortarboard", "No hay secciones en este período"))
      : secciones.map((s) => {
          const pct = s.cupo_maximo ? Math.round((s.matriculados / s.cupo_maximo) * 100) : 0;
          return `
            <tr>
              <td>
                <div class="fw-semibold small">${escaparHTML(s.nombre)}</div>
                <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(s.codigo)}</div>
              </td>
              <td class="text-center small">${escaparHTML(s.seccion)}</td>
              <td class="small">${escaparHTML(s.docente || "—")}</td>
              <td>
                <div class="small mb-1">${s.matriculados} / ${s.cupo_maximo}</div>
                <div class="progress" style="height: 6px;">
                  <div class="progress-bar ${s.llena ? "bg-danger" : "bg-success"}" style="width: ${pct}%;"></div>
                </div>
              </td>
              <td class="text-center small">${s.cupos_disponibles}</td>
              <td class="text-center small">${s.en_espera}</td>
              <td class="text-center">
                <span class="badge ${s.llena ? "bg-danger-subtle text-danger" : "bg-success-subtle text-success"} rounded-pill">${s.llena ? "Llena" : "Disponible"}</span>
              </td>
            </tr>`;
        }).join("");
  }

  cargar();
});
