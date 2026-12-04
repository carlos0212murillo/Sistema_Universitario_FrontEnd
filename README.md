# Sistema de Matrícula Universitaria (Frontend)

Interfaz web para gestionar la matrícula universitaria. Está desarrollada con HTML, Bootstrap y JavaScript para conectarse a los servicios del servidor.

## Pasos para iniciar el proyecto

1. **Encender el servidor:** Abrir la carpeta del backend y ejecutar el comando `npm start` para ponerlo en funcionamiento.
2. **Revisar la configuración:** Entrar al archivo `js/config.js` y verificar que la dirección del servidor y la llave de acceso coincidan con las del backend.
3. **Abrir la página:** Ejecutar el archivo `index.html` utilizando una extensión como Live Server o cualquier navegador web local.

## Usuarios para pruebas

Si ya se cargaron los datos iniciales en el servidor, se puede ingresar con las siguientes cuentas:

| Rol | Usuario | Contraseña |
| :--- | :--- | :--- |
| **Administrador** | `ADM001` | `Admin123*` |
| **Estudiante** | `20241001` (o `20241002`) | `Estudiante123*` |

*(Nota: Los estudiantes no tienen opción de registro; el administrador debe crear sus cuentas).*

## Funciones principales

* **Módulo de Estudiante:** Permite consultar las clases disponibles, confirmar la matrícula, entrar en lista de espera, retirar asignaturas, descargar comprobantes y ver el historial académico.
* **Módulo de Administrador:** Permite gestionar las asignaturas, horarios, períodos académicos, reportes y el registro o control de acceso de los estudiantes.

## Organización de carpetas

* `pages/`: Contiene todas las vistas HTML de la aplicación.
* `js/pages/`: Contiene la lógica de cada pantalla por separado.
* `js/utils/`: Guarda las funciones generales para conectar con el servidor y controlar los menús.
