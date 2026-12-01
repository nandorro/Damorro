/* Damorro: pantalla. Las reglas están en damorro.py; aquí solo se pinta y se toca. */
"use strict";

const $ = id => document.getElementById(id);
const NIVEL = { 1: "fácil", 2: "media", 3: "difícil" };
let p = null;              // estado de la partida que manda Python
let ajustes = null;
let camino = [];           // casillas por las que ya ha pasado la ficha en esta jugada
let arrastre = null;       // ficha que se lleva en la mano
let ocupado = false;       // animando o pensando
let finAvisado = false;
const fichas = new Map();  // casilla -> elemento
const casillas = [];

async function llamar(nombre, args = {}) {
  return JSON.parse(await Motor(nombre, JSON.stringify(args)));
}
const espera = ms => new Promise(r => setTimeout(r, ms));
const bando = color => TEMAS[ajustes.tema].bandos[color];
const numero = letra => "abcdefghijkl".indexOf(letra);
const img = (color, n, dama = false) => `<img alt="" src="${imagenFicha(ajustes.tema, color, n, dama)}">`;

// ---------------------------------------------------------------- tablero

// con el segundo bando abajo se gira el tablero media vuelta
const girado = () => p && p.modo === "maquina" && p.color === "n";
// Casilla de pantalla en la que se ve la casilla i del juego. Se refleja para que las fichas
// queden en las oscuras (con clara abajo a la derecha) y se suman los cuartos de vuelta del botón.
function visual(i) {
  let f = Math.floor(i / 8), c = 7 - i % 8;
  const cuartos = ((girado() ? 2 : 0) + (ajustes ? ajustes.giro : 0)) % 4;
  for (let k = 0; k < cuartos; k++) [f, c] = [c, 7 - f];
  return f * 8 + c;
}
const delJuego = v => [...Array(64).keys()].find(i => visual(i) === v);
function colocar(el, i) {
  const v = visual(i);
  el.style.left = (v % 8) * 12.5 + "%";
  el.style.top = Math.floor(v / 8) * 12.5 + "%";
}

function crearCasillas() {
  for (let i = 0; i < 64; i++) {
    const c = document.createElement("div");
    // se juega en las casillas (fila + columna) par: esas son las oscuras
    c.className = "casilla" + ((Math.floor(i / 8) + i % 8) % 2 === 1 ? " clara" : "");
    $("tablero").appendChild(c);
    casillas.push(c);
  }
}

// el tablero ocupa el mayor cuadrado que quepa en su hueco
function ajustarTablero() {
  const hueco = $("escena");
  const lado = Math.floor(Math.min(hueco.clientWidth, hueco.clientHeight));
  $("marco").style.width = $("marco").style.height = lado + "px";
}

function pintarFichas() {
  arrastre = null;
  fichas.forEach(f => f.remove());
  fichas.clear();
  casillas.forEach(colocar);
  [...p.tablero].forEach((x, i) => {
    if (x === ".") return;
    const color = x.toLowerCase(), dama = x !== color, n = numero(p.rostros[i]);
    const f = document.createElement("div");
    f.className = "ficha" + (dama ? " dama" : "");
    f.innerHTML = img(color, n, dama);
    f.title = nombrePersonaje(ajustes.tema, color, n);
    colocar(f, i);
    $("tablero").appendChild(f);
    fichas.set(i, f);
  });
}

function chispas(i, cuantas = 16) {
  const colores = TEMAS[ajustes.tema].chispas;
  const v = visual(i);
  const x = (v % 8) * 12.5 + 5.15, y = Math.floor(v / 8) * 12.5 + 5.15;
  for (let k = 0; k < cuantas; k++) {
    const c = document.createElement("i");
    c.className = "chispa";
    const color = colores[k % colores.length];
    c.style.cssText = `left:${x}%;top:${y}%;background:${color};box-shadow:0 0 8px 2px ${color}`;
    $("tablero").appendChild(c);
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 320;
    c.animate([{ transform: "translate(0,0) scale(1.4)", opacity: 1 },
               { transform: `translate(${Math.cos(a) * d}%, ${Math.sin(a) * d}%) scale(.2)`, opacity: 0 }],
              { duration: 500 + Math.random() * 400, easing: "cubic-bezier(.1,.7,.4,1)" }).onfinish = () => c.remove();
  }
}

