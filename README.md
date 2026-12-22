# Visor DICOM

Prototipo de visor de radiografías y TAC en formato DICOM que funciona en el navegador, en móvil y en ordenador. Los archivos se leen en el propio dispositivo: no se suben a ningún servidor.

> **No apto para diagnóstico ni para planificar cirugías.** Es un prototipo, no un producto sanitario.

## Uso

No hay que compilar ni instalar nada. Sirve la carpeta y abre `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

Al arrancar abre una TAC de cadera en 3D y añade un tórax sintético (una TAC de 100 cortes y su radiografía) para probarlo sin estudios propios. La cadera solo se carga si la carpeta se sirve por HTTP; si se abre `index.html` directamente, aparece solo el tórax. Con **Abrir** se cargan archivos sueltos o un ZIP. En ordenador también se puede abrir una carpeta o arrastrar los archivos.

## Funciones

- Paso de cortes, reproducción, zoom, giro, espejo e inversión.
- Ventana manual y predefinida (pulmón, hueso, cerebro, hígado…).
- Vista 3D (WebGL2) junto a los planos axial, coronal y sagital, con cruz sincronizada. Funciona con cualquier TAC de al menos 8 cortes.
- Piezas arrastrables: tornillo canulado, tornillo cortical, aguja guía, tornillo-placa de 135° y prótesis de cadera (vástago y cotilo). Se ven en 3D y en los tres planos.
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

### Piezas en 3D

- Arrastra una pieza desde la barra inferior hasta el hueso, o tócala para colocarla sin arrastrar.
- Arrastra el cuerpo para moverla, o los círculos de la punta y la cabeza para inclinarla. También se puede hacer en los planos.
- En los planos, el color sólido es la parte de la pieza que corta ese plano y el tenue es su proyección.
- En la cadera de ejemplo se indica en qué hueso está la punta, a qué distancia del borde y si atraviesa la articulación. En otros estudios se muestra solo el valor en UH, porque no hay huesos segmentados.

La prótesis se coloca sola en la cadera más cercana:

- **Vástago:** se elige la talla que mejor reproduce el centro de la cabeza femoral. Muestra cuánto cambian la longitud de la pierna y el desplazamiento lateral, y avisa si se sale del fémur. En el 3D se oculta la cabeza femoral, como si estuviera cortada; se recupera con «Cabeza femoral». Los planos muestran siempre la TAC original.
- **Cotilo:** muestra la inclinación y la anteversión, y avisa fuera de 30-50° y 5-25°.

Las medidas de las piezas son genéricas y no corresponden a ningún fabricante.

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
| `tresd.js` | Representación 3D del volumen |
| `piezas.js` | Geometría de tornillos, aguja, placa y prótesis |
| `cadera.js`, `cadera.png` | TAC de cadera de ejemplo |
| `maniqui.js` | Generador del tórax sintético |

## Límites conocidos

- Las medidas y las piezas no se guardan al cerrar la página.
- En radiografías sin calibrar, las distancias son sobre el detector y no corrigen la magnificación.
- Los tres planos no corrigen la inclinación del gantry ni los cortes con separación irregular. El visor avisa cuando ocurre.
- Algunas imágenes JPEG en color sin marcador de espacio de color pueden verse con los colores alterados.

## Datos de ejemplo

`cadera.png` procede del sujeto s1397 del [conjunto de datos TotalSegmentator v2.0.1](https://zenodo.org/records/10047292), con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es). Se ha recortado a la pelvis, se ha eliminado la mesa y se han cuantizado los valores a pasos de 3 UH. La TAC original acaba en el trocánter menor: los 96 mm inferiores de los fémures (los 64 primeros cortes, sobre fondo negro) son una **prolongación simulada**, no datos reales.

> Wasserthal J. et al. *TotalSegmentator: Robust Segmentation of 104 Anatomic Structures in CT Images.* Radiology: Artificial Intelligence, 2023. [doi:10.1148/ryai.230024](https://doi.org/10.1148/ryai.230024)
