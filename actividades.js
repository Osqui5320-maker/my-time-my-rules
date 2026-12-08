const GOOGLE_CLIENT_ID =
  "1095940800682-opirouktmf6uh8thl18hfv1f3r9bp6t7.apps.googleusercontent.com";

const claveActividades = "horario-claro-actividades";
const clavePrioridadesCalendario = "horario-claro-prioridades";
const apiCalendario = "https://www.googleapis.com/calendar/v3/";
const scriptGoogle = "https://accounts.google.com/gsi/client";

function fechaISO(fecha) {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function guardarActividades(actividades) {
  localStorage.setItem(claveActividades, JSON.stringify(actividades));
}

function leerActividadesLocales() {
  const actividades = JSON.parse(localStorage.getItem(claveActividades) || "[]");
  let cambios = false;

  for (const actividad of actividades) {
    if (!actividad.id) {
      actividad.id = crypto.randomUUID();
      cambios = true;
    }
  }

  if (cambios) guardarActividades(actividades);
  return actividades;
}

function leerPrioridadesCalendario() {
  const prioridades = JSON.parse(localStorage.getItem(clavePrioridadesCalendario) || "[]");
  let cambios = false;

  for (const prioridad of prioridades) {
    if (!prioridad.id) {
      prioridad.id = crypto.randomUUID();
      cambios = true;
    }

    // Las prioridades antiguas pueden haberse creado sin fecha.
    if (!prioridad.fecha) {
      prioridad.fecha = fechaISO(new Date());
      cambios = true;
    }
  }

  if (cambios) {
    localStorage.setItem(clavePrioridadesCalendario, JSON.stringify(prioridades));
  }

  return prioridades;
}

// calendario.html también usa esta función al completar el recorrido.
function leerActividades() {
  const prioridades = leerPrioridadesCalendario().map(prioridad => ({
    ...prioridad,
    titulo: prioridad.actividad,
    esPrioridad: true
  }));

  return leerActividadesLocales().concat(prioridades);
}

function guardarCambioPrioridad(id, cambios) {
  const prioridades = leerPrioridadesCalendario();
  const prioridad = prioridades.find(item => item.id === id);

  if (!prioridad) throw new Error("Esta prioridad ya no está disponible.");

  Object.assign(prioridad, cambios);
  localStorage.setItem(clavePrioridadesCalendario, JSON.stringify(prioridades));
}

function actualizarActividadLocal(actividad) {
  const actividades = leerActividadesLocales();
  const anterior = actividades.find(item => item.id === actividad.id);

  if (anterior) Object.assign(anterior, actividad);
  else actividades.push(actividad);

  guardarActividades(actividades);
}

function origenActividad(actividad) {
  if (actividad.esPrioridad) return "Prioridad de la matriz";
  if (actividad.google) return "Google Calendar";
  return "Actividad de Agregar";
}

function conBloqueoDeActividades(tarea) {
  if (navigator.locks) {
    return navigator.locks.request("horario-claro-guardar", tarea);
  }
  return tarea();
}

// Recordatorios de actividades personales o académicas.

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

      callback(respuesta) {
        if (respuesta.access_token && oauth.hasGrantedAllScopes(respuesta, ...permisos)) {
          resolve(respuesta.access_token);
        } else {
          reject(new Error("Autoriza el calendario para programar el recordatorio."));
        }
      },

      error_callback() {
        reject(new Error("La autorización se interrumpió. Puedes volver a intentarlo."));
      }
    });

    cliente.requestAccessToken();
  });
}

async function obtenerCalendarioDeRecordatorios(token, idGuardado) {
  const nombre = "My time, My rules · Recordatorios";
  const descripcion = "Recordatorios de las actividades del alumno.";
  const headers = { Authorization: "Bearer " + token };
  const url = new URL(apiCalendario + "users/me/calendarList");

  url.searchParams.set("minAccessRole", "owner");
  url.searchParams.set("showHidden", "true");

  while (true) {
    const respuesta = await fetch(url, { headers });

    if (!respuesta.ok) {
      throw new Error("No se pudo consultar tu lista de calendarios.");
    }

    const pagina = await respuesta.json();
    const calendario = (pagina.items || []).find(item => {
      if (idGuardado) return item.id === idGuardado;
      return item.summary === nombre && item.description === descripcion;
    });

    if (calendario) return calendario.id;
    if (!pagina.nextPageToken) break;
    url.searchParams.set("pageToken", pagina.nextPageToken);
  }

  if (idGuardado) {
    throw new Error("Selecciona la cuenta propietaria del calendario de esta actividad.");
  }

  const respuesta = await fetch(apiCalendario + "calendars", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ summary: nombre, description: descripcion })
  });

  if (!respuesta.ok) throw new Error("No se pudo crear el calendario de recordatorios.");

  const calendario = await respuesta.json();
  return calendario.id;
}

