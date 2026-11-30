"""Damorro: reglas de las damas españolas, máquina y partida guardada.

Tablero de 8x8 como cadena de 64 caracteres, fila 0 arriba (lado de las negras).
'b'/'n' = peón blanco/negro, 'B'/'N' = dama, '.' = vacía.
Se juega en las casillas (fila + columna) par; la pantalla las pinta oscuras.
"""
import json
import os
import random
import time

DIAGONALES = ((-1, -1), (-1, 1), (1, -1), (1, 1))
AVANCE = {"b": -1, "n": 1}
OTRO = {"b": "n", "n": "b"}
NIVELES = {1: (2, 0.5), 2: (5, 1.0), 3: (20, 2.0)}  # (profundidad máxima, segundos)


def inicial():
    return "".join(
        ("n" if f < 3 else "b" if f > 4 else ".") if (f + c) % 2 == 0 else "."
        for f in range(8) for c in range(8))


# ---------------------------------------------------------------- reglas

def _dentro(f, c):
    return 0 <= f < 8 and 0 <= c < 8


def _saltos(t, pos, pieza, comidas):
    """Saltos sueltos desde pos: (casilla comida, casilla de llegada)."""
    color, dama = pieza.lower(), pieza.isupper()
    f, c = divmod(pos, 8)
    for df, dc in DIAGONALES:
        if not dama and df != AVANCE[color]:
            continue
        x, y = f + df, c + dc
        while dama and _dentro(x, y) and t[x * 8 + y] == ".":
            x, y = x + df, y + dc
        if not _dentro(x, y):
            continue
        victima = x * 8 + y
        # una ficha ya saltada sigue estorbando hasta que termina la jugada
        if t[victima].lower() != OTRO[color] or victima in comidas:
            continue
        x, y = x + df, y + dc
        while _dentro(x, y) and t[x * 8 + y] == ".":
            yield victima, x * 8 + y
            if not dama:
                break
            x, y = x + df, y + dc


def _cadenas(t, pos, pieza, camino, comidas):
    seguido = False
    for victima, destino in _saltos(t, pos, pieza, comidas):
        seguido = True
        yield from _cadenas(t, destino, pieza, camino + [destino], comidas + [victima])
    if not seguido and comidas:
        yield {"camino": camino, "comidas": comidas}


def _separadas(t, turno):
    """(capturas con su cadena completa, movimientos sin comer)."""
    capturas, simples = [], []
    for pos, pieza in enumerate(t):
        if pieza.lower() != turno:
            continue
        libre = t[:pos] + "." + t[pos + 1:]  # la ficha que mueve deja su casilla
        capturas.extend(_cadenas(libre, pos, pieza, [pos], []))
        f, c = divmod(pos, 8)
        for df, dc in DIAGONALES:
            if pieza.islower() and df != AVANCE[turno]:
                continue
            x, y = f + df, c + dc
            while _dentro(x, y) and t[x * 8 + y] == ".":
                simples.append({"camino": [pos, x * 8 + y], "comidas": []})
                if pieza.islower():
                    break
                x, y = x + df, y + dc
    return capturas, simples


def jugadas(t, turno):
    """Jugadas correctas: si se puede comer, solo las capturas. Es lo que juega la máquina."""
    capturas, simples = _separadas(t, turno)
    return capturas or simples


def permitidas(t, turno):
    """Lo que puede hacer una persona: también mover sin comer, a riesgo del soplo."""
    capturas, simples = _separadas(t, turno)
    return capturas + simples


def soplada(t, turno, jugada):
    """Casilla (tras mover) de la ficha que se sopla por no comer, o None.

    Siempre una que tenía que comer. Se sopla otra distinta de la movida; solo
    si la movida era la única que podía comer se pierde esa. Entre varias, la
    que más podía comer (a igualdad, una dama).
    """
    capturas, _ = _separadas(t, turno)
    if jugada["comidas"] or not capturas:
        return None
    origen = jugada["camino"][0]
    otras = [m for m in capturas if m["camino"][0] != origen]
    if not otras:
        return jugada["camino"][-1]
    peor = max(otras, key=lambda m: (len(m["comidas"]), t[m["camino"][0]].isupper()))
    return peor["camino"][0]


def aplicar(t, jugada):
    t = list(t)
    origen, destino = jugada["camino"][0], jugada["camino"][-1]
    pieza = t[origen]
    t[origen] = "."
    for v in jugada["comidas"]:
        t[v] = "."
    if pieza.islower() and destino // 8 == (0 if pieza == "b" else 7):
        pieza = pieza.upper()
    t[destino] = pieza
    return "".join(t)


def rostros_de(t):
    """Número (letra a-l) de cada ficha, para que conserve su dibujo al moverse."""
    usados = {"b": 0, "n": 0}
    r = ["."] * 64
    for pos, p in enumerate(t):
        if p != ".":
            r[pos] = "abcdefghijkl"[usados[p.lower()] % 12]
            usados[p.lower()] += 1
    return "".join(r)


