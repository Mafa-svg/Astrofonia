document.addEventListener('DOMContentLoaded', () => {
  // 1. Menú móvil
  const mobBtn = document.getElementById('mobile-toggle');
  const mobDrawer = document.getElementById('mobile-drawer');
  mobBtn.addEventListener('click', () => {
    const open = mobDrawer.classList.toggle('is-open');
    mobBtn.setAttribute('aria-expanded', String(open));
    mobDrawer.setAttribute('aria-hidden', String(!open));
  });
  mobDrawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
    mobDrawer.classList.remove('is-open');
    mobBtn.setAttribute('aria-expanded', 'false');
    mobDrawer.setAttribute('aria-hidden', 'true');
  }));

  // 2. Acordeón estilo Positivus ("Cómo Funciona")
  const accItems = document.querySelectorAll('.acc-item');
  accItems.forEach((item) => {
    const trigger = item.querySelector('.acc-trigger');
    const icon = item.querySelector('.acc-toggle-icon');
    trigger.addEventListener('click', () => {
      const wasOpen = item.classList.contains('is-open');
      accItems.forEach((other) => {
        other.classList.remove('is-open');
        other.querySelector('.acc-trigger').setAttribute('aria-expanded', 'false');
        other.querySelector('.acc-toggle-icon').textContent = '+';
      });
      if (!wasOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        icon.textContent = '−';
      }
    });
  });

  // 3. Laboratorio interactivo Web Audio + Osciloscopio
  const sonifier = new Sonifier();
  const labScope = document.getElementById('lab-scope').getContext('2d');
  let labSpecies = 'muon';
  const labE = document.getElementById('lab-energy');
  const labX = document.getElementById('lab-position');
  const labDt = document.getElementById('lab-spread');

  function labState() {
    return {
      species: labSpecies,
      energyGeV: Math.pow(10, -1 + (Number(labE.value) / 100) * 4),
      xMeters: Number(labX.value) * 2.5,
      spreadNs: Number(labDt.value) * 2
    };
  }

  function updateLab() {
    const st = labState();
    const m = sonifier.map({ species: st.species, energyGeV: st.energyGeV, x: st.xMeters });
    const names = { muon: 'Muón · Senoidal', electron: 'Electrón · Triangular', photon: 'Fotón · Pulso agudo' };
    document.getElementById('lab-species-out').textContent = names[st.species];
    document.getElementById('lab-energy-out').textContent = `${st.energyGeV.toFixed(1)} GeV → ${Math.round(m.freq)} Hz`;
    const side = st.xMeters < -15 ? 'Izquierda' : st.xMeters > 15 ? 'Derecha' : 'Centro';
    document.getElementById('lab-position-out').textContent = `${Math.round(st.xMeters)} m (${side})`;
    document.getElementById('lab-spread-out').textContent = `${st.spreadNs} ns`;
    document.getElementById('scope-freq-readout').textContent = `${Math.round(m.freq)} Hz · ${m.wave.toUpperCase()}`;
    document.getElementById('scope-pan-readout').textContent = `PAN ${m.pan.toFixed(2)}`;
  }

  document.querySelectorAll('#lab-species-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      labSpecies = b.dataset.species;
      document.querySelectorAll('#lab-species-group .seg-btn').forEach((x) => x.classList.toggle('is-active', x === b));
      updateLab();
      sonifier.playLab(labState());
    });
  });
  [labE, labX, labDt].forEach((s) => s.addEventListener('input', updateLab));
  document.getElementById('btn-test-particle').addEventListener('click', () => sonifier.playLab(labState()));

  function drawScope() {
    const w = 480, h = 86;
    labScope.clearRect(0, 0, w, h);
    labScope.strokeStyle = 'rgba(185, 255, 102, 0.14)';
    labScope.beginPath(); labScope.moveTo(0, h / 2); labScope.lineTo(w, h / 2); labScope.stroke();
    const data = sonifier.waveData();
    labScope.strokeStyle = '#B9FF66';
    labScope.lineWidth = 1.8;
    labScope.beginPath();
    if (!data) {
      labScope.moveTo(0, h / 2); labScope.lineTo(w, h / 2); labScope.stroke();
    } else {
      const step = w / data.length;
      for (let i = 0; i < data.length; i++) {
        const y = h / 2 + ((data[i] - 128) / 128) * (h * 0.42);
        i === 0 ? labScope.moveTo(0, y) : labScope.lineTo(i * step, y);
      }
      labScope.stroke();
    }
    requestAnimationFrame(drawScope);
  }

  // 4. Datos abiertos CORSIKA (selector + tabla + exportación)
  let evIdx = 0;
  const evSelector = document.getElementById('event-selector');

  function loadEvent(i) {
    evIdx = i;
    const ev = EVENTS[i];
    evSelector.innerHTML = EVENTS.map((e, idx) =>
      `<button class="ev-btn ${idx === i ? 'is-active' : ''}" data-ev="${idx}">${e.title}</button>`
    ).join('');
    evSelector.querySelectorAll('.ev-btn').forEach((b) => b.addEventListener('click', () => loadEvent(Number(b.dataset.ev))));

    document.getElementById('table-event-name').textContent = `${ev.id} · ${ev.title}`;
    document.getElementById('corsika-table-body').innerHTML = ev.particles.slice(0, 28).map((p) =>
      `<tr><td>${p.corsikaId}</td><td>${p.species}</td><td>${p.x.toFixed(1)}</td><td>${p.y.toFixed(1)}</td><td>${p.tNs.toFixed(1)}</td><td>${p.energyGeV.toFixed(2)}</td></tr>`
    ).join('');
  }

  function dl(content, name, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = name;
    a.click();
  }

  document.getElementById('btn-corsika-csv').addEventListener('click', () => {
    const ev = EVENTS[evIdx];
    const head = 'particle_id,corsika_id,species,x_m,y_m,start_z_km,t_ns,energy_GeV\n';
    const rows = ev.particles.map((p) => `${p.id},${p.corsikaId},${p.species},${p.x},${p.y},${p.startZ},${p.tNs},${p.energyGeV}`).join('\n');
    dl(head + rows, `${ev.id}_corsika_open_data.csv`, 'text/csv;charset=utf-8');
  });

  document.getElementById('btn-corsika-json').addEventListener('click', () => {
    const ev = EVENTS[evIdx];
    dl(JSON.stringify(ev, null, 2), `${ev.id}_corsika.json`, 'application/json');
  });

  loadEvent(0);
  updateLab();
  requestAnimationFrame(drawScope);
});
