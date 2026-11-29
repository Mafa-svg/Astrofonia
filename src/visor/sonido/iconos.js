/* Íconos de instrumentos del panel de sonido: dibujos propios de líneas (24×24, trazo, sin relleno).
 * Toman el color del texto (currentColor). Violín, violonchelo y contrabajo comparten silueta a distinto tamaño. */
const T = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/>${extra}</svg>`;
const punto = (x, y, r = 0.9) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const cuerdaFrotada = s => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><g transform="translate(12 12) scale(${s}) translate(-12 -12)"><path vector-effect="non-scaling-stroke" d="M12 1.5V10 M10 10c-2.6 0-3.6 2-2.6 3.6-1.4.8-1.8 2-1.8 3.2 0 2.4 2.6 4.2 6.4 4.2s6.4-1.8 6.4-4.2c0-1.2-.4-2.4-1.8-3.2 1-1.6 0-3.6-2.6-3.6z M10.5 14.5v2.5 M13.5 14.5v2.5 M12 21v2"/></g></svg>`;   // violín (chico) … contrabajo (grande)
const GUITARRA = T("M13.5 10.5L20 4 M18.5 2.5l3 3 M11.4 9.6c-1.6-1.6-4-1.4-5 .2-.6 1-.4 1.6-1.4 2.4-1.8 1.4-2 4-.4 5.6s4.2 1.4 5.6-.4c.8-1 1.4-.8 2.4-1.4 1.6-1 1.8-3.4.2-5z", punto(9, 15, 1.4));

export const ICONOS = {
  // recomendados (samples/mapping.json)
  gamma: T("M8 3h8l-.4 5.2a3.6 3.6 0 0 1-7.2 0z M12 11.8V20 M8.5 20.5h7"),                                     // copas de vidrio
  electron: T("M6 4h12a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 4v6 M11 4v8 M13.5 4v8 M16 4v6", punto(12, 16, 1.5)), // kalimba
  positron: T("M3.5 11h14v8h-14z M3.5 11l2-4h14l-2 4 M17.5 14.5H21v-2"),                                       // caja de música
  muon: T("M3 13h18v7H3z M7.5 13v4 M12 13v4 M16.5 13v4 M3 8c1.5-2.5 3-2.5 4.5 0s3 2.5 4.5 0 3-2.5 4.5 0 3 2.5 4.5 0"), // sintetizador largo
  hadron: T("M7.5 4h9c1.6 3.4 1.6 12.6 0 16h-9c-1.6-3.4-1.6-12.6 0-16z M6.4 8.5h11.2 M6.4 15.5h11.2"),           // barril percutido
  em: T("M4 6h8.5c4.2 0 7.5 3 7.5 7v5H4z M4 14h16 M8 14v4 M12 14v4 M16 14v4"),                                  // piano de cola
  // 20 elegibles (instrumentos/catalogo.json)
  "ins:piano": T("M3 6h18v12H3z M7.5 6v12 M12 6v12 M16.5 6v12 M6 6v6 M10.5 6v6 M15 6v6"),
  "ins:organ": T("M3 20h18 M5.5 20V11 M9.5 20V7 M14.5 20V5 M18.5 20V9", punto(5.5, 14, .6) + punto(9.5, 11, .6) + punto(14.5, 9, .6) + punto(18.5, 12.5, .6)),
  "ins:harmonium": T("M4 5h3v14H4z M17 5h3v14h-3z M7 6l10 2.2L7 10.4l10 2.2L7 14.8l10 2.2"),
  "ins:violin": cuerdaFrotada(0.72),
  "ins:cello": cuerdaFrotada(0.86),
  "ins:contrabass": cuerdaFrotada(1),
  "ins:guitar-acoustic": GUITARRA,
  "ins:guitar-nylon": T("M13.5 10.5L20 4 M18.5 2.5l3 3 M11.4 9.6c-1.6-1.6-4-1.4-5 .2-.6 1-.4 1.6-1.4 2.4-1.8 1.4-2 4-.4 5.6s4.2 1.4 5.6-.4c.8-1 1.4-.8 2.4-1.4 1.6-1 1.8-3.4.2-5z M7 17.5l3-3"),
  "ins:guitar-electric": T("M13 11l7-7 M18.5 2.5l3 3 M9.5 9.5L5 11l-2 3.5 2 2.5 2 2 3 1 3-3-1-3z M7.5 14.5l2 2"),
  "ins:bass-electric": T("M12.5 11.5L21 3 M19.5 1.5l3 3 M9.5 10L5 11.2l-2 3.3 2 2.5 2 2 3.2 1 2.8-3-1-3.3z M7.5 14.5l2 2"),
  "ins:harp": T("M6 21V3c7 1 11 6 13 14L6 21 M9 7v12.6 M12 9v9.6 M15 12v5.6"),
  "ins:flute": T("M3 18L18 3 M5 20L20 5 M3 18l2 2 M18 3l2 2", punto(9, 13.5, .7) + punto(11.5, 11, .7) + punto(14, 8.5, .7)),
  "ins:clarinet": T("M11 2.5h2V16l2.5 5h-7L11 16z", punto(12, 7, .6) + punto(12, 10, .6) + punto(12, 13, .6)),
  "ins:bassoon": T("M9 21V7 M13 21V9 M9 21h4 M9 7c0-2.5 2-4.5 5-4.5 M14 2.5l2.5 1.5", punto(11, 12, .6) + punto(11, 16, .6)),
  "ins:saxophone": T("M14 3v11a4 4 0 0 1-8 0v-1.5 M4.5 12.5h3.5 M14 3l3.5-1", punto(14, 7, .7) + punto(14, 10.5, .7)),
  "ins:trumpet": T("M2.5 10v4 M2.5 12H14 M14 9.5l7-3v11l-7-3z M7 12V8.5 M9.5 12V8.5 M12 12V8.5"),
  "ins:trombone": T("M2.5 9h12 M2.5 15h12 M2.5 9v6 M14.5 9l6.5-3.5v13L14.5 15 M8.5 9v6"),
  "ins:tuba": T("M7 3h10 M8.5 3l1.5 6v6a2 2 0 0 0 4 0V9l1.5-6 M10 15a4.5 4.5 0 1 0 4 0 M6 12h4"),
  "ins:french-horn": T("M15 9.5a5.5 5.5 0 1 0 .5 5.5 M12 12.5a2 2 0 1 1-2-2 M15 9.5l5.5-5v6.5z M4 12H2"),
  "ins:xylophone": T("M4 5v14 M8 6v12 M12 7v10 M16 8v8 M20 9v6 M2.5 12h19"),
};
export const icono = id => ICONOS[id] || ICONOS["ins:piano"];
