document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("estudiante");
  if (!sesion) return;

  renderizarNavegacionEstudiante("materias");

  const perfil = sesion.perfil || {};
  let periodo = null;
  let matricula = null;
  let retiroPendiente = null; // { seccionId, nombre }

  const tablaMatriculadas = document.getElementById("tablaMatriculadasBody");
  const tablaRetiradas = document.getElementById("tablaRetiradasBody");
  const tablaEspera = document.getElementById("tablaEsperaBody");
  const modalRetiro = new bootstrap.Modal(document.getElementById("modalRetiro"));
  const btnConfirmarRetiro = document.getElementById("btnConfirmarRetiro");

  // Ficha del estudiante (datos de la sesión)
  document.getElementById("fichaCuenta").textContent = perfil.cuenta || sesion.usuario.identificador || "—";
  document.getElementById("fichaNombre").textContent = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim().toUpperCase() || "—";
  document.getElementById("fichaCarrera").textContent = perfil.carrera_id && perfil.carrera_id.nombre ? perfil.carrera_id.nombre : "—";
  document.getElementById("fichaCentro").textContent = perfil.centro_id && perfil.centro_id.nombre ? perfil.centro_id.nombre : "—";

  document.getElementById("btnImprimir").addEventListener("click", () => window.print());

  function retiroVigente() {
    return periodo && new Date() <= new Date(periodo.fecha_limite_retiro);
  }

  async function cargar() {
    tablaMatriculadas.innerHTML = filaMensaje(7, htmlCargando("Cargando tu matrícula..."));
    tablaEspera.innerHTML = filaMensaje(6, htmlCargando("Cargando..."));
    ocultarAlerta();

    try {
      const [respuestaMatricula, respuestaEspera] = await Promise.all([
        api.get("/enrollments/me"),
        api.get("/waitlist")
      ]);
      periodo = respuestaMatricula.data.periodo;
      matricula = respuestaMatricula.data.matricula;
      pintar(respuestaEspera.data);
    } catch (error) {
      mostrarErrorEn(tablaMatriculadas, error, cargar, 7);
      mostrarAlerta(error.message, "danger");
    }
  }

  function pintar(esperas) {
    const clases = matricula ? matricula.clases.filter((c) => c.seccion_id) : [];
    const vigentes = clases.filter((c) => c.estado === "inscrita");
    const retiradas = clases.filter((c) => c.estado === "retirada");
    const creditos = vigentes.reduce((t, c) => t + c.seccion_id.clase_id.creditos, 0);

    // Encabezado y ficha
    if (periodo) {
      document.getElementById("etiquetaPeriodo").textContent = `COMPROBANTE DE MATRÍCULA · PERÍODO ${periodo.codigo}`;
      document.getElementById("fichaPeriodo").textContent = `${periodo.codigo} · ${periodo.nombre}`;
      document.getElementById("textoRetiro").textContent = `Retiros permitidos hasta ${formatearFecha(periodo.fecha_limite_retiro)}`;
    }
    document.getElementById("codigoComprobante").textContent = matricula ? matricula.codigo : "Sin matrícula";
    document.getElementById("fechaGeneracion").textContent = matricula && matricula.fecha_matricula
      ? `Matriculado el ${formatearFecha(matricula.fecha_matricula)}`
      : "";

    document.getElementById("kpiTotalClases").textContent = vigentes.length;
    document.getElementById("kpiTotalCreditos").textContent = `asignaturas · ${creditos} créditos`;
    document.getElementById("kpiTotalEspera").textContent = esperas.length;
    document.getElementById("badgeCountMatriculadas").textContent =
      `${vigentes.length} ${vigentes.length === 1 ? "asignatura" : "asignaturas"}`;
    document.getElementById("badgeCountRetiradas").textContent = retiradas.length;
    document.getElementById("badgeCountEspera").textContent = `${esperas.length} en espera`;
    document.getElementById("cardRetiradas").classList.toggle("d-none", retiradas.length === 0);

    // Vigentes
    tablaMatriculadas.innerHTML = vigentes.length === 0
      ? filaMensaje(7, htmlVacio("bi-journal-x", "No tienes asignaturas matriculadas", `Ve a la <a href="./oferta-academica.html" class="text-success fw-semibold">oferta académica</a>.`))
      : vigentes.map(({ seccion_id: s }) => `
          <tr>
            <td class="fw-semibold small">${escaparHTML(s.clase_id.codigo)}</td>
            <td>
              <div class="fw-semibold small">${escaparHTML(s.clase_id.nombre)}</div>
              <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(nombreDocente(s.maestro_id))}</div>
            </td>
            <td class="text-center small">${escaparHTML(s.numero_seccion)}</td>
            <td class="small">${escaparHTML(textoHorarios(s.horarios))}</td>
            <td class="small">${escaparHTML(s.aula || "—")}</td>
            <td class="text-center small fw-semibold">${s.clase_id.creditos}</td>
            <td class="text-end d-print-none">
              <button class="btn btn-sm btn-outline-danger" data-accion="retirar" data-id="${s._id}" data-nombre="${escaparHTML(s.clase_id.nombre)}"
                ${retiroVigente() ? "" : "disabled title=\"Venció la fecha límite de retiro\""}>
                Retirar
              </button>
            </td>
          </tr>`).join("");

    // Retiradas
    tablaRetiradas.innerHTML = retiradas.map((c) => `
      <tr>
        <td class="small">${escaparHTML(c.seccion_id.clase_id.codigo)}</td>
        <td class="small">${escaparHTML(c.seccion_id.clase_id.nombre)}</td>
        <td class="text-center small">${escaparHTML(c.seccion_id.numero_seccion)}</td>
        <td class="text-center small">${c.seccion_id.clase_id.creditos}</td>
        <td class="small">${c.fecha_retiro ? formatearFecha(c.fecha_retiro) : "—"}</td>
      </tr>`).join("");

    // Lista de espera
    tablaEspera.innerHTML = esperas.length === 0
      ? filaMensaje(6, htmlVacio("bi-hourglass", "No estás en ninguna lista de espera"))
      : esperas.map((e) => {
          const s = e.seccion_id;
          if (!s || !s.clase_id) return "";
          return `
            <tr>
              <td class="fw-semibold small">${escaparHTML(s.clase_id.codigo)}</td>
              <td>
                <div class="fw-semibold small">${escaparHTML(s.clase_id.nombre)}</div>
                <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(nombreDocente(s.maestro_id))}</div>
              </td>
              <td class="text-center small">${escaparHTML(s.numero_seccion)}</td>
              <td class="small">${escaparHTML(textoHorarios(s.horarios))}</td>
              <td class="text-center"><span class="badge bg-warning text-dark rounded-pill">${e.posicion}</span></td>
              <td class="text-end">
                <button class="btn btn-sm btn-outline-danger" data-accion="salir-espera" data-id="${e._id}">Salir</button>
              </td>
            </tr>`;
        }).join("");
  }

  // Eventos de las tablas
  tablaMatriculadas.addEventListener("click", (e) => {
    const boton = e.target.closest('[data-accion="retirar"]');
    if (!boton) return;
    retiroPendiente = { seccionId: boton.dataset.id, nombre: boton.dataset.nombre };
    document.getElementById("nombreRetiro").textContent = retiroPendiente.nombre;
    document.getElementById("motivoRetiro").value = "";
    document.getElementById("alertaModalRetiro").classList.add("d-none");
    modalRetiro.show();
  });

  tablaEspera.addEventListener("click", async (e) => {
    const boton = e.target.closest('[data-accion="salir-espera"]');
    if (!boton) return;
    botonCargando(boton, true, "Saliendo...");
    try {
      await api.delete(`/waitlist/${boton.dataset.id}`);
      mostrarAlerta("Saliste de la lista de espera.", "success");
      await cargar();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  });

  btnConfirmarRetiro.addEventListener("click", async () => {
    if (!retiroPendiente || !matricula) return;
    const alertaModal = document.getElementById("alertaModalRetiro");
    alertaModal.classList.add("d-none");
    botonCargando(btnConfirmarRetiro, true, "Retirando...");

    try {
      await api.post(`/enrollments/${matricula._id}/withdraw`, {
        seccion_id: retiroPendiente.seccionId,
        motivo: document.getElementById("motivoRetiro").value.trim()
      });
      modalRetiro.hide();
      mostrarAlerta(`Retiraste ${retiroPendiente.nombre}.`, "success");
      await cargar();
    } catch (error) {
      alertaModal.textContent = error.message;
      alertaModal.classList.remove("d-none");
    } finally {
      botonCargando(btnConfirmarRetiro, false);
    }
  });

  cargar();
});