const empiezanCon = pre => p.jugadas.filter(j => pre.every((c, k) => j.camino[k] === c));
const meToca = () => p && !p.resultado && (p.modo === "dos" || p.turno === p.color);

// solo se marca la última jugada: los destinos no se chivan
function marcar() {
  casillas.forEach(c => c.classList.remove("puede", "ultima"));
  if (p.ultima) [p.ultima.camino[0], p.ultima.camino[p.ultima.camino.length - 1]]
    .forEach(i => casillas[i].classList.add("ultima"));
}

function textos() {
  const abajo = girado() ? "n" : "b", arriba = abajo === "b" ? "n" : "b";
  for (const [id, color] of [["arriba", arriba], ["abajo", abajo]]) {
    const quien = p.modo === "dos" ? (color === "b" ? "Sale primero" : "Sale segundo")
      : color === p.color ? "Tú" : `Máquina · ${NIVEL[p.nivel]}`;
    const html = `${img(color, 0)}<div class="quien"><b>${bando(color)}</b><small>${quien} · quedan ${quedan_de(color)}</small></div>` +
      `<div class="botin"><b>${12 - quedan_de(color === "b" ? "n" : "b")}</b>comidas</div>`;
    if ($(id).dataset.html !== html) { $(id).innerHTML = html; $(id).dataset.html = html; }
    $(id).classList.toggle("activo", !p.resultado && p.turno === color);
  }
  let aviso;
  if (p.resultado) {
    aviso = (p.resultado.ganador ? `🏆 Victoria de ${bando(p.resultado.ganador)}` : "🤝 Tablas") + ": " + p.resultado.motivo;
  } else if (!meToca()) {
    aviso = "La máquina está pensando…";
  } else {
    aviso = p.modo === "dos" ? `Turno de ${bando(p.turno)}` : "Te toca";
    if (camino.length > 1 && !ocupado) aviso += " · ¡sigue comiendo!";
    else if (arrastre || camino.length) {
      const nombre = nombrePersonaje(ajustes.tema, p.turno, numero(p.rostros[camino.length ? camino[0] : arrastre.desde]));
      if (nombre) aviso += " · " + nombre;
    }
  }
  $("aviso").textContent = aviso;
  $("bDeshacer").disabled = ocupado || !p.puedeDeshacer;
  $("bTablas").disabled = ocupado || !meToca();
  $("bMenu").disabled = $("bGirar").disabled = ocupado;
}
const quedan_de = color => [...p.tablero].filter(x => x.toLowerCase() === color).length;

function refrescar() { marcar(); textos(); }

// ---------------------------------------------------------------- jugadas

function comer(v) {
  const f = fichas.get(v);
  if (!f || f.classList.contains("fuera")) return;
  f.classList.add("fuera");
  chispas(v);
  Sonido.suena("comer");
}

// mueve la ficha salto a salto; "hechos" son los tramos que ya se ven en pantalla
async function animar(jugada, hechos = 0) {
  const ficha = fichas.get(jugada.camino[0]);
  ficha.classList.add("volando");
  for (let k = hechos + 1; k < jugada.camino.length; k++) {
    colocar(ficha, jugada.camino[k]);
    await espera(250);
    if (jugada.comidas.length) comer(jugada.comidas[k - 1]);
    else Sonido.suena("mover");
    await espera(60);
  }
  ficha.classList.remove("volando");
  if (jugada.comidas.length) await espera(220);
}