async function sincronizarAviso(actividad, token) {
  const base = apiCalendario + "calendars/" +
    encodeURIComponent(actividad.calendarioRecordatoriosId) + "/events";
  const url = base + "/" + encodeURIComponent(actividad.eventoRecordatorioId);
  const headers = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json"
  };

  if (!actividad.recordatorio) {
    const respuesta = await fetch(url, { method: "DELETE", headers });

    if (!respuesta.ok && ![404, 410].includes(respuesta.status)) {
      throw new Error(`Google no confirmó la cancelación del aviso (${respuesta.status}).`);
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
    throw new Error(`Google no confirmó el aviso (${respuesta.status}).`);
  }
}

// Página Agregar.

function iniciarFormulario(formulario) {
  const campos = formulario.elements;
  const mensaje = document.getElementById("mensaje-actividad");
  const boton = formulario.querySelector('button[type="submit"]');
  const parametros = new URLSearchParams(location.search);
  const idEditar = parametros.get("editar");
  const idActividad = idEditar ?? crypto.randomUUID();

  if (campos.materia) campos.materia.required = false;

  if (idEditar !== null) {
    const actividad = leerActividadesLocales().find(item => item.id === idEditar);

    if (!actividad) {
      mensaje.textContent = "Esta actividad ya no está disponible.";
      boton.disabled = true;
      return;
    }

    for (const nombre of ["titulo", "materia", "tipo", "fecha", "hora", "recordatorio", "notas"]) {
      if (campos[nombre]) campos[nombre].value = actividad[nombre] || "";
    }

    document.querySelector(".actividad-cabecera h1").textContent = "Editar actividad";
    boton.textContent = "Guardar cambios";
  } else {
    const fecha = parametros.get("fecha");
    if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) campos.fecha.value = fecha;
  }

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (boton.disabled) return;

    const datos = new FormData(formulario);
    const actividad = {
      titulo: String(datos.get("titulo") || "").trim(),
      materia: String(datos.get("materia") || "").trim(),
      tipo: datos.get("tipo") || "",
      fecha: datos.get("fecha"),
      hora: datos.get("hora"),
      recordatorio: datos.get("recordatorio") || "",
      notas: String(datos.get("notas") || "").trim()
    };

    if (!actividad.titulo) {
      mensaje.textContent = "Escribe un título para la actividad.";
      campos.titulo.focus();
      return;
    }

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

    boton.disabled = true;
    let pendienteGuardada = false;

    try {
      const previa = leerActividadesLocales().find(item => item.id === idActividad);
      let token = "";

      if (actividad.recordatorio || previa?.eventoRecordatorioId) {
        mensaje.textContent = "Autoriza la cuenta de Google que recibirá el aviso…";
        token = await pedirPermisoParaRecordatorio();
      }

      await conBloqueoDeActividades(async () => {
        const anterior = leerActividadesLocales().find(item => item.id === idActividad);
        if (idEditar !== null && !anterior) {
          throw new Error("Esta actividad ya no está disponible.");
        }

        const registro = { ...anterior, ...actividad, id: idActividad };

        if (registro.recordatorio || registro.eventoRecordatorioId) {
          if (!token) throw new Error("La actividad cambió en otra pestaña. Vuelve a guardar.");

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

      location.href = `calendario.html?fecha=${actividad.fecha}#actividades`;
    } catch (error) {
      mensaje.textContent = pendienteGuardada
        ? "Actividad guardada. Vuelve a guardar para confirmar el aviso. " + error.message
        : "No se completó el guardado. " + error.message;
    } finally {
      boton.disabled = false;
    }
  });
}

async function eliminarActividad(actividad) {
  const actual = leerActividadesLocales().find(item => item.id === actividad.id);
  const token = actual?.eventoRecordatorioId ? await pedirPermisoParaRecordatorio() : "";

  await conBloqueoDeActividades(async () => {
    const registro = leerActividadesLocales().find(item => item.id === actividad.id);

    if (registro?.eventoRecordatorioId) {
      if (!token) throw new Error("La actividad cambió. Vuelve a intentarlo.");
      await obtenerCalendarioDeRecordatorios(token, registro.calendarioRecordatoriosId);
      await sincronizarAviso({ ...registro, recordatorio: "" }, token);
    }

    guardarActividades(leerActividadesLocales().filter(item => item.id !== actividad.id));
  });
}

// Página Calendario.

