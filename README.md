# Visor DICOM

Prototipo de visor de radiografías y TAC en formato DICOM que funciona en el navegador, en móvil y en ordenador. Los archivos se leen en el propio dispositivo: no se suben a ningún servidor.

> **No apto para diagnóstico.** Es un prototipo, no un producto sanitario.

## Uso

No hay que compilar ni instalar nada. Abre `index.html` en el navegador o sirve la carpeta:

```bash
python3 -m http.server 8000
```

Al arrancar genera un tórax sintético (una TAC de 100 cortes y su radiografía) para probarlo sin datos reales. Con **Abrir** se cargan archivos sueltos o un ZIP. En ordenador también se puede abrir una carpeta o arrastrar los archivos.

## Funciones

- Paso de cortes, reproducción, zoom, giro, espejo e inversión.
- Ventana manual y predefinida (pulmón, hueso, cerebro, hígado…).
- Tres planos: axial, coronal y sagital con cruz sincronizada.
- Medidas: distancia, ángulo entre dos líneas, región (media, desviación, mínimo, máximo y área) y valor del punto.
- Etiquetas DICOM con buscador, y opción de ocultar los datos del paciente en pantalla.

### Controles en ordenador

| Acción | Control |
| --- | --- |
| Pasar cortes | Rueda o flechas (RePág y AvPág, de 10 en 10) |
| Zoom | Ctrl + rueda |
| Ventana | Arrastrar con el botón derecho |
| Mover | Arrastrar con el botón central |
| Reproducir o pausar | Espacio |
| Invertir | `i` |
| Borrar la última medida | Supr |

## Formatos

| Sintaxis de transferencia | Decodificador |
| --- | --- |
| Sin comprimir, deflate, RLE | Propio |
| JPEG de 8 bits | El del navegador |
| JPEG de 12 bits | `@cornerstonejs/codec-libjpeg-turbo-12bit` |
| JPEG sin pérdida | `jpeg-lossless-decoder-js` |
| JPEG-LS | `@cornerstonejs/codec-charls` |
| JPEG 2000 | `@cornerstonejs/codec-openjpeg` |

Los cuatro últimos se descargan de jsDelivr solo cuando un archivo los necesita, así que hace falta conexión en ese momento.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `index.html` | Interfaz y estilos |
| `dicom.js` | Lectura de cabeceras, series, ZIP y decodificación de píxeles |
| `app.js` | Visualización, gestos, medidas y tres planos |
| `maniqui.js` | Generador del tórax sintético |

## Límites conocidos

- Las medidas no se guardan al cerrar la página.
- En radiografías sin calibrar, las distancias son sobre el detector y no corrigen la magnificación.
- Los tres planos no corrigen la inclinación del gantry ni los cortes con separación irregular. El visor avisa cuando ocurre.
- Algunas imágenes JPEG en color sin marcador de espacio de color pueden verse con los colores alterados.
