// !ss: deja la pantalla lista para la captura de la firma. Discord a la izquierda con tu perfil abierto, la app a la derecha
// con la sala y el cartel de tu nick, y la barra de Windows (con la hora) a la vista. La captura la sacás vos.
"use strict";
const { spawn } = require("child_process");

// dónde va cada ventana. Discord no baja de 940 de ancho: en pantallas chicas la app lo tapa un poco del lado derecho.
function repartir({ x, y, width, height }) {
  const discord = Math.min(width, Math.max(940, Math.round(width * 0.48)));
  const app = Math.max(Math.min(width, 720), width - discord);
  return { discord: { x, y, width: discord, height }, app: { x: x + width - app, y, width: app, height } };
}

// Discord es otro programa: moverlo se le pide a Windows. Se manda por la entrada, sin archivos ni nada instalado.
const entero = (n) => String(Math.round(Number(n)) || 0);
function guion({ programas, mover, volver }) {
  const lista = programas.map((p) => `'${String(p).replace(/[^\w-]/g, "")}'`).join(",");
  return `$ErrorActionPreference='Stop'
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public struct R{public int l,t,r,b;}public class V{[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int t,uint f);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int n);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern bool IsZoomed(IntPtr h);[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);}'
[void][V]::SetProcessDPIAware()
$p=$null
for($i=0;$i -lt 12 -and -not $p;$i++){$p=Get-Process -Name ${lista} -ErrorAction SilentlyContinue|Where-Object{$_.MainWindowHandle -ne 0}|Select-Object -First 1;if(-not $p){Start-Sleep -Milliseconds 400}}
if(-not $p){Write-Output '{"ok":false}';exit}
$h=$p.MainWindowHandle
$max=[V]::IsZoomed($h);$min=[V]::IsIconic($h)
if($max -or $min){[void][V]::ShowWindow($h,9);Start-Sleep -Milliseconds 150}
$r=New-Object R;[void][V]::GetWindowRect($h,[ref]$r)
[void][V]::SetWindowPos($h,[IntPtr]::Zero,${entero(mover.x)},${entero(mover.y)},${entero(mover.width)},${entero(mover.height)},0x0040)
${volver?.maximizada ? "[void][V]::ShowWindow($h,3)" : ""}
$n=New-Object R;[void][V]::GetWindowRect($h,[ref]$n)
Write-Output (@{ok=$true;maximizada=$max;x=$r.l;y=$r.t;width=($r.r-$r.l);height=($r.b-$r.t);ahora=@{x=$n.l;y=$n.t;width=($n.r-$n.l);height=($n.b-$n.t)}}|ConvertTo-Json -Compress)
`;
}
function pedirWindows(texto, ms = 15000) {
  return new Promise((listo) => {
    let salida = "", h;
    try { h = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "-"], { windowsHide: true }); } catch { return listo({ ok: false }); }
    const t = setTimeout(() => { try { h.kill(); } catch { /* ya terminó */ } listo({ ok: false }); }, ms);
    h.on("error", () => { clearTimeout(t); listo({ ok: false }); });
    h.stdout.on("data", (d) => { salida += d; });
    h.on("exit", () => { clearTimeout(t); try { listo(JSON.parse(salida.trim().split(/\r?\n/).pop())); } catch { listo({ ok: false }); } });
    h.stdin.end(texto + "\n");
  });
}
const moverPrograma = (programas, mover, volver) => (process.platform === "win32" ? pedirWindows(guion({ programas, mover, volver })) : Promise.resolve({ ok: false }));
// la foto de una pantalla entera, en su tamaño real (con la barra de Windows y la hora)
async function sacarFoto(capturador, p) {
  const fuentes = await capturador.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(p.size.width * p.scaleFactor), height: Math.round(p.size.height * p.scaleFactor) } });
  const foto = (fuentes.find((x) => x.display_id === String(p.id)) || (fuentes.length === 1 ? fuentes[0] : null))?.thumbnail;
  return foto && !foto.isEmpty() ? foto : null;
}
module.exports = { sacarFoto, repartir, guion, moverPrograma, DISCORD: ["Discord", "DiscordPTB", "DiscordCanary"] };
