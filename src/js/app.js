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


  // 2b. Popover informativo (botón ⓘ en Mapeo Sonoro)
  const infoWrap = document.getElementById('mapping-info-wrap');
  const infoBtn = document.getElementById('btn-mapping-info');
  const infoPopover = document.getElementById('mapping-info-popover');
  const infoClose = document.getElementById('btn-mapping-info-close');

  if (infoBtn && infoPopover) {
    const setPopoverOpen = (open) => {
      infoPopover.hidden = !open;
      infoBtn.setAttribute('aria-expanded', String(open));
    };

    infoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setPopoverOpen(infoPopover.hidden);
    });

    if (infoClose) {
      infoClose.addEventListener('click', () => setPopoverOpen(false));
    }

    document.addEventListener('click', (e) => {
      if (!infoPopover.hidden && infoWrap && !infoWrap.contains(e.target)) {
        setPopoverOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !infoPopover.hidden) {
        setPopoverOpen(false);
        infoBtn.focus();
      }
    });
  }

  // 3. Laboratorio interactivo Web Audio + Osciloscopio (coherente con el mapeo real)
  const sonifier = new Sonifier();
  const labScope = document.getElementById('lab-scope').getContext('2d');
  let labComponent = 'mu';
  let labPan = 0;
  const labAlt = document.getElementById('lab-altitude');
  const labE = document.getElementById('lab-energy');
  const labLife = document.getElementById('lab-life');

  function labState() {
    const altitudeNorm = Number(labAlt.value) / 100;
    const energyNorm = (Number(labE.value) - 1) / 99;
    const lifeNorm = Number(labLife.value) / 100;
    return {
      component: labComponent,
      altitudeNorm,
      energyNorm,
      lifeNorm,
      pan: labPan,
      altitudeKm: altitudeNorm * 25,
      energyGeV: Math.pow(10, -2 + energyNorm * 4) // 0.01 a 100 GeV
    };
  }

  function updateLab() {
    const st = labState();
    const m = sonifier.map(st);
    const names = {
      mu: 'Muón (μ) · Senoidal',
      em: 'EM (e±/γ) · Triangular',
      hd: 'Hadrón (hd) · Diente de sierra'
    };
    const panLabel = st.pan < -0.2 ? 'Cascada A (Izq)' : st.pan > 0.2 ? 'Cascada B (Der)' : 'Centro (0.0)';
    document.getElementById('lab-species-out').textContent = names[st.component];
    document.getElementById('lab-alt-out').textContent = `${st.altitudeKm.toFixed(1)} km → ${m.noteName} (${Math.round(m.freq)} Hz)`;
    document.getElementById('lab-energy-out').textContent = `${st.energyGeV < 1 ? st.energyGeV.toFixed(2) : st.energyGeV.toFixed(1)} GeV · ${m.volPct}% (${m.db.toFixed(1)} dB)`;
    document.getElementById('lab-life-out').textContent = `${m.dur.toFixed(2)} s (1×)`;
    document.getElementById('lab-pan-out').textContent = panLabel;
    document.getElementById('scope-freq-readout').textContent = `MIDI ${m.midi} (${m.noteName}) · ${Math.round(m.freq)} Hz`;
    document.getElementById('scope-pan-readout').textContent = `${panLabel.toUpperCase()} · ${m.db.toFixed(1)} dB`;
  }

  document.querySelectorAll('#lab-species-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      labComponent = b.dataset.species;
      document.querySelectorAll('#lab-species-group .seg-btn').forEach((x) => x.classList.toggle('is-active', x === b));
      updateLab();
      sonifier.playLab(labState());
    });
  });

  document.querySelectorAll('#lab-cascade-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      labPan = Number(b.dataset.pan);
      document.querySelectorAll('#lab-cascade-group .seg-btn').forEach((x) => x.classList.toggle('is-active', x === b));
      updateLab();
      sonifier.playLab(labState());
    });
  });

  [labAlt, labE, labLife].forEach((s) => s.addEventListener('input', updateLab));
  document.getElementById('btn-test-particle').addEventListener('click', () => sonifier.playLab(labState()));

  function getRootAccent() {
    return getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() || '#B9FF66';
  }

  function drawScope() {
    const w = 480, h = 86;
    const accent = getRootAccent();
    labScope.clearRect(0, 0, w, h);
    labScope.save();
    labScope.globalAlpha = 0.22;
    labScope.strokeStyle = accent;
    labScope.beginPath(); labScope.moveTo(0, h / 2); labScope.lineTo(w, h / 2); labScope.stroke();
    labScope.restore();
    const data = sonifier.waveData();
    labScope.strokeStyle = accent;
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

  // 4. Vista previa de un CSV real de trayectorias CORSIKA
  const CSV_PREVIEW_URL = './data/carbono_E00100GeV_Z00_A000_preview.csv';
  const csvHead = document.getElementById('corsika-table-head');
  const csvBody = document.getElementById('corsika-table-body');
  const csvStatus = document.getElementById('csv-preview-status');
  const csvDownload = document.getElementById('btn-corsika-csv');

  function parseCsvLine(line) {
    const fields = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' && quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === ',' && !quoted) {
        fields.push(field);
        field = '';
      } else {
        field += char;
      }
    }
    fields.push(field);
    return fields;
  }

  function renderCsvPreview(csvText, sourceLabel) {
    const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new Error('El CSV no contiene filas de datos.');

    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1, 13).map(parseCsvLine);
    if (rows.some((row) => row.length !== headers.length)) {
      throw new Error('El CSV contiene filas con un número de columnas inesperado.');
    }

    if (csvHead) {
      csvHead.replaceChildren(...headers.map((header) => {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = header;
        return cell;
      }));
    }
    if (csvBody) {
      csvBody.replaceChildren(...rows.map((row) => {
        const tr = document.createElement('tr');
        tr.append(...row.map((value) => {
          const cell = document.createElement('td');
          cell.textContent = value;
          return cell;
        }));
        return tr;
      }));
    }
    if (csvDownload && !csvDownload.getAttribute('href')) {
      csvDownload.href = URL.createObjectURL(new Blob([csvText], { type: 'text/csv;charset=utf-8' }));
    }
    if (csvStatus) {
      csvStatus.textContent = `Mostrando ${rows.length} segmentos reales (${sourceLabel}).`;
    }
  }

  async function initCsvPreview() {
    try {
      const res = await fetch(CSV_PREVIEW_URL);
      if (res.ok) {
        const text = await res.text();
        renderCsvPreview(text, 'carbono · 100 GeV');
        return;
      }
    } catch (_) {
      // Si se abre sin servidor (file://), usa el respaldo incluido en js/data.js
    }

    try {
      if (!window.CORSIKA_CSV_PREVIEW) throw new Error('No se encontró la muestra CSV.');
      renderCsvPreview(window.CORSIKA_CSV_PREVIEW, 'muestra local · carbono 100 GeV');
    } catch (error) {
      console.error('No se pudo mostrar la muestra CSV de CORSIKA:', error);
      if (csvBody) csvBody.replaceChildren();
      if (csvStatus) csvStatus.textContent = `No se pudo mostrar la muestra CSV: ${error.message}`;
    }
  }

  initCsvPreview();
  updateLab();
  requestAnimationFrame(drawScope);
});