// la ficha que no comió sale volando y se anuncia antes de que mueva el rival
async function soplar(jugada, casilla) {
  // "casilla" es la de después de mover; en pantalla la ficha movida sigue guardada por su origen
  const origen = casilla === jugada.camino[jugada.camino.length - 1] ? jugada.camino[0] : casilla;
  const color = p.tablero[origen].toLowerCase();
  const nombre = nombrePersonaje(ajustes.tema, color, numero(p.rostros[origen]));
  $("soploQuien").textContent = `${bando(color)} pierde ${nombre ? "a " + nombre : "una ficha"}`;
  casillas[casilla].classList.add("victima");
  // el cartel se pone en la mitad contraria para no tapar la ficha
  const fila = Math.floor(visual(casilla) / 8);
  $("soplo").style.top = fila < 4 ? "70%" : "30%";
  $("soplo").hidden = false;
  Sonido.suena("soplo");
  await espera(600);
  fichas.get(origen).classList.add("fuera");
  chispas(casilla, 26);
  await espera(1700);
  $("soplo").hidden = true;
  casillas[casilla].classList.remove("victima");
}

// repinta con el estado nuevo y celebra la coronación o el final
async function asentar(estado, jugada) {
  const destino = jugada.camino[jugada.camino.length - 1];
  const antes = p.tablero[jugada.camino[0]];
  const sopla = estado.ultima.soplada;
  if (sopla !== undefined) await soplar(jugada, sopla);
  p = estado;
  camino = [];
  pintarFichas();
  if (antes === antes.toLowerCase() && p.tablero[destino] !== "." && p.tablero[destino] !== antes) {
    fichas.get(destino).classList.add("nace");
    chispas(destino, 30);
    Sonido.suena("coronar");
    await espera(500);
  }
  refrescar();
  if (p.resultado) await celebrar();
}

async function celebrar() {
  if (finAvisado) return;
  finAvisado = true;
  const g = p.resultado.ganador;
  const perdida = g && p.modo === "maquina" && g !== p.color;
  Sonido.suena(!g ? "tablas" : perdida ? "perder" : "ganar");
  if (g && !perdida) [0, 250, 500, 750].forEach(t =>
    setTimeout(() => chispas(Math.floor(Math.random() * 64), 28), t));
  const partida = p;
  await espera(900);
  if (p !== partida) return;   // entretanto han deshecho o empezado otra
  ocupado = false;
  refrescar();
  const titulo = !g ? "Tablas" : p.modo === "dos" ? `¡Gana ${bando(g)}!` : perdida ? "Esta vez gana la máquina" : "¡Has ganado!";
  const otra = await preguntar(titulo, p.resultado.motivo.charAt(0).toUpperCase() + p.resultado.motivo.slice(1) + ".",
    "Ir al menú", "Ver el tablero", g ? img(g, 0, true) : "🤝");
  if (otra) abrirMenu();
}

async function turnoMaquina() {
  while (p.modo === "maquina" && !p.resultado && p.turno !== p.color) {
    ocupado = true;
    refrescar();
    await espera(400);   // deja pintar antes de que Python se ponga a calcular
    const r = await llamar("maquina");
    if (r.error) break;
    await animar(r.partida.ultima);
    await asentar(r.partida, r.partida.ultima);
  }
  ocupado = false;
  refrescar();
}

// ---------------------------------------------------------------- arrastrar fichas

// posición del puntero en unidades de casilla; con el dedo la ficha va algo por encima para verla
function puntero(e, alzado = e.pointerType === "touch" ? .45 : 0) {
  const r = $("tablero").getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * 8, y: (e.clientY - r.top) / r.height * 8 - alzado };
}
function casillaEn({ x, y }) {
  if (x < 0 || x >= 8 || y < 0 || y >= 8) return -1;
  return delJuego(Math.floor(y) * 8 + Math.floor(x));
}
function llevar(e) {
  const q = puntero(e);
  arrastre.ficha.style.left = (q.x - .5) * 12.5 + "%";
  arrastre.ficha.style.top = (q.y - .5) * 12.5 + "%";
}

