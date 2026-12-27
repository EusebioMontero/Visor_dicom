# Visor DICOM

Prototipo de visor de radiografías y TAC en formato DICOM que funciona en el navegador, en móvil y en ordenador. Los archivos se leen en el propio dispositivo: no se suben a ningún servidor.

> **No apto para diagnóstico ni para planificar cirugías.** Es un prototipo, no un producto sanitario.

## Uso

No hay que compilar ni instalar nada. Sirve la carpeta y abre `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

Al arrancar abre una TAC de cadera en 3D y añade un tórax sintético (una TAC de 100 cortes y su radiografía) para probarlo sin estudios propios. La cadera solo se carga si la carpeta se sirve por HTTP; si se abre `index.html` directamente, aparece solo el tórax. Con **Abrir** se cargan archivos sueltos o un ZIP. En ordenador también se puede abrir una carpeta o arrastrar los archivos.

### Versión

El número aparece junto al título. Al publicar un cambio hay que subirlo en `index.html`: en la cabecera y en el `?v=` de los seis scripts, que obliga al navegador a descargar los nuevos en vez de usar los que tenía guardados.

## Funciones

- Radiografías en JPG o PNG, con calibración y regla en milímetros.
- Paso de cortes, reproducción, zoom, giro, espejo e inversión.
- Ventana manual y predefinida (pulmón, hueso, cerebro, hígado…).
- Vista 3D (WebGL2) junto a los planos axial, coronal y sagital, con cruz sincronizada. Funciona con cualquier TAC de al menos 8 cortes.
- Dos bloques de herramientas, **Fracturas** y **Prótesis**, cada uno con sus piezas y comprobaciones. Las piezas se ven en 3D y en los tres planos.
- Medidas: distancia, ángulo entre dos líneas, región (media, desviación, mínimo, máximo y área) y valor del punto.
- Etiquetas DICOM con buscador, y opción de ocultar los datos del paciente en pantalla.

### Controles en ordenador

| Acción | Control |
| --- | --- |
| Pasar cortes | Rueda o flechas (RePág y AvPág, de 10 en 10) |
| Zoom | Ctrl + rueda, o pellizco en el panel táctil |
| Ventana | Arrastrar con el botón derecho |
| Mover | Arrastrar con el botón central |
| Reproducir o pausar | Espacio |
| Invertir | `i` |
| Borrar la última medida | Supr |

### Radiografías en JPG o PNG

Se abren como los DICOM, con **Abrir** o arrastrándolas, y se muestran en grises. Un JPG no trae una escala fiable, así que las distancias salen en píxeles hasta calibrarlo:

1. Pulsa **Calibrar** y traza una línea sobre algo de medida conocida: el diámetro de una bola de calibración o de la cabeza de una prótesis, por ejemplo.
2. Escribe su medida real en milímetros.

Aparece entonces una regla sobre la imagen y las medidas pasan a milímetros. Los extremos de la línea se pueden arrastrar para afinar, y al borrarla la imagen vuelve a quedar sin calibrar. La escala solo es válida para lo que estaba a la misma altura que la referencia. Hay una sola escala por imagen: si reúne varias proyecciones, hay que calibrar de nuevo al pasar de una a otra. La calibración no se guarda al cerrar la página.

Si se abre una carpeta o un ZIP que contiene DICOM, sus JPG y PNG se omiten, porque suelen ser logotipos o miniaturas.

### Fracturas

Piezas: tornillo canulado, tornillo cortical, aguja guía, tornillo-placa de 135°, placa recta de 3 a 8 orificios y clavo cefalomedular.

1. **Reducir.** La cadera de ejemplo lleva una fractura simulada en el fémur derecho, de cuello o pertrocantérea. El fragmento azul se mueve con los círculos «Mover» y «Girar», o con tracción y rotación paso a paso. Se considera reducida con 2 mm o menos y 5° o menos.
2. **Fijar.** El visor comprueba:
   - Canulado: si cruza la fractura y si la rosca queda entera al otro lado, condición para que comprima.
   - Placa de 135° y clavo: distancia punta-ápice, con aviso por encima de 25 mm. Se mide sobre la TAC, sin corregir magnificación.
   - Placa recta: cuántos tornillos cogen las dos corticales.

### Prótesis

Piezas: vástago, cotilo y cabeza parcial. Se colocan solas en la cadera más cercana.

- **Corte:** altura del corte del cuello femoral. Los planos muestran siempre la TAC original.
- **Movilidad:** flexión, extensión, abducción y rotación interna hasta que el cuello del vástago toca el cotilo. No considera choques de hueso ni partes blandas.
- Vástago: cambio en la longitud de la pierna y en el desplazamiento lateral, y aviso si se sale del fémur.
- Cotilo: inclinación, anteversión (avisa fuera de 30-50° y 5-25°) y cobertura ósea.
- Cabeza parcial: comparación con el diámetro de la cabeza original.

### Manejo de las piezas

- Arrastra una pieza desde la barra inferior hasta el hueso, o tócala para colocarla sin arrastrar.
- Arrastra el cuerpo para moverla, o los círculos de los extremos para inclinarla. También se puede hacer en los planos.
- En los planos, el color sólido es la parte de la pieza que corta ese plano y el tenue es su proyección.
- **Material** muestra la lista de lo colocado en cada bloque.

En tus propios estudios se pueden colocar las piezas, pero no hay reducción ni comprobaciones sobre el hueso, porque los huesos no vienen segmentados.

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

Además de DICOM, abre JPG y PNG sueltos con el decodificador del navegador. Por encima de 16 megapíxeles se reducen.

Los cuatro últimos códecs de la tabla se descargan de jsDelivr solo cuando un archivo los necesita, así que hace falta conexión en ese momento.

## Navegadores

Safari 16.4 o posterior, Chrome 104 o posterior y Firefox 113 o posterior, según las funciones que usa el visor. La vista 3D necesita WebGL2; sin él se muestran los tres planos.

`pruebas/navegador.py` maneja el visor en un navegador real, y GitHub lo ejecuta en cada cambio con Safari, Chrome y Firefox sobre macOS (`.github/workflows/navegadores.yml`). Los Mac virtuales no dibujan todo en Safari: los de Apple Silicon no pintan los canvas 2D y los Intel no tienen WebGL, así que cada uno comprueba una parte.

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
