'use strict';
/* Wax — the interface in Spanish. The code writes the interface in English; with Spanish on,
   every text that appears on screen (and its tooltip) is looked up here and replaced, so
   menus, views, dialogs and messages change without touching each one. What isn't in the
   list stays in English. Song, album, artist and playlist names are never translated.
   Loaded last. */

const ES = {
  // Sidebar and window
  'Browse': 'Explorar', 'Radio': 'Radio', 'Your Music': 'Tu música', 'Songs': 'Canciones', 'Albums': 'Álbumes', 'Artists': 'Artistas',
  'Local Files': 'Archivos locales', 'Recently Played': 'Escuchado recientemente', 'Playlists': 'Listas', 'New Playlist': 'Nueva lista',
  'Your Favorites': 'Tus favoritos', 'Your Stats': 'Tus estadísticas', 'Genres': 'Géneros', 'Genres & Moods': 'Géneros y estados de ánimo',
  'New Releases': 'Novedades', 'Overview': 'Inicio', 'Menu': 'Menú', 'Back': 'Atrás', 'Forward': 'Adelante', 'Minimize': 'Minimizar',
  'Maximize': 'Maximizar', 'Restore': 'Restaurar', 'Close': 'Cerrar', 'Drag to change the width': 'Arrastra para cambiar el ancho',
  'Expand the sidebar': 'Expandir la barra lateral', 'Collapse the sidebar': 'Contraer la barra lateral', 'Search': 'Buscar',
  'Search your music': 'Busca en tu música', 'Folders': 'Carpetas', 'Smart playlist': 'Lista inteligente', 'Playlist': 'Lista',
  'Album': 'Álbum', 'Artist': 'Artista', 'Genre': 'Género', 'Created by': 'Creada por', 'You': 'Tú', 'Library': 'Biblioteca',
  // Player bar
  'Play': 'Reproducir', 'Pause': 'Pausa', 'Next': 'Siguiente', 'Previous': 'Anterior', 'Shuffle': 'Aleatorio', 'Repeat': 'Repetir',
  'Repeat one': 'Repetir una', 'Lyrics': 'Letra', 'Play queue': 'Cola de reproducción', 'Play Queue': 'Cola de reproducción',
  'Mute': 'Silenciar', 'Volume': 'Volumen', 'Favorite': 'Favorito', 'Listen Together': 'Escuchar juntos', 'Sleep timer': 'Temporizador',
  'Playback speed': 'Velocidad de reproducción', 'Play on a TV or speaker': 'Reproducir en una TV o parlante', 'Equalizer': 'Ecualizador',
  'Mini player': 'Minirreproductor', 'Now playing (full screen)': 'Reproduciendo ahora (pantalla completa)', 'Now playing': 'Reproduciendo ahora',
  'Shrink cover art': 'Achicar la portada', 'Enlarge cover art': 'Agrandar la portada', 'Signal path': 'Recorrido de la señal',
  'Visualizer': 'Visualizador', 'Album and artist pictures in turn': 'Fotos del álbum y del artista por turnos', 'Close (Esc)': 'Cerrar (Esc)',
  'Next up': 'A continuación', 'Next in queue': 'Siguiente en la cola', 'Clear': 'Vaciar', 'Nothing for now.': 'Nada por ahora.',
  // Views
  'Recently played': 'Escuchado recientemente', 'Recently added': 'Agregado recientemente', 'Rediscover': 'Redescubrir', 'See all': 'Ver todo',
  'Pick an artist and Wax shuffles all of their songs.': 'Elige un artista y Wax mezcla todas sus canciones.', 'Artist radio': 'Radio del artista',
  "You haven't played anything yet.": 'Todavía no escuchaste nada.', 'Music folders': 'Carpetas de música', 'No folders': 'No hay carpetas',
  'Your library is empty': 'Tu biblioteca está vacía', 'Add a folder with your music to start listening.': 'Agrega una carpeta con tu música para empezar a escuchar.',
  'Add folder': 'Agregar carpeta', 'Not found': 'No encontrado', 'The folder may no longer be in your library.': 'Puede que la carpeta ya no esté en tu biblioteca.',
  'No songs match for now': 'Por ahora ninguna canción coincide', 'The playlist fills itself as songs match its rule.': 'La lista se llena sola a medida que las canciones cumplen su regla.',
  "It's a bit empty here": 'Esto está un poco vacío', 'Check the spelling or try different keywords.': 'Revisa la ortografía o prueba con otras palabras.',
  'Search with filters': 'Buscar con filtros', 'Search results for': 'Resultados de búsqueda para', 'No genres': 'No hay géneros',
  'No favorites yet': 'Todavía no hay favoritos', 'No data yet': 'Todavía no hay datos', 'listening time': 'tiempo escuchado', 'plays': 'reproducciones',
  'artists': 'artistas', 'different songs': 'canciones distintas', 'On this day': 'Un día como hoy', 'Last year': 'Último año', 'Last month': 'Último mes',
  'All time': 'Siempre', 'Your top artists': 'Tus artistas más escuchados', 'Your top songs': 'Tus canciones más escuchadas',
  'Your top albums': 'Tus álbumes más escuchados', 'When do you listen?': '¿Cuándo escuchas música?', 'Popular': 'Populares',
  'In your library': 'En tu biblioteca', 'Upcoming': 'Próximamente', 'Nothing new': 'Nada nuevo', 'Singles': 'Sencillos', 'Credits': 'Créditos',
  'Duplicates': 'Duplicados', 'No duplicates': 'No hay duplicados', 'Every song in your library appears only once.': 'Cada canción de tu biblioteca aparece una sola vez.',
  'Library check': 'Revisión de la biblioteca', 'All good.': 'Todo bien.', 'Play your top songs': 'Reproducir tus canciones más escuchadas',
  'Save as playlist': 'Guardar como lista', 'You listened for': 'Escuchaste durante', 'minutes': 'minutos', 'Your top artist': 'Tu artista principal',
  'Top artists': 'Artistas principales', 'Top songs': 'Canciones principales', 'Top genres': 'Géneros principales', 'Album of the year': 'Álbum del año',
  'Your biggest month': 'Tu mes con más música', "You're a": 'Eres', 'Longest streak': 'Racha más larga', 'days in a row': 'días seguidos',
  'New to you': 'Nuevo para ti', 'Night owl': 'Ave nocturna', 'Early bird': 'Madrugador', 'Daytime listener': 'Oyente diurno', 'Evening listener': 'Oyente nocturno',
  'Most of your music happens after dark.': 'La mayor parte de tu música suena de noche.', 'You start the day with music.': 'Empiezas el día con música.',
  'Music keeps your days going.': 'La música te acompaña todo el día.', 'Music is how you wind down.': 'La música es tu forma de relajarte.',
  'January': 'Enero', 'February': 'Febrero', 'March': 'Marzo', 'April': 'Abril', 'May': 'Mayo', 'June': 'Junio', 'July': 'Julio', 'August': 'Agosto',
  'September': 'Septiembre', 'October': 'Octubre', 'November': 'Noviembre', 'December': 'Diciembre',
  // Table headers and sorting
  'Title': 'Título', 'Rating': 'Puntaje', 'Length': 'Duración', 'Year': 'Año', 'Date added': 'Fecha de agregado', 'Added': 'Agregado', 'Filter': 'Filtrar',
  'Key': 'Tonalidad', 'Recently liked': 'Favoritos recientes', 'Most albums': 'Más álbumes', 'Most songs': 'Más canciones', 'Most played': 'Más escuchados',
  'Playlist order': 'Orden de la lista', 'Reverse the order': 'Invertir el orden', 'Library order': 'Orden de la biblioteca', 'Random': 'Aleatorio',
  'Highest rated': 'Mejor calificadas', 'Newest first': 'Más nuevas primero', 'Oldest first': 'Más viejas primero', 'Top rated': 'Mejor calificadas',
  'Never played': 'Nunca escuchadas', 'Lossless': 'Sin pérdida', 'Long songs': 'Canciones largas', 'All': 'Todo',
  // Menus
  'More': 'Más', 'New playlist…': 'Nueva lista…', 'New playlist': 'Nueva lista', 'Add to queue': 'Agregar a la cola', 'Added to the queue': 'Agregado a la cola',
  'Remove from Your Favorites': 'Quitar de Tus favoritos', 'Add to Your Favorites': 'Agregar a Tus favoritos', 'Removed from Your Favorites': 'Quitado de Tus favoritos',
  'Added to Your Favorites': 'Agregado a Tus favoritos', 'Go to song radio': 'Ir a la radio de la canción', 'Go to artist': 'Ir al artista', 'Go to album': 'Ir al álbum',
  'Add to playlist': 'Agregar a una lista', 'Rate': 'Calificar', 'Clear rating': 'Quitar calificación', 'Remove from this playlist': 'Quitar de esta lista',
  'Remove from queue': 'Quitar de la cola', 'Edit info…': 'Editar información…', 'Organize files…': 'Organizar archivos…', 'Rename files from tags…': 'Renombrar archivos desde las etiquetas…',
  'Download lyrics…': 'Descargar letras…', 'Sync lyrics…': 'Sincronizar letra…', 'Show credits': 'Ver créditos', 'Tags from file name…': 'Etiquetas desde el nombre del archivo…',
  'Fix capitalization…': 'Corregir mayúsculas…', 'Copy to folder…': 'Copiar a una carpeta…', 'Copy file path': 'Copiar la ruta del archivo', 'Path copied': 'Ruta copiada',
  'Album added to the queue': 'Álbum agregado a la cola', 'Edit album info…': 'Editar información del álbum…', 'Find album info online…': 'Buscar información del álbum en internet…', 'Album info': 'Información del álbum',
  'Choose the release': 'Elige la edición', 'Other releases': 'Otras ediciones', 'Online info': 'Información en línea', 'Discogs (optional)': 'Discogs (opcional)', 'Personal token': 'Token personal',
  'Album info, covers, credits and new releases come from MusicBrainz, Deezer and Apple Music at once, so when one of them is down the others answer.': 'La información de álbumes, portadas, créditos y novedades viene de MusicBrainz, Deezer y Apple Music a la vez: si uno no responde, responden los otros.',
  'Change cover…': 'Cambiar portada…', 'Embed cover in the files': 'Incrustar la portada en los archivos', 'Playlist added to the queue': 'Lista agregada a la cola',
  'Edit details…': 'Editar detalles…', 'Edit rule…': 'Editar regla…', 'Shuffle again': 'Mezclar de nuevo', 'Keep as a normal playlist': 'Conservar como lista normal',
  'Rename': 'Renombrar', 'Move to folder': 'Mover a una carpeta', 'Out of the folder': 'Fuera de la carpeta', 'New folder…': 'Nueva carpeta…', 'New folder': 'Nueva carpeta',
  'Export as M3U…': 'Exportar como M3U…', 'Delete': 'Eliminar', 'Create': 'Crear', 'Name': 'Nombre', 'Create playlist': 'Crear lista', 'Rename playlist': 'Renombrar lista',
  'Save': 'Guardar', 'Delete playlist?': '¿Eliminar la lista?', 'Scanning your music…': 'Escaneando tu música…', 'New smart playlist…': 'Nueva lista inteligente…',
  'Add music folder…': 'Agregar carpeta de música…', 'New playlist folder': 'Nueva carpeta de listas', 'Find duplicates': 'Buscar duplicados',
  'Import Spotify playlists…': 'Importar listas de Spotify…', 'Import from iTunes or MusicBee…': 'Importar desde iTunes o MusicBee…', 'Sync a device…': 'Sincronizar un dispositivo…',
  'Settings': 'Configuración', 'Exit': 'Salir', 'Refresh library': 'Actualizar la biblioteca', 'Show in Explorer': 'Mostrar en el Explorador', 'Remove folder': 'Quitar carpeta',
  'Play folder': 'Reproducir carpeta', 'Folder added to the queue': 'Carpeta agregada a la cola', 'Move to the Recycle Bin': 'Mover a la Papelera',
  'Play radio': 'Reproducir radio', 'Change photo…': 'Cambiar foto…', 'Choose an image': 'Elige una imagen', 'Edit info': 'Editar información',
  'Folder name': 'Nombre de la carpeta', 'Rename folder': 'Renombrar carpeta', 'Delete folder': 'Eliminar carpeta', 'Delete folder?': '¿Eliminar la carpeta?',
  // Common buttons
  'Cancel': 'Cancelar', 'Done': 'Listo', 'OK': 'Aceptar', 'Remove': 'Quitar', 'Open': 'Abrir', 'Choose…': 'Elegir…', 'Choose a folder…': 'Elige una carpeta…',
  'Copy': 'Copiar', 'Copied': 'Copiado', 'Import': 'Importar', 'Import…': 'Importar…', 'Download': 'Descargar', 'Download…': 'Descargar…', 'Install': 'Instalar',
  'Later': 'Más tarde', 'Undo': 'Deshacer', 'Restart': 'Reiniciar', 'Try again': 'Reintentar', 'Got it': 'Entendido', 'Search again': 'Buscar de nuevo',
  'Add': 'Agregar', 'Send': 'Enviar', 'Sent': 'Enviado', 'Join': 'Unirse', 'Stay': 'Quedarse', 'Leave': 'Salir', 'Discard': 'Descartar', 'Reset': 'Restablecer',
  'Manage': 'Administrar', 'Clean': 'Limpiar', 'Disconnect': 'Desconectar', 'Connect': 'Conectar', 'Update': 'Actualizar', 'Find': 'Buscar', 'Replace': 'Reemplazar',
  'Replace with': 'Reemplazar con', 'Value': 'Valor', 'Fields': 'Campos', 'None.': 'Ninguno.', 'Sync': 'Sincronizar', 'Sync…': 'Sincronizar…', 'Cancelled': 'Cancelado',
  'Wait for the current task to finish (bottom right)': 'Espera a que termine la tarea actual (abajo a la derecha)', 'Nothing found': 'No se encontró nada',
  'Nothing found.': 'No se encontró nada.', 'Nothing found in your music.': 'No se encontró nada en tu música.', 'Nothing yet': 'Nada todavía', 'Off': 'Apagado', 'On': 'Encendido',
  'Custom': 'Personalizado', 'Description': 'Descripción', 'Choose image': 'Elegir imagen', 'Remove image': 'Quitar imagen', 'Edit details': 'Editar detalles',
  'Add an optional description': 'Agrega una descripción opcional', 'Use this image': 'Usar esta imagen', 'Back to automatic': 'Volver a la automática',
  'Choose a file…': 'Elegir un archivo…', 'Cover changed': 'Portada cambiada', 'Photo changed': 'Foto cambiada', 'Back to the automatic image': 'Se volvió a la imagen automática',
  // Lyrics
  'Instrumental': 'Instrumental', 'This song has no lyrics. Enjoy the music.': 'Esta canción no tiene letra. Disfruta la música.',
  'Check your internet connection and try again.': 'Revisa tu conexión a internet y vuelve a intentarlo.', 'No local lyrics': 'No hay letra local', 'No lyrics found': 'No se encontró la letra',
  'Play a song to see its lyrics.': 'Reproduce una canción para ver su letra.', "These lyrics aren't synced.": 'Esta letra no está sincronizada.',
  'Write and sync lyrics…': 'Escribir y sincronizar la letra…', 'Sync or edit the lyrics': 'Sincronizar o editar la letra', 'Searching the lyrics…': 'Buscando la letra…',
  'Local': 'Local', 'Embed': 'Incrustar', 'Sync lyrics': 'Sincronizar letra', 'Edit text': 'Editar texto', 'Sync line': 'Sincronizar línea', 'Sync line ⏎': 'Sincronizar línea ⏎',
  'Play from here': 'Reproducir desde aquí', 'Insert a line below': 'Insertar una línea debajo', 'Remove the line': 'Quitar la línea', 'Save anyway': 'Guardar de todos modos',
  'Some lines have no time': 'Algunas líneas no tienen tiempo', 'That line has no time yet': 'Esa línea todavía no tiene tiempo',
  'Play the song first, then press Enter as each line starts': 'Reproduce la canción y presiona Enter cuando empieza cada línea',
  // Settings
  'Appearance': 'Apariencia', 'Language': 'Idioma', 'English or Spanish. Song, album and artist names stay as they are.': 'Inglés o español. Los nombres de canciones, álbumes y artistas no cambian.', 'Accent color': 'Color de acento', 'Buttons, progress bars and highlights.': 'Botones, barras de progreso y resaltados.',
  'Green': 'Verde', 'Blue': 'Azul', 'Purple': 'Violeta', 'Pink': 'Rosa', 'Red': 'Rojo', 'Orange': 'Naranja', 'Yellow': 'Amarillo', 'Teal': 'Turquesa',
  'Save ratings in the files': 'Guardar las calificaciones en los archivos', 'Detect new music automatically': 'Detectar música nueva automáticamente',
  'Adds whatever you copy, move or delete in your folders to the library, without refreshing by hand.': 'Agrega a la biblioteca lo que copies, muevas o borres en tus carpetas, sin actualizar a mano.',
  'Organize library…': 'Organizar la biblioteca…', 'Import M3U…': 'Importar M3U…', 'Import CSV…': 'Importar CSV…', 'Spotify playlists': 'Listas de Spotify',
  'iTunes and MusicBee': 'iTunes y MusicBee', 'Sync a device': 'Sincronizar un dispositivo',
  'Keep a phone, an SD card or a USB stick up to date with your playlists: only what changed is copied each time.': 'Mantén un teléfono, una tarjeta SD o un pendrive al día con tus listas: cada vez se copia solo lo que cambió.',
  'Import playlists from other players. To export: right-click a playlist.': 'Importa listas de otros reproductores. Para exportar: clic derecho en una lista.',
  'The same song in two formats or several copies.': 'La misma canción en dos formatos o en varias copias.',
  'Albums without a cover, songs without lyrics, year, track number or genre, and fixes for all of them.': 'Álbumes sin portada, canciones sin letra, año, número de pista o género, y cómo arreglarlos.',
  'Playback': 'Reproducción', 'Audio output': 'Salida de audio', 'Device': 'Dispositivo', 'Windows default': 'Predeterminado de Windows', 'Exclusive mode (WASAPI)': 'Modo exclusivo (WASAPI)',
  'Crossfade between songs': 'Fundido entre canciones', 'No crossfade (songs play back to back with no gaps)': 'Sin fundido (las canciones suenan seguidas, sin pausas)',
  'Also crossfade consecutive tracks of the same album': 'También fundir pistas seguidas del mismo álbum',
  'When off, live and concept albums play with no gaps and no fades.': 'Si está apagado, los álbumes en vivo y conceptuales suenan sin pausas ni fundidos.',
  'Normalize volume': 'Normalizar el volumen', 'Make every song play at a similar volume (ReplayGain).': 'Hace que todas las canciones suenen a un volumen parecido (ReplayGain).',
  'Per track': 'Por pista', "Per album (keeps the album's dynamics)": 'Por álbum (conserva la dinámica del álbum)', 'Preamp': 'Preamplificador', 'Prevent clipping': 'Evitar saturación',
  "Never raises the volume beyond the song's peak.": 'Nunca sube el volumen por encima del pico de la canción.', 'Analyze library volume': 'Analizar el volumen de la biblioteca',
  'Save the analysis in the files': 'Guardar el análisis en los archivos', 'Show the quality under the song': 'Mostrar la calidad debajo de la canción',
  'Pick up long files where you left them': 'Retomar los archivos largos donde los dejaste', 'Same artist': 'Mismo artista', 'Same genre': 'Mismo género', 'Same era': 'Misma época',
  'When the list or album ends, keeps playing similar music from your library.': 'Cuando termina la lista o el álbum, sigue con música parecida de tu biblioteca.',
  'Search lyrics online (LRCLIB)': 'Buscar letras en internet (LRCLIB)', "When there's no .lrc next to the song and no lyrics in the tags.": 'Cuando no hay un .lrc junto a la canción ni letra en las etiquetas.',
  'Embed lyrics in the file automatically': 'Incrustar la letra en el archivo automáticamente', 'Download lyrics for the whole library': 'Descargar letras para toda la biblioteca',
  'For every song without lyrics, like LRCGET.': 'Para cada canción sin letra, como LRCGET.', 'Find missing album covers online': 'Buscar en internet las portadas que faltan',
  'For albums without a cover (from Deezer or Apple Music).': 'Para álbumes sin portada (desde Deezer o Apple Music).', 'Find online…': 'Buscar en internet…', 'Save downloaded covers as cover.jpg': 'Guardar las portadas descargadas como cover.jpg',
  "In each album's folder.": 'En la carpeta de cada álbum.', 'Artist photos': 'Fotos de artistas', 'Search for images again': 'Volver a buscar imágenes',
  'In case you added images or something changed.': 'Por si agregaste imágenes o algo cambió.', 'Clean the image cache': 'Limpiar la caché de imágenes',
  'Embed covers in the files': 'Incrustar portadas en los archivos', 'Closing minimizes to the tray': 'Cerrar minimiza a la bandeja', 'Start with Windows': 'Iniciar con Windows',
  'Start minimized': 'Iniciar minimizado', 'Shortcuts': 'Atajos', 'Notify on song change': 'Avisar al cambiar de canción', "Only when Wax isn't in the foreground.": 'Solo cuando Wax no está en primer plano.',
  'Artist and album info': 'Información de artistas y álbumes', 'Sync ♥ with your Loved tracks': 'Sincronizar ♥ con tus Loved tracks',
  'Import your loved tracks': 'Importar tus loved tracks', 'Import your listening history': 'Importar tu historial de escucha',
  'Check for updates automatically': 'Buscar actualizaciones automáticamente', 'Program folder': 'Carpeta del programa', 'Data folder': 'Carpeta de datos',
  'Images': 'Imágenes', 'Add to Start menu': 'Agregar al menú Inicio', 'Desktop shortcut': 'Acceso directo en el escritorio', 'Pinning to the taskbar': 'Anclar a la barra de tareas',
  'Global keyboard shortcuts': 'Atajos de teclado globales', 'Reset shortcuts': 'Restablecer atajos', 'Scrobbling': 'Scrobbling', 'How do I fill it in?': '¿Cómo lo completo?',
  'How do I get it?': '¿Cómo lo consigo?', 'About': 'Acerca de', "What's new": 'Novedades', 'Check for updates': 'Buscar actualizaciones', 'Release page': 'Página de la versión',
  'Headphones': 'Auriculares', 'Crossfeed': 'Crossfeed', 'Mix a little of each channel into the other': 'Mezcla un poco de cada canal en el otro',
  'Light': 'Suave', 'Medium': 'Medio', 'Strong': 'Fuerte', 'Phone remote': 'Control remoto desde el teléfono', 'Show the QR code': 'Mostrar el código QR',
  'Make a new code?': '¿Crear un código nuevo?', 'New code': 'Código nuevo', 'Waveform seek bar': 'Barra de progreso con forma de onda', 'Smart crossfade': 'Fundido inteligente',
  'Show tempo and key in Songs': 'Mostrar tempo y tonalidad en Canciones', 'Analyze tempo and key': 'Analizar tempo y tonalidad', 'Analysis finished': 'Análisis terminado',
  'Tempo and key analysis finished': 'Análisis de tempo y tonalidad terminado', 'The seek bar takes the shape of the song.': 'La barra de progreso toma la forma de la canción.',
  'Volume analysis finished': 'Análisis de volumen terminado', 'Wax will start with Windows': 'Wax se iniciará con Windows', "Wax won't start with Windows": 'Wax no se iniciará con Windows',
  'Images will be looked up again': 'Las imágenes se buscarán de nuevo', 'Flat': 'Plano', 'Bass boost': 'Refuerzo de graves', 'Treble boost': 'Refuerzo de agudos',
  'Electronic': 'Electrónica', 'Acoustic': 'Acústica', 'Vocals': 'Voces', 'Classical': 'Clásica', 'Low volume (loudness)': 'Volumen bajo (loudness)',
  'The audio engine isn\'t available: the equalizer won\'t be applied.': 'El motor de audio no está disponible: el ecualizador no se aplicará.',
  // Signal path
  'File': 'Archivo', 'Decoder': 'Decodificador', 'Sample rate': 'Frecuencia de muestreo', 'Volume leveling': 'Nivelación de volumen', 'Speed': 'Velocidad',
  'Crossfade': 'Fundido', 'Output': 'Salida',
  // Command palette
  'Type a command, a song, an album, an artist…': 'Escribe un comando, una canción, un álbum, un artista…', 'Command': 'Comando', 'Page': 'Página', 'Player': 'Reproductor',
  'Next song': 'Siguiente canción', 'Previous song': 'Canción anterior', 'Turn shuffle off': 'Desactivar aleatorio', 'Turn shuffle on': 'Activar aleatorio',
  'Change repeat': 'Cambiar repetición', 'Song': 'Canción', 'Window': 'Ventana', 'Zoom in': 'Acercar', 'Zoom out': 'Alejar', 'Reset zoom': 'Restablecer zoom',
  'Show or hide lyrics': 'Mostrar u ocultar la letra', 'Go to the playing album': 'Ir al álbum que suena', 'Go to the playing artist': 'Ir al artista que suena',
  'Play on a TV or speaker…': 'Reproducir en una TV o parlante…', '↑↓ to move': '↑↓ para moverte', 'Enter to run': 'Enter para ejecutar', 'Esc to close': 'Esc para cerrar',
  // Sleep timer
  'End of this song': 'Al final de esta canción', 'Turn off the timer': 'Apagar el temporizador', 'Wax will stop at the end of this song': 'Wax se detendrá al final de esta canción',
  'Sleep timer off': 'Temporizador apagado', 'Stops at the end of this song': 'Se detiene al final de esta canción',
  // Cast, sync, import
  'Play on': 'Reproducir en', 'This computer': 'Esta computadora', 'Playing on this computer': 'Reproduciendo en esta computadora', 'Looking on your network…': 'Buscando en tu red…',
  'No TVs or speakers found. They have to be on, and on the same network as this computer.': 'No se encontraron TVs ni parlantes. Tienen que estar encendidos y en la misma red que esta computadora.',
  'The connection to the speaker ended': 'Se cortó la conexión con el parlante', 'Leave Listen Together first: its songs play here': 'Primero sal de Escuchar juntos: sus canciones suenan aquí',
  'Folder on the device': 'Carpeta en el dispositivo', 'The whole library': 'Toda la biblioteca', 'Only lossless files': 'Solo archivos sin pérdida',
  "Remove songs that aren't selected anymore": 'Quitar las canciones que ya no están seleccionadas', 'Format': 'Formato', 'Keep the original files': 'Mantener los archivos originales',
  'Choose the folder on the device': 'Elige la carpeta en el dispositivo', 'Copy to a folder': 'Copiar a una carpeta', 'Destination': 'Destino', 'Choose a destination folder': 'Elige una carpeta de destino',
  'Loved songs → Your Favorites': 'Canciones loved → Tus favoritos', 'Nothing imported': 'No se importó nada', '(the higher count wins)': '(gana el número más alto)',
  "(songs you haven't rated in Wax)": '(canciones que no calificaste en Wax)', 'All in one folder': 'Todo en una carpeta',
  // Tag editor
  'Album artist': 'Artista del álbum', 'Track': 'Pista', 'Disc': 'Disco', 'Year or date': 'Año o fecha', 'Composer': 'Compositor', 'Comment': 'Comentario',
  'Subtitle': 'Subtítulo', 'Grouping': 'Agrupación', 'Lyricist': 'Letrista', 'Conductor': 'Director', 'Arranger': 'Arreglador', 'Producer': 'Productor',
  'Label': 'Sello', 'Publisher': 'Editorial', 'Catalog number': 'Número de catálogo', 'Barcode': 'Código de barras', 'Mood': 'Estado de ánimo',
  'Original date': 'Fecha original', 'Release date': 'Fecha de lanzamiento', 'Encoded by': 'Codificado por', 'Sort title': 'Título para ordenar', 'Sort artist': 'Artista para ordenar',
  'Sort album': 'Álbum para ordenar', 'Sort album artist': 'Artista del álbum para ordenar', 'Fewer fields': 'Menos campos', 'More fields': 'Más campos',
  'Remove this field': 'Quitar este campo', 'Discard the changes?': '¿Descartar los cambios?', "The tags you edited won't be saved.": 'Las etiquetas que editaste no se guardarán.',
  'Leave the editor?': '¿Salir del editor?', 'Number the tracks (in this order)': 'Numerar las pistas (en este orden)', 'Replace text…': 'Reemplazar texto…',
  'Copy the artist to the album artist': 'Copiar el artista al artista del álbum', 'Tags from the file names…': 'Etiquetas desde los nombres de archivo…',
  'Rename the files from the tags…': 'Renombrar los archivos desde las etiquetas…', 'Replace text': 'Reemplazar texto', 'Every field': 'Todos los campos',
  'Regular expression': 'Expresión regular', 'Match case': 'Distinguir mayúsculas', 'Rename the files from the tags': 'Renombrar los archivos desde las etiquetas',
  'Saving tags…': 'Guardando etiquetas…', 'Organize files': 'Organizar archivos', 'Move files': 'Mover archivos', 'Pattern': 'Patrón', 'Presets': 'Preajustes',
  'Save as preset': 'Guardar como preajuste', 'Example:': 'Ejemplo:', 'New cover': 'Portada nueva', '(separate with ;)': '(separa con ;)', 'Other fields in the files': 'Otros campos en los archivos',
  'Choose image…': 'Elegir imagen…', 'Fix capitalization': 'Corregir mayúsculas', 'Tags from the file name': 'Etiquetas desde el nombre del archivo', 'Nothing to change.': 'Nada para cambiar.',
  // Listen Together
  'Host a session': 'Crear una sesión', 'Join a session': 'Unirse a una sesión', 'Start session': 'Iniciar sesión', 'End session': 'Terminar sesión', 'Leave session': 'Salir de la sesión',
  'Your name': 'Tu nombre', 'People': 'Personas', 'Host': 'Anfitrión', 'Up next': 'A continuación', 'Nothing queued.': 'No hay nada en la cola.', 'Invite people': 'Invitar personas',
  'Copy the code': 'Copiar el código', 'Code copied': 'Código copiado', 'In sync': 'Sincronizado', 'Session ended': 'La sesión terminó', 'You left the session': 'Saliste de la sesión',
  'Loading the song…': 'Cargando la canción…', 'Leave the session?': '¿Salir de la sesión?', 'Leave and play': 'Salir y reproducir', 'Add a song': 'Agregar una canción',
  // Updates
  'Checking for updates…': 'Buscando actualizaciones…', 'Downloading the update…': 'Descargando la actualización…', 'Install and restart': 'Instalar y reiniciar',
  'Update installed: restart Wax to use it': 'Actualización instalada: reinicia Wax para usarla', 'No notes for this version.': 'No hay notas para esta versión.', 'See it on GitHub': 'Verla en GitHub',
};