def trasladar(rostros, jugada):
    r = list(rostros)
    origen, destino = jugada["camino"][0], jugada["camino"][-1]
    cara, r[origen] = r[origen], "."
    for v in jugada["comidas"]:
        r[v] = "."
    r[destino] = cara
    return "".join(r)


# ---------------------------------------------------------------- máquina

class _SinTiempo(Exception):
    pass


def evaluar(t, turno):
    """Ventaja del que mueve, en centésimas de peón."""
    total = 0
    for pos, p in enumerate(t):
        if p == ".":
            continue
        f, c = divmod(pos, 8)
        color = p.lower()
        if p.isupper():
            v = 330 + (12 if f == c else 0)  # la diagonal larga manda
        else:
            avance = 7 - f if color == "b" else f
            v = 100 + avance * 4 + (8 if avance == 0 else 0) + (3 if 1 < c < 6 else 0)
        total += v if color == turno else -v
    return total


def _buscar(t, turno, prof, alfa, beta, fin, nivel):
    if time.monotonic() > fin:
        raise _SinTiempo
    movs = jugadas(t, turno)
    if not movs:
        return -100000 + nivel
    # con capturas pendientes se sigue mirando para no cortar a mitad de un cambio
    if prof <= 0 and not movs[0]["comidas"]:
        return evaluar(t, turno)
    for m in movs:
        v = -_buscar(aplicar(t, m), OTRO[turno], prof - 1, -beta, -alfa, fin, nivel + 1)
        if v >= beta:
            return v
        alfa = max(alfa, v)
    return alfa


def elegir(t, turno, nivel=2, vistas=()):
    """Mejor jugada encontrada dentro del tiempo del nivel."""
    movs = jugadas(t, turno)
    if len(movs) < 2:
        return movs[0] if movs else None
    random.shuffle(movs)
    profundidad, segundos = NIVELES[nivel]
    fin = time.monotonic() + segundos
    mejor = movs[0]
    try:
        for prof in range(1, profundidad + 1):
            notas = []
            alfa = -10 ** 9
            for m in movs:
                nuevo = aplicar(t, m)
                v = -_buscar(nuevo, OTRO[turno], prof - 1, -10 ** 9, -alfa, fin, 1)
                if nuevo + OTRO[turno] in vistas and v > 0:
                    v //= 4  # si va ganando, que no dé vueltas hasta las tablas
                notas.append((v, m))
                alfa = max(alfa, v)
            notas.sort(key=lambda n: n[0], reverse=True)  # estable: gana la primera
            movs = [m for _, m in notas]
            mejor = movs[0]
    except _SinTiempo:
        pass
    return mejor


# ---------------------------------------------------------------- partida

