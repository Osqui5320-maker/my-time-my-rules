const GOOGLE_CLIENT_ID = "1095940800682-opirouktmf6uh8thl18hfv1f3r9bp6t7.apps.googleusercontent.com";
const claveActividades = "horario-claro-actividades";

function leerActividades() {
    const actividades = JSON.parse(localStorage.getItem(claveActividades) || "[]");
    let hayCambios = false;

    for (const actividad of actividades) {
        if (!actividad.id) {
            actividad.id = crypto.randomUUID();
            hayCambios = true;
        }
    }

    if (hayCambios) guardarActividades(actividades);
    return actividades;
}

function guardarActividades(actividades) {
    localStorage.setItem(claveActividades, JSON.stringify(actividades));
}

function fechaISO(fecha) {
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function pedirPermisoParaRecordatorio() {
    return new Promise((resolve, reject) => {
        const oauth = window.google?.accounts?.oauth2;

        if (!oauth) {
            reject(new Error("Google aún no está disponible. Intenta de nuevo."));
            return;
        }

        const permisos = [
            "https://www.googleapis.com/auth/calendar.app.created",
            "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
        ];

        const cliente = oauth.initTokenClient({
            client_id: GOOGLE_CLIENT_ID,
            scope: permisos.join(" "),

            callback: respuesta => {
                if (respuesta.access_token && oauth.hasGrantedAllScopes(respuesta, ...permisos)) {
                    resolve(respuesta.access_token);
                } else {
                    reject(new Error("Hace falta autorizar el calendario para programar el aviso."));
                }
            },

            error_callback: () => {
                reject(new Error("No se completó la autorización. Puedes volver a intentarlo."));
            }
        });

        cliente.requestAccessToken();
    });
}

async function crearCalendarioDeRecordatorios(token) {
    const respuesta = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars",
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                summary: "My time, My rules · Recordatorios",
                description: "Recordatorios de las actividades del alumno."
            })
        }
    );

    if (!respuesta.ok) {
        throw new Error("No se pudo crear el calendario de recordatorios.");
    }

    const calendario = await respuesta.json();
    return calendario.id;
}