// jugada no permitida: la ficha tiembla (y a mitad de una cadena se señala cuál sigue)
function protestar(ficha) {
  ficha.firstElementChild.animate(
    [0, -9, 8, -6, 4, 0].map(x => ({ translate: x + "% 0" })), { duration: 380 });
  Sonido.suena("negar");
  if (!camino.length) return;
  const sigue = casillas[camino[camino.length - 1]];
  sigue.classList.add("puede");
  setTimeout(() => sigue.classList.remove("puede"), 1400);
}

function coger(e) {
  if (arrastre || ocupado || !meToca() || e.button > 0) return;
  const i = casillaEn(puntero(e, 0));
  // a mitad de una captura en cadena solo se puede seguir con la misma ficha
  const aMedias = camino.length > 0;
  const ficha = aMedias ? (i === camino[camino.length - 1] && fichas.get(camino[0])) : fichas.get(i);
  if (!ficha || (!aMedias && p.tablero[i].toLowerCase() !== p.turno)) return;
  if (!aMedias && !empiezanCon([i]).length) return protestar(ficha);
  e.preventDefault();
  arrastre = { ficha, desde: i, id: e.pointerId };
  $("tablero").setPointerCapture(e.pointerId);
  $("tablero").classList.add("agarrando");
  ficha.classList.add("enMano");
  llevar(e);
  Sonido.suena("tocar");
  textos();
}

async function soltar(e) {
  if (!arrastre || e.pointerId !== arrastre.id) return;
  const { ficha, desde } = arrastre;
  const destino = e.type === "pointerup" ? casillaEn(puntero(e)) : -1;
  arrastre = null;
  $("tablero").classList.remove("agarrando");
  ficha.classList.remove("enMano");

  const pre = camino.length ? camino : [desde];
  const siguientes = empiezanCon(pre).filter(j => j.camino[pre.length] === destino);
  if (!siguientes.length) {
    colocar(ficha, desde);
    if (destino >= 0 && destino !== desde) protestar(ficha);
    return textos();
  }

  ocupado = true;
  colocar(ficha, destino);
  camino = [...pre, destino];
  textos();
  const comida = siguientes[0].comidas[camino.length - 2];
  if (comida !== undefined) comer(comida);
  else Sonido.suena("mover");
  const completa = siguientes.find(j => j.camino.length === camino.length);
  if (completa) {
    await espera(completa.comidas.length ? 320 : 150);
    const r = await llamar("mover", { camino: completa.camino });
    await asentar(r.partida, completa);
    await turnoMaquina();
  }
  ocupado = false;
  refrescar();
}

$("tablero").addEventListener("pointerdown", coger);
$("tablero").addEventListener("pointermove", e => { if (arrastre && e.pointerId === arrastre.id) llevar(e); });
$("tablero").addEventListener("pointerup", soltar);
$("tablero").addEventListener("pointercancel", soltar);

async function mostrar(estado) {
  p = estado;
  camino = [];
  finAvisado = !!p.resultado;
  ajustarTablero();
  pintarFichas();
  refrescar();
  await turnoMaquina();
}

// un cuarto de vuelta a la derecha; las fichas siguen derechas y en sus casillas
async function girarTablero() {
  if (ocupado || arrastre || !p) return;
  ajustes.giro = (ajustes.giro + 1) % 4;
  $("tablero").classList.add("sinTransicion");
  casillas.forEach(colocar);
  // a mitad de una captura en cadena la ficha está donde llegó, no donde salió
  fichas.forEach((f, i) => colocar(f, camino.length && i === camino[0] ? camino[camino.length - 1] : i));
  $("marco").animate([{ rotate: "-90deg" }, { rotate: "0deg" }], { duration: 380, easing: "ease-out" });
  Sonido.suena("tocar");
  void $("tablero").offsetWidth;   // que las posiciones nuevas se apliquen sin deslizarse
  $("tablero").classList.remove("sinTransicion");
  await llamar("ajustes", { giro: ajustes.giro });
}

