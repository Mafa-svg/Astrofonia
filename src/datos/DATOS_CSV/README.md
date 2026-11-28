**Por dónde empezar.** Abre la [guía para los archivos de esta carpeta](LEEME.md) o el [mapa general de tu edición](../README.md). El siguiente texto documenta la distribución de origen.

# Cascadas atmosféricas simuladas · edición CSV

Esta edición contiene 350 cascadas de 35 condiciones, con 125140 llegadas al nivel de observación.

Empieza con GUIA_DE_ACCESO.md y condiciones.csv. El ejemplo se ejecuta con Python estándar.

Consulta metadatos.json y diccionario.csv para las convenciones de medidas y los campos derivados. Los inventarios conservan los eventos con cero llegadas. manifiesto.json recoge los SHA-256 de los miembros. Las licencias para publicación se presentan como propuestas pendientes de adopción.

La carpeta seguimiento de este ZIP incluye los índices, una muestra íntegra por primaria y el conversor. El corpus de pasos se entrega en la carpeta independiente segmentos. Usa su README para obtener los datos de una sola cascada.

El complemento EGS4 registra la primera reacción del fotón primario en una réplica física verificada. Su tabla de eventos indica la cobertura de cada reacción. Las energías de sus productos se ofrecen en MeV originales y GeV calculados. Consulta la ficha metadatos_egs.json y la guía de acceso.

Consulta produccion_atmosferica/README.md para explorar productos de conversión en par y desintegración del pión neutro durante el desarrollo atmosférico. El índice describe la cobertura de la colección complementaria. Este ZIP incluye el ejemplo CSV y el lector.
