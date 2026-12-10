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
      const cuadrante = cuadrantes[prioridad.importancia + "-" + prioridad.urgencia];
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
      if (!confirm(`¿Eliminar «${prioridad.actividad}» también del calendario?`)) return;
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

  const mensajeGuia = document.getElementById("mensaje-guia-prioridades");
  const botonGuia = document.getElementById("avanzar-guia-prioridades");
  const globoGuia = botonGuia.closest("aside");
  const bienvenida = globoGuia.querySelectorAll(".pantonio-globo-dialogo > p:not(#mensaje-guia-prioridades)");

  let pasoGuia = "bienvenida";
  let idPrioridadGuiada = "";

  function mostrarInstruccion(paso, texto, textoBoton, campo) {
    pasoGuia = paso;

    bienvenida.forEach(parrafo => {
      parrafo.hidden = true;
    });

    mensajeGuia.hidden = false;
    mensajeGuia.textContent = texto;
    botonGuia.textContent = textoBoton;

    if (campo) campo.focus();
  }

  function comenzarGuia() {
    idPrioridadGuiada = "";

    mostrarInstruccion(
      "actividad",
      "Pantera, ¿qué tienes pendiente? Escribe una actividad concreta. Por ejemplo: «Estudiar para el examen de matemáticas».",
      "Ya escribí mi actividad →",
      campos.actividad
    );
  }

  function buscarTarjetaGuiada() {
    return Array.from(lista.children).find(tarjeta =>
      tarjeta.dataset.prioridadId === idPrioridadGuiada
    );
  }

  function guiarClasificacion(id) {
    idPrioridadGuiada = id;
    const tarjeta = buscarTarjetaGuiada();
    if (!tarjeta) return;

    mostrarInstruccion(
      "importancia",
      "Tu actividad ya está guardada. Ahora piensa: ¿qué tanto te ayuda a cumplir una meta? En su tarjeta, elige «Importante» o «No importante».",
      "Ya elegí la importancia →",
      tarjeta.querySelector(".importancia-prioridad")
    );
  }

  function avanzarGuia() {
    if (pasoGuia === "bienvenida" || pasoGuia === "terminado") {
      comenzarGuia();
      return;
    }

    if (pasoGuia === "actividad") {
      if (!campos.actividad.value.trim()) {
        mensajeGuia.textContent =
          "Escribe primero qué vas a hacer. Puede ser algo tan concreto como «Leer el capítulo 2».";
        campos.actividad.focus();
        return;
      }

      mostrarInstruccion(
        "fecha",
        "¿Qué día vas a realizar esa actividad? Revisa la fecha. Si ya sabes a qué hora empezarás, también puedes anotarla.",
        "Ya elegí el día →",
        campos.fecha
      );
      return;
    }

    if (pasoGuia === "fecha") {
      if (!campos.fecha.reportValidity() || !campos.hora.reportValidity()) return;

      mostrarInstruccion(
        "duracion",
        "¿Cuánto tiempo le vas a dedicar ese día? Escribe la cantidad y elige la unidad. Por ejemplo, para estudiar media hora, escribe 30 y elige «Minutos».",
        "Ya indiqué el tiempo →",
        campos.cantidad
      );
      return;
    }

    if (pasoGuia === "duracion") {
      if (!formulario.reportValidity()) return;

      mostrarInstruccion(
        "guardar",
        "Revisa tu actividad, la fecha y el tiempo. Cuando estés listo, pulsa «Agregar prioridad» para guardarla y pasar a la matriz.",
        "Agregar prioridad",
        botonGuia
      );
      return;
    }

    if (pasoGuia === "guardar") {
      formulario.requestSubmit();
      return;
    }

    const tarjeta = buscarTarjetaGuiada();

    if (!tarjeta) {
      comenzarGuia();
      return;
    }

    const importancia = tarjeta.querySelector(".importancia-prioridad");
    const urgencia = tarjeta.querySelector(".urgencia-prioridad");

    if (!importancia.value) {
      mensajeGuia.textContent =
        "En la tarjeta de tu actividad, elige primero si es importante para ti.";
      importancia.focus();
      return;
    }

    if (pasoGuia === "importancia") {
      mostrarInstruccion(
        "urgencia",
        "Ahora revisa el plazo. ¿Necesitas atender esta actividad pronto o puede esperar? Elige «Urgente» o «No urgente».",
        "Ver en qué cuadrante quedó →",
        urgencia
      );
      return;
    }

    if (!urgencia.value) {
      mensajeGuia.textContent =
        "Elige la urgencia de tu actividad para ver dónde quedó en la matriz.";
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

    mostrarInstruccion(
      "terminado",
      `¡Listo, Pantera! «${nombre}» quedó en el cuadrante «${cuadrante}». Puedes revisarla en tu matriz o empezar otra actividad.`,
      "Guiarme con otra actividad →",
      botonGuia
    );
  }

  // Un clic en el texto o en el botón avanza una sola vez.
  globoGuia.addEventListener("click", avanzarGuia);
  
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

    prioridades.push({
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
    });

    guardar(prioridades);
    mostrarPrioridades();

    aviso.textContent = "Prioridad guardada. Ya puedes verla en el calendario.";
    formulario.reset();
    campos.fecha.value = hoyLocal();
    configurarCantidad(campos.cantidad, campos.unidad.value);
    if (pasoGuia === "bienvenida" || pasoGuia === "terminado") {
      campos.actividad.focus();
    } else {
      const prioridadGuardada = prioridades[prioridades.length - 1];
      guiarClasificacion(prioridadGuardada.id);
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
