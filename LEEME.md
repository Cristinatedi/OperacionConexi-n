# Operación Conexión · Comida de Navidad Macrosad 2026

Juego para la comida: ruleta de bienvenida en tablets, El Precio Justo (5 productos), 5 preguntas con desempate y sorteo final. Funciona con el móvil del capitán de cada mesa, el proyector y un panel de control.

## Las pantallas

| Para quién | Dirección |
|---|---|
| Tú (panel de control) | `/admin?key=navidad2026` |
| Proyector | `/proyector` |
| Tablets de la entrada (ruleta) | `/recepcion?key=bienvenida2026` |
| Móvil de cada capitán | `/mesa/1?k=…` (se abre con el QR de su mesa) |
| QR de las mesas para imprimir | `/admin/qr?key=navidad2026` |

Las claves `navidad2026` y `bienvenida2026` son las de prueba. Para el día del evento cámbialas (paso 4).

## Publicarlo en Vercel (unos 10 minutos, gratis)

### 1. Crear las cuentas
1. Entra en github.com y crea una cuenta (gratis).
2. Entra en vercel.com → **Sign up** → **Continue with GitHub**. Así quedan unidas.

### 2. Subir el proyecto a GitHub
1. En GitHub, botón **+** (arriba a la derecha) → **New repository**.
2. Nombre: `operacion-conexion`. Márcalo como **Private**. Pulsa **Create repository**.
3. En la página que aparece, pulsa el enlace **uploading an existing file**.
4. Descomprime el zip en tu ordenador, abre la carpeta `operacion-conexion` y **arrastra todo lo que hay dentro** (las carpetas `api`, `lib`, `public` y los archivos `package.json`, `vercel.json`, etc.) a la ventana de GitHub. Importante: el contenido, no la carpeta entera.
5. Pulsa **Commit changes**.

### 3. Publicarlo en Vercel
1. En vercel.com → **Add New… → Project**.
2. Elige el repositorio `operacion-conexion` → **Import**.
3. En *Framework Preset* deja **Other**. No toques nada más → **Deploy**.
4. En un minuto te da una dirección del tipo `https://operacion-conexion.vercel.app`. Ya funciona.

### 4. Conectar la base de datos (recomendado, también para la demo)
Sin base de datos el juego arranca en **modo prueba** (lo avisa una franja amarilla en el panel): la partida se guarda en la memoria del servidor y se puede perder o desincronizar entre pantallas. Para enseñarlo puede valer, pero para ir sobre seguro:

1. En el proyecto de Vercel → pestaña **Storage** → **Create Database** → **Upstash** → **Upstash for Redis** (plan gratis) → región Europa (por ejemplo Frankfurt) → **Create**.
2. Cuando pregunte, conéctala al proyecto `operacion-conexion` (todas las opciones marcadas).
3. Vercel añade solo las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
4. Pestaña **Deployments** → en el último, menú **⋯ → Redeploy**.
5. Abre el panel: la franja amarilla ya no sale.

**Claves propias (para el evento):** en **Settings → Environment Variables** añade `ADMIN_KEY` (la del panel) y `RECEPCION_KEY` (la de las tablets) y vuelve a hacer *Redeploy*. Al cambiar `ADMIN_KEY` cambian también los códigos de las mesas, así que imprime los QR **después**.

### Cambiar algo más adelante
Sube el archivo cambiado a GitHub (**Add file → Upload files** dentro de la carpeta que toque) y Vercel lo publica solo en un minuto.

## Cómo enseñar el prototipo (5 minutos)
1. Abre `/admin?key=navidad2026` en el portátil y `/proyector` en otra ventana o en la tele.
2. En el panel, pestaña **Bienvenida** → **Cargar ejemplo para ensayar** (88 personas inventadas en 11 mesas).
3. Abre `/recepcion?key=bienvenida2026` en el móvil o en una tablet, busca un nombre y gira la ruleta. En el proyector aparece la llegada.
4. Abre `/admin/qr?key=navidad2026` y escanea con tu móvil el QR de una mesa: ese móvil hace de capitán.
5. En el panel, pestaña **Precio Justo** → botón grande para lanzar el producto. Responde con el móvil y revela.
6. Pestaña **5 preguntas** → elige y lanza una pregunta, responde con el móvil, revela, enseña la clasificación.
7. Pestaña **Sorteo** → **Sacar premio**.

## Guion del día
1. **Llegada:** proyector en *Bienvenida*. Cada persona se busca en la tablet y gira la ruleta.
2. **Coach, discurso de Alicia y estreno de «El sitio de al lado»:** proyector en *Pausa*.
3. **El Precio Justo:** 5 productos, 30 s cada uno. Gana la mesa que más se acerca (se puede cambiar a «sin pasarse»). Premio: juego GenerAcción. Al final, *Ganadores en pantalla* con el resumen de los 5.
4. **Antes del postre, 5 preguntas:** 20 s cada una. Si al final hay empate arriba, el panel ofrece el **desempate**: solo responden las mesas empatadas, con una cifra, y gana la más cercana. Esa mesa se lleva las cestas.
5. **Sorteo de 10 premios:** solo entre la gente que ha girado la ruleta (porque ha venido), sin la mesa de las cestas. Se puede cambiar en la pestaña Sorteo.

**Plan B:** si el móvil de un capitán falla, el padrino te dice la respuesta y la apuntas a mano en la tabla de mesas del panel.

## Qué falta por cerrar
- La lista real del sitting (nombre, mesa, capitán/padrino). Se copian las columnas de Excel y se pegan en la pestaña *Bienvenida* → *Cargar listado*.
- El valor y el icono de las 2 mesas que faltan (ahora pone Igualdad y Territorio de forma provisional).
- **Productos del Precio Justo:** vienen cargados con precios de elcorteingles.es consultados el 11/12/2026: Chanel Nº5 100 ml (154,80 €), cafetera De'Longhi Magnifica S (269 €, en oferta flash), AirPods Pro 3 (249 €), paleta Cinco Jotas 6 kg (339 €) y el lote Moët + Ferrero Rocher 30 + turrón Suchard (60,93 €). Las ofertas cambian: la semana de la comida pulsa «Comprobar en El Corte Inglés» en el panel y corrige el precio si hace falta.
- **Fotos de los productos:** ahora salen dibujos genéricos. Para el evento, guarda la foto de cada producto (o haz una foto al premio de verdad), súbela a `public/img/productos/` y pon su ruta en la columna Imagen del panel.
- Las 5 preguntas que elija dirección (el banco tiene 40).

## Probarlo en tu ordenador (opcional)
Con Node 20 o superior instalado: en la carpeta del proyecto ejecuta `npm run local` y abre http://localhost:3000/admin?key=navidad2026

## Nota
El plan gratuito de Vercel (Hobby) es para uso personal y no comercial. Para una comida interna de un día suele bastar, pero si Macrosad lo va a usar más veces, lo correcto es usar la cuenta del equipo o el plan Pro.