// ---------------------------------------------------------------- menú y ajustes

async function ajustar(cambios) {
  Object.assign(ajustes, cambios);
  aplicarAjustes();
  await llamar("ajustes", cambios);
}

function aplicarAjustes() {
  document.body.dataset.tema = ajustes.tema;
  Sonido.tema(ajustes.tema);
  Sonido.activar(ajustes.sonido);
  for (const id of ["bSonido", "mSonido"]) $(id).textContent = ajustes.sonido ? "🔊" : "🔇";
  pintarMenu();
}

function pintarMenu() {
  $("oTema").innerHTML = Object.entries(TEMAS).map(([id, t]) =>
    `<button data-v="${id}"><span class="muestra"><img alt="" src="${imagenFicha(id, "b", 0, false)}"><img alt="" src="${imagenFicha(id, "n", 0, false)}"></span><b>${t.nombre}</b><small>${t.lema}</small></button>`).join("");
  $("oColor").innerHTML = ["b", "n"].map(c =>
    `<button data-v="${c}"><span class="muestra">${img(c, 1)}</span><b>${bando(c)}</b><small>${c === "b" ? "Empiezas tú" : "Empieza la máquina"}</small></button>`).join("");
  const lista = PERSONAJES[ajustes.tema];
  $("reparto").textContent = lista ? ["b", "n"].map(c => `${bando(c)}: ${lista[c].map(x => x.n).join(", ")}`).join(" · ") : "";
  for (const [id, clave] of [["oTema", "tema"], ["oModo", "modo"], ["oColor", "color"], ["oNivel", "nivel"], ["oLimite", "limite"]]) {
    for (const b of $(id).children) {
      b.classList.toggle("elegido", b.dataset.v === String(ajustes[clave]));
      b.onclick = () => {
        Sonido.suena("tocar");
        ajustar({ [clave]: clave === "nivel" || clave === "limite" ? +b.dataset.v : b.dataset.v });
      };
    }
  }
  $("soloMaquina").hidden = ajustes.modo === "dos";
}

function abrirMenu() {
  $("bContinuar").hidden = !p || !!p.resultado;
  $("vMenu").hidden = false;
}

// al cambiar de colección con una partida a medias hay que redibujarla
function cerrarMenu() {
  $("vMenu").hidden = true;
  camino = [];
  ajustarTablero();
  pintarFichas();
  refrescar();
}

function preguntar(titulo, texto, si = "Aceptar", no = null, icono = "") {
  $("mIcono").innerHTML = icono;
  $("mTitulo").textContent = titulo;
  $("mTexto").textContent = texto;
  $("mSi").textContent = si;
  $("mNo").textContent = no || "";
  $("mNo").hidden = !no;
  $("vMensaje").hidden = false;
  return new Promise(res => {
    $("mSi").onclick = () => { $("vMensaje").hidden = true; res(true); };
    $("mNo").onclick = () => { $("vMensaje").hidden = true; res(false); };
  });
}

// ---------------------------------------------------------------- pantalla completa

// agrandado = solo se ve el tablero; además se pide la pantalla completa si el aparato la tiene
let completa = false;

function iconoCompleta() {
  document.body.classList.toggle("soloTablero", completa);
  for (const id of ["bCompleta", "mCompleta"]) {
    $(id).textContent = completa ? "🗗" : "⛶";
    $(id).title = completa ? "Volver a ver todo" : "Agrandar: solo el tablero";
  }
}

function alternarCompleta() {
  completa = !completa;
  if (window.Android) {
    Android.pantallaCompleta(completa);
    ajustar({ completa });
  } else if (!completa) {
    if (document.fullscreenElement) document.exitFullscreen();
  } else if (document.documentElement.requestFullscreen) {   // el iPhone no la tiene
    document.documentElement.requestFullscreen().catch(() => {});
  }
  iconoCompleta();
}
// salir con Esc también devuelve todo lo demás
document.addEventListener("fullscreenchange", () => {
  completa = !!document.fullscreenElement;
  iconoCompleta();
});