async function obtenerCalendarioDeRecordatorios(token, idGuardado) {
    const url = new URL(
        "https://www.googleapis.com/calendar/v3/users/me/calendarList"
    );

    url.searchParams.set("minAccessRole", "owner");
    url.searchParams.set("showHidden", "true");

    while (true) {
        const respuesta = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` }
        });

        if (!respuesta.ok) {
            throw new Error("No se pudo consultar tu lista de calendarios.");
        }

        const pagina = await respuesta.json();

        const calendario = pagina.items?.find(item => {
            if (idGuardado) return item.id === idGuardado;

            return item.summary === "My time, My rules · Recordatorios" &&
                item.description === "Recordatorios de las actividades del alumno.";
        });

        if (calendario) return calendario.id;
        if (!pagina.nextPageToken) break;

        url.searchParams.set("pageToken", pagina.nextPageToken);
    }

    if (idGuardado) {
        throw new Error(
            "Selecciona la cuenta propietaria del calendario de esta actividad y verifica que el calendario siga disponible."
        );
    }

    return crearCalendarioDeRecordatorios(token);
}

function conBloqueoDeActividades(tarea) {
    return navigator.locks
        ? navigator.locks.request("horario-claro-guardar", tarea)
        : tarea();
}

function actualizarActividadLocal(actividad) {
    const guardadas = leerActividades();
    const anterior = guardadas.find(item => item.id === actividad.id);

    if (anterior) {
        Object.assign(anterior, actividad);
    } else {
        guardadas.push(actividad);
    }

    guardarActividades(guardadas);
}

async function sincronizarAviso(actividad, token) {
    const base = "https://www.googleapis.com/calendar/v3/calendars/" +
        encodeURIComponent(actividad.calendarioRecordatoriosId) + "/events";

    const url = base + "/" + encodeURIComponent(actividad.eventoRecordatorioId);

    const headers = {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
    };

    if (!actividad.recordatorio) {
        const respuesta = await fetch(url, { method: "DELETE", headers });

        if (!respuesta.ok && ![404, 410].includes(respuesta.status)) {
            throw new Error(
                "Google no confirmó la cancelación del aviso (" + respuesta.status + ")."
            );
        }

        actividad.eventoRecordatorioId = "";
        return;
    }

    const entrega = new Date(actividad.fecha + "T" + actividad.hora);
    const aviso = new Date(actividad.recordatorio);
    const minutos = Math.round((entrega - aviso) / 60000);

    const evento = {
        summary: actividad.titulo,
        description: [actividad.materia, actividad.notas].filter(Boolean).join("\n"),
        start: { dateTime: entrega.toISOString() },
        end: { dateTime: new Date(entrega.getTime() + 60000).toISOString() },
        transparency: "transparent",
        reminders: {
            useDefault: false,
            overrides: [{ method: "email", minutes: minutos }]
        }
    };

    // Reutilizar el identificador al editar o reintentar el recordatorio.
    let respuesta = await fetch(base, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...evento, id: actividad.eventoRecordatorioId })
    });

    if (respuesta.status === 409) {
        respuesta = await fetch(url, {
            method: "PATCH",
            headers,
            body: JSON.stringify(evento)
        });
    }

    if (!respuesta.ok) {
        throw new Error("Google no confirmó el aviso (" + respuesta.status + ").");
    }
}

function iniciarFormulario(formulario) {
    const campos = formulario.elements;
    const mensaje = document.getElementById("mensaje-actividad");
    const parametros = new URLSearchParams(location.search);
    const idEditar = parametros.get("editar");
    const botonGuardar = formulario.querySelector('button[type="submit"]');

    if (idEditar !== null) {
        const actividad = leerActividades().find(item => item.id === idEditar);

        if (!actividad) {
            mensaje.textContent = "Esta actividad ya no está disponible.";
            botonGuardar.disabled = true;
            return;
        }

        for (const nombre of ["titulo", "materia", "tipo", "fecha", "hora", "recordatorio", "notas"]) {
            campos[nombre].value = actividad[nombre] || "";
        }

        document.querySelector(".actividad-cabecera h1").textContent = "Editar actividad";
        botonGuardar.textContent = "Guardar cambios";
    } else {
        // Una actividad nueva empieza en el día seleccionado en el calendario.
        const fechaElegida = parametros.get("fecha");

        if (fechaElegida && /^\d{4}-\d{2}-\d{2}$/.test(fechaElegida)) {
            campos.fecha.value = fechaElegida;
        }
    }

    const idActividad = idEditar ?? crypto.randomUUID();

    formulario.addEventListener("submit", async evento => {
        evento.preventDefault();
        if (botonGuardar.disabled) return;

        const datos = new FormData(formulario);
        const titulo = String(datos.get("titulo") || "").trim();

        if (!titulo) {
            mensaje.textContent = "Escribe un título para la actividad.";
            campos.titulo.focus();
            return;
        }

        const actividad = {
            titulo,
            materia: datos.get("materia") || "",
            tipo: datos.get("tipo") || "",
            fecha: datos.get("fecha"),
            hora: datos.get("hora"),
            recordatorio: datos.get("recordatorio") || "",
            notas: String(datos.get("notas") || "").trim()
        };

        if (actividad.recordatorio) {
            const aviso = new Date(actividad.recordatorio).getTime();
            const entrega = new Date(actividad.fecha + "T" + actividad.hora).getTime();

            if (!Number.isFinite(entrega) || !Number.isFinite(aviso) ||
                aviso <= Date.now() || aviso >= entrega || entrega - aviso > 40320 * 60000) {
                mensaje.textContent =
                    "El aviso debe ser futuro, anterior a la actividad y como máximo cuatro semanas antes.";
                campos.recordatorio.focus();
                return;
            }
        }

        botonGuardar.disabled = true;
        let pendienteGuardada = false;

        try {
            const previa = leerActividades().find(item => item.id === idActividad);
            let token = "";

            if (actividad.recordatorio || previa?.eventoRecordatorioId) {
                mensaje.textContent = "Autoriza la cuenta de Google que recibirá el aviso…";
                token = await pedirPermisoParaRecordatorio();
            }

            await conBloqueoDeActividades(async () => {
                const anterior = leerActividades().find(item => item.id === idActividad);

                if (idEditar !== null && !anterior) {
                    throw new Error("Esta actividad ya no está disponible.");
                }

                const registro = { ...anterior, ...actividad, id: idActividad };

                if (registro.recordatorio || registro.eventoRecordatorioId) {
                    if (!token) {
                        throw new Error("La actividad cambió en otra pestaña. Vuelve a guardar.");
                    }

                    mensaje.textContent = "Actualizando el recordatorio en Google Calendar…";

                    registro.calendarioRecordatoriosId = await obtenerCalendarioDeRecordatorios(
                        token, registro.calendarioRecordatoriosId
                    );

                    registro.eventoRecordatorioId ||= crypto.randomUUID().replaceAll("-", "");
                    registro.avisoPendiente = true;
                    actualizarActividadLocal(registro);
                    pendienteGuardada = true;

                    await sincronizarAviso(registro, token);
                    registro.avisoPendiente = false;
                }

                actualizarActividadLocal(registro);
            });
        } catch (error) {
            mensaje.textContent = pendienteGuardada
                ? "Actividad guardada. Aviso pendiente de confirmar. Vuelve a guardar para reintentar. " + error.message
                : "No se completó el guardado. " + error.message;
            return;
        } finally {
            botonGuardar.disabled = false;
        }

        location.href = `calendario.html?fecha=${actividad.fecha}#actividades`;
    });
}

