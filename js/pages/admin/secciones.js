document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("secciones");

  const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const NOMBRES_DIAS = { lunes: "Lun", martes: "Mar", miercoles: "Mié", jueves: "Jue", viernes: "Vie", sabado: "Sáb" };

  let secciones = [];
  let editandoId = null;

  const tabla = document.getElementById("tablaBody");
  const selectPeriodo = document.getElementById("selectPeriodo");
  const form = document.getElementById("formSeccion");
  const alertaModal = document.getElementById("alertaModal");
  const btnGuardar = document.getElementById("btnGuardar");
  const modal = new bootstrap.Modal(document.getElementById("modalSeccion"));

  document.getElementById("checksDias").innerHTML = DIAS.map((dia) => `
    <div class="form-check">
      <input class="form-check-input check-dia" type="checkbox" value="${dia}" id="dia_${dia}">
      <label class="form-check-label small" for="dia_${dia}">${NOMBRES_DIAS[dia]}</label>
    </div>`).join("");

  // Catálogos para los selects
  async function cargarCatalogos() {
    const [periodos, clases, maestros] = await Promise.all([
      api.get("/periodos"),
      api.get("/admin/subjects"),
      api.get("/admin/teachers")
    ]);

    const opcionesPeriodo = periodos.data
      .map((p) => `<option value="${p._id}" ${p.estado === "activo" ? "data-activo=1" : ""}>${escaparHTML(p.codigo)}${p.estado === "activo" ? " (activo)" : ""}</option>`)
      .join("");
    selectPeriodo.innerHTML = opcionesPeriodo;
    document.getElementById("campoPeriodo").innerHTML = opcionesPeriodo;

    const activo = periodos.data.find((p) => p.estado === "activo");
    if (activo) selectPeriodo.value = activo._id;

    document.getElementById("campoClase").innerHTML = clases.data
      .filter((c) => c.estado === "activo")
      .map((c) => `<option value="${c._id}">${escaparHTML(c.codigo)} · ${escaparHTML(c.nombre)}</option>`)
      .join("");

    document.getElementById("campoMaestro").innerHTML = maestros.data
      .map((m) => `<option value="${m._id}">${escaparHTML(m.nombre)} ${escaparHTML(m.apellido)}</option>`)
      .join("");
  }

  async function cargar() {
    tabla.innerHTML = filaMensaje(8, htmlCargando("Cargando secciones..."));
    const parametros = new URLSearchParams();
    if (selectPeriodo.value) parametros.set("periodo", selectPeriodo.value);
    try {
      const respuesta = await api.get(`/admin/sections?${parametros.toString()}`);
      secciones = respuesta.data;
      pintar();
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 8);
    }
  }

  function pintar() {
    const texto = document.getElementById("inputBuscar").value.trim().toLowerCase();
    const visibles = secciones.filter((s) =>
      !texto || (s.clase_id && (`${s.clase_id.codigo} ${s.clase_id.nombre}`).toLowerCase().includes(texto))
    );

    if (visibles.length === 0) {
      tabla.innerHTML = filaMensaje(8, htmlVacio("bi-mortarboard", "No hay secciones", "Crea una con el botón «Nueva sección»."));
      return;
    }

    tabla.innerHTML = visibles.map((s) => {
      const activa = s.estado === "activa";
      return `
        <tr>
          <td>
            <div class="fw-semibold small">${escaparHTML(s.clase_id ? s.clase_id.nombre : "—")}</div>
            <div class="text-body-secondary" style="font-size: 0.75rem;">${escaparHTML(s.clase_id ? s.clase_id.codigo : "")}</div>
          </td>
          <td class="text-center small">${escaparHTML(s.numero_seccion)}</td>
          <td class="small">${escaparHTML(nombreDocente(s.maestro_id))}</td>
          <td class="small">${escaparHTML(textoHorarios(s.horarios))}</td>
          <td class="small">${escaparHTML(s.aula)}</td>
          <td class="text-center small">${s.matriculados} / ${s.cantidad_alumnos_maxima}</td>
          <td class="text-center">
            <span class="badge ${activa ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"} rounded-pill">${activa ? "Activa" : "Inactiva"}</span>
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-accion="editar" data-id="${s._id}"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm ${activa ? "btn-outline-danger" : "btn-outline-success"}" data-accion="estado" data-id="${s._id}">${activa ? "Desactivar" : "Activar"}</button>
          </td>
        </tr>`;
    }).join("");
  }

  function abrirModal(seccion) {
    editandoId = seccion ? seccion._id : null;
    alertaModal.classList.add("d-none");
    document.getElementById("tituloModal").textContent = seccion ? "Editar sección" : "Nueva sección";

    document.getElementById("campoClase").value = seccion && seccion.clase_id ? seccion.clase_id._id : "";
    document.getElementById("campoNumero").value = seccion ? seccion.numero_seccion : "";
    document.getElementById("campoPeriodo").value = seccion ? seccion.periodo_id : selectPeriodo.value;
    document.getElementById("campoMaestro").value = seccion && seccion.maestro_id ? seccion.maestro_id._id : "";
    document.getElementById("campoAula").value = seccion ? seccion.aula : "";
    document.getElementById("campoModalidad").value = seccion ? seccion.modalidad : "presencial";
    document.getElementById("campoMaximo").value = seccion ? seccion.cantidad_alumnos_maxima : "";

    const horarios = seccion ? seccion.horarios : [];
    document.querySelectorAll(".check-dia").forEach((c) => {
      c.checked = horarios.some((h) => h.dia === c.value);
    });
    document.getElementById("campoHoraInicio").value = horarios.length ? horarios[0].hora_inicio : "";
    document.getElementById("campoHoraFin").value = horarios.length ? horarios[0].hora_fin : "";

    // La asignatura y el período no se pueden cambiar al editar
    document.getElementById("campoClase").disabled = Boolean(seccion);
    document.getElementById("campoPeriodo").disabled = Boolean(seccion);

    modal.show();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModal.classList.add("d-none");

    const dias = [...document.querySelectorAll(".check-dia:checked")].map((c) => c.value);
    const horaInicio = document.getElementById("campoHoraInicio").value;
    const horaFin = document.getElementById("campoHoraFin").value;

    const datos = {
      clase_id: document.getElementById("campoClase").value,
      periodo_id: document.getElementById("campoPeriodo").value,
      maestro_id: document.getElementById("campoMaestro").value,
      numero_seccion: document.getElementById("campoNumero").value.trim(),
      aula: document.getElementById("campoAula").value.trim(),
      modalidad: document.getElementById("campoModalidad").value,
      cantidad_alumnos_maxima: Number(document.getElementById("campoMaximo").value),
      horarios: dias.map((dia) => ({ dia, hora_inicio: horaInicio, hora_fin: horaFin }))
    };

    if (!datos.clase_id || !datos.periodo_id || !datos.maestro_id || !datos.numero_seccion || !datos.aula ||
        !datos.cantidad_alumnos_maxima || dias.length === 0 || !horaInicio || !horaFin) {
      alertaModal.textContent = "Completa todos los campos y elige al menos un día.";
      alertaModal.classList.remove("d-none");
      return;
    }
    if (horaInicio >= horaFin) {
      alertaModal.textContent = "La hora de inicio debe ser anterior a la hora de fin.";
      alertaModal.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardar, true, "Guardando...");
    try {
      if (editandoId) await api.put(`/admin/sections/${editandoId}`, datos);
      else await api.post("/admin/sections", datos);

      modal.hide();
      mostrarAlerta(editandoId ? "Sección actualizada." : "Sección creada.", "success");
      await cargar();
    } catch (error) {
      alertaModal.textContent = error.message;
      alertaModal.classList.remove("d-none");
    } finally {
      botonCargando(btnGuardar, false);
    }
  });

  tabla.addEventListener("click", async (e) => {
    const boton = e.target.closest("[data-accion]");
    if (!boton) return;
    const seccion = secciones.find((s) => s._id === boton.dataset.id);
    if (!seccion) return;

    if (boton.dataset.accion === "editar") {
      abrirModal(seccion);
      return;
    }

    botonCargando(boton, true, "...");
    try {
      await api.patch(`/admin/sections/${seccion._id}/status`, {
        estado: seccion.estado === "activa" ? "inactiva" : "activa"
      });
      await cargar();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  });

  document.getElementById("btnNueva").addEventListener("click", () => abrirModal(null));
  document.getElementById("inputBuscar").addEventListener("input", pintar);
  selectPeriodo.addEventListener("change", cargar);

  cargarCatalogos().then(cargar).catch((error) => mostrarErrorEn(tabla, error, () => location.reload(), 8));
});
