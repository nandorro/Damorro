"use strict";
const TEMAS = { clasicas: { nombre: "Clásicas", lema: "Marfil y ébano",
  bandos: { b: "Blancas", n: "Negras" }, chispas: ["#fff3c4", "#e8b64c", "#ffffff"] } };
const PERSONAJES = {}, MARCOS = {};

const estrella = (x, y, r, c) => `<path d="M${x} ${y - r}L${x + r * .3} ${y - r * .3}L${x + r} ${y}L${x + r * .3} ${y + r * .3}L${x} ${y + r}L${x - r * .3} ${y + r * .3}L${x - r} ${y}L${x - r * .3} ${y - r * .3}Z" fill="${c}"/>`;
const corona = () => `<g stroke="#6e4408" stroke-width="1.1" stroke-linejoin="round"><path d="M30 26L27 5L40 15L50 1L60 15L73 5L70 26Q50 20 30 26Z" fill="url(#oro)"/><path d="M30 26Q50 20 70 26L69 31Q50 26 31 31Z" fill="url(#oro)"/></g>` +
  `<g fill="#fff"><circle cx="27" cy="5" r="2.4"/><circle cx="50" cy="2.5" r="2.4"/><circle cx="73" cy="5" r="2.4"/></g><circle cx="50" cy="18" r="3" fill="#e0245e"/><circle cx="39" cy="21" r="2" fill="#2fa8e0"/><circle cx="61" cy="21" r="2" fill="#2fa8e0"/>`;

const DEFS_COMUNES = `<linearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7c2"/><stop offset=".5" stop-color="#f4c33a"/><stop offset="1" stop-color="#9c6a0c"/></linearGradient>` +
  `<radialGradient id="volumen" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#6a2a18" stop-opacity=".22"/></radialGradient>` +
  `<linearGradient id="sombra" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>` +
  `<linearGradient id="luz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;

function fichaClasica(bando) {
  const c = bando === "b" ? ["#ffffff", "#eee3cc", "#b49c74", "#a58a5c"] : ["#6e6673", "#2a252e", "#07050a", "#c9a24a"];
  return `<radialGradient id="cuerpo" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient></defs>` +
    `<circle cx="50" cy="50" r="48" fill="url(#cuerpo)" stroke="${c[2]}" stroke-width="2"/>` +
    `<circle cx="50" cy="50" r="37" fill="none" stroke="${c[3]}" stroke-width="2.4" opacity=".85"/>` +
    `<circle cx="50" cy="50" r="30" fill="url(#cuerpo)" stroke="#0004" stroke-width="2"/>` +
    `<circle cx="50" cy="50" r="19" fill="none" stroke="${c[3]}" stroke-width="1.4" opacity=".7"/>` +
    estrella(50, 50, 11, c[3]);
}

const cache = new Map();

/** Imagen (data URI) de una ficha. numero: 0-11, identifica al personaje. */
function imagenFicha(tema, bando, numero, dama) {
  const lista = PERSONAJES[tema] && PERSONAJES[tema][bando];
  const k = lista ? numero % lista.length : 0;
  const clave = [tema, bando, k, dama].join();
  if (cache.has(clave)) return cache.get(clave);
  let cuerpo;
  if (!lista) {
    cuerpo = fichaClasica(bando);
  } else {
    const [a, b, c, f1, f2] = MARCOS[tema][bando];
    cuerpo = `<linearGradient id="aro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".35" stop-color="${b}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>` +
      `<radialGradient id="fondo" cx=".5" cy=".38" r=".66"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></radialGradient>` +
      `<clipPath id="dentro"><circle cx="50" cy="50" r="41"/></clipPath></defs>` +
      `<circle cx="50" cy="50" r="49" fill="url(#aro)" stroke="${c}" stroke-width="1.2"/>` +
      `<circle cx="50" cy="50" r="42.5" fill="${c}"/><circle cx="50" cy="50" r="41" fill="url(#fondo)"/>` +
      `<g clip-path="url(#dentro)">${estrella(22, 40, 3, "#ffffffaa")}${estrella(80, 52, 2.2, "#ffffff88")}${estrella(72, 20, 3.4, "#ffffffaa")}${retrato(lista[k])}</g>` +
      `<circle cx="50" cy="50" r="45.7" fill="none" stroke="${a}" stroke-width="1.6" stroke-dasharray=".1 5.9" stroke-linecap="round"/>` +
      `<path d="M13 42C17 22 33 10 50 10S83 22 87 42C74 29 62 25 50 25S26 29 13 42Z" fill="url(#luz)" opacity=".45"/>`;
  }
  if (dama) cuerpo += `<circle cx="50" cy="50" r="47.5" fill="none" stroke="url(#oro)" stroke-width="4.5"/>` + corona();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><defs>${DEFS_COMUNES}${cuerpo}</svg>`;
  const uri = "data:image/svg+xml," + encodeURIComponent(svg);
  cache.set(clave, uri);
  return uri;
}

function nombrePersonaje(tema, bando, numero) {
  const lista = PERSONAJES[tema] && PERSONAJES[tema][bando];
  return lista ? lista[numero % lista.length].n : "";
}