function iniciarCalendario() {
    const tituloMes = document.getElementById("mes-calendario");
    const cuerpoMes = document.querySelector(".calendario-mes tbody");
    const cuerpoSemana = document.querySelector(".semana-tabla tbody");
    const lista = document.getElementById("lista-actividades");
    const fechaActividades = document.getElementById("fecha-actividades");
    const detalleSemana = document.getElementById("detalle-semana");
    const enlaceAgregar = document.getElementById("agregar-actividad-del-dia");

    const formatoMes = new Intl.DateTimeFormat("es-MX", {
        month: "long",
        year: "numeric"
    });

    const formatoDia = new Intl.DateTimeFormat("es-MX", {
        weekday: "long",
        day: "numeric",
        month: "long"
    });

    const formatoCorto = new Intl.DateTimeFormat("es-MX", {
        day: "numeric",
        month: "short"
    });

    const tipos = {
        trabajo: "Trabajo",
        proyecto: "Proyecto",
        tarea: "Tarea",
        examen: "Examen",
        asesoria: "Asesoría docente",
        psicologia: "Psicología",
        entrenamiento: "Entrenamiento",
        descanso: "Sueño o descanso",
        personal: "Otra actividad personal"
    };

    let diaElegido = new Date();
    let externas = [];

    const fechaURL = new URLSearchParams(location.search).get("fecha");

    if (fechaURL && /^\d{4}-\d{2}-\d{2}$/.test(fechaURL)) {
        const fecha = new Date(fechaURL + "T12:00:00");

        if (fechaISO(fecha) === fechaURL) {
            diaElegido = fecha;
        }
    }

    const cargarGoogle = conectarCalendarioGoogle(
        () => diaElegido,
        registros => {
            externas = registros;
            mostrarTodo();
        }
    );

    function mostrarTodo() {
        const actividades = leerActividades().concat(externas);
        actividades.sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));

        mostrarMes(actividades);
        mostrarActividades(actividades);
        mostrarSemana(actividades);
    }

    function seleccionarDia(fecha) {
        diaElegido = fecha;

        const url = new URL(location.href);
        url.searchParams.set("fecha", fechaISO(fecha));
        history.replaceState(null, "", url);

        cargarGoogle();
        mostrarTodo();
    }

    function mostrarMes(actividades) {
        const anio = diaElegido.getFullYear();
        const mes = diaElegido.getMonth();
        const primero = new Date(anio, mes, 1);
        const espacios = (primero.getDay() + 6) % 7;
        const dias = new Date(anio, mes + 1, 0).getDate();
        const semanas = Math.ceil((espacios + dias) / 7);
        const elegida = fechaISO(diaElegido);

        tituloMes.textContent = formatoMes.format(primero);
        cuerpoMes.replaceChildren();

        for (let semana = 0; semana < semanas; semana++) {
            const fila = cuerpoMes.insertRow();

            for (let columna = 0; columna < 7; columna++) {
                const fecha = new Date(anio, mes, semana * 7 + columna - espacios + 1);
                const celda = fila.insertCell();

                if (fecha.getMonth() !== mes) {
                    celda.className = "otro-mes";
                    celda.textContent = fecha.getDate();
                    continue;
                }

                const clave = fechaISO(fecha);
                const cantidad = actividades.filter(item => item.fecha === clave).length;
                const enlace = document.createElement("a");

                enlace.href = `?fecha=${clave}#actividades`;
                enlace.textContent = fecha.getDate();

                let etiqueta = formatoDia.format(fecha);

                if (cantidad) {
                    const punto = document.createElement("span");
                    punto.textContent = " •";
                    punto.setAttribute("aria-hidden", "true");
                    enlace.append(punto);

                    etiqueta += cantidad === 1
                        ? ", 1 actividad"
                        : `, ${cantidad} actividades`;
                }

                enlace.setAttribute("aria-label", etiqueta);

                if (clave === elegida) {
                    enlace.className = "dia-elegido";
                    enlace.setAttribute("aria-current", "date");
                }

                enlace.addEventListener("click", evento => {
                    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;

                    evento.preventDefault();
                    seleccionarDia(fecha);
                    document.getElementById("actividades").scrollIntoView({ block: "nearest" });
                });

                celda.append(enlace);
            }
        }
    }

    function mostrarActividades(actividades) {
        const fecha = fechaISO(diaElegido);
        const delDia = actividades.filter(item => item.fecha === fecha);

        if (enlaceAgregar) {
            enlaceAgregar.href = "agregar.html?fecha=" + fecha;
        }

        fechaActividades.dateTime = fecha;
        fechaActividades.textContent = formatoDia.format(diaElegido);
        lista.replaceChildren();

        if (!delDia.length) {
            lista.textContent = "No hay actividades para este día.";
            return;
        }

        for (const actividad of delDia) {
            const tarjeta = document.createElement("article");
            tarjeta.className = "card calendario-actividad";

            const detalle = document.createElement("div");

            const titulo = document.createElement("h3");
            titulo.textContent = actividad.titulo;

            const descripcion = document.createElement("p");
            descripcion.textContent = actividad.google
                ? `Google Calendar · ${actividad.materia}`
                : [tipos[actividad.tipo], actividad.materia].filter(Boolean).join(" · ");

            const hora = document.createElement("time");
            hora.dateTime = actividad.hora || actividad.fecha;
            hora.textContent = actividad.hora || "Todo el día";

            detalle.append(titulo, descripcion);

            if (actividad.notas) {
                const notas = document.createElement("p");
                notas.textContent = actividad.notas;
                detalle.append(notas);
            }

            if (actividad.avisoPendiente) {
                const estado = document.createElement("p");
                estado.textContent = "Aviso pendiente de confirmar. Edita y guarda para reintentar.";
                detalle.append(estado);
            }

            const etiqueta = document.createElement("label");
            const casilla = document.createElement("input");
            const claveMarca = "blackboard-realizada-" + actividad.id;

            casilla.type = "checkbox";
            casilla.checked = actividad.google
                ? localStorage.getItem(claveMarca) === "1"
                : actividad.realizada === true;

            casilla.setAttribute("aria-label", "Realizada: " + actividad.titulo);

            casilla.addEventListener("change", () => {
                try {
                    if (actividad.google) {
                        if (casilla.checked) {
                            localStorage.setItem(claveMarca, "1");
                        } else {
                            localStorage.removeItem(claveMarca);
                        }
                    } else {
                        const guardadas = leerActividades();
                        const registro = guardadas.find(item => item.id === actividad.id);

                        if (!registro) {
                            mostrarTodo();
                            return;
                        }

                        registro.realizada = casilla.checked;
                        guardarActividades(guardadas);
                    }
                } catch {
                    casilla.checked = !casilla.checked;
                    alert("No se pudo guardar la marca de realizada.");
                }
            });

            etiqueta.append(casilla, " Realizada");
            detalle.append(etiqueta);

            if (!actividad.google) {
                const editar = document.createElement("a");
                editar.href = "agregar.html?editar=" + encodeURIComponent(actividad.id);
                editar.textContent = "Editar";
                editar.setAttribute("aria-label", "Editar " + actividad.titulo);

                const eliminar = document.createElement("button");
                eliminar.type = "button";
                eliminar.textContent = "Eliminar";
                eliminar.setAttribute("aria-label", "Eliminar " + actividad.titulo);

                eliminar.addEventListener("click", async () => {
                    if (!confirm(`¿Eliminar la actividad «${actividad.titulo}»?`)) return;

                    eliminar.disabled = true;

                    try {
                        const actual = leerActividades().find(item => item.id === actividad.id);
                        const token = actual?.eventoRecordatorioId
                            ? await pedirPermisoParaRecordatorio()
                            : "";

                        await conBloqueoDeActividades(async () => {
                            const registro = leerActividades().find(item => item.id === actividad.id);

                            if (registro?.eventoRecordatorioId) {
                                if (!token) {
                                    throw new Error("La actividad cambió. Vuelve a intentarlo.");
                                }

                                await obtenerCalendarioDeRecordatorios(
                                    token, registro.calendarioRecordatoriosId
                                );

                                await sincronizarAviso({ ...registro, recordatorio: "" }, token);
                            }

                            guardarActividades(
                                leerActividades().filter(item => item.id !== actividad.id)
                            );
                        });

                        mostrarTodo();
                    } catch (error) {
                        eliminar.disabled = false;
                        alert("No se completó la eliminación. " + error.message);
                    }
                });

                detalle.append(" ", editar, " ", eliminar);
            }

            tarjeta.append(detalle, hora);
            lista.append(tarjeta);
        }
    }

    function mostrarSemana(actividades) {
        if (cuerpoSemana.rows.length === 0) {
            for (let hora = 0; hora <= 23; hora++) {
                const fila = cuerpoSemana.insertRow();

                const etiquetaHora = document.createElement("th");
                etiquetaHora.scope = "row";
                etiquetaHora.textContent = String(hora).padStart(2, "0") + ":00";
                fila.append(etiquetaHora);

                for (let dia = 0; dia < 7; dia++) {
                    fila.insertCell();
                }
            }
        }

        const lunes = new Date(diaElegido);
        lunes.setDate(lunes.getDate() - (lunes.getDay() + 6) % 7);

        const nombres = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
        const encabezados = cuerpoSemana.closest("table").tHead.rows[0].cells;
        const fechas = [];

        for (let i = 0; i < 7; i++) {
            const dia = new Date(lunes);
            dia.setDate(lunes.getDate() + i);
            fechas.push(fechaISO(dia));

            encabezados[i + 1].textContent =
                nombres[i] + " " + formatoCorto.format(dia);
        }

        const sinHora = actividades.filter(item =>
            fechas.includes(item.fecha) && !item.hora
        ).length;

        detalleSemana.textContent = sinHora
            ? `Actividades sin hora: ${sinHora}. Puedes verlas al seleccionar su día.`
            : "";

        for (const fila of cuerpoSemana.rows) {
            const horaFila = fila.cells[0].textContent.trim().slice(0, 2);

            fechas.forEach((fecha, indice) => {
                const celda = fila.cells[indice + 1];
                celda.replaceChildren();
                celda.classList.remove("semana-bloque");

                for (const actividad of actividades) {
                    if (actividad.fecha !== fecha || actividad.hora?.slice(0, 2) !== horaFila) {
                        continue;
                    }

                    const bloque = document.createElement("div");
                    bloque.textContent = actividad.hora + " · " + actividad.titulo;

                    celda.append(bloque);
                    celda.classList.add("semana-bloque");
                }
            });
        }
    }

    function cambiarMes(cambio) {
        seleccionarDia(
            new Date(diaElegido.getFullYear(), diaElegido.getMonth() + cambio, 1)
        );
    }

    document.getElementById("mes-anterior").onclick = () => cambiarMes(-1);
    document.getElementById("mes-siguiente").onclick = () => cambiarMes(1);

    mostrarTodo();
}

