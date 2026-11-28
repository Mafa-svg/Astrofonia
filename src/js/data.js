function makeRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function generateShower(cfg) {
  const rand = makeRand(cfg.seed);
  const list = [];
  for (let i = 0; i < cfg.count; i++) {
    const r = rand();
    let species = 'electron', cid = 3;
    if (r < cfg.ratios.muon) { species = 'muon'; cid = rand() > 0.5 ? 5 : 6; }
    else if (r < cfg.ratios.muon + cfg.ratios.electron) { species = 'electron'; cid = rand() > 0.5 ? 2 : 3; }
    else { species = 'photon'; cid = 1; }

    const startZ = cfg.firstInteractionKm * (0.42 + 0.58 * rand());
    const angle = rand() * Math.PI * 2;
    const spread = species === 'muon' ? cfg.lateralSpread * 1.18 : cfg.lateralSpread * 0.85;
    const radius = Math.pow(rand(), 1.55) * spread;
    const tiltX = Math.tan((cfg.zenithDeg * Math.PI) / 180) * 65;

    const x = Math.cos(angle) * radius + (rand() - 0.5) * 16;
    const y = Math.sin(angle) * radius + (rand() - 0.5) * 16;
    const tNs = Number((radius * 0.28 + rand() * 34).toFixed(2));
    const baseE = species === 'muon' ? 7.0 : species === 'electron' ? 1.5 : 0.8;
    const energyGeV = Number((baseE * Math.pow(1 / (0.04 + rand()), 0.85) * cfg.energyScale).toFixed(3));
    const normStart = Math.max(0, Math.min(0.84, (1 - startZ / cfg.firstInteractionKm) * 0.55 + (tNs / 250) * 0.35));

    list.push({
      id: i + 1, corsikaId: cid, species,
      startX: Number((tiltX * (startZ / cfg.firstInteractionKm) + (rand() - 0.5) * 12).toFixed(2)),
      startY: Number(((rand() - 0.5) * 12).toFixed(2)),
      startZ: Number(startZ.toFixed(2)),
      x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: 0,
      tNs, energyGeV, playAt: Number((normStart * 5.2 + 0.15).toFixed(3))
    });
  }
  return list.sort((a, b) => a.playAt - b.playAt);
}

const EVENTS = [
  {
    id: 'EV-042', code: 'EV-042 · CORSIKA v7.75', shortLabel: '1 PeV · 18°',
    title: 'Cascada de Protón', primary: 'Protón (p)', energyText: '1.0 × 10¹⁵ eV',
    zenithText: '18°', altitudeText: '19.4 km', durationSec: 6.0,
    narrative: 'Núcleo liviano con penetración profunda. Desarrolla un eje compacto de electrones y fotones rodeado de muones persistentes.',
    particles: generateShower({ seed: 4201, count: 160, firstInteractionKm: 19.4, zenithDeg: 18, lateralSpread: 175, energyScale: 1.0, ratios: { muon: 0.24, electron: 0.48, photon: 0.28 } })
  },
  {
    id: 'EV-118', code: 'EV-118 · CORSIKA v7.75', shortLabel: '5 PeV · 29°',
    title: 'Cascada de Hierro', primary: 'Hierro (⁵⁶Fe)', energyText: '5.0 × 10¹⁵ eV',
    zenithText: '29°', altitudeText: '24.8 km', durationSec: 6.0,
    narrative: 'Núcleo pesado que interactúa a mayor altitud, generando un abanico amplio rico en muones de frecuencias graves.',
    particles: generateShower({ seed: 11809, count: 185, firstInteractionKm: 24.8, zenithDeg: 29, lateralSpread: 235, energyScale: 1.45, ratios: { muon: 0.38, electron: 0.40, photon: 0.22 } })
  },
  {
    id: 'EV-209', code: 'EV-209 · CORSIKA v7.75', shortLabel: '300 TeV · 11°',
    title: 'Cascada Gamma', primary: 'Fotón (γ)', energyText: '3.0 × 10¹⁴ eV',
    zenithText: '11°', altitudeText: '17.2 km', durationSec: 6.0,
    narrative: 'Desarrollo electromagnético casi puro: estrecho, cristalino y de espectro agudo, con escasa componente muónica.',
    particles: generateShower({ seed: 20977, count: 140, firstInteractionKm: 17.2, zenithDeg: 11, lateralSpread: 125, energyScale: 0.85, ratios: { muon: 0.05, electron: 0.50, photon: 0.45 } })
  }
];
