/* ── GraficaOS Imposer — experimental.js (CEP Panel Isolado) ── */
/* Não altera main.js, impose.jsx ou marks.jsx */

(() => {
  'use strict';

  function expGetUnit() {
    const sel = document.getElementById('unitSelector');
    return sel ? sel.value : 'mm';
  }

  function expToMm(val) {
    const num = parseFloat(val) || 0;
    const unit = expGetUnit();
    if (unit === 'cm') return num * 10;
    if (unit === 'pt') return (num * 25.4) / 72.0;
    return num;
  }

  function expVal(id, fallback) {
    const el = document.getElementById(id);
    if (!el) return fallback;
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? v : fallback;
  }

  function expChecked(id, fallback) {
    const el = document.getElementById(id);
    return el ? !!el.checked : fallback;
  }

  function expStr(id, fallback) {
    const el = document.getElementById(id);
    return el ? el.value : fallback;
  }

  function expLog(msg, isError) {
    const area = document.getElementById('logArea');
    if (!area) return;
    const ts = new Date().toLocaleTimeString();
    const prefix = isError ? '[EXP ERRO]' : '[EXP]';
    area.textContent += `[${ts}] ${prefix} ${msg}\n`;
    area.scrollTop = area.scrollHeight;
  }

  function ensureExperimentalJsx(cs, callback) {
    cs.evalScript('typeof runExperimentalImposition === "function" ? "OK" : "MISSING"', (res) => {
      if (res === 'OK') {
        callback(true);
        return;
      }
      try {
        const extPath = cs.getSystemPath(SystemPath.EXTENSION);
        if (typeof require === 'function') {
          const fs = require('fs');
          const path = require('path');
          const fullPath = path.join(extPath, 'jsx', 'experimental.jsx');
          const code = fs.readFileSync(fullPath, 'utf8');
          cs.evalScript(code, () => {
            cs.evalScript('typeof runExperimentalImposition === "function" ? "OK" : "MISSING"', (res2) => {
              callback(res2 === 'OK');
            });
          });
          return;
        }
        const jsxPath = (extPath + '/jsx/experimental.jsx').replace(/\\/g, '/');
        cs.evalScript(`$.evalFile("${jsxPath}")`, () => callback(true));
      } catch (e) {
        expLog('Falha ao carregar jsx/experimental.jsx: ' + e.message, true);
        callback(false);
      }
    });
  }

  function runExperimental() {
    if (typeof CSInterface === 'undefined') {
      expLog('CSInterface indisponível fora do Illustrator.', true);
      return;
    }

    const cs = new CSInterface();
    const bleedTopMm = expToMm(expVal('bleedTop', 0));
    const bleedBottomMm = expToMm(expVal('bleedBottom', 0));
    const bleedLeftMm = expToMm(expVal('bleedLeft', 0));
    const bleedRightMm = expToMm(expVal('bleedRight', 0));
    const artWMm = expToMm(expVal('artW', 90));
    const artHMm = expToMm(expVal('artH', 50));
    const artMode = expStr('artSizeMode', 'trim');

    const trimWMm = artMode === 'bleed' ? Math.max(1, artWMm - bleedLeftMm - bleedRightMm) : artWMm;
    const trimHMm = artMode === 'bleed' ? Math.max(1, artHMm - bleedTopMm - bleedBottomMm) : artHMm;
    const gapMm = expToMm(expVal('gapMm', 0));
    const mm2pt = 72.0 / 25.4;

    const options = {
      sheetWMm: expToMm(expVal('sheetW', 330)),
      sheetHMm: expToMm(expVal('sheetH', 480)),
      keepArtboard: expChecked('chkKeepArtboard', true),
      trimWMm,
      trimHMm,
      targetCopies: Math.max(0, Math.floor(expVal('targetCopies', 0))),
      gapXMm: gapMm,
      gapYMm: gapMm,
      marginMm: expToMm(expVal('marginMm', 0)),
      bleedTopMm,
      bleedBottomMm,
      bleedLeftMm,
      bleedRightMm,
      referenceOrientation: expStr('referenceOrientation', 'head_up'),
      headFoot: expStr('headFootSelector', 'head_to_foot'),
      drawTrimBoxGuides: expChecked('chkTrimBoxGuides', true),
      outsideOnly: expChecked('chkOutsideOnly', true),
      zeroInternalBleed: expChecked('expZeroInternalBleed', true),
      duplexEnabled: expChecked('expDuplexEnabled', false),
      duplexFlip: expStr('expDuplexFlip', 'horizontal'),
      rotateBack180: expChecked('expRotateBack180', false),
      centerOnSheet: expChecked('expCenterOnSheet', true),
      marksType: expStr('marksSelector', 'preps_sample_group'),
      markOffsetPt: expToMm(expVal('markOffset', 3.18)) * mm2pt,
      markLengthPt: expToMm(expVal('markLength', 6.35)) * mm2pt,
      strokeWidthPt: expVal('strokeWidthPt', 0.25),
      showCotas: expChecked('expShowCotas', true),
      cotaRef: expStr('expCotaRef', 'both')
    };

    expLog('Executando imposição experimental...');
    ensureExperimentalJsx(cs, (ok) => {
      if (!ok) {
        expLog('Não foi possível inicializar jsx/experimental.jsx.', true);
        return;
      }
      const payload = JSON.stringify(options).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      cs.evalScript(`runExperimentalImposition('${payload}')`, (raw) => {
        try {
          const res = JSON.parse(raw);
          if (res && res.success) {
            expLog(`Concluído! Grade ${res.cols}x${res.rows} (${res.total} poses) | Folha ${res.sheetW.toFixed(1)}x${res.sheetH.toFixed(1)}mm | F/V: ${res.duplex ? 'Sim' : 'Não'}.`);
          } else {
            expLog((res && res.message) ? res.message : ('Erro: ' + raw), true);
          }
        } catch (e) {
          expLog('Retorno inesperado do Illustrator: ' + raw, true);
        }
      });
    });
  }

  function runAddCotasOnly() {
    if (typeof CSInterface === 'undefined') return;
    const cs = new CSInterface();
    const options = { cotaRef: expStr('expCotaRef', 'base_left') };
    expLog('Adicionando medidas nas marcas existentes...');
    ensureExperimentalJsx(cs, (ok) => {
      if (!ok) return;
      const payload = JSON.stringify(options).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      cs.evalScript(`addGuillotineCotasToExistingMarks('${payload}')`, (raw) => {
        try {
          const res = JSON.parse(raw);
          if (res && res.success) {
            expLog(`Medidas adicionadas em ${res.count} marcas.`);
          } else {
            expLog((res && res.message) ? res.message : ('Erro: ' + raw), true);
          }
        } catch (e) {
          expLog('Retorno inesperado: ' + raw, true);
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btnExpImpose');
    if (btn) btn.addEventListener('click', runExperimental);

    const btnCotas = document.getElementById('btnExpAddCotas');
    if (btnCotas) btnCotas.addEventListener('click', runAddCotasOnly);

    const chkDuplex = document.getElementById('expDuplexEnabled');
    const duplexOpts = document.getElementById('expDuplexOptions');
    if (chkDuplex && duplexOpts) {
      const syncDuplex = () => {
        duplexOpts.style.display = chkDuplex.checked ? 'block' : 'none';
      };
      chkDuplex.addEventListener('change', syncDuplex);
      syncDuplex();
    }
  });
})();
