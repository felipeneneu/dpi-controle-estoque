// GraficaOS Artboard Imposer — Main JS
(function () {
    'use strict';

    var csInterface = new CSInterface();
    var activeDocState = null;

    // DOM Elements
    var docBadge = document.getElementById('doc-badge');
    var docStatusText = document.getElementById('doc-status-text');
    var sheetPreset = document.getElementById('sheet-preset');
    var sheetW = document.getElementById('sheet-w');
    var sheetH = document.getElementById('sheet-h');
    var mTop = document.getElementById('m-top');
    var mBottom = document.getElementById('m-bottom');
    var mLeft = document.getElementById('m-left');
    var mRight = document.getElementById('m-right');
    var manualGridWrap = document.getElementById('manual-grid-wrap');
    var gridCols = document.getElementById('grid-cols');
    var gridRows = document.getElementById('grid-rows');
    var gutter = document.getElementById('gutter');
    var allowRotation = document.getElementById('allow-rotation');
    var generateMarks = document.getElementById('generate-marks');
    var nameTemplate = document.getElementById('name-template');
    var previewBody = document.getElementById('preview-body');
    var previewBadge = document.getElementById('preview-badge');
    var btnRefresh = document.getElementById('btn-refresh');
    var btnImpose = document.getElementById('btn-impose');
    var progressWrap = document.getElementById('progress-wrap');
    var progressFill = document.getElementById('progress-fill');
    var progressText = document.getElementById('progress-text');

    // Inicialização
    function init() {
        bindEvents();
        refreshDocInfo();
    }

    function bindEvents() {
        btnRefresh.addEventListener('click', refreshDocInfo);
        btnImpose.addEventListener('click', onImposeClick);

        sheetPreset.addEventListener('change', onPresetChange);

        var inputsToWatch = [
            sheetW, sheetH, mTop, mBottom, mLeft, mRight,
            gridCols, gridRows, gutter, allowRotation, nameTemplate
        ];

        inputsToWatch.forEach(function (input) {
            input.addEventListener('input', updatePreview);
            input.addEventListener('change', updatePreview);
        });

        var gridModeRadios = document.querySelectorAll('input[name="grid-mode"]');
        gridModeRadios.forEach(function (radio) {
            radio.addEventListener('change', function () {
                var isManual = document.querySelector('input[name="grid-mode"]:checked').value === 'manual';
                manualGridWrap.style.display = isManual ? 'grid' : 'none';
                updatePreview();
            });
        });

        var distModeRadios = document.querySelectorAll('input[name="dist-mode"]');
        distModeRadios.forEach(function (radio) {
            radio.addEventListener('change', updatePreview);
        });
    }

    function onPresetChange() {
        var val = sheetPreset.value;
        if (val === '330x480') {
            sheetW.value = '330';
            sheetH.value = '480';
        } else if (val === '320x450') {
            sheetW.value = '320';
            sheetH.value = '450';
        } else if (val === '310x470') {
            sheetW.value = '310';
            sheetH.value = '470';
        }
        updatePreview();
    }

    function refreshDocInfo() {
        setDocBadge('warning', 'Detectando...');
        csInterface.evalScript('getActiveDocInfo()', function (result) {
            try {
                var docInfo = JSON.parse(result);
                if (!docInfo.exists) {
                    activeDocState = null;
                    setDocBadge('warning', 'Sem documento');
                    previewBadge.textContent = 'Aviso';
                    previewBody.innerHTML = 'Nenhum documento aberto no Illustrator. Abra um arquivo com pranchetas.';
                    btnImpose.disabled = true;
                    return;
                }

                activeDocState = docInfo;
                setDocBadge('success', docInfo.artboardCount + ' pranchetas');
                btnImpose.disabled = false;
                updatePreview();
            } catch (err) {
                setDocBadge('warning', 'Erro de leitura');
                previewBody.textContent = 'Erro ao ler documento: ' + err.message;
            }
        });
    }

    function setDocBadge(type, text) {
        docBadge.className = 'doc-badge ' + (type === 'success' ? 'badge-success' : 'badge-warning');
        docStatusText.textContent = text;
    }

    function updatePreview() {
        if (!activeDocState) return;

        var sW = parseFloat(sheetW.value) || 330;
        var sH = parseFloat(sheetH.value) || 480;
        var mL = parseFloat(mLeft.value) || 0;
        var mR = parseFloat(mRight.value) || 0;
        var mT = parseFloat(mTop.value) || 0;
        var mB = parseFloat(mBottom.value) || 0;
        var g = parseFloat(gutter.value) || 0;
        var rotAllowed = allowRotation.checked;
        var isManual = document.querySelector('input[name="grid-mode"]:checked').value === 'manual';
        var distMode = document.querySelector('input[name="dist-mode"]:checked').value;

        var uW = sW - mL - mR;
        var uH = sH - mT - mB;

        if (uW <= 0 || uH <= 0) {
            previewBadge.textContent = 'Erro';
            previewBody.innerHTML = '<span style="color:#f87171;">Margens maiores que a chapa.</span>';
            btnImpose.disabled = true;
            return;
        }

        var pw = activeDocState.widthMm;
        var ph = activeDocState.heightMm;
        var n = activeDocState.artboardCount;

        var cols = 0, rows = 0, rotated = false, cap = 0;

        if (isManual) {
            cols = parseInt(gridCols.value, 10) || 1;
            rows = parseInt(gridRows.value, 10) || 1;
            cap = cols * rows;

            var reqW0 = (cols * pw) + ((cols - 1) * g);
            var reqH0 = (rows * ph) + ((rows - 1) * g);
            var reqW90 = (cols * ph) + ((cols - 1) * g);
            var reqH90 = (rows * pw) + ((rows - 1) * g);

            if (reqW0 <= uW + 0.1 && reqH0 <= uH + 0.1) {
                rotated = false;
            } else if (rotAllowed && reqW90 <= uW + 0.1 && reqH90 <= uH + 0.1) {
                rotated = true;
            } else {
                previewBadge.textContent = 'Não cabe';
                previewBody.innerHTML = '<span style="color:#f87171;">Grade ' + cols + '×' + rows + ' excede a área útil (' + uW.toFixed(0) + '×' + uH.toFixed(0) + ' mm).</span>';
                btnImpose.disabled = true;
                return;
            }
        } else {
            // Auto Best Fit
            var c0 = Math.floor((uW + g + 0.1) / (pw + g));
            var r0 = Math.floor((uH + g + 0.1) / (ph + g));
            var cap0 = c0 * r0;

            var c90 = rotAllowed ? Math.floor((uW + g + 0.1) / (ph + g)) : 0;
            var r90 = rotAllowed ? Math.floor((uH + g + 0.1) / (pw + g)) : 0;
            var cap90 = c90 * r90;

            if (cap0 <= 0 && cap90 <= 0) {
                previewBadge.textContent = 'Não cabe';
                previewBody.innerHTML = '<span style="color:#f87171;">A prancheta (' + pw.toFixed(1) + '×' + ph.toFixed(1) + ' mm) não cabe na área útil.</span>';
                btnImpose.disabled = true;
                return;
            }

            if (cap90 > cap0) {
                cols = c90;
                rows = r90;
                rotated = true;
                cap = cap90;
            } else {
                cols = c0;
                rows = r0;
                rotated = false;
                cap = cap0;
            }
        }

        btnImpose.disabled = false;
        var totalSheets = distMode === 'cloned' ? 1 : Math.ceil(n / cap);
        var totalPieces = distMode === 'cloned' ? cap : n;
        var utilArea = (cap * pw * ph) / (uW * uH) * 100;

        previewBadge.textContent = cap + ' un/chapa';
        previewBody.innerHTML =
            '<strong>Grade:</strong> ' + cols + ' col × ' + rows + ' lin (' + cap + ' peças/chapa)<br>' +
            '<strong>Total:</strong> ' + totalPieces + ' peças em <strong>' + totalSheets + ' chapa(s)</strong><br>' +
            '<strong>Orientação:</strong> ' + (rotated ? 'Giro 90° ativado' : 'Original') + ' • Aproveitamento: ~' + utilArea.toFixed(1) + '%';
    }

    function onImposeClick() {
        if (!activeDocState) return;

        var payload = {
            sheetW: parseFloat(sheetW.value),
            sheetH: parseFloat(sheetH.value),
            mTop: parseFloat(mTop.value),
            mBottom: parseFloat(mBottom.value),
            mLeft: parseFloat(mLeft.value),
            mRight: parseFloat(mRight.value),
            gutter: parseFloat(gutter.value),
            allowRotation: allowRotation.checked,
            gridMode: document.querySelector('input[name="grid-mode"]:checked').value,
            gridCols: parseInt(gridCols.value, 10),
            gridRows: parseInt(gridRows.value, 10),
            distMode: document.querySelector('input[name="dist-mode"]:checked').value,
            generateMarks: generateMarks.checked,
            nameTemplate: nameTemplate.value.trim()
        };

        btnImpose.disabled = true;
        btnRefresh.disabled = true;
        progressWrap.style.display = 'block';
        progressFill.style.width = '30%';
        progressText.textContent = 'Iniciando duplicação e imposição...';

        var scriptCall = 'executeArtboardImposition(' + JSON.stringify(JSON.stringify(payload)) + ')';
        csInterface.evalScript(scriptCall, function (result) {
            btnImpose.disabled = false;
            btnRefresh.disabled = false;
            progressFill.style.width = '100%';

            try {
                var res = JSON.parse(result);
                if (res.success) {
                    progressText.textContent = 'Sucesso! ' + res.message;
                    setDocBadge('success', 'Concluído');
                } else {
                    progressText.textContent = 'Erro: ' + res.error;
                    setDocBadge('warning', 'Falhou');
                }
            } catch (e) {
                progressText.textContent = 'Retorno: ' + result;
            }
        });
    }

    init();
})();
