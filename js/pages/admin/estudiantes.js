document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("estudiantes");

  let estudiantes = [];
  let estudiantePassword = null;

  const tabla = document.getElementById("tablaBody");
  const form = document.getElementById("formEstudiante");
  const formPassword = document.getElementById("formPassword");
  const alertaModal = document.getElementById("alertaModal");
  const alertaModalPassword = document.getElementById("alertaModalPassword");
  const btnGuardar = document.getElementById("btnGuardar");
  const btnGuardarPassword = document.getElementById("btnGuardarPassword");
  const modal = new bootstrap.Modal(document.getElementById("modalEstudiante"));
  const modalPassword = new bootstrap.Modal(document.getElementById("modalPassword"));

  async function cargarCatalogos() {
    try {
      const [carreras, centros] = await Promise.all([api.get("/carreras"), api.get("/centros")]);
      document.getElementById("campoCarrera").innerHTML = `<option value="">Selecciona...</option>` +
        carreras.data.map((c) => `<option value="${c._id}">${escaparHTML(c.nombre)}</option>`).join("");
      document.getElementById("campoCentro").innerHTML = `<option value="">Selecciona...</option>` +
        centros.data.map((c) => `<option value="${c._id}">${escaparHTML(c.nombre)}</option>`).join("");
    } catch (error) {
      mostrarAlerta(error.message, "danger");
    }
  }

  async function cargar() {
    tabla.innerHTML = filaMensaje(6, htmlCargando("Cargando estudiantes..."));
    const buscar = document.getElementById("inputBuscar").value.trim();
    try {
      const respuesta = await api.get(`/admin/students${buscar ? "?buscar=" + encodeURIComponent(buscar) : ""}`);
      estudiantes = respuesta.data;
      pintar();
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 6);
    }
  }

  function pintar() {
    if (estudiantes.length === 0) {
      tabla.innerHTML = filaMensaje(6, htmlVacio("bi-people", "No hay estudiantes", "Crea el primero con «Nuevo estudiante»."));
      return;
    }

    tabla.innerHTML = estudiantes.map((a) => {
      const activo = a.estado === "activo";
      return `
        <tr>
          <td class="fw-semibold small">${escaparHTML(a.cuenta)}</td>
          <td class="small">${escaparHTML(a.nombre)} ${escaparHTML(a.apellido)}</td>
          <td class="small">${escaparHTML(a.carrera_id ? a.carrera_id.nombre : "—")}</td>
          <td class="small">${escaparHTML(a.centro_id ? a.centro_id.nombre : "—")}</td>
          <td class="text-center">
            <span class="badge ${activo ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"} rounded-pill">${activo ? "Activo" : "Inactivo"}</span>
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-accion="password" data-id="${a._id}"><i class="bi bi-key me-1"></i>Contraseña</button>
            <button class="btn btn-sm ${activo ? "btn-outline-danger" : "btn-outline-success"}" data-accion="estado" data-id="${a._id}">${activo ? "Desactivar" : "Activar"}</button>
          </td>
        </tr>`;
    }).join("");
  }

  // Crear estudiante
  document.getElementById("btnNuevo").addEventListener("click", () => {
    form.reset();
    alertaModal.classList.add("d-none");
    modal.show();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModal.classList.add("d-none");

    const datos = {
      nombre: document.getElementById("campoNombre").value.trim(),
      apellido: document.getElementById("campoApellido").value.trim(),
      cuenta: document.getElementById("campoCuenta").value.trim(),
      correo: document.getElementById("campoCorreo").value.trim(),
      carrera_id: document.getElementById("campoCarrera").value,
      centro_id: document.getElementById("campoCentro").value,
      telefono: document.getElementById("campoTelefono").value.trim(),
      password: document.getElementById("campoPassword").value
    };

    if (!datos.nombre || !datos.apellido || !datos.cuenta || !datos.correo || !datos.carrera_id || !datos.centro_id || !datos.password) {
      alertaModal.textContent = "Completa todos los campos obligatorios.";
      alertaModal.classList.remove("d-none");
      return;
    }
    if (datos.password.length < 6) {
      alertaModal.textContent = "La contraseña debe tener al menos 6 caracteres.";
      alertaModal.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardar, true, "Creando...");
    try {
      await api.post("/admin/students", datos);
      modal.hide();
      mostrarAlerta(`Estudiante ${datos.cuenta} creado. Entrégale su contraseña inicial.`, "success");
      await cargar();
    } catch (error) {
      alertaModal.textContent = error.message;
      alertaModal.classList.remove("d-none");
    } finally {
      botonCargando(btnGuardar, false);
    }
  });

  // Acciones de la tabla
  tabla.addEventListener("click", async (e) => {
    const boton = e.target.closest("[data-accion]");
    if (!boton) return;
    const estudiante = estudiantes.find((a) => a._id === boton.dataset.id);
    if (!estudiante) return;

    if (boton.dataset.accion === "password") {
      estudiantePassword = estudiante;
      document.getElementById("nombrePassword").textContent = `${estudiante.nombre} ${estudiante.apellido} (${estudiante.cuenta})`;
      document.getElementById("campoNuevaPassword").value = "";
      alertaModalPassword.classList.add("d-none");
      modalPassword.show();
      return;
    }

    botonCargando(boton, true, "...");
    try {
      await api.patch(`/admin/students/${estudiante._id}/status`, {
        estado: estudiante.estado === "activo" ? "inactivo" : "activo"
      });
      await cargar();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  });

  formPassword.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModalPassword.classList.add("d-none");
    const password = document.getElementById("campoNuevaPassword").value;

    if (password.length < 6) {
      alertaModalPassword.textContent = "La contraseña debe tener al menos 6 caracteres.";
      alertaModalPassword.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardarPassword, true, "Guardando...");
    try {
      await api.patch(`/admin/students/${estudiantePassword._id}/password`, { password });
      modalPassword.hide();
      mostrarAlerta(`Contraseña de ${estudiantePassword.cuenta} actualizada.`, "success");
    } catch (error) {
      alertaModalPassword.textContent = error.message;
      alertaModalPassword.classList.remove("d-none");
    } finally {
      botonCargando(btnGuardarPassword, false);
    }
  });

  document.getElementById("inputBuscar").addEventListener("input", retardar(cargar, 350));

  cargarCatalogos();
  cargar();
});
