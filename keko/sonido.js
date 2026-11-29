/* Damorro: efectos de sonido sintetizados con WebAudio (no hay ficheros de audio). */
"use strict";

const Sonido = (() => {
  let ctx = null, ruidoBuf = null;
  let activo = true, tema = "clasicas";

  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ruidoBuf = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
      const d = ruidoBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function envolvente(vol, cuando, dura) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, cuando);
    g.gain.exponentialRampToValueAtTime(vol, cuando + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, cuando + dura);
    g.connect(ctx.destination);
    return g;
  }

  function tono(f, dura, { forma = "sine", vol = 0.2, en = 0, hasta = 0 } = {}) {
    const t = ctx.currentTime + en, o = ctx.createOscillator();
    o.type = forma;
    o.frequency.setValueAtTime(f, t);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
    o.connect(envolvente(vol, t, dura));
    o.start(t);
    o.stop(t + dura + 0.05);
  }

  function ruido(frec, dura, vol, en = 0) {
    const t = ctx.currentTime + en, s = ctx.createBufferSource(), filtro = ctx.createBiquadFilter();
    s.buffer = ruidoBuf;
    filtro.type = "bandpass";
    filtro.frequency.value = frec;
    filtro.Q.value = 1.4;
    s.connect(filtro);
    filtro.connect(envolvente(vol, t, dura));
    s.start(t);
    s.stop(t + dura + 0.05);
  }

  const magico = () => tema !== "clasicas";
  const arpegio = (notas, paso, opciones) => notas.forEach((f, i) => tono(f, 0.45, { ...opciones, en: i * paso }));

  const efectos = {
    tocar() { magico() ? tono(1320, 0.12, { vol: 0.08 }) : ruido(2600, 0.05, 0.2); },
    soplo() { ruido(500, 0.5, 0.6); ruido(1200, 0.4, 0.4, 0.12); tono(520, 0.5, { vol: 0.12, hasta: 90, en: 0.1 }); },
    negar() { tono(160, 0.16, { forma: "square", vol: 0.07, hasta: 110 }); },
    mover() {
      ruido(900, 0.09, 0.5);
      tono(190, 0.09, { vol: 0.2, hasta: 120 });
      if (magico()) tono(tema === "otro" ? 660 : 1568, 0.18, { vol: 0.05, en: 0.03 });
    },
    comer() {
      ruido(1500, 0.14, 0.55);
      if (tema === "otro") tono(900, 0.3, { forma: "sawtooth", vol: 0.1, hasta: 110 });
      else if (tema === "otro2") arpegio([2093, 1760, 1397], 0.05, { vol: 0.1 });
      else tono(130, 0.2, { forma: "triangle", vol: 0.35, hasta: 60 });
    },
    coronar() { arpegio([784, 988, 1175, 1568, 1976], 0.09, { forma: "triangle", vol: 0.18 }); },
    ganar() { arpegio([523, 659, 784, 1047, 784, 1047, 1319], 0.14, { forma: "triangle", vol: 0.22 }); },
    perder() { arpegio([440, 370, 311, 220], 0.22, { forma: "triangle", vol: 0.18 }); },
    tablas() { arpegio([523, 523], 0.2, { vol: 0.2 }); }
  };

  return {
    suena(nombre) {
      if (!activo) return;
      try { audio(); efectos[nombre](); } catch (e) { /* sin audio el juego sigue igual */ }
    },
    activar(si) { activo = si; },
    tema(t) { tema = t; }
  };
})();
