document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("notas");

  const RESULTADOS = {
    aprobada: { texto: "Aprobada", clase: "bg-success-subtle text-success" },
    reprobada: { texto: "Reprobada", clase: "bg-danger-subtle text-danger" },
    retirada: { texto: "Retirada", clase: "bg-secondary-subtle text-secondary" },
    en_curso: { texto: "En curso", clase: "bg-warning-subtle text-warning-emphasis" }
  };

  let estudiantes = [];
  let registros = [];
  let editandoId = null;

  const tabla = document.getElementById("tablaBody");
  const selectAlumno = document.getElementById("selectAlumno");
  const btnNueva = document.getElementById("btnNueva");
  const form = document.getElementById("formNota");
  const alertaModal = document.getElementById("alertaModal");
  const btnGuardar = document.getElementById("btnGuardar");
  const modal = new bootstrap.Modal(document.getElementById("modalNota"));
  const campoClase = document.getElementById("campoClase");
  const campoPeriodo = document.getElementById("campoPeriodo");
  const campoNota = document.getElementById("campoNota");
  const campoResultado = document.getElementById("campoResultado");

  function mensajeInicial() {
    tabla.innerHTML = filaMensaje(8, htmlVacio("bi-person-check", "Elige un estudiante", "Busca por cuenta o nombre para ver su historial."));
  }

  async function cargarCatalogos() {
    try {
      const [clases, periodos] = await Promise.all([api.get("/admin/subjects"), api.get("/periodos")]);
      campoClase.innerHTML = clases.data
        .map((c) => `<option value="${c._id}">${escaparHTML(c.codigo)} · ${escaparHTML(c.nombre)}</option>`)
        .join("");
      campoPeriodo.innerHTML = [...periodos.data]
        .sort((a, b) => new Date(b.fecha_inicio) - new Date(a.fecha_inicio))
        .map((p) => `<option value="${p._id}">${escaparHTML(p.codigo)}${p.estado === "activo" ? " (activo)" : ""}</option>`)
        .join("");
    } catch (error) {
      mostrarAlerta(error.message, "danger");
    }
  }

  async function cargarEstudiantes() {
    const buscar = document.getElementById("inputBuscar").value.trim();
    try {
      const respuesta = await api.get(`/admin/students${buscar ? "?buscar=" + encodeURIComponent(buscar) : ""}`);
      estudiantes = respuesta.data;

      const anterior = selectAlumno.value;
      selectAlumno.innerHTML = `<option value="">Selecciona un estudiante...</option>` +
        estudiantes.map((a) => `<option value="${a._id}">${escaparHTML(a.cuenta)} · ${escaparHTML(a.nombre)} ${escaparHTML(a.apellido)}</option>`).join("");

      // Si solo hay uno o el anterior sigue en la lista, se mantiene la selección
      if (estudiantes.some((a) => a._id === anterior)) selectAlumno.value = anterior;
      else if (estudiantes.length === 1) selectAlumno.value = estudiantes[0]._id;

      await cargarHistorial();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
    }
  }

  async function cargarHistorial() {
    const alumnoId = selectAlumno.value;
    btnNueva.disabled = !alumnoId;
    document.getElementById("kpis").classList.add("d-none");

    if (!alumnoId) {
      registros = [];
      mensajeInicial();
      return;
    }

    tabla.innerHTML = filaMensaje(8, htmlCargando("Cargando historial..."));
    try {
      const respuesta = await api.get(`/admin/history?alumno=${alumnoId}`);
      registros = respuesta.data.registros;
      pintarResumen(respuesta.data.resumen);
      pintar();
    } catch (error) {
      mostrarErrorEn(tabla, error, cargarHistorial, 8);
    }
  }

  function pintarResumen(resumen) {
    const plan = resumen.plan;
    const tarjeta = (titulo, valor) => `
      <div class="col-6 col-md-3">
        <div class="card border rounded-4 p-3 px-4 h-100 bg-body shadow-sm">
          <div class="text-body-secondary small fw-semibold">${titulo}</div>
          <div class="h3 fw-bold text-body mb-0">${valor}</div>
        </div>
      </div>`;

    const kpis = document.getElementById("kpis");
    kpis.innerHTML =
      tarjeta("Créditos aprobados", plan ? `${resumen.creditos_aprobados} / ${plan.total_creditos}` : resumen.creditos_aprobados) +
      tarjeta("Avance de la carrera", plan ? `${plan.avance} %` : "—") +
      tarjeta("Asignaturas aprobadas", plan ? `${resumen.clases_aprobadas} / ${plan.total_clases}` : resumen.clases_aprobadas) +
      tarjeta("Índice académico", resumen.indice_academico === null ? "—" : resumen.indice_academico);
    kpis.classList.remove("d-none");
  }

  function pintar() {
    if (registros.length === 0) {
      tabla.innerHTML = filaMensaje(8, htmlVacio("bi-journal-x", "Este estudiante no tiene notas registradas", "Usa «Registrar nota» para agregar la primera."));
      return;
    }

    tabla.innerHTML = registros.map((r) => {
      const resultado = RESULTADOS[r.resultado] || RESULTADOS.en_curso;
      return `
        <tr>
          <td class="small">${escaparHTML(r.periodo_id.codigo)}</td>
          <td class="fw-semibold small">${escaparHTML(r.clase_id.codigo)}</td>
          <td class="small">${escaparHTML(r.clase_id.nombre)}</td>
          <td class="text-center small">${r.clase_id.creditos}</td>
          <td class="text-center small fw-semibold">${r.nota_final}</td>
          <td class="text-center small">${r.intentos}</td>
          <td class="text-center"><span class="badge ${resultado.clase} rounded-pill">${resultado.texto}</span></td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-secondary" data-accion="editar" data-id="${r._id}"><i class="bi bi-pencil"></i></button>
          </td>
        </tr>`;
    }).join("");
  }

  function abrirModal(registro) {
    editandoId = registro ? registro._id : null;
    alertaModal.classList.add("d-none");
    document.getElementById("tituloModal").textContent = registro ? "Corregir nota" : "Registrar nota";

    campoClase.value = registro ? registro.clase_id._id : campoClase.options[0] ? campoClase.options[0].value : "";
    campoPeriodo.value = registro ? registro.periodo_id._id : campoPeriodo.options[0] ? campoPeriodo.options[0].value : "";
    campoNota.value = registro ? registro.nota_final : "";
    campoResultado.value = registro ? registro.resultado : "aprobada";

    // Al corregir solo cambian la nota y el resultado
    campoClase.disabled = Boolean(registro);
    campoPeriodo.disabled = Boolean(registro);

    modal.show();
  }

  //el resultado sigue a la nota (65 o más aprueba), salvo que sea una retirada
  campoNota.addEventListener("input", () => {
    if (campoResultado.value === "retirada" || campoNota.value === "") return;
    campoResultado.value = Number(campoNota.value) >= 65 ? "aprobada" : "reprobada";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModal.classList.add("d-none");

    const nota = campoNota.value === "" ? NaN : Number(campoNota.value);
    if (Number.isNaN(nota) || nota < 0 || nota > 100) {
      alertaModal.textContent = "La nota debe estar entre 0 y 100.";
      alertaModal.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardar, true, "Guardando...");
    try {
      if (editandoId) {
        await api.put(`/admin/history/${editandoId}`, { nota_final: nota, resultado: campoResultado.value });
      } else {
        await api.post("/admin/history", {
          alumno_id: selectAlumno.value,
          clase_id: campoClase.value,
          periodo_id: campoPeriodo.value,
          nota_final: nota,
          resultado: campoResultado.value
        });
      }

      modal.hide();
      mostrarAlerta(editandoId ? "Registro actualizado." : "Nota registrada.", "success");
      await cargarHistorial();
    } catch (error) {
      alertaModal.textContent = error.message;
      alertaModal.classList.remove("d-none");
    } finally {
      botonCargando(btnGuardar, false);
    }
  });

  tabla.addEventListener("click", (e) => {
    const boton = e.target.closest('[data-accion="editar"]');
    if (!boton) return;
    const registro = registros.find((r) => r._id === boton.dataset.id);
    if (registro) abrirModal(registro);
  });

  btnNueva.addEventListener("click", () => abrirModal(null));
  selectAlumno.addEventListener("change", cargarHistorial);
  document.getElementById("inputBuscar").addEventListener("input", retardar(cargarEstudiantes, 350));

  mensajeInicial();
  cargarCatalogos();
  cargarEstudiantes();
});
