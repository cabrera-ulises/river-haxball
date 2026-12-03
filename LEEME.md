# River Haxball

Haxball **oficial** adentro de una app, con una barra de River arriba. El juego no se toca: las salas,
el clic en tu nick y el cartel del medio para la SS quedan igual que en Haxball normal.

## Qué tiene

- **VOS** al lado de tu nick en la lista de la sala, sin tapar el clic (el cartel de la SS sigue saliendo igual).
- **Hinchada**: tus canciones, con play/pausa, siguiente y volumen. Si mete tu equipo, suena una canción de gol
  y aparece «¡GOL DE RIVER!» en la barra (se puede apagar en Ajustes).
- **River Bot**: el punto de color dice cómo anda; desde ahí lo prendés, reiniciás o apagás.
  Si la app de River Bot no está abierta, «Prender» la abre (la primera vez te pregunta dónde está la carpeta del bot).
- **Links de salas**: pegás el link (o el código) y entrás. «Salas» vuelve a la lista.
- Atajos: **F7** pausa · **F8** siguiente · **F9** canción de gol · **F11** pantalla completa.
- Los links de afuera (Discord, YouTube...) se abren en tu navegador.

## Instalarla

1. Hace falta **Node.js** (ya lo tenés por el analizador de recs).
2. Doble clic en **`armar_app.bat`**. La primera vez baja Electron y tarda unos minutos.
3. En `dist` queda **`River Haxball Setup 1.0.0.exe`**: instalalo y te deja el acceso directo en el escritorio.
   Windows puede decir "protegió su PC" porque no está firmada: «Más información» → «Ejecutar de todas formas».

Para probar cambios sin instalar: `probar_app.bat`.

## Las canciones

Van en **Documentos\River Haxball\canciones** (Ajustes → «Abrir la carpeta de canciones»).
mp3, ogg, wav o m4a. Las que empiezan con **gol** (por ejemplo `gol-river.mp3`) son las de gol.
Después de poner canciones nuevas: Ajustes → «Volver a leer las canciones».

## Si el VOS o el gol no andan

Haxball puede cambiar su pantalla en alguna actualización. Primero probá escribir tu nick en
Ajustes → «Mi nick». Si sigue sin andar: Ajustes → «Guardar diagnóstico», y pasá el archivo
`diagnostico.html` que aparece en Documentos\River Haxball (tiene cómo está armada la pantalla de la sala).

## Qué no hace (a propósito)

Nada que te dé ventaja en el juego (macros de jugadas, cambiar la física, etc.): es trampa y los hosts banean.