function conectarCalendarioGoogle(obtenerFecha, publicar) {
    const panel = document.createElement("div");
    panel.className = "conexion-calendario";

    panel.innerHTML = `
        <button type="button" class="btn" data-conectar>Conectar Google Calendar</button>
        <select aria-label="Calendario de Blackboard" hidden></select>
        <button type="button" data-actualizar hidden>Actualizar</button>
        <button type="button" data-salir hidden>Desconectar</button>
        <p role="status"></p>
    `;

    document.getElementById("detalle-semana").before(panel);

    const conectar = panel.querySelector("[data-conectar]");
    const elegir = panel.querySelector("select");
    const actualizar = panel.querySelector("[data-actualizar]");
    const salir = panel.querySelector("[data-salir]");
    const aviso = panel.querySelector("p");

    let token = "";
    let revision = 0;
    let intervalo = "";

    function cerrar() {
        revision++;
        token = "";
        intervalo = "";

        elegir.replaceChildren();
        elegir.hidden = true;
        actualizar.hidden = true;
        salir.hidden = true;
        conectar.hidden = false;

        publicar([]);
    }

    async function consultar(ruta, parametros = {}) {
        const url = new URL("https://www.googleapis.com/calendar/v3/" + ruta);
        url.search = new URLSearchParams(parametros).toString();

        const elementos = [];
        const credencial = token;

        while (true) {
            const respuesta = await fetch(url, {
                headers: { Authorization: "Bearer " + credencial }
            });

            if (!respuesta.ok) {
                const error = new Error(
                    `Google Calendar respondió con el código ${respuesta.status}.`
                );

                error.status = respuesta.status;
                throw error;
            }

            const pagina = await respuesta.json();
            elementos.push(...(pagina.items || []));

            if (!pagina.nextPageToken) return elementos;
            url.searchParams.set("pageToken", pagina.nextPageToken);
        }
    }

    function mostrarError(error) {
        if (error.status === 401) {
            cerrar();
            aviso.textContent = "La sesión venció. Vuelve a conectar Google Calendar.";
        } else {
            aviso.textContent = error.message;
        }
    }

    async function cargar(forzar = false) {
        if (!token || !elegir.value) return;

        const fecha = obtenerFecha();
        const anio = fecha.getFullYear();
        const mes = fecha.getMonth();
        const calendario = elegir.value;
        const nombre = elegir.selectedOptions[0].textContent;
        const clave = JSON.stringify([calendario, anio, mes]);

        if (!forzar && intervalo === clave) return;

        const turno = ++revision;
        intervalo = clave;

        publicar([]);
        aviso.textContent = "Consultando entregas…";

        const desde = new Date(anio, mes, -5);
        const hasta = new Date(anio, mes + 1, 7);

        try {
            const eventos = await consultar(
                "calendars/" + encodeURIComponent(calendario) + "/events",
                {
                    timeMin: desde.toISOString(),
                    timeMax: hasta.toISOString(),
                    singleEvents: "true",
                    orderBy: "startTime"
                }
            );

            if (turno !== revision) return;

            const registros = [];

            for (const evento of eventos) {
                if (!evento.start || evento.status === "cancelled") continue;

                const todoElDia = Boolean(evento.start.date);

                const inicio = new Date(todoElDia
                    ? evento.start.date + "T00:00:00"
                    : evento.start.dateTime);

                const fin = new Date(evento.end?.date
                    ? evento.end.date + "T00:00:00"
                    : evento.end?.dateTime);

                const dia = new Date(Math.max(inicio, desde));
                dia.setHours(0, 0, 0, 0);

                while (dia < hasta && (dia < fin || fechaISO(dia) === fechaISO(inicio))) {
                    const empiezaHoy = fechaISO(dia) === fechaISO(inicio);

                    registros.push({
                        google: true,
                        id: JSON.stringify([calendario, evento.id]),
                        titulo: evento.summary || "Evento",
                        materia: nombre,
                        fecha: fechaISO(dia),
                        hora: empiezaHoy && !todoElDia
                            ? inicio.toTimeString().slice(0, 5)
                            : ""
                    });

                    dia.setDate(dia.getDate() + 1);
                }
            }

            publicar(registros);
            aviso.textContent = "Calendario actualizado.";
        } catch (error) {
            if (turno !== revision) return;

            intervalo = "";
            mostrarError(error);
        }
    }

    elegir.onchange = () => {
        if (elegir.value) {
            cargar(true);
        } else {
            revision++;
            intervalo = "";
            publicar([]);
            aviso.textContent = "Elige el calendario donde aparecen tus entregas.";
        }
    };

    actualizar.onclick = () => cargar(true);

    salir.onclick = () => {
        cerrar();
        aviso.textContent = "Calendario desconectado.";
    };

    if (!GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com")) {
        conectar.onclick = () => {
            aviso.textContent = "Coloca tu ID de cliente de Google en la primera línea de actividades.js.";
        };

        return cargar;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    conectar.disabled = true;

    script.onerror = () => {
        aviso.textContent = "No se pudo cargar Google. Recarga la página para volver a intentarlo.";
    };

    script.onload = () => {
        const cliente = google.accounts.oauth2.initTokenClient({
            client_id: GOOGLE_CLIENT_ID,
            scope: [
                "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
                "https://www.googleapis.com/auth/calendar.events.readonly"
            ].join(" "),

            error_callback: () => {
                aviso.textContent = "La conexión se interrumpió. Puedes volver a intentarlo.";
            },

            callback: async respuesta => {
                if (!respuesta.access_token) {
                    aviso.textContent = "Hace falta autorizar la lectura del calendario.";
                    return;
                }

                cerrar();
                token = respuesta.access_token;

                const turno = revision;
                conectar.hidden = true;
                salir.hidden = false;

                try {
                    const calendarios = await consultar("users/me/calendarList");
                    if (turno !== revision) return;

                    elegir.add(new Option("Selecciona tu calendario de Blackboard", ""));

                    for (const calendario of calendarios) {
                        if (calendario.accessRole === "freeBusyReader") continue;

                        elegir.add(new Option(
                            calendario.summaryOverride || calendario.summary,
                            calendario.id
                        ));
                    }

                    elegir.hidden = false;
                    actualizar.hidden = false;
                    aviso.textContent = "Elige el calendario donde aparecen tus entregas.";
                } catch (error) {
                    if (turno !== revision) return;

                    cerrar();
                    mostrarError(error);
                }
            }
        });

        conectar.disabled = false;
        conectar.onclick = () => cliente.requestAccessToken();
    };

    document.head.append(script);
    return cargar;
}

const formulario = document.getElementById("form-actividad");

if (formulario) {
    if (!window.google?.accounts?.oauth2 &&
        !document.querySelector('script[src="https://accounts.google.com/gsi/client"]')) {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        document.head.append(script);
    }

    iniciarFormulario(formulario);
}

if (document.getElementById("mes-calendario")) {
    iniciarCalendario();
}