// ---------------------------------------------------------------- fondo

function cielo() {
  const c = $("estrellas");
  c.width = innerWidth;
  c.height = innerHeight;
  const g = c.getContext("2d");
  let s = 7;
  const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < innerWidth * innerHeight / 5000; i++) {
    g.fillStyle = `rgba(255,${230 + azar() * 25 | 0},${190 + azar() * 65 | 0},${.1 + azar() * .5})`;
    g.beginPath();
    g.arc(azar() * c.width, azar() * c.height, azar() * 1.4 + .2, 0, 7);
    g.fill();
  }
}

// ---------------------------------------------------------------- botones y arranque

for (const id of ["bSonido", "mSonido"]) $(id).onclick = () => {
  ajustar({ sonido: !ajustes.sonido });
  Sonido.suena("tocar");
};
$("bCompleta").onclick = $("mCompleta").onclick = $("bSalirCompleta").onclick = alternarCompleta;
$("bMenu").onclick = () => { if (!ocupado) abrirMenu(); };
$("bContinuar").onclick = () => { cerrarMenu(); turnoMaquina(); };
$("bEmpezar").onclick = async () => {
  if (p && !p.resultado && p.puedeDeshacer &&
      !await preguntar("Partida nueva", "Se perderá la partida que tienes a medias.", "Empezar de nuevo", "Cancelar")) return;
  const r = await llamar("nueva", { modo: ajustes.modo, color: ajustes.color, nivel: ajustes.nivel, limite: ajustes.limite });
  $("vMenu").hidden = true;
  Sonido.suena("coronar");
  await mostrar(r.partida);
};
$("bDeshacer").onclick = async () => { if (!ocupado) await mostrar((await llamar("deshacer")).partida); };
$("bTablas").onclick = async () => {
  if (ocupado || !meToca()) return;
  const otro = bando(p.turno === "b" ? "n" : "b");
  const seguro = p.modo === "dos"
    ? await preguntar("Se ofrecen tablas", `¿${otro} acepta el empate?`, "Sí, tablas", "No")
    : await preguntar("Ofrecer tablas", "¿Proponer el empate a la máquina?", "Sí", "No");
  if (!seguro) return;
  const r = await llamar("tablas");
  p = r.partida;
  camino = [];
  refrescar();
  if (r.aceptadas) await celebrar();
  else await preguntar("No hay trato", "La máquina cree que va ganando y quiere seguir.");
};
$("bGirar").onclick = girarTablero;
$("bReglas").onclick = () => $("vReglas").hidden = false;
$("bCerrarReglas").onclick = () => $("vReglas").hidden = true;

// botón atrás de Android: cierra la ventana abierta; con solo el tablero lo devuelve todo; si no, al menú
function atras() {
  if (!$("vReglas").hidden) { $("vReglas").hidden = true; return true; }
  if (!$("vMensaje").hidden) { $("mNo").hidden ? $("mSi").click() : $("mNo").click(); return true; }
  if ($("vMenu").hidden && completa) { alternarCompleta(); return true; }
  if ($("vMenu").hidden) { if (!ocupado) abrirMenu(); return true; }
  return false;
}

// el programa del PC se cierra cuando la ventana deja de dar señales

new ResizeObserver(ajustarTablero).observe($("escena"));
addEventListener("resize", cielo);

(async () => {
  crearCasillas();
  cielo();
  const r = await llamar("estado");
  ajustes = r.ajustes;
  aplicarAjustes();
  if (window.Android && ajustes.completa) {
    completa = true;
    Android.pantallaCompleta(true);
  }
  iconoCompleta();
  p = r.partida;
  if (p) {
    finAvisado = !!p.resultado;
    ajustarTablero();
    pintarFichas();
    refrescar();
  }
  abrirMenu();
})();
