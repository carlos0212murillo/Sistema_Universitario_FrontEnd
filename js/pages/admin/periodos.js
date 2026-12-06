document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("administrador");
  if (!sesion) return;

  renderizarNavegacionAdmin("periodos");

  const ESTADOS = {
    programado: { texto: "Programado", clase: "bg-warning-subtle text-warning-emphasis" },
    activo: { texto: "Activo", clase: "bg-success-subtle text-success" },
    finalizado: { texto: "Finalizado", clase: "bg-secondary-subtle text-secondary" },
    cancelado: { texto: "Cancelado", clase: "bg-danger-subtle text-danger" }
  };

  let periodos = [];
  let editandoId = null;

  const tabla = document.getElementById("tablaBody");
  const form = document.getElementById("formPeriodo");
  const alertaModal = document.getElementById("alertaModal");
  const btnGuardar = document.getElementById("btnGuardar");
  const modal = new bootstrap.Modal(document.getElementById("modalPeriodo"));

  const CAMPOS_FECHA = {
    campoInicioMatricula: ["inicio_matricula", false],
    campoFinMatricula: ["fin_matricula", true],
    campoInicio: ["fecha_inicio", false],
    campoFin: ["fecha_fin", true],
    campoLimiteRetiro: ["fecha_limite_retiro", true]
  };

  async function cargar() {
    tabla.innerHTML = filaMensaje(7, htmlCargando("Cargando períodos..."));
    try {
      const respuesta = await api.get("/periodos");
      periodos = respuesta.data;
      pintar();
    } catch (error) {
      mostrarErrorEn(tabla, error, cargar, 7);
    }
  }

  function botonesEstado(p) {
    if (p.estado === "programado") {
      return `<button class="btn btn-sm btn-outline-success" data-accion="estado" data-estado="activo" data-id="${p._id}">Activar</button>
              <button class="btn btn-sm btn-outline-danger" data-accion="estado" data-estado="cancelado" data-id="${p._id}">Cancelar</button>`;
    }
    if (p.estado === "activo") {
      return `<button class="btn btn-sm btn-outline-secondary" data-accion="estado" data-estado="finalizado" data-id="${p._id}">Finalizar</button>`;
    }
    return "";
  }

  function pintar() {
    if (periodos.length === 0) {
      tabla.innerHTML = filaMensaje(7, htmlVacio("bi-calendar-range", "No hay períodos", "Crea el primero con «Nuevo período»."));
      return;
    }

    tabla.innerHTML = periodos.map((p) => {
      const estado = ESTADOS[p.estado] || ESTADOS.programado;
      return `
        <tr>
          <td class="fw-semibold small">${escaparHTML(p.codigo)}</td>
          <td class="small">${escaparHTML(p.nombre)}</td>
          <td class="small">${formatearFecha(p.inicio_matricula)} – ${formatearFecha(p.fin_matricula)}</td>
          <td class="small">${formatearFecha(p.fecha_limite_retiro)}</td>
          <td class="text-center small">${p.max_creditos}</td>
          <td class="text-center"><span class="badge ${estado.clase} rounded-pill">${estado.texto}</span></td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-accion="editar" data-id="${p._id}"><i class="bi bi-pencil"></i></button>
            ${botonesEstado(p)}
          </td>
        </tr>`;
    }).join("");
  }

  function abrirModal(periodo) {
    editandoId = periodo ? periodo._id : null;
    alertaModal.classList.add("d-none");
    document.getElementById("tituloModal").textContent = periodo ? "Editar período" : "Nuevo período";
    document.getElementById("campoCodigo").value = periodo ? periodo.codigo : "";
    document.getElementById("campoNombre").value = periodo ? periodo.nombre : "";
    document.getElementById("campoMaxCreditos").value = periodo ? periodo.max_creditos : 18;

    Object.entries(CAMPOS_FECHA).forEach(([id, [campo]]) => {
      document.getElementById(id).value = periodo ? isoAFechaLocal(periodo[campo]) : "";
    });
    modal.show();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaModal.classList.add("d-none");

    const datos = {
      codigo: document.getElementById("campoCodigo").value.trim(),
      nombre: document.getElementById("campoNombre").value.trim(),
      max_creditos: Number(document.getElementById("campoMaxCreditos").value)
    };

    let faltan = !datos.codigo || !datos.nombre || !datos.max_creditos;
    Object.entries(CAMPOS_FECHA).forEach(([id, [campo, finDelDia]]) => {
      const valor = document.getElementById(id).value;
      if (!valor) faltan = true;
      else datos[campo] = fechaLocalAISO(valor, finDelDia);
    });

    if (faltan) {
      alertaModal.textContent = "Completa todos los campos.";
      alertaModal.classList.remove("d-none");
      return;
    }

    botonCargando(btnGuardar, true, "Guardando...");
    try {
      if (editandoId) await api.put(`/periodos/${editandoId}`, datos);
      else await api.post("/periodos", datos);

      modal.hide();
      mostrarAlerta(editandoId ? "Período actualizado." : "Período creado.", "success");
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
    const periodo = periodos.find((p) => p._id === boton.dataset.id);
    if (!periodo) return;

    if (boton.dataset.accion === "editar") {
      abrirModal(periodo);
      return;
    }

    const nuevo = boton.dataset.estado;
    const mensajes = {
      activo: `¿Activar el período ${periodo.codigo}? El período activo actual pasará a finalizado.`,
      finalizado: `¿Finalizar el período ${periodo.codigo}?`,
      cancelado: `¿Cancelar el período ${periodo.codigo}?`
    };
    if (!confirm(mensajes[nuevo])) return;

    botonCargando(boton, true, "...");
    try {
      await api.patch(`/periodos/${periodo._id}/status`, { estado: nuevo });
      mostrarAlerta(`Período ${periodo.codigo}: ${ESTADOS[nuevo].texto.toLowerCase()}.`, "success");
      await cargar();
    } catch (error) {
      mostrarAlerta(error.message, "danger");
      botonCargando(boton, false);
    }
  });

  document.getElementById("btnNuevo").addEventListener("click", () => abrirModal(null));

  cargar();
});
