// Discord Rich Presence: muestra en tu perfil de Discord que estás jugando River Haxball (y el marcador).
// Habla con la app de Discord abierta en la misma PC por su "pipe" local. No usa token ni cuenta: solo el
// "Application ID" de una aplicación de Discord (es público, no es secreto).
const net = require("net");
const path = require("path");

const OP_HANDSHAKE = 0, OP_FRAME = 1, OP_CLOSE = 2;

function rutaPipe(i) {
  if (process.platform === "win32") return `\\\\?\\pipe\\discord-ipc-${i}`;
  const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || "/tmp";
  return path.join(base, `discord-ipc-${i}`);
}

function empaquetar(op, datos) {
  const cuerpo = Buffer.from(JSON.stringify(datos), "utf8");
  const cabeza = Buffer.alloc(8);
  cabeza.writeInt32LE(op, 0);
  cabeza.writeInt32LE(cuerpo.length, 4);
  return Buffer.concat([cabeza, cuerpo]);
}

class Presencia {
  constructor(alCambiar) {
    this.alCambiar = alCambiar || (() => {});  // avisa "conectado" / "sin discord" / "apagado" a la interfaz
    this.clientId = null;
    this.socket = null;
    this.listo = false;
    this.actividad = null;
    this.ultimoEnvio = 0;
    this.pendiente = null;
    this.reintento = null;
  }

  configurar(clientId, prendida) {
    const id = String(clientId || "").trim();
    if (!prendida || !/^\d{15,22}$/.test(id)) {
      this.cerrar();
      this.alCambiar(prendida ? "falta-id" : "apagado");
      return;
    }
    if (id === this.clientId && this.socket) return;
    this.cerrar();
    this.clientId = id;
    this.conectar(0);
  }

  conectar(i) {
    if (!this.clientId) return;
    if (i > 9) {  // Discord no está abierto: probar de nuevo en un rato
      this.alCambiar("sin-discord");
      this.reintento = setTimeout(() => this.conectar(0), 20000);
      return;
    }
    const s = net.createConnection(rutaPipe(i));
    let buffer = Buffer.alloc(0);
    s.once("connect", () => {
      this.socket = s;
      s.write(empaquetar(OP_HANDSHAKE, { v: 1, client_id: this.clientId }));
    });
    s.on("data", (d) => {
      buffer = Buffer.concat([buffer, d]);
      while (buffer.length >= 8) {
        const op = buffer.readInt32LE(0), largo = buffer.readInt32LE(4);
        if (buffer.length < 8 + largo) break;
        let msg = {};
        try { msg = JSON.parse(buffer.subarray(8, 8 + largo).toString("utf8")); } catch { /* ignorar */ }
        buffer = buffer.subarray(8 + largo);
        if (op === OP_FRAME && msg.evt === "READY") {
          this.listo = true;
          this.alCambiar("conectado");
          this.enviar(true);
        } else if (op === OP_FRAME && msg.evt === "ERROR") {
          this.alCambiar("error:" + (msg.data?.message || "Discord rechazó la presencia"));
        } else if (op === OP_CLOSE) {
          this.alCambiar("error:" + (msg.message || "Discord cerró la conexión (¿el Application ID está bien?)"));
        }
      }
    });
    s.on("error", () => { if (!this.socket) this.conectar(i + 1); });
    s.on("close", () => {
      const estaba = this.socket === s;
      if (estaba) { this.socket = null; this.listo = false; }
      if (estaba && this.clientId) {
        this.alCambiar("sin-discord");
        this.reintento = setTimeout(() => this.conectar(0), 15000);
      }
    });
  }

  poner(actividad) {
    this.actividad = actividad;
    this.enviar(false);
  }

  enviar(ya) {
    if (!this.listo || !this.socket) return;
    // Discord deja cambiar la presencia unas 5 veces cada 20 s: se manda como mucho cada 4 s
    const espera = ya ? 0 : Math.max(0, this.ultimoEnvio + 4000 - Date.now());
    clearTimeout(this.pendiente);
    this.pendiente = setTimeout(() => {
      if (!this.listo || !this.socket) return;
      this.ultimoEnvio = Date.now();
      this.socket.write(empaquetar(OP_FRAME, {
        cmd: "SET_ACTIVITY", nonce: `${Date.now()}-${Math.random()}`,
        args: { pid: process.pid, activity: this.actividad || undefined },
      }));
    }, espera);
  }

  cerrar() {
    clearTimeout(this.reintento);
    clearTimeout(this.pendiente);
    this.clientId = null;
    this.listo = false;
    if (this.socket) { try { this.socket.destroy(); } catch { /* ya estaba cerrado */ } }
    this.socket = null;
  }
}

// Lo que se ve en tu perfil. El botón para entrar a la sala sólo va si lo prendiste, y nunca si la sala que creaste tiene contraseña.
function actividadDe(partido, ajustes, pagina) {
  const club = [{ label: "Página del club", url: pagina }, { label: "Sumate a River", url: `${pagina}/#sumate` }];
  const base = { assets: { large_image: `${pagina}/img/river-haxball.png`, large_text: "River Haxball · River Camp #5" }, buttons: club };
  if (!partido.enSala) return { ...base, details: "Buscando sala" };
  const equipo = { rojo: "Rojo", azul: "Azul" }[partido.equipo], hayPartido = partido.rojo + partido.azul > 0 || equipo;
  const unirse = ajustes.discordUnirse === true && !partido.conClave && /^[\w-]{6,30}$/.test(partido.codigo || "");
  return {
    ...base,
    // Discord muestra dos botones como mucho
    buttons: unirse ? [{ label: "Entrar a la sala", url: `https://www.haxball.com/play?c=${partido.codigo}` }, club[1]] : club,
    details: (ajustes.discordMostrarSala && partido.nombre ? partido.nombre : "En una sala de Haxball").slice(0, 120).padEnd(2, " "),
    state: hayPartido ? `Rojo ${partido.rojo} - ${partido.azul} Azul${equipo ? ` · juega en ${equipo}` : ""}` : "Esperando el partido",
    timestamps: { start: partido.desde },
  };
}

module.exports = { Presencia, actividadDe };
