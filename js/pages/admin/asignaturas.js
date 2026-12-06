document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("asignaturas");

  let asignaturas = [];
  let editandoId = null;

  const tabla = document.getElementById("tablaBody");
  const form = document.getElementById("formAsignatura");
  const alertaModal = document.getElementById("alertaModal");
  const btnGuardar = document.getElementById("btnGuardar");
  const modal = new bootstrap.Modal(document.getElementById("modalAsignatura"));
  const campoDepartamento = document.getElementById("campoDepartamento");
  const campoRequisitos = document.getElementById("campoRequisitos");

  async function cargar() {
    tabla.innerHTML = filaMensaje(7, htmlCargando("Cargando asignaturas..."));
    const buscar = document.getElementById("inputBuscar").value.trim();
    try {
      const respuesta = await api.get(`/admin/subjects${buscar ? "?buscar=" + encodeURIComponent(buscar) : ""}`);
      asignaturas = respuesta.data;
      pintar();
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 7);
    }
  }

  function pintar() {
    if (asignaturas.length === 0) {
      tabla.innerHTML = filaMensaje(7, htmlVacio("bi-journal-x", "No hay asignaturas", "Crea la primera con el botón «Nueva asignatura»."));
      return;
    }

    tabla.innerHTML = asignaturas.map((a) => {
      const activa = a.estado === "activo";
      const requisitos = (a.requisitos || []).map((r) => r.codigo).join(", ") || "—";
      return `
        <tr>
          <td class="fw-semibold small">${escaparHTML(a.codigo)}</td>
          <td class="small">${escaparHTML(a.nombre)}</td>
          <td class="small">${escaparHTML(a.departamento_id ? a.departamento_id.nombre : "—")}</td>
          <td class="text-center small">${a.creditos}</td>
          <td class="small text-body-secondary">${escaparHTML(requisitos)}</td>
          <td class="text-center">
            <span class="badge ${activa ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"} rounded-pill">${activa ? "Activa" : "Inactiva"}</span>
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-accion="editar" data-id="${a._id}"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm ${activa ? "btn-outline-danger" : "btn-outline-success"}" data-accion="estado" data-id="${a._id}">
              ${activa ? "Desactivar" : "Activar"}
            </button>
          </td>
        </tr>`;
    }).join("");
  }

  async function cargarCatalogos() {
    try {
      const [departamentos, todas] = await Promise.all([
        api.get("/departamentos"),
        api.get("/admin/subjects")
      ]);
      campoDepartamento.innerHTML = `<option value="">Selecciona...</option>` +
        departamentos.data.map((d) => `<option value="${d._id}">${escaparHTML(d.nombre)}</option>`).join("");
      campoRequisitos.dataset.todas = JSON.stringify(todas.data.map((a) => ({ _id: a._id, codigo: a.codigo, nombre: a.nombre })));
    } catch (error) {
      mostrarAlerta(error.message, "danger");
    }
  }

  function llenarRequisitos(seleccionados = []) {
    const todas = JSON.parse(campoRequisitos.dataset.todas || "[]");
    campoRequisitos.innerHTML = todas
      .filter((a) => a._id !== editandoId)
      .map((a) => `<option value="${a._id}" ${seleccionados.includes(a._id) ? "selected" : ""}>${escaparHTML(a.codigo)} · ${escaparHTML(a.nombre)}</option>`)
      .join("");
  }

  function abrirModal(asignatura) {
    editandoId = asignatura ? asignatura._id : null;
    alertaModal.classList.add("d-none");
    document.getElementById("tituloModal").textContent = asignatura ? "Editar asignatura" : "Nueva asignatura";
    document.getElementById("campoCodigo").value = asignatura ? asignatura.codigo : "";
    document.getElementById("campoNombre").value = asignatura ? asignatura.nombre : "";
    document.getElementById("campoCreditos").value = asignatura ? asignatura.creditos : "";
    campoDepartamento.value = asignatura && asignatura.departamento_id ? asignatura.departamento_id._id : "";
    llenarRequisitos(asignatura ? (asignatura.requisitos || []).map((r) => r._id) : []);
    modal.show();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModal.classList.add("d-none");

    const datos = {
      codigo: document.getElementById("campoCodigo").value.trim(),
      nombre: document.getElementById("campoNombre").value.trim(),
      creditos: Number(document.getElementById("campoCreditos").value),
      departamento_id: campoDepartamento.value,
      requisitos: [...campoRequisitos.selectedOptions].map((o) => o.value)
    };

    if (!datos.codigo || !datos.nombre || !datos.creditos || !datos.departamento_id) {
      alertaModal.textContent = "Completa código, nombre, créditos y departamento.";
      alertaModal.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardar, true, "Guardando...");
    try {
      if (editandoId) await api.put(`/admin/subjects/${editandoId}`, datos);
      else await api.post("/admin/subjects", datos);

      modal.hide();
      mostrarAlerta(editandoId ? "Asignatura actualizada." : "Asignatura creada.", "success");
      await cargarCatalogos();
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
    const asignatura = asignaturas.find((a) => a._id === boton.dataset.id);
    if (!asignatura) return;

    if (boton.dataset.accion === "editar") {
      abrirModal(asignatura);
      return;
    }

    botonCargando(boton, true, "...");
    try {
      await api.patch(`/admin/subjects/${asignatura._id}/status`, {
        estado: asignatura.estado === "activo" ? "inactivo" : "activo"
      });
      await cargar();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  });

  document.getElementById("btnNueva").addEventListener("click", () => abrirModal(null));
  document.getElementById("inputBuscar").addEventListener("input", retardar(cargar, 350));

  cargarCatalogos().then(cargar);
});
