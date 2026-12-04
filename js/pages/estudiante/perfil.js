document.addEventListener("DOMContentLoaded", () => {
  const sesion = Sesion.exigir("estudiante");
  if (!sesion) return;

  renderizarNavegacionEstudiante("perfil");

  const datos = document.getElementById("datosAcademicos");
  const form = document.getElementById("formPerfil");
  const inputTelefono = document.getElementById("inputTelefono");
  const inputDireccion = document.getElementById("inputDireccion");
  const btnGuardar = document.getElementById("btnGuardarPerfil");
  const alertaForm = document.getElementById("alertaFormPerfil");

  function fila(etiqueta, valor) {
    return `<dt class="col-5 text-body-secondary fw-semibold">${etiqueta}</dt>
            <dd class="col-7 text-body fw-semibold">${escaparHTML(valor || "—")}</dd>`;
  }

  function pintar(usuario, perfil) {
    datos.innerHTML = [
      fila("Nombre", `${perfil.nombre} ${perfil.apellido}`),
      fila("Número de cuenta", perfil.cuenta),
      fila("Correo", usuario.correo),
      fila("Carrera", perfil.carrera_id && perfil.carrera_id.nombre),
      fila("Centro", perfil.centro_id && perfil.centro_id.nombre),
      fila("Estado", perfil.estado ? capitalizar(perfil.estado) : "")
    ].join("");
    inputTelefono.value = perfil.telefono || "";
    inputDireccion.value = perfil.direccion || "";
  }

  async function cargar() {
    datos.innerHTML = htmlCargando("Cargando perfil...");
    try {
      const respuesta = await api.get("/auth/me");
      Sesion.actualizarPerfil(respuesta.data.perfil);
      pintar(respuesta.data.usuario, respuesta.data.perfil);
    } catch (error) {
      mostrarErrorEn(datos, error, cargar);
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertaForm.classList.add("d-none");
    botonCargando(btnGuardar, true, "Guardando...");

    try {
      const respuesta = await api.put("/auth/me", {
        telefono: inputTelefono.value.trim(),
        direccion: inputDireccion.value.trim()
      });
      Sesion.actualizarPerfil(respuesta.data.perfil);
      pintar(respuesta.data.usuario, respuesta.data.perfil);
      alertaForm.textContent = "Datos actualizados correctamente.";
      alertaForm.className = "alert alert-success py-2 small";
    } catch (error) {
      alertaForm.textContent = error.message;
      alertaForm.className = "alert alert-danger py-2 small";
    } finally {
      botonCargando(btnGuardar, false);
    }
  });

  cargar();
});