// Texts with numbers or names in them
const ES_RE = [
  [/^(\d[\d,.]*) (song|songs)$/, (m, n, w) => `${n} ${w === 'song' ? 'canción' : 'canciones'}`],
  [/^(\d[\d,.]*) (album|albums)$/, (m, n, w) => `${n} ${w === 'album' ? 'álbum' : 'álbumes'}`],
  [/^(\d[\d,.]*) (artist|artists)$/, (m, n, w) => `${n} ${w === 'artist' ? 'artista' : 'artistas'}`],
  [/^(\d[\d,.]*) (folder|folders)$/, (m, n, w) => `${n} ${w === 'folder' ? 'carpeta' : 'carpetas'}`],
  [/^(\d[\d,.]*) (play|plays)$/, (m, n, w) => `${n} ${w === 'play' ? 'reproducción' : 'reproducciones'}`],
  [/^(\d[\d,.]*) (playlist|playlists)$/, (m, n, w) => `${n} ${w === 'playlist' ? 'lista' : 'listas'}`],
  [/^(\d[\d,.]*) (song|songs) · (.+)$/, (m, n, w, rest) => `${n} ${w === 'song' ? 'canción' : 'canciones'} · ${trEs(rest) ?? rest}`],
  [/^(\d+) hr (\d+) min$/, '$1 h $2 min'],
  [/^Playing on (.+)$/, 'Reproduciendo en $1'],
  [/^Wax (\S+) is available$/, 'Wax $1 está disponible'],
  [/^You're on (\S+?)\.?$/, 'Tienes la $1.'],
  [/^Connecting to (.+)…$/, 'Conectando con $1…'],
  [/^Syncing (.+)$/, 'Sincronizando $1'],
  [/^Wax will stop in (\d+) minutes$/, 'Wax se detendrá en $1 minutos'],
  [/^Stops in (\d+) min$/, 'Se detiene en $1 min'],
  [/^(\d+) min$/, '$1 min'],
  [/^Edit info \((\d+)\)…$/, 'Editar información ($1)…'],
  [/^Import from (.+)$/, 'Importar desde $1'],
  [/^Saved as "(.+)"$/, 'Guardada como "$1"'],
  [/^Couldn't play "(.+)"$/, 'No se pudo reproducir "$1"'],
  [/^Picking up at (.+)$/, 'Retomando en $1'],
  [/^Sound: (.+)$/, 'Sonido: $1'],
  [/^Imported: (.+)$/, (m, rest) => `Importado: ${rest.replace(/play counts/, 'reproducciones').replace(/favorites/, 'favoritos').replace(/(\d+) ratings?/, '$1 calificaciones').replace(/(\d+) playlists?/, '$1 listas')}`],
  [/^(\d+) of (\d+) analyzed$/, '$1 de $2 analizadas'],
  [/^Year in music$/, 'Tu año en música'],
  [/^(\d{4}) Wrapped$/, 'Tu $1 en música'],
  [/^(\d+) days? ago$/, (m, n) => `hace ${n} ${n === '1' ? 'día' : 'días'}`],
  [/^(\d+) years? ago$/, (m, n) => `hace ${n} ${n === '1' ? 'año' : 'años'}`],
];

const I18N_SKIP = '.c-title, .lnk, .card .t, .sb-item .nm, .info h1, .hero h1, #np-title, #np-artist, .nf-title, .nf-artist, .nf-album, .nf-lyrics, .lyr, code, input, textarea, select option[data-notr], [contenteditable], .notr';
const I18N_ATTRS = ['title', 'placeholder', 'aria-label'];

function trEs(s) {
  const k = s.trim();
  if (!k || !/[a-z]/i.test(k)) return null;
  let v = ES[k];
  if (v === undefined) {
    for (const [re, f] of ES_RE) {
      const m = k.match(re);
      if (m) { v = typeof f === 'string' ? k.replace(re, f) : f(...m); break; }
    }
  }
  return v === undefined ? null : s.replace(k, v);
}

const I18N = { on: false, obs: null };
function i18nAttrs(x) {
  for (const a of I18N_ATTRS) {
    const cur = x.getAttribute(a);
    if (!cur || cur === x['__es_' + a]) continue;
    const v = trEs(cur);
    if (v != null) { x['__en_' + a] = cur; x['__es_' + a] = v; x.setAttribute(a, v); }
  }
}
function i18nNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement;
    if (!p || n.data === n.__es || p.closest(I18N_SKIP)) return;
    const v = trEs(n.data);
    if (v != null) { n.__en = n.data; n.__es = v; n.data = v; }
  } else if (n.nodeType === 1) {
    i18nAttrs(n);
    if (n.matches?.(I18N_SKIP)) return;
    const w = document.createTreeWalker(n, 5 /* text and elements */);
    let x = w.nextNode();
    while (x) {
      if (x.nodeType === 1) i18nAttrs(x); else i18nNode(x);
      x = w.nextNode();
    }
  }
}

