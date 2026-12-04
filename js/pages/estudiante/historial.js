document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("estudiante");
  if (!sesion) return;

  renderizarNavegacionEstudiante("historial");

  const tabla = document.getElementById("tablaHistorialBody");
  const tablaAcademico = document.getElementById("tablaAcademicoBody");

  document.getElementById("btnImprimir").addEventListener("click", () => window.print());

  const RESULTADOS = {
    aprobada: { texto: "Aprobada", clase: "bg-success-subtle text-success" },
    reprobada: { texto: "Reprobada", clase: "bg-danger-subtle text-danger" },
    retirada: { texto: "Retirada", clase: "bg-secondary-subtle text-secondary" },
    en_curso: { texto: "En curso", clase: "bg-warning-subtle text-warning-emphasis" }
  };

  function tarjeta(titulo, valor, detalle, extra = "") {
    return `
      <div class="col-6 col-xl-3">
        <div class="card border rounded-4 p-4 h-100 bg-body shadow-sm">
          <div class="text-body-secondary small fw-semibold mb-2">${titulo}</div>
          <div class="display-6 fw-bold text-body mb-1">${valor}</div>
          <div class="small text-body-secondary">${detalle}</div>
          ${extra}
        </div>
      </div>`;
  }

  async function cargarAcademico() {
    tablaAcademico.innerHTML = filaMensaje(6, htmlCargando("Cargando historial académico..."));
    try {
      const respuesta = await api.get("/history");
      const { resumen, registros } = respuesta.data;
      const plan = resumen.plan;

      document.getElementById("kpisAcademicos").innerHTML =
        tarjeta("Créditos aprobados", resumen.creditos_aprobados, plan ? `de ${plan.total_creditos} del plan` : "créditos") +
        tarjeta("Avance de la carrera", plan ? `${plan.avance} %` : "—", plan ? escaparHTML(plan.nombre) : "Sin plan de estudios",
          plan ? `<div class="progress mt-2" style="height: 6px;"><div class="progress-bar bg-success" style="width: ${plan.avance}%;"></div></div>` : "") +
        tarjeta("Asignaturas aprobadas", resumen.clases_aprobadas, plan ? `de ${plan.total_clases} del plan` : "asignaturas") +
        tarjeta("Índice académico", resumen.indice_academico === null ? "—" : resumen.indice_academico, "promedio ponderado por créditos");

      document.getElementById("badgeRegistros").textContent = registros.length;

      if (registros.length === 0) {
        tablaAcademico.innerHTML = filaMensaje(6, htmlVacio("bi-journal-x", "Aún no tienes asignaturas en tu historial", "Cuando termines un período, tus resultados aparecerán aquí."));
        return;
      }

      // Se agrupa por período (los registros ya vienen ordenados cronológicamente)
      const grupos = new Map();
      registros.forEach((r) => {
        const clave = r.periodo_id._id;
        if (!grupos.has(clave)) grupos.set(clave, { periodo: r.periodo_id, filas: [] });
        grupos.get(clave).filas.push(r);
      });

      tablaAcademico.innerHTML = [...grupos.values()].map(({ periodo, filas }) => {
        const aprobados = filas.filter((f) => f.resultado === "aprobada").reduce((t, f) => t + f.clase_id.creditos, 0);
        const encabezado = `
          <tr class="table-light">
            <td colspan="6" class="fw-bold small text-body">
              Período ${escaparHTML(periodo.codigo)}
              <span class="text-body-secondary fw-normal">· ${aprobados} créditos aprobados</span>
            </td>
          </tr>`;

        const cuerpo = filas.map((f) => {
          const resultado = RESULTADOS[f.resultado] || RESULTADOS.en_curso;
          return `
            <tr>
              <td class="fw-semibold small">${escaparHTML(f.clase_id.codigo)}</td>
              <td class="small">${escaparHTML(f.clase_id.nombre)}</td>
              <td class="text-center small">${f.clase_id.creditos}</td>
              <td class="text-center small fw-semibold">${f.resultado === "retirada" ? "—" : f.nota_final}</td>
              <td class="text-center small">${f.intentos}</td>
              <td class="text-center"><span class="badge ${resultado.clase} rounded-pill">${resultado.texto}</span></td>
            </tr>`;
        }).join("");

        return encabezado + cuerpo;
      }).join("");
    } catch (error) {
      mostrarErrorEn(tablaAcademico, error, cargarAcademico, 6);
    }
  }

  const ACCIONES = {
    matricula: { texto: "Matrícula", clase: "bg-success-subtle text-success" },
    retiro: { texto: "Retiro", clase: "bg-danger-subtle text-danger" },
    lista_espera: { texto: "Lista de espera", clase: "bg-warning-subtle text-warning-emphasis" },
    salida_lista_espera: { texto: "Salida de lista de espera", clase: "bg-secondary-subtle text-secondary" },
    ingreso_desde_espera: { texto: "Matriculado desde espera", clase: "bg-success-subtle text-success" }
  };

  async function cargar() {
    tabla.innerHTML = filaMensaje(5, htmlCargando("Cargando historial..."));
    try {
      const respuesta = await api.get("/enrollments/history");
      const movimientos = respuesta.data;

      if (movimientos.length === 0) {
        tabla.innerHTML = filaMensaje(5, htmlVacio("bi-clock-history", "Aún no tienes movimientos", "Aparecerán aquí cuando te matricules o te retires de una asignatura."));
        return;
      }

      tabla.innerHTML = movimientos.map((m) => {
        const accion = ACCIONES[m.accion] || { texto: m.accion, clase: "bg-secondary-subtle text-secondary" };
        const seccion = m.seccion_id;
        const clase = seccion && seccion.clase_id;
        return `
          <tr>
            <td class="small text-nowrap">${formatearFechaHora(m.createdAt)}</td>
            <td><span class="badge ${accion.clase} rounded-pill">${escaparHTML(accion.texto)}</span></td>
            <td class="small">
              ${clase ? `<span class="fw-semibold">${escaparHTML(clase.nombre)}</span> <span class="text-body-secondary">(${escaparHTML(clase.codigo)})</span>` : "—"}
            </td>
            <td class="text-center small">${seccion ? escaparHTML(seccion.numero_seccion) : "—"}</td>
            <td class="small text-body-secondary">${escaparHTML(m.motivo || "")}</td>
          </tr>`;
      }).join("");
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 5);
    }
  }

  cargarAcademico();
  cargar();
});
