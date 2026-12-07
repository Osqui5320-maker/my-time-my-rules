const formularioPrioridades = document.getElementById("form-prioridades");
const listaPrioridades = document.getElementById("lista-prioridades");
const mensajePrioridades = document.getElementById("prioridades-vacias");
const cantidadNueva = formularioPrioridades.elements.cantidad;
const unidadNueva = formularioPrioridades.elements.unidad;

const clavePrioridades = "horario-claro-prioridades";
const prioridades = JSON.parse(localStorage.getItem(clavePrioridades) || "[]");

function guardarPrioridades() {
    localStorage.setItem(clavePrioridades, JSON.stringify(prioridades));
}

function mostrarMatrizPrioridades() {
    const matriz = document.querySelector(".perfil-matriz");

    if (matriz) {
        const cuadrantes = {
            "si-si": matriz.querySelector(".perfil-hacer ul"),
            "si-no": matriz.querySelector(".perfil-decidir ul"),
            "no-si": matriz.querySelector(".perfil-delegar ul"),
            "no-no": matriz.querySelector(".perfil-eliminar ul")
        };

        for (const lista of Object.values(cuadrantes)) {
            lista?.replaceChildren();
        }

        for (const prioridad of prioridades) {
            const clave = prioridad.importancia + "-" + prioridad.urgencia;
            const lista = cuadrantes[clave];

            if (lista) {
                const actividad = document.createElement("li");
                actividad.textContent = prioridad.actividad;
                lista.appendChild(actividad);
            }
        }
    }
}