class Partida:
    def __init__(self, modo="maquina", color="b", nivel=2, limite=25, tablero=None, turno="b"):
        self.modo, self.color, self.nivel, self.limite = modo, color, nivel, limite
        self.tablero, self.turno = tablero or inicial(), turno
        self.quietas = 0  # medias jugadas seguidas con solo damas y sin comer
        self.rostros = rostros_de(self.tablero)
        self.vistas = [self.tablero + self.turno]
        self.pasado = []  # para deshacer
        self.ultima = None
        self.resultado = None  # {"ganador": "b"|"n"|None, "motivo": str}
        self._comprobar()

    def _comprobar(self):
        anterior = OTRO[self.turno]
        if not any(p.lower() == anterior for p in self.tablero):  # le han soplado la última
            self.resultado = {"ganador": self.turno, "motivo": "sin fichas"}
        elif not jugadas(self.tablero, self.turno):
            quedan = any(p.lower() == self.turno for p in self.tablero)
            self.resultado = {"ganador": OTRO[self.turno],
                              "motivo": "bloqueo" if quedan else "sin fichas"}
        elif self.vistas.count(self.tablero + self.turno) >= 3:
            self.resultado = {"ganador": None, "motivo": "posición repetida tres veces"}
        elif self.quietas >= 2 * self.limite:
            self.resultado = {"ganador": None,
                              "motivo": f"{self.limite} jugadas solo de damas sin comer"}

    def mover(self, camino):
        if self.resultado:
            raise ValueError("la partida ha terminado")
        jugada = next((m for m in permitidas(self.tablero, self.turno) if m["camino"] == camino), None)
        if not jugada:
            raise ValueError("jugada no válida")
        self.pasado.append([self.tablero, self.turno, self.quietas, self.ultima, self.rostros])
        solo_damas = not any(p in self.tablero for p in "bn")
        sopla = soplada(self.tablero, self.turno, jugada)
        quieta = solo_damas and not jugada["comidas"] and sopla is None
        self.quietas = self.quietas + 1 if quieta else 0
        self.tablero = aplicar(self.tablero, jugada)
        self.rostros = trasladar(self.rostros, jugada)
        if sopla is not None:
            self.tablero = self.tablero[:sopla] + "." + self.tablero[sopla + 1:]
            self.rostros = self.rostros[:sopla] + "." + self.rostros[sopla + 1:]
            jugada = {**jugada, "soplada": sopla}
        self.turno = OTRO[self.turno]
        self.ultima = jugada
        self.vistas.append(self.tablero + self.turno)
        self._comprobar()
        return jugada

    def mover_maquina(self):
        if self.modo != "maquina" or self.turno == self.color or self.resultado:
            raise ValueError("no le toca a la máquina")
        return self.mover(elegir(self.tablero, self.turno, self.nivel, set(self.vistas))["camino"])

    def _se_puede_deshacer(self):
        # contra la máquina solo cuentan los turnos propios
        return any(self.modo != "maquina" or p[1] == self.color for p in self.pasado)

    def deshacer(self):
        """Contra la máquina retrocede hasta tu turno anterior."""
        if not self._se_puede_deshacer():
            return
        while True:
            self.tablero, self.turno, self.quietas, self.ultima, *cara = self.pasado.pop()
            # las partidas guardadas con la versión 1.0 no traen los rostros
            self.rostros = cara[0] if cara else rostros_de(self.tablero)
            self.vistas.pop()
            self.resultado = None
            if self.modo != "maquina" or self.turno == self.color:
                return

    def pedir_tablas(self):
        """A dos jugadores la interfaz ya ha preguntado al rival. La máquina
        solo acepta si no se ve con ventaja."""
        if self.resultado:
            return False
        if self.modo == "maquina" and evaluar(self.tablero, OTRO[self.color]) > 0:
            return False
        self.resultado = {"ganador": None, "motivo": "de mutuo acuerdo"}
        return True

    def estado(self):
        return {"modo": self.modo, "color": self.color, "nivel": self.nivel,
                "limite": self.limite, "tablero": self.tablero, "turno": self.turno,
                "rostros": self.rostros,
                "ultima": self.ultima, "resultado": self.resultado,
                "jugadas": [] if self.resultado else permitidas(self.tablero, self.turno),
                "puedeDeshacer": self._se_puede_deshacer()}


# ---------------------------------------------------------------- puente con la interfaz

AJUSTES = {"tema": "clasicas", "sonido": True, "completa": False,
           "modo": "maquina", "color": "b", "nivel": 2, "limite": 25, "giro": 0}

_partida = None
_fichero = None
_ajustes = dict(AJUSTES)


def iniciar(fichero):
    global _fichero, _partida, _ajustes
    _fichero, _partida, _ajustes = fichero, None, dict(AJUSTES)
    if not fichero:
        return
    try:
        with open(_ruta_ajustes(), encoding="utf-8") as f:
            _ajustes.update(json.load(f))
    except (OSError, ValueError):
        pass
    try:
        with open(fichero, encoding="utf-8") as f:
            datos = json.load(f)
        p = Partida()
        p.__dict__.update(datos)
        if "rostros" not in datos:
            p.rostros = rostros_de(p.tablero)
        _partida = p
    except (OSError, ValueError):
        pass


def _ruta_ajustes():
    return os.path.join(os.path.dirname(_fichero), "ajustes.json")


def _escribir(ruta, datos):
    with open(ruta + ".tmp", "w", encoding="utf-8") as f:
        json.dump(datos, f)
    os.replace(ruta + ".tmp", ruta)


def _guardar():
    if _fichero and _partida:
        _escribir(_fichero, _partida.__dict__)


def llamar(nombre, args="{}"):
    global _partida
    a = json.loads(args)
    extra = {}
    if nombre == "ajustes":
        _ajustes.update({k: v for k, v in a.items() if k in AJUSTES})
        if _fichero:
            _escribir(_ruta_ajustes(), _ajustes)
        return json.dumps({"ajustes": _ajustes})
    if nombre == "estado":
        extra["ajustes"] = _ajustes
    try:
        if nombre == "nueva":
            _partida = Partida(a["modo"], a["color"], int(a["nivel"]), int(a["limite"]))
        elif _partida is None:
            return json.dumps({"partida": None, **extra})
        elif nombre == "mover":
            _partida.mover(a["camino"])
        elif nombre == "maquina":
            _partida.mover_maquina()
        elif nombre == "deshacer":
            _partida.deshacer()
        elif nombre == "tablas":
            extra["aceptadas"] = _partida.pedir_tablas()
        if nombre != "estado":
            _guardar()
    except ValueError as e:
        extra["error"] = str(e)
    return json.dumps({"partida": _partida.estado(), **extra})