function applyLang() {
  const es = S.prefs.lang === 'es';
  document.documentElement.lang = es ? 'es' : 'en';
  if (es && !I18N.on) {
    I18N.on = true;
    i18nNode(document.body);
    I18N.obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') i18nNode(m.target);
        else if (m.type === 'attributes') i18nAttrs(m.target);
        else m.addedNodes.forEach(i18nNode);
      }
    });
    I18N.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
  } else if (!es && I18N.on) {
    // Back to English: what was translated gets its text back, the views are drawn again
    I18N.on = false; I18N.obs?.disconnect();
    const w = document.createTreeWalker(document.body, 5 /* text and elements */);
    let x = w.nextNode();
    while (x) {
      if (x.nodeType === 3) { if (x.__en && x.data === x.__es) x.data = x.__en; }
      else for (const a of I18N_ATTRS) if (x['__en_' + a] && x.getAttribute(a) === x['__es_' + a]) x.setAttribute(a, x['__en_' + a]);
      x = w.nextNode();
    }
    renderSidebar(); rerender();
  }
}

const langPick = () => `<select class="sel" id="set-lang"><option value="en" data-notr ${S.prefs.lang !== 'es' ? 'selected' : ''}>English</option><option value="es" data-notr ${S.prefs.lang === 'es' ? 'selected' : ''}>Español</option></select>`;
view.addEventListener('change', e => {
  if (e.target.id !== 'set-lang') return;
  S.prefs.lang = e.target.value; savePrefs(); applyLang();
});
// If the settings were read before this script loaded
applyLang();
