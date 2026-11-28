"""Prepara los 20 instrumentos de tonejs-instruments (nbrosowsky, MIT; muestras VSCO2 CC0, Karoryfer, Iowa, Freesound)
para el visor: mp3 mono 96 kb/s, máx. 4 s con desvanecido, una muestra cada >=4 semitonos (el resto se obtiene
transponiendo). Uso: python preparar_instrumentos.py <tonejs-instruments/samples> <src/visor/sonido/instrumentos>"""
import json, os, re, subprocess, sys
src, dst = sys.argv[1], sys.argv[2]
NOM = {"piano": ("Piano", "Teclados"), "bass-electric": ("Bajo eléctrico", "Cuerdas pulsadas"), "bassoon": ("Fagot", "Maderas"),
  "cello": ("Violonchelo", "Cuerdas frotadas"), "clarinet": ("Clarinete", "Maderas"), "contrabass": ("Contrabajo", "Cuerdas frotadas"),
  "flute": ("Flauta", "Maderas"), "french-horn": ("Corno francés", "Metales"), "guitar-acoustic": ("Guitarra acústica", "Cuerdas pulsadas"),
  "guitar-electric": ("Guitarra eléctrica", "Cuerdas pulsadas"), "guitar-nylon": ("Guitarra de nailon", "Cuerdas pulsadas"),
  "harmonium": ("Armonio", "Teclados"), "harp": ("Arpa", "Cuerdas pulsadas"), "organ": ("Órgano", "Teclados"),
  "saxophone": ("Saxofón", "Maderas"), "trombone": ("Trombón", "Metales"), "trumpet": ("Trompeta", "Metales"),
  "tuba": ("Tuba", "Metales"), "violin": ("Violín", "Cuerdas frotadas"), "xylophone": ("Xilófono", "Percusión afinada")}
PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
def midi(n):
    m = re.fullmatch(r"([A-G])(s?)(-?\d)", n); return (int(m[3]) + 1) * 12 + PC[m[1]] + (1 if m[2] else 0) if m else None
cat = []
for ins in NOM:
    notas = sorted((midi(f[:-4]), f[:-4]) for f in os.listdir(os.path.join(src, ins)) if f.endswith(".mp3") and midi(f[:-4]) is not None)
    elegidas, ult = [], -99
    for i, (m, n) in enumerate(notas):
        if m - ult >= 4 or i == len(notas) - 1 and m - ult >= 2: elegidas.append((m, n)); ult = m
    os.makedirs(os.path.join(dst, ins), exist_ok=True)
    urls = {}
    for m, n in elegidas:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(src, ins, n + ".mp3"), "-t", "4", "-af", "afade=t=out:st=3.6:d=0.4",
                        "-ac", "1", "-ar", "44100", "-b:a", "96k", os.path.join(dst, ins, n + ".mp3")], check=True)
        urls[n.replace("s", "#")] = n + ".mp3"
    nombre, sec = NOM[ins]
    cat.append({"id": ins, "nombre": nombre, "ingles": ins, "categoria": sec, "baseUrl": f"instrumentos/{ins}/", "urls": urls,
                "registro": [elegidas[0][0], elegidas[-1][0]]})
    print(ins, len(notas), "→", len(elegidas))
json.dump({"_fuente": "github.com/nbrosowsky/tonejs-instruments (MIT). Muestras: VSCO2 (CC0), Karoryfer, Universidad de Iowa, Freesound (ver sample-source-info).",
           "instrumentos": cat}, open(os.path.join(dst, "catalogo.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