function iniciarCalendario() {
  const tituloMes = document.getElementById("mes-calendario");
  const cuerpoMes = document.querySelector(".calendario-mes tbody");
  const cuerpoSemana = document.querySelector(".semana-tabla tbody");
  const lista = document.getElementById("lista-actividades");
  const fechaActividades = document.getElementById("fecha-actividades");
  const detalleSemana = document.getElementById("detalle-semana");
  const enlaceAgregar = document.getElementById("agregar-actividad-del-dia");

  const formatoMes = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric" });
  const formatoDia = new Intl.DateTimeFormat("es-MX", {
    weekday: "long", day: "numeric", month: "long"
  });
  const formatoCorto = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });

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
    if (fechaISO(fecha) === fechaURL) diaElegido = fecha;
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
          etiqueta += cantidad === 1 ? ", 1 actividad" : `, ${cantidad} actividades`;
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

  function crearRevision(prioridad) {
    const etiqueta = document.createElement("label");
    etiqueta.style.display = "block";
    etiqueta.style.marginTop = "0.75rem";
    etiqueta.append("¿Te alcanzó el tiempo? ");

    const selector = document.createElement("select");
    selector.add(new Option("Pendiente de revisar", ""));
    selector.add(new Option("Sí, me alcanzó", "si"));
    selector.add(new Option("Necesité más tiempo", "no"));
    selector.add(new Option("Me sobró tiempo", "sobro"));
    selector.value = prioridad.revision || "";

    selector.addEventListener("change", () => {
      try {
        guardarCambioPrioridad(prioridad.id, { revision: selector.value });
        prioridad.revision = selector.value;
      } catch (error) {
        selector.value = prioridad.revision || "";
        alert("No se pudo guardar tu respuesta. " + error.message);
      }
    });

    etiqueta.append(selector);
    return etiqueta;
  }

  function mostrarActividades(actividades) {
    const fecha = fechaISO(diaElegido);
    const delDia = actividades.filter(item => item.fecha === fecha);

    if (enlaceAgregar) enlaceAgregar.href = "agregar.html?fecha=" + fecha;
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
      const datos = [origenActividad(actividad), tipos[actividad.tipo], actividad.materia];

      if (actividad.esPrioridad) {
        tarjeta.style.borderLeft = "4px solid #ac905a";
        const totalMinutos = Math.round(actividad.horas * 60);
        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        const duracion = [];
        
        if (horas > 0) duracion.push(`${horas} h`);
        if (minutos > 0 || horas === 0) duracion.push(`${minutos} min`);
        datos.push("Tiempo previsto: " + duracion.join(" "));
      }

      descripcion.textContent = datos.filter(Boolean).join(" · ");
      detalle.append(titulo, descripcion);

      const hora = document.createElement("time");
      hora.dateTime = actividad.hora || actividad.fecha;
      hora.textContent = actividad.hora || (actividad.esPrioridad ? "Sin hora asignada" : "Todo el día");

      if (actividad.notas) {
        const notas = document.createElement("p");
        notas.textContent = actividad.notas;
        detalle.append(notas);
      }

      if (actividad.avisoPendiente) {
        const aviso = document.createElement("p");
        aviso.textContent = "Aviso pendiente de confirmar. Edita y guarda para reintentar.";
        detalle.append(aviso);
      }

      const etiqueta = document.createElement("label");
      const casilla = document.createElement("input");
      const claveMarca = "blackboard-realizada-" + actividad.id;
      const textoCasilla = actividad.esPrioridad ? "Prioridad completada" : "Realizada";

      casilla.type = "checkbox";
      casilla.checked = actividad.google
        ? localStorage.getItem(claveMarca) === "1"
        : actividad.realizada === true;
      casilla.setAttribute("aria-label", textoCasilla + ": " + actividad.titulo);

      etiqueta.append(casilla, " " + textoCasilla);
      detalle.append(etiqueta);

      let revision = null;

      if (actividad.esPrioridad && casilla.checked) {
        revision = crearRevision(actividad);
        detalle.append(revision);
      }

      casilla.addEventListener("change", () => {
        try {
          if (actividad.esPrioridad) {
            guardarCambioPrioridad(actividad.id, { realizada: casilla.checked });
            actividad.realizada = casilla.checked;

            if (casilla.checked) {
              revision = crearRevision(actividad);
              detalle.append(revision);
            } else {
              revision?.remove();
              revision = null;
            }
          } else if (actividad.google) {
            if (casilla.checked) localStorage.setItem(claveMarca, "1");
            else localStorage.removeItem(claveMarca);
          } else {
            const guardadas = leerActividadesLocales();
            const registro = guardadas.find(item => item.id === actividad.id);

            if (!registro) {
              mostrarTodo();
              return;
            }

            registro.realizada = casilla.checked;
            guardarActividades(guardadas);
          }
        } catch (error) {
          casilla.checked = !casilla.checked;
          alert("No se pudo guardar el cambio. " + error.message);
        }
      });

      if (!actividad.google && !actividad.esPrioridad) {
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
            await eliminarActividad(actividad);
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
    if (!cuerpoSemana.rows.length) {
      for (let hora = 0; hora < 24; hora++) {
        const fila = cuerpoSemana.insertRow();
        const encabezado = document.createElement("th");
        encabezado.scope = "row";
        encabezado.textContent = String(hora).padStart(2, "0") + ":00";
        fila.append(encabezado);
        for (let dia = 0; dia < 7; dia++) fila.insertCell();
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
      encabezados[i + 1].textContent = nombres[i] + " " + formatoCorto.format(dia);
    }

    for (const fila of cuerpoSemana.rows) {
      for (let columna = 1; columna <= 7; columna++) {
        fila.cells[columna].replaceChildren();
        fila.cells[columna].classList.remove("semana-bloque");
      }
    }

    let sinHora = 0;

    for (const actividad of actividades) {
      const columna = fechas.indexOf(actividad.fecha);
      if (columna === -1) continue;

      if (!actividad.hora) {
        sinHora++;
        continue;
      }

      const hora = Number(actividad.hora.split(":")[0]);
      const celda = cuerpoSemana.rows[hora]?.cells[columna + 1];
      if (!celda) continue;

      const bloque = document.createElement("div");
      bloque.textContent = [actividad.hora, origenActividad(actividad), actividad.titulo].join(" · ");
      celda.append(bloque);
      celda.classList.add("semana-bloque");
    }

    detalleSemana.textContent = sinHora
      ? `Actividades sin hora: ${sinHora}. Puedes verlas al seleccionar su día.`
      : "";
  }

  function cambiarMes(cambio) {
    seleccionarDia(new Date(diaElegido.getFullYear(), diaElegido.getMonth() + cambio, 1));
  }

  document.getElementById("mes-anterior").onclick = () => cambiarMes(-1);
  document.getElementById("mes-siguiente").onclick = () => cambiarMes(1);

  window.addEventListener("pageshow", mostrarTodo);
  window.addEventListener("storage", evento => {
    if (evento.key === null || evento.key === claveActividades ||
        evento.key === clavePrioridadesCalendario ||
        evento.key.startsWith("blackboard-realizada-")) {
      mostrarTodo();
    }
  });

  mostrarTodo();
}

// Lectura del calendario de Google que seleccione el alumno.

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
    const url = new URL(apiCalendario + ruta);
    url.search = new URLSearchParams(parametros).toString();
    const elementos = [];
    const credencial = token;

    while (true) {
      const respuesta = await fetch(url, {
        headers: { Authorization: "Bearer " + credencial }
      });

      if (!respuesta.ok) {
        const error = new Error(`Google Calendar respondió con el código ${respuesta.status}.`);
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
            hora: empiezaHoy && !todoElDia ? inicio.toTimeString().slice(0, 5) : ""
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

  function prepararConexion() {
    const cliente = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: [
        "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
        "https://www.googleapis.com/auth/calendar.events.readonly"
      ].join(" "),

      error_callback() {
        aviso.textContent = "La conexión se interrumpió. Puedes volver a intentarlo.";
      },

      async callback(respuesta) {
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
            elegir.add(new Option(calendario.summaryOverride || calendario.summary, calendario.id));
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
  }

  conectar.disabled = true;

  if (window.google?.accounts?.oauth2) {
    prepararConexion();
  } else {
    let script = document.querySelector(`script[src="${scriptGoogle}"]`);
    const esNuevo = !script;

    if (esNuevo) {
      script = document.createElement("script");
      script.src = scriptGoogle;
      script.async = true;
    }

    script.addEventListener("load", prepararConexion, { once: true });
    script.addEventListener("error", () => {
      aviso.textContent = "No se pudo cargar Google. Recarga la página para volver a intentarlo.";
    }, { once: true });

    if (esNuevo) document.head.append(script);
  }

  return cargar;
}

const formularioActividad = document.getElementById("form-actividad");

if (formularioActividad) {
  if (!window.google?.accounts?.oauth2 &&
      !document.querySelector(`script[src="${scriptGoogle}"]`)) {
    const script = document.createElement("script");
    script.src = scriptGoogle;
    script.async = true;
    document.head.append(script);
  }

  iniciarFormulario(formularioActividad);
}

if (document.getElementById("mes-calendario")) {
  iniciarCalendario();
}