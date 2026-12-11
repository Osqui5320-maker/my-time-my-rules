(() => {
  const formulario = document.getElementById("form-prioridades");
  if (!formulario) return;

  const lista = document.getElementById("lista-prioridades");
  const mensajeVacio = document.getElementById("prioridades-vacias");
  const aviso = document.getElementById("aviso-prioridades");
  const campos = formulario.elements;
  const clave = "horario-claro-prioridades";

  function hoyLocal() {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const dia = String(hoy.getDate()).padStart(2, "0");
    return `${hoy.getFullYear()}-${mes}-${dia}`;
  }

  function guardar(prioridades) {
    localStorage.setItem(clave, JSON.stringify(prioridades));
  }

  function leer() {
    const prioridades = JSON.parse(localStorage.getItem(clave) || "[]");
    let cambios = false;

    for (const prioridad of prioridades) {
      if (!prioridad.id) {
        prioridad.id = crypto.randomUUID();
        cambios = true;
      }

      if (!prioridad.fecha) {
        prioridad.fecha = hoyLocal();
        cambios = true;
      }
    }

    if (cambios) guardar(prioridades);
    return prioridades;
  }

  function modificar(id, cambios) {
    const prioridades = leer();
    const prioridad = prioridades.find(item => item.id === id);

    if (!prioridad) {
      mostrarPrioridades();
      return false;
    }

    Object.assign(prioridad, cambios);
    guardar(prioridades);
    return true;
  }

  function mostrarMatriz() {
    const cuadrantes = {
      "si-si": document.querySelector(".perfil-hacer ul"),
      "si-no": document.querySelector(".perfil-decidir ul"),
      "no-si": document.querySelector(".perfil-delegar ul"),
      "no-no": document.querySelector(".perfil-eliminar ul")
    };

    for (const cuadrante of Object.values(cuadrantes)) {
      cuadrante.replaceChildren();
    }

    for (const prioridad of leer()) {
      const ubicacion = prioridad.importancia + "-" + prioridad.urgencia;
      const cuadrante = cuadrantes[ubicacion];
      if (!cuadrante) continue;

      const item = document.createElement("li");
      item.textContent = prioridad.actividad;
      cuadrante.append(item);
    }
  }

  function configurarCantidad(campo, unidad) {
    const enHoras = unidad === "horas";

    campo.min = enHoras ? "0.0166" : "1";
    campo.max = enHoras ? "24" : "1440";
    campo.step = enHoras ? "any" : "1";
    campo.placeholder = enHoras ? "Ej. 1.5" : "Ej. 90";
  }

  function textoDuracion(minutos) {
    const horas = Math.floor(minutos / 60);
    const resto = minutos % 60;

    if (!horas) return `${resto} min`;
    if (!resto) return `${horas} h`;
    return `${horas} h ${resto} min`;
  }

  function crearTarjeta(prioridad) {
    const item = document.createElement("li");
    item.dataset.prioridadId = prioridad.id;

    item.innerHTML = `
      <h3></h3>

      <button class="eliminar-prioridad" type="button" title="Eliminar prioridad">
        <span aria-hidden="true">×</span>
      </button>

      <p class="tiempo-prioridad"></p>

      <div class="editar-tiempo-prioridad">
        <label>Fecha en el calendario
          <input class="fecha-programada" type="date" required>
        </label>

        <label>Hora de inicio (opcional)
          <input class="hora-programada" type="time">
        </label>
      </div>

      <p><a class="ver-calendario">Ver en el calendario</a></p>

      <div class="editar-tiempo-prioridad">
        <label>Cambiar tiempo previsto
          <input class="cantidad-prioridad" type="number" required>
        </label>

        <label>Unidad
          <select class="unidad-prioridad">
            <option value="minutos">Minutos</option>
            <option value="horas">Horas</option>
          </select>
        </label>
      </div>

      <button class="subir-prioridad" type="button">↑ Aumentar tiempo</button>
      <button class="bajar-prioridad" type="button">↓ Reducir tiempo</button>

      <fieldset class="clasificacion-prioridad">
        <legend>Clasificar en la matriz</legend>

        <label>Importancia
          <select class="importancia-prioridad">
            <option value="">Selecciona</option>
            <option value="si">Importante</option>
            <option value="no">No importante</option>
          </select>
        </label>

        <label>Urgencia
          <select class="urgencia-prioridad">
            <option value="">Selecciona</option>
            <option value="si">Urgente</option>
            <option value="no">No urgente</option>
          </select>
        </label>
      </fieldset>

      <div class="actividad-formulario revision-prioridad" hidden>
        <label>¿Te alcanzó el tiempo?
          <select>
            <option value="">Pendiente de revisar</option>
            <option value="si">Sí, me alcanzó</option>
            <option value="no">Necesité más tiempo</option>
            <option value="sobro">Me sobró tiempo</option>
          </select>
        </label>

        <label>Observación
          <textarea rows="2"></textarea>
        </label>
      </div>
    `;

    item.querySelector("h3").textContent = prioridad.actividad;

    const fecha = item.querySelector(".fecha-programada");
    const hora = item.querySelector(".hora-programada");
    const enlace = item.querySelector(".ver-calendario");

    fecha.value = prioridad.fecha;
    hora.value = prioridad.hora || "";

    function actualizarEnlace() {
      enlace.href = "calendario.html?fecha=" + fecha.value + "#actividades";
    }

    function guardarHorario() {
      if (!fecha.reportValidity()) {
        fecha.value = prioridad.fecha;
        return;
      }

      if (modificar(prioridad.id, { fecha: fecha.value, hora: hora.value })) {
        prioridad.fecha = fecha.value;
        prioridad.hora = hora.value;
        actualizarEnlace();
      }
    }

    actualizarEnlace();
    fecha.addEventListener("change", guardarHorario);
    hora.addEventListener("change", guardarHorario);

    const tiempo = item.querySelector(".tiempo-prioridad");
    const cantidad = item.querySelector(".cantidad-prioridad");
    const unidad = item.querySelector(".unidad-prioridad");

    let minutos = Math.round(prioridad.horas * 60);
    unidad.value = minutos >= 60 && minutos % 30 === 0 ? "horas" : "minutos";

    function mostrarTiempo() {
      configurarCantidad(cantidad, unidad.value);

      cantidad.value = unidad.value === "horas"
        ? String(Number((minutos / 60).toFixed(4)))
        : String(minutos);

      tiempo.textContent = "Tiempo previsto al día: " + textoDuracion(minutos);
    }

    function guardarMinutos(nuevosMinutos) {
      const ajustados = Math.max(1, Math.min(1440, nuevosMinutos));

      if (modificar(prioridad.id, { horas: ajustados / 60 })) {
        minutos = ajustados;
        mostrarTiempo();
      }
    }

    unidad.addEventListener("change", mostrarTiempo);

    cantidad.addEventListener("change", () => {
      if (!cantidad.reportValidity()) {
        mostrarTiempo();
        return;
      }

      const factor = unidad.value === "horas" ? 60 : 1;
      guardarMinutos(Math.round(cantidad.valueAsNumber * factor));
    });

    item.querySelector(".subir-prioridad").addEventListener("click", () => {
      guardarMinutos(minutos + (unidad.value === "horas" ? 60 : 1));
    });

    item.querySelector(".bajar-prioridad").addEventListener("click", () => {
      guardarMinutos(minutos - (unidad.value === "horas" ? 60 : 1));
    });

    mostrarTiempo();

    const importancia = item.querySelector(".importancia-prioridad");
    const urgencia = item.querySelector(".urgencia-prioridad");

    importancia.value = prioridad.importancia || "";
    urgencia.value = prioridad.urgencia || "";

    function clasificar() {
      modificar(prioridad.id, {
        importancia: importancia.value,
        urgencia: urgencia.value
      });
      mostrarMatriz();
    }

    importancia.addEventListener("change", clasificar);
    urgencia.addEventListener("change", clasificar);

    const panelRevision = item.querySelector(".revision-prioridad");
    const revision = panelRevision.querySelector("select");
    const observacion = panelRevision.querySelector("textarea");

    panelRevision.hidden = prioridad.realizada !== true;
    revision.value = prioridad.revision || "";
    observacion.value = prioridad.observacion || "";

    revision.addEventListener("change", () => {
      modificar(prioridad.id, { revision: revision.value });
    });

    observacion.addEventListener("input", () => {
      modificar(prioridad.id, { observacion: observacion.value });
    });

    const eliminar = item.querySelector(".eliminar-prioridad");
    eliminar.setAttribute("aria-label", "Eliminar " + prioridad.actividad);

    eliminar.addEventListener("click", () => {
      if (!confirm(`¿Eliminar «${prioridad.actividad}» también del calendario?`)) {
        return;
      }

      guardar(leer().filter(fila => fila.id !== prioridad.id));
      mostrarPrioridades();
    });

    return item;
  }

  function mostrarPrioridades() {
    const prioridades = leer();
    mensajeVacio.hidden = prioridades.length > 0;
    lista.replaceChildren();

    for (const prioridad of prioridades) {
      lista.append(crearTarjeta(prioridad));
    }

    mostrarMatriz();
  }

  campos.unidad.addEventListener("change", () => {
    configurarCantidad(campos.cantidad, campos.unidad.value);
  });

  // Guía de Pantonio en el globo de Prioridades.
  const globo = document.querySelector(
    '#prioridades aside[aria-labelledby="titulo-consejo-prioridades"]'
  );
  const dialogo = globo.querySelector(".pantonio-globo-dialogo");
  const mensaje = dialogo.querySelector("[aria-live]") || document.createElement("p");
  const avanzar = dialogo.querySelector("button") || document.createElement("button");

  mensaje.setAttribute("aria-live", "polite");
  mensaje.hidden = true;
  avanzar.type = "button";
  avanzar.classList.add("btn");
  avanzar.textContent = "Empezar paso a paso →";
  avanzar.style.backgroundColor = "#850024";
  avanzar.style.color = "#ffffff";
  avanzar.style.borderColor = "#850024";
  avanzar.textContent = "Empezar paso a paso →";
  dialogo.append(mensaje, avanzar);

  const introduccion = Array.from(dialogo.querySelectorAll("p"))
    .filter(parrafo => parrafo !== mensaje);

  let paso = "inicio";
  let prioridadGuiada = "";

  function indicar(nuevoPaso, texto, accion, campo) {
    paso = nuevoPaso;

    introduccion.forEach(parrafo => {
      parrafo.hidden = true;
    });

    mensaje.hidden = false;
    mensaje.textContent = texto;
    avanzar.textContent = accion;

    if (campo) campo.focus({ preventScroll: true });
  }

  function iniciarGuia() {
    indicar(
      "nombre",
      "¿Qué necesitas hacer? Escribe una actividad concreta, como «Estudiar para el examen».",
      "Ya escribí mi actividad →",
      campos.actividad
    );
  }

  function guiarClasificacion(id) {
    prioridadGuiada = id;

    indicar(
      "importancia",
      "Tu actividad está guardada. En su tarjeta, elige si es importante para alcanzar tu meta.",
      "Ya elegí la importancia →"
    );
  }

  // Un clic en el botón o en el texto del globo avanza un paso.
  globo.addEventListener("click", () => {
    switch (paso) {
      case "inicio":
      case "fin":
        iniciarGuia();
        return;

      case "nombre":
        if (!campos.actividad.value.trim()) {
          mensaje.textContent =
            "Escribe el nombre de tu actividad y vuelve a pulsar el globo.";
          campos.actividad.focus();
          return;
        }

        indicar(
          "fecha",
          "Elige el día en que harás la actividad. También puedes anotar una hora de inicio.",
          "Ya elegí el día →",
          campos.fecha
        );
        return;

      case "fecha":
        if (!campos.fecha.reportValidity() || !campos.hora.reportValidity()) return;

        indicar(
          "tiempo",
          "¿Cuánto tiempo le dedicarás? Escribe una cantidad y elige minutos u horas. Por ejemplo, 45 minutos.",
          "Continuar →",
          campos.cantidad
        );
        return;

      case "tiempo":
        if (!formulario.reportValidity()) return;

        indicar(
          "guardar",
          "Revisa los datos y pulsa «Agregar prioridad». Después podrás clasificarla.",
          "Agregar prioridad"
        );
        return;

      case "guardar":
        formulario.requestSubmit();
        return;
    }

    const tarjeta = Array.from(lista.children).find(
      item => item.dataset.prioridadId === prioridadGuiada
    );

    if (!tarjeta) {
      iniciarGuia();
      return;
    }

    const importancia = tarjeta.querySelector(".importancia-prioridad");
    const urgencia = tarjeta.querySelector(".urgencia-prioridad");

    if (!importancia.value) {
      mensaje.textContent =
        "Selecciona la importancia en la tarjeta de tu actividad y vuelve al globo.";
      importancia.focus();
      return;
    }

    if (paso === "importancia") {
      indicar(
        "urgencia",
        "¿Necesitas atenderla pronto o puede esperar? Elige la urgencia en su tarjeta.",
        "Ver mi cuadrante →",
        urgencia
      );
      return;
    }

    if (!urgencia.value) {
      mensaje.textContent =
        "Selecciona la urgencia para ver el cuadrante de tu actividad.";
      urgencia.focus();
      return;
    }

    const cuadrantes = {
      "si-si": "Hacer",
      "si-no": "Programar",
      "no-si": "Delegar",
      "no-no": "Eliminar"
    };

    const cuadrante = cuadrantes[importancia.value + "-" + urgencia.value];
    const nombre = tarjeta.querySelector("h3").textContent;

    indicar(
      "fin",
      `¡Listo, Pantera! «${nombre}» quedó en «${cuadrante}».`,
      "Guiarme con otra actividad →"
    );
  });

  formulario.addEventListener("submit", evento => {
    evento.preventDefault();

    const actividad = campos.actividad.value.trim();

    if (!actividad) {
      campos.actividad.value = "";
      campos.actividad.reportValidity();
      return;
    }

    if (!formulario.reportValidity()) return;

    const factor = campos.unidad.value === "horas" ? 60 : 1;
    const minutos = Math.round(campos.cantidad.valueAsNumber * factor);
    const prioridades = leer();

    const nuevaPrioridad = {
      id: crypto.randomUUID(),
      actividad,
      fecha: campos.fecha.value,
      hora: campos.hora.value,
      horas: minutos / 60,
      importancia: "",
      urgencia: "",
      realizada: false,
      revision: "",
      observacion: ""
    };

    prioridades.push(nuevaPrioridad);
    guardar(prioridades);
    mostrarPrioridades();

    aviso.textContent = "Prioridad guardada. Ya puedes verla en el calendario.";
    formulario.reset();
    campos.fecha.value = hoyLocal();
    configurarCantidad(campos.cantidad, campos.unidad.value);

    if (["nombre", "fecha", "tiempo", "guardar"].includes(paso)) {
      guiarClasificacion(nuevaPrioridad.id);
    } else {
      campos.actividad.focus();
    }
  });

  campos.fecha.value ||= hoyLocal();
  configurarCantidad(campos.cantidad, campos.unidad.value);
  mostrarPrioridades();

  window.addEventListener("pageshow", mostrarPrioridades);
  window.addEventListener("storage", evento => {
    if (evento.key === clave || evento.key === null) mostrarPrioridades();
  });
})();
