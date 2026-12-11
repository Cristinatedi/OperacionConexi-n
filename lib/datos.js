// Datos por defecto del evento. Todo se puede cambiar desde el panel de control.

// Mesas: cada una lleva el valor que representa su icono (icono = número de /public/img/i/N.webp).
// Las dos últimas (Igualdad y Territorio) son provisionales hasta que lo confirméis.
export const MESAS_DEFECTO = [
  ["Unión", 8], ["Cuidado", 12], ["Me llamo Ismael", 20], ["Innovación", 14], ["Investigación", 22],
  ["Adaptación", 10], ["Universo Macrosad", 30], ["Intergeneracional", 18], ["Seguridad", 24],
  ["Igualdad", 5], ["Territorio", 2],
  ["Crecimiento", 16], ["Creatividad", 26], ["Historia", 1], ["Hogar", 9],
];

// Precio Justo: productos de ejemplo. El precio real se pone el día con el ticket de compra.
// imagen: ruta dentro de /public (foto con fondo blanco o PNG transparente). modelo: .glb opcional para 3D real.
// Precios de elcorteingles.es consultados el 11/12/2026. Las ofertas cambian: revísalos la semana de la comida.
export const PRODUCTOS_DEFECTO = [
  { nombre: "Perfume Chanel Nº5 · 100 ml", desc: "Eau de Parfum, el frasco grande", precio: 154.8, min: 0, max: 400, paso: 1, imagen: "/img/productos/colonia.svg", modelo: "",
    enlace: "https://www.elcorteingles.es/perfumeria/A18380070-3145891255300-pr-chanel-n5-eau-de-parfum-vaporizador-100-ml/" },
  { nombre: "Cafetera De'Longhi Magnifica S", desc: "Superautomática: muele el grano y prepara el café ella sola", precio: 269, min: 0, max: 800, paso: 1, imagen: "/img/productos/cafetera.svg", modelo: "",
    enlace: "https://www.elcorteingles.es/search-nwx/1/?s=delonghi%20magnifica%20s", nota: "Oferta flash (PVPR 435 €): revisa el precio antes de la comida" },
  { nombre: "Apple AirPods Pro 3", desc: "Los auriculares inalámbricos de Apple, con cancelación de ruido", precio: 249, min: 0, max: 600, paso: 1, imagen: "/img/productos/auriculares.svg", modelo: "",
    enlace: "https://www.elcorteingles.es/marcas/apple/electronica/sonido/auriculares/" },
  { nombre: "Paleta Cinco Jotas · 6 kg", desc: "Paleta de bellota 100 % ibérica de Jabugo, pieza entera", precio: 339, min: 0, max: 800, paso: 1, imagen: "/img/productos/paleta.svg", modelo: "",
    enlace: "https://www.elcorteingles.es/search-nwx/1/?s=paleta%20cinco%20jotas" },
  { nombre: "Lote: Moët + Ferrero Rocher + Suchard", desc: "Champagne Moët & Chandon Brut Impérial + Ferrero Rocher 30 bombones + turrón Suchard. ¿Cuánto cuesta todo junto?", precio: 60.93, min: 0, max: 200, paso: 1, imagen: "/img/productos/lote.svg", modelo: "",
    enlace: "https://www.elcorteingles.es/supermercado/B001018730900166-moet-and-chandon-imperial-champagne-brut-botella-75-cl/", nota: "Moët 44,95 € + Ferrero Rocher 30 uds 10,99 € + Suchard clásico 230 g 4,99 €" },
];

// Desempate de las 5 preguntas: respuesta numérica, gana la mesa más cercana.
export const DESEMPATE = [
  { q: "¿Cuántas casillas tiene el tablero de GenerAcción?", respuesta: 30, min: 0, max: 100, paso: 1, unidad: "casillas", exp: "El recorrido de GenerAcción tiene 30 casillas: una por cada pieza de la historia de Macrosad." },
  { q: "¿Cuántas cartas trae el juego GenerAcción?", respuesta: 90, min: 0, max: 200, paso: 1, unidad: "cartas", exp: "Son 90 cartas repartidas en tres líneas de tiempo: Hasta ahora, Ahora y Desde ahora." },
  { q: "Si las 88 personas de esta sala nos comemos las 12 uvas, ¿cuántas uvas son en total?", respuesta: 1056, min: 0, max: 3000, paso: 1, unidad: "uvas", exp: "88 × 12 = 1.056 uvas." },
];
