/* Ejecuta damorro.py dentro del navegador y guarda la partida en este aparato. */
"use strict";
const Motor = (() => {
  const FICHEROS = ["guardado.json", "ajustes.json"];
  const clave = f => "damorro-" + f;

  const listo = (async () => {
    const py = await loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/" });
    const codigo = await (await fetch("damorro.py", { cache: "no-cache" })).text();
    py.FS.writeFile("damorro.py", codigo);
    py.FS.mkdir("/datos");
    for (const f of FICHEROS) {
      const guardado = localStorage.getItem(clave(f));
      if (guardado) py.FS.writeFile("/datos/" + f, guardado);
    }
    py.runPython(`
import sys
sys.path.insert(0, ".")
import damorro
damorro.AJUSTES["tema"] = "clasicas"
damorro.iniciar("/datos/guardado.json")`);
    document.getElementById("cargando").hidden = true;
    return { py, llamar: py.pyimport("damorro").llamar };
  })();

  listo.catch(() => {
    document.getElementById("cargando").textContent = "No se ha podido cargar. Comprueba Internet y recarga la página.";
  });

  return async (nombre, args) => {
    const m = await listo;
    const salida = m.llamar(nombre, args);
    for (const f of FICHEROS) {
      try { localStorage.setItem(clave(f), m.py.FS.readFile("/datos/" + f, { encoding: "utf8" })); }
      catch (e) { /* todavía no existe, o el navegador no deja guardar */ }
    }
    return salida;
  };
})();