function mostrarPrioridades() {
    listaPrioridades.replaceChildren();
    mensajePrioridades.hidden = prioridades.length > 0;

    prioridades.forEach(function (prioridad, indice) {
        const elemento = document.createElement("li");

        elemento.innerHTML = `
            <h3></h3>

            <button type="button" class="eliminar-prioridad"
                aria-label="Eliminar prioridad" title="Eliminar prioridad">
                <span aria-hidden="true">×</span>
            </button>

            <p class="tiempo-prioridad"></p>

            <div class="editar-tiempo-prioridad">
                <label>
                    Cambiar tiempo previsto
                    <input class="cantidad-prioridad" type="number" required>
                </label>

                <label>
                    Unidad
                    <select class="unidad-prioridad">
                        <option value="minutos">Minutos</option>
                        <option value="horas">Horas</option>
                    </select>
                </label>
            </div>

            <button type="button" class="subir-prioridad">↑ Aumentar tiempo</button>
            <button type="button" class="bajar-prioridad">↓ Reducir tiempo</button>

            <fieldset class="clasificacion-prioridad">
                <legend>Clasificar en la matriz</legend>

                <label>
                    Importancia
                    <select class="importancia-prioridad">
                        <option value="">Selecciona</option>
                        <option value="si">Importante</option>
                        <option value="no">No importante</option>
                    </select>
                </label>

                <label>
                    Urgencia
                    <select class="urgencia-prioridad">
                        <option value="">Selecciona</option>
                        <option value="si">Urgente</option>
                        <option value="no">No urgente</option>
                    </select>
                </label>
            </fieldset>

            <div class="actividad-formulario">
                <label>
                    ¿Te alcanzó el tiempo?
                    <select>
                        <option value="">Pendiente de revisar</option>
                        <option value="si">Sí</option>
                        <option value="no">No</option>
                    </select>
                </label>

                <label>
                    Observación
                    <textarea rows="2"></textarea>
                </label>
            </div>
        `;

        elemento.querySelector("h3").textContent = prioridad.actividad;

        const tiempo = elemento.querySelector(".tiempo-prioridad");
        const campoCantidad = elemento.querySelector(".cantidad-prioridad");
        const unidad = elemento.querySelector(".unidad-prioridad");
        const minutosGuardados = Math.round(prioridad.horas * 60);

        unidad.value = minutosGuardados >= 60 && minutosGuardados % 30 === 0
            ? "horas"
            : "minutos";

        function cargarCantidad() {
            const enHoras = unidad.value === "horas";
            const minutos = Math.round(prioridad.horas * 60);

            campoCantidad.min = enHoras ? "0.0166" : "1";
            campoCantidad.max = enHoras ? "24" : "1440";
            campoCantidad.step = enHoras ? "any" : "1";
            campoCantidad.value = enHoras
                ? String(Number((minutos / 60).toFixed(4)))
                : String(minutos);
        }

        function mostrarTiempoPrevisto() {
            const totalMinutos = Math.round(prioridad.horas * 60);
            const horas = Math.floor(totalMinutos / 60);
            const minutos = totalMinutos % 60;
            let duracion = totalMinutos + " min";

            if (horas > 0) {
                duracion = horas + " h";

                if (minutos > 0) {
                    duracion += " " + minutos + " min";
                }
            }

            tiempo.textContent = "Tiempo previsto al día: " + duracion;
        }

        unidad.addEventListener("change", cargarCantidad);

        campoCantidad.addEventListener("change", function () {
            if (!campoCantidad.reportValidity()) {
                cargarCantidad();
                return;
            }

            const factor = unidad.value === "horas" ? 60 : 1;
            const minutos = Math.round(campoCantidad.valueAsNumber * factor);

            prioridad.horas = minutos / 60;
            guardarPrioridades();
            cargarCantidad();
            mostrarTiempoPrevisto();
        });

        cargarCantidad();
        mostrarTiempoPrevisto();

        const subir = elemento.querySelector(".subir-prioridad");
        const bajar = elemento.querySelector(".bajar-prioridad");

        function ajustarTiempoPrevisto(direccion) {
            const minutosActuales = Math.round(prioridad.horas * 60);
            const paso = unidad.value === "horas" ? 60 : 1;
            const minutos = Math.max(
                1,
                Math.min(1440, minutosActuales + direccion * paso)
            );

            prioridad.horas = minutos / 60;
            guardarPrioridades();
            cargarCantidad();
            mostrarTiempoPrevisto();
        }

        subir.addEventListener("click", function () {
            ajustarTiempoPrevisto(1);
        });

        bajar.addEventListener("click", function () {
            ajustarTiempoPrevisto(-1);
        });

        const revision = elemento.querySelector(".actividad-formulario select");
        const observacion = elemento.querySelector("textarea");

        revision.value = prioridad.revision ?? "";
        observacion.value = prioridad.observacion ?? "";

        revision.addEventListener("change", function () {
            prioridad.revision = revision.value;
            guardarPrioridades();
        });

        observacion.addEventListener("input", function () {
            prioridad.observacion = observacion.value;
            guardarPrioridades();
        });

        const eliminar = elemento.querySelector(".eliminar-prioridad");
        eliminar.setAttribute("aria-label", "Eliminar " + prioridad.actividad);

        eliminar.addEventListener("click", function () {
            const confirmar = window.confirm(
                "¿Eliminar «" + prioridad.actividad + "»?\n" + tiempo.textContent
            );

            if (!confirmar) {
                return;
            }

            prioridades.splice(indice, 1);
            guardarPrioridades();
            mostrarPrioridades();
        });

        const importancia = elemento.querySelector(".importancia-prioridad");
        const urgencia = elemento.querySelector(".urgencia-prioridad");

        importancia.value = prioridad.importancia ?? "";
        urgencia.value = prioridad.urgencia ?? "";

        function guardarClasificacion() {
            prioridad.importancia = importancia.value;
            prioridad.urgencia = urgencia.value;
            guardarPrioridades();
            mostrarMatrizPrioridades();
        }

        importancia.addEventListener("change", guardarClasificacion);
        urgencia.addEventListener("change", guardarClasificacion);

        listaPrioridades.appendChild(elemento);
    });

    mostrarMatrizPrioridades();
}

function ajustarCampoTiempoNuevo() {
    const enHoras = unidadNueva.value === "horas";

    cantidadNueva.min = enHoras ? "0.0166" : "1";
    cantidadNueva.max = enHoras ? "24" : "1440";
    cantidadNueva.step = enHoras ? "any" : "1";
    cantidadNueva.placeholder = enHoras ? "Ej. 1.5" : "Ej. 90";
}

unidadNueva.addEventListener("change", ajustarCampoTiempoNuevo);

formularioPrioridades.addEventListener("submit", function (evento) {
    evento.preventDefault();

    const campoActividad = formularioPrioridades.elements.actividad;
    const actividad = campoActividad.value.trim();

    if (actividad === "") {
        campoActividad.value = "";
        campoActividad.reportValidity();
        return;
    }

    const factor = unidadNueva.value === "horas" ? 60 : 1;
    const minutos = Math.round(cantidadNueva.valueAsNumber * factor);

    prioridades.push({
        actividad: actividad,
        horas: minutos / 60,
        importancia: "",
        urgencia: "",
        revision: "",
        observacion: ""
    });

    guardarPrioridades();
    mostrarPrioridades();

    formularioPrioridades.reset();
    ajustarCampoTiempoNuevo();
    campoActividad.focus();
});

ajustarCampoTiempoNuevo();
mostrarPrioridades();