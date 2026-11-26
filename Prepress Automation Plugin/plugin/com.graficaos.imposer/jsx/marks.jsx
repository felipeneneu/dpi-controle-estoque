// ── Prepress Automation — marks.jsx ──
// Implementação fiel do motor de marcas SmartMarks do Kodak Preps 9 (Sample Group)
// e controle de marcas de pré-impressão em camadas independentes.

// ── Helpers de Camada e Cores ──────────────────────────────────────

function ensureTargetLayer(doc, layerName) {
    var layer = null;
    try {
        layer = doc.layers.getByName(layerName);
    } catch (e) {
        layer = doc.layers.add();
        layer.name = layerName;
    }

    // Desbloquear e tornar visível toda a hierarquia
    unlockLayerChain(layer);

    var oldGuidesLocked = false;
    try {
        oldGuidesLocked = doc.guidesLocked;
        if (oldGuidesLocked) doc.guidesLocked = false;
    } catch (eGL1) {}

    // Limpar itens anteriores dessa camada de marcas
    try {
        for (var i = layer.pageItems.length - 1; i >= 0; i--) {
            try { layer.pageItems[i].locked = false; } catch (eL) {}
            try { layer.pageItems[i].remove(); } catch (eR) {}
        }
    } catch (eClean) {}

    try {
        if (oldGuidesLocked) doc.guidesLocked = true;
    } catch (eGL2) {}

    try {
        if (doc.layers.length > 1 && doc.layers[0] !== layer) {
            layer.zOrder(ZOrderMethod.BRINGTOFRONT);
        }
    } catch (eZO) {}
    return layer;
}

function getRegistrationColor(doc) {
    try {
        return doc.swatches.getByName("[Registration]").color;
    } catch (e) {
        var c = new CMYKColor();
        c.cyan = 100;
        c.magenta = 100;
        c.yellow = 100;
        c.black = 100;
        return c;
    }
}

function getOrCreateSpotColor(doc, spotName, c, m, y, k) {
    try {
        var spot = doc.spots.getByName(spotName);
        var sc = new SpotColor();
        sc.spot = spot;
        sc.tint = 100;
        return sc;
    } catch (eNotFound) {
        try {
            var newSpot = doc.spots.add();
            newSpot.name = spotName;
            newSpot.colorType = ColorModel.SPOT;
            var cmyk = new CMYKColor();
            cmyk.cyan = c;
            cmyk.magenta = m;
            cmyk.yellow = y;
            cmyk.black = k;
            newSpot.color = cmyk;
            var sc2 = new SpotColor();
            sc2.spot = newSpot;
            sc2.tint = 100;
            return sc2;
        } catch (eAdd) {
            return getCmykColor(c, m, y, k);
        }
    }
}

function parseBleedPt(opt, mm2pt) {
    var b = { top: 0, bottom: 0, left: 0, right: 0 };
    if (!opt) return b;
    if (opt.bleed && typeof opt.bleed === "object") {
        var t = parseFloat(opt.bleed.top);
        var bot = parseFloat(opt.bleed.bottom);
        var l = parseFloat(opt.bleed.left);
        var r = parseFloat(opt.bleed.right);
        if (isFinite(t) && t > 0) b.top = t * mm2pt;
        if (isFinite(bot) && bot > 0) b.bottom = bot * mm2pt;
        if (isFinite(l) && l > 0) b.left = l * mm2pt;
        if (isFinite(r) && r > 0) b.right = r * mm2pt;
    } else if (opt.bleedMm !== undefined) {
        var val = parseFloat(opt.bleedMm);
        if (isFinite(val) && val > 0) {
            var valPt = val * mm2pt;
            b.top = valPt;
            b.bottom = valPt;
            b.left = valPt;
            b.right = valPt;
        }
    }
    return b;
}

function getCmykColor(c, m, y, k) {
    var col = new CMYKColor();
    col.cyan = c;
    col.magenta = m;
    col.yellow = y;
    col.black = k;
    return col;
}

function drawMarkLine(layer, x1, y1, x2, y2, color, strokeWidth) {
    var line = layer.pathItems.add();
    line.setEntirePath([[x1, y1], [x2, y2]]);
    line.filled = false;
    line.stroked = true;
    line.strokeWidth = (strokeWidth !== undefined && strokeWidth > 0) ? strokeWidth : 0.25;
    line.strokeColor = color;
    return line;
}

// ── Função Principal de Aplicação de Marcas ────────────────────────

function drawPrepsSmartMarks(planJson, optionsJson) {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"errorCode":"E_NO_DOC","message":"Nenhum documento aberto."}';
        }

        var doc = app.activeDocument;
        var plan = typeof planJson === "string" ? JSON.parse(planJson) : planJson;
        var opt = typeof optionsJson === "string" ? JSON.parse(optionsJson) : (optionsJson || {});

        if (!plan || !plan.placements || plan.placements.length === 0) {
            return '{"success":false,"errorCode":"E_NO_PLACEMENTS","message":"Plano sem posicoes para marcas."}';
        }

        var mm2pt = 72.0 / 25.4;
        var regColor = getRegistrationColor(doc);

        // Coordenadas de origem da prancheta ativa
        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()];
        var abRect = ab.artboardRect; // [left, top, right, bottom]
        var originX = abRect[0];
        var originY = abRect[1];
        var sheetW = Math.abs(abRect[2] - abRect[0]);
        var sheetH = Math.abs(abRect[1] - abRect[3]);

        // Se keepArtboard for falso e sheet estiver no plano, a prancheta foi movida para [0, 0]
        if (!opt.keepArtboard && plan.sheet) {
            originX = 0;
            originY = 0;
            sheetW = plan.sheet.widthMm * mm2pt;
            sheetH = plan.sheet.heightMm * mm2pt;
        }

        // Parâmetros configuráveis de marcas (com defaults exatos do Preps 9)
        // Cropmarks.smk do Preps 9: smartoffsetx = 9 pt (3.175mm), smartoffsety = 18 pt (6.35mm), hairline = 0.25 pt
        var markOffsetPt = (opt.markOffsetPt !== undefined && isFinite(opt.markOffsetPt)) ? opt.markOffsetPt : (9.0);
        var markLengthPt = (opt.markLengthPt !== undefined && isFinite(opt.markLengthPt)) ? opt.markLengthPt : (18.0);
        var strokeWidthPt = (opt.strokeWidthPt !== undefined && isFinite(opt.strokeWidthPt)) ? opt.strokeWidthPt : (0.25);
        var outsideOnly = (opt.outsideOnly !== undefined) ? opt.outsideOnly : true;
        var bleed = parseBleedPt(opt, mm2pt);
        var marksType = opt.marksType || "preps_sample_group";
        var isTrimMode = (opt.artSizeMode !== "bleed"); // Padrão Preps: dimensão nominal informada é o TrimBox

        // 1. Guias de TrimBox (se habilitado)
        if (opt.drawTrimBoxGuides) {
            var trimLayer = ensureTargetLayer(doc, "Guias_TrimBox");
            drawTrimBoxGuides(plan, trimLayer, originX, originY, mm2pt, bleed, isTrimMode);
        }

        // 2. Marcas de Corte (Cropmarks)
        if (marksType === "preps_sample_group" || marksType === "preps_cropmarks") {
            var cropLayer = ensureTargetLayer(doc, "Marcas_Corte");
            drawCropMarksPreps(plan, cropLayer, originX, originY, mm2pt, bleed, markOffsetPt, markLengthPt, strokeWidthPt, outsideOnly, regColor, isTrimMode);
        }

        // 2b. Marcas Mimaki FineCut (Todas as variantes)
        if (marksType.indexOf("mimaki_") === 0 || marksType === "moldura") {
            drawMimakiAllMarks(plan, doc, opt, originX, originY, mm2pt, regColor);
        }

        // 3. Slugline (Sample Group)
        if (marksType === "preps_sample_group" && opt.drawSlugline !== false) {
            var slugLayer = ensureTargetLayer(doc, "Marcas_Slugline");
            drawPrepsSlugline(plan, doc, slugLayer, originX, originY, sheetH, regColor);
        }

        // 4. ColorBar (Sample Group)
        if (marksType === "preps_sample_group" && opt.drawColorBar !== false) {
            var colorBarLayer = ensureTargetLayer(doc, "Marcas_ColorBar");
            drawPrepsColorBar(plan, colorBarLayer, originX, originY, sheetW, mm2pt, opt);
        }

        app.redraw();
        return '{"success":true,"message":"Marcas Preps aplicadas com sucesso."}';
    } catch (e) {
        return '{"success":false,"errorCode":"E_MARKS","message":"' + escapeJson(e.message) + '"}';
    }
}

// ── 1. Guias de TrimBox ────────────────────────────────────────────

function drawTrimBoxGuides(plan, layer, originX, originY, mm2pt, bleed, isTrimMode) {
    layer.printable = false; // Bloqueado para impressão: estritamente para visualização na prancheta
    for (var i = 0; i < plan.placements.length; i++) {
        var p = plan.placements[i];
        var cellLeft = originX + (p.xMm * mm2pt);
        var cellTop = originY - (p.yMm * mm2pt);
        var cellW = p.widthMm * mm2pt;
        var cellH = p.heightMm * mm2pt;

        var trimLeft = isTrimMode ? cellLeft : (cellLeft + bleed.left);
        var trimTop = isTrimMode ? cellTop : (cellTop - bleed.top);
        var trimW = isTrimMode ? cellW : Math.max(0.1, cellW - (bleed.left + bleed.right));
        var trimH = isTrimMode ? cellH : Math.max(0.1, cellH - (bleed.top + bleed.bottom));

        var guideRect = layer.pathItems.rectangle(trimTop, trimLeft, trimW, trimH);
        guideRect.filled = false;
        guideRect.stroked = true;
        guideRect.strokeWidth = 0.25;
        guideRect.guides = true; // Transforma em linha-guia nativa do Illustrator (Ctrl + ;)
        guideRect.locked = true; // Bloqueado contra edição acidental
    }
}

// ── 2. Preps SmartCropMarks ────────────────────────────────────────

function drawCropMarksPreps(plan, layer, originX, originY, mm2pt, bleed, offsetPt, lengthPt, strokePt, outsideOnly, regColor, isTrimMode) {
    var placements = plan.placements;
    if (!placements || placements.length === 0) return;

    // Bounding box global de todo o conteúdo gráfico imposto (BleedBox perimetral da grade)
    var minX = 1e300, maxX = -1e300, maxTop = -1e300, minBottom = 1e300;

    // Mapas de linhas de corte reais (TrimBox) únicas
    var xCutMap = {};
    var yCutMap = {};

    for (var i = 0; i < placements.length; i++) {
        var p = placements[i];
        var cellLeft = originX + (p.xMm * mm2pt);
        var cellTop = originY - (p.yMm * mm2pt);
        var cellW = p.widthMm * mm2pt;
        var cellH = p.heightMm * mm2pt;

        var trimLeft = isTrimMode ? cellLeft : (cellLeft + bleed.left);
        var trimRight = isTrimMode ? (cellLeft + cellW) : (cellLeft + cellW - bleed.right);
        var trimTop = isTrimMode ? cellTop : (cellTop - bleed.top);
        var trimBottom = isTrimMode ? (cellTop - cellH) : (cellTop - cellH + bleed.bottom);

        var bleedBoxLeft = isTrimMode ? (trimLeft - bleed.left) : cellLeft;
        var bleedBoxRight = isTrimMode ? (trimRight + bleed.right) : (cellLeft + cellW);
        var bleedBoxTop = isTrimMode ? (trimTop + bleed.top) : cellTop;
        var bleedBoxBottom = isTrimMode ? (trimBottom - bleed.bottom) : (cellTop - cellH);

        if (bleedBoxLeft < minX) minX = bleedBoxLeft;
        if (bleedBoxRight > maxX) maxX = bleedBoxRight;
        if (bleedBoxTop > maxTop) maxTop = bleedBoxTop;
        if (bleedBoxBottom < minBottom) minBottom = bleedBoxBottom;

        // Chave com 1 casa decimal para agrupar linhas colineares / compartilhadas (corte seco)
        var keyL = (Math.round(trimLeft * 10) / 10).toFixed(1);
        var keyR = (Math.round(trimRight * 10) / 10).toFixed(1);
        var keyT = (Math.round(trimTop * 10) / 10).toFixed(1);
        var keyB = (Math.round(trimBottom * 10) / 10).toFixed(1);

        xCutMap[keyL] = trimLeft;
        xCutMap[keyR] = trimRight;
        yCutMap[keyT] = trimTop;
        yCutMap[keyB] = trimBottom;
    }

    if (outsideOnly) {
        // ── Preps SmartCropMarks Perimetrais (Padrão Indústria / Kodak Preps 9) ──
        // As marcas são geradas no perímetro externo da folha/grade, iniciando FORA do BleedBox
        // perimetral da grade e apontando com precisão absoluta para cada linha de corte TrimBox.

        // Marcas verticais externas (alinhadas a cada corte vertical cutX do TrimBox)
        // No topo: inicia fora da grade (maxTop + offsetPt) e sobe lengthPt
        // Na base: inicia fora da grade (minBottom - offsetPt) e desce lengthPt
        for (var kx in xCutMap) {
            if (!xCutMap.hasOwnProperty(kx)) continue;
            var cutX = xCutMap[kx];
            drawMarkLine(layer, cutX, maxTop + offsetPt, cutX, maxTop + offsetPt + lengthPt, regColor, strokePt);
            drawMarkLine(layer, cutX, minBottom - offsetPt, cutX, minBottom - offsetPt - lengthPt, regColor, strokePt);
        }

        // Marcas horizontais externas (alinhadas a cada corte horizontal cutY do TrimBox)
        // Na esquerda: inicia fora da grade (minX - offsetPt) e vai à esquerda lengthPt
        // Na direita: inicia fora da grade (maxX + offsetPt) e vai à direita lengthPt
        for (var ky in yCutMap) {
            if (!yCutMap.hasOwnProperty(ky)) continue;
            var cutY = yCutMap[ky];
            drawMarkLine(layer, minX - offsetPt - lengthPt, cutY, minX - offsetPt, cutY, regColor, strokePt);
            drawMarkLine(layer, maxX + offsetPt, cutY, maxX + offsetPt + lengthPt, cutY, regColor, strokePt);
        }
    } else {
        // ── Marcas nos 4 Cantos de Cada Pose Individual (TrimBox Corner Marks) ──
        for (var j = 0; j < placements.length; j++) {
            var pj = placements[j];
            var cL = originX + (pj.xMm * mm2pt);
            var cT = originY - (pj.yMm * mm2pt);
            var cW = pj.widthMm * mm2pt;
            var cH = pj.heightMm * mm2pt;

            var tL = isTrimMode ? cL : (cL + bleed.left);
            var tR = isTrimMode ? (cL + cW) : (cL + cW - bleed.right);
            var tT = isTrimMode ? cT : (cT - bleed.top);
            var tB = isTrimMode ? (cT - cH) : (cT - cH + bleed.bottom);

            // Top-Left: linha H aponta para tT iniciando fora do BleedBox esquerdo
            drawMarkLine(layer, tL - (bleed.left + offsetPt + lengthPt), tT, tL - (bleed.left + offsetPt), tT, regColor, strokePt);
            // Top-Left: linha V aponta para tL iniciando fora do BleedBox superior
            drawMarkLine(layer, tL, tT + (bleed.top + offsetPt + lengthPt), tL, tT + (bleed.top + offsetPt), regColor, strokePt);

            // Top-Right: linha H aponta para tT iniciando fora do BleedBox direito
            drawMarkLine(layer, tR + (bleed.right + offsetPt), tT, tR + (bleed.right + offsetPt + lengthPt), tT, regColor, strokePt);
            // Top-Right: linha V aponta para tR iniciando fora do BleedBox superior
            drawMarkLine(layer, tR, tT + (bleed.top + offsetPt + lengthPt), tR, tT + (bleed.top + offsetPt), regColor, strokePt);

            // Bottom-Left: linha H aponta para tB iniciando fora do BleedBox esquerdo
            drawMarkLine(layer, tL - (bleed.left + offsetPt + lengthPt), tB, tL - (bleed.left + offsetPt), tB, regColor, strokePt);
            // Bottom-Left: linha V aponta para tL iniciando fora do BleedBox inferior
            drawMarkLine(layer, tL, tB - (bleed.bottom + offsetPt), tL, tB - (bleed.bottom + offsetPt + lengthPt), regColor, strokePt);

            // Bottom-Right: linha H aponta para tB iniciando fora do BleedBox direito
            drawMarkLine(layer, tR + (bleed.right + offsetPt), tB, tR + (bleed.right + offsetPt + lengthPt), tB, regColor, strokePt);
            // Bottom-Right: linha V aponta para tR iniciando fora do BleedBox inferior
            drawMarkLine(layer, tR, tB - (bleed.bottom + offsetPt), tR, tB - (bleed.bottom + offsetPt + lengthPt), regColor, strokePt);
        }
    }
}

// ── 3. Preps Slugline ──────────────────────────────────────────────

function drawPrepsSlugline(plan, doc, layer, originX, originY, sheetH, regColor) {
    try {
        // Posição no rodapé inferior esquerdo (Slugline.smk: smartoffsetx: 36 pt, smartoffsety: 18 pt)
        var slugX = originX + 36.0;
        var slugY = (originY - sheetH) + 18.0;

        var d = new Date();
        var dateStr = (d.getDate() < 10 ? "0" : "") + d.getDate() + "/" +
                      ((d.getMonth() + 1) < 10 ? "0" : "") + (d.getMonth() + 1) + "/" +
                      d.getFullYear() + " " +
                      (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" +
                      (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();

        var g = plan.grid || {};
        var docName = doc.name ? doc.name : "Trabalho";
        var textContent = docName + "  |  " + dateStr +
                          "  |  Grade: " + (g.cols || 0) + "x" + (g.rows || 0) +
                          " (" + (g.plannedUnits || 0) + " un)" +
                          "  |  Prepress Automation";

        var textFrame = layer.textFrames.add();
        textFrame.contents = textContent;
        textFrame.left = slugX;
        textFrame.top = slugY;

        var charAttr = textFrame.textRange.characterAttributes;
        charAttr.size = 8;
        charAttr.fillColor = regColor;
        charAttr.strokeColor = new NoColor();
    } catch (eSlug) {}
}

// ── 4. Preps ColorBar (Fiel ao Kodak Preps 9 colorbar.eps / ColorBar.smk) ──

function drawPrepsColorBar(plan, layer, originX, originY, sheetW, mm2pt, opt) {
    try {
        // Especificação original Kodak Preps 9 (colorbar.eps / ColorBar.smk):
        // BoundingBox de cada bloco: 360 pt x 18 pt.
        // Posição vertical: topo da folha com recuo de 9 pt (smartoffsety: -9 pt)
        // Largura dos patches: (360 - 8) / 26 = 13.53846 pt
        // calibratedupmark: true -> Duplicating Mark com recuo lateral de 18 pt em cada margem
        var barW = 360.0;
        var barH = 18.0;
        var topY = originY - 9.0;
        var marginX = 18.0; // Margem padrão das smartoffsetx / smartoffsetb do Preps 9

        var isSingle = opt && opt.colorBarSingle === true;
        var availW = sheetW - (2.0 * marginX);
        var numBars = 1;
        var startX = originX + (sheetW - barW) / 2.0;

        if (!isSingle && availW >= barW) {
            numBars = Math.floor(availW / barW);
            var totalW = numBars * barW;
            startX = originX + marginX + (availW - totalW) / 2.0;
        }

        var patches = [
            // [C, M, Y, K, isStar]
            [100, 0, 0, 0, false],       // 1: solid cyan
            [100, 0, 100, 0, false],     // 2: solid cyan and yellow
            [0, 0, 100, 0, false],       // 3: solid yellow
            [0, 100, 100, 0, false],     // 4: solid yellow and magenta
            [0, 100, 0, 0, false],       // 5: solid magenta
            [100, 100, 0, 0, false],     // 6: solid magenta and cyan
            [100, 0, 0, 0, false],       // 7: solid cyan
            [100, 100, 100, 0, false],   // 8: solid cyan, magenta and yellow
            [40, 40, 40, 0, false],      // 9: 40% cyan, magenta and yellow
            [40, 30, 30, 0, false],      // 10: gray balance
            [0, 0, 0, 40, false],        // 11: 40% black
            [40, 20, 30, 0, false],      // 12: gray balance
            [0, 0, 0, 100, false],       // 13: solid black
            [100, 0, 0, 0, false],       // 14: solid cyan
            [40, 0, 0, 0, false],        // 15: 40% cyan
            [0, 0, 100, 0, false],       // 16: solid yellow
            [0, 0, 40, 0, false],        // 17: 40% yellow
            [0, 100, 0, 0, false],       // 18: solid magenta
            [0, 40, 0, 0, false],        // 19: 40% magenta
            [0, 40, 40, 0, false],       // 20: 40% yellow and magenta
            [40, 0, 40, 0, false],       // 21: 40% cyan and yellow
            [40, 40, 0, 0, false],       // 22: 40% magenta and cyan
            [100, 0, 0, 0, true],        // 23: solid cyan star
            [0, 0, 100, 0, true],        // 24: solid yellow star
            [0, 100, 0, 0, true],        // 25: solid magenta star
            [0, 0, 0, 100, true]         // 26: solid black star
        ];

        var patchW = (360.0 - 8.0) / 26.0; // 13.5384615 pt
        var deg2rad = Math.PI / 180.0;

        for (var b = 0; b < numBars; b++) {
            var curStartX = startX + (b * barW);
            var barGroup = layer.groupItems.add();
            barGroup.name = "Preps_ColorBar_" + (b + 1);

            // 1. Bloco inicial (8 pt): Rótulos "PREPS" e "C M Y K"
            var leadGroup = barGroup.groupItems.add();
            leadGroup.name = "Lead_Info";

            // Texto "PREPS" (Helvetica 2 pt, centralizado verticalmente no offset -0.75 pt)
            try {
                var tfP = leadGroup.textFrames.pointText([curStartX + 0.75, topY - 9.75]);
                tfP.contents = "PREPS";
                var caP = tfP.textRange.characterAttributes;
                caP.size = 2.0;
                caP.fillColor = getCmykColor(0, 0, 0, 100);
                caP.strokeColor = new NoColor();
                try { caP.textFont = app.textFonts.getByName("Helvetica"); } catch(eH) {}
            } catch (ePtP) {
                try {
                    var tfP2 = leadGroup.textFrames.add();
                    tfP2.contents = "PREPS";
                    tfP2.left = curStartX + 0.75;
                    tfP2.top = topY - 8.25;
                    var caP2 = tfP2.textRange.characterAttributes;
                    caP2.size = 2.0;
                    caP2.fillColor = getCmykColor(0, 0, 0, 100);
                    caP2.strokeColor = new NoColor();
                } catch(eP2) {}
            }

            // Letras condensadas "C", "M", "Y", "K" (Helvetica-Bold 8 pt, condensada 3.75 pt = 47%)
            var addLeadLetter = function(letterChar, col, xRel, yBaseRel) {
                try {
                    var tfL = leadGroup.textFrames.pointText([curStartX + xRel, topY - yBaseRel]);
                    tfL.contents = letterChar;
                    var caL = tfL.textRange.characterAttributes;
                    caL.size = 8.0;
                    caL.horizontalScale = 47.0; // Condensação anamórfica fiel ao PostScript [3.75 0 0 8 0 0]
                    caL.fillColor = col;
                    caL.strokeColor = new NoColor();
                    try { caL.textFont = app.textFonts.getByName("Helvetica-Bold"); } catch(eHB) {}
                } catch (ePtL) {
                    try {
                        var tfL2 = leadGroup.textFrames.add();
                        tfL2.contents = letterChar;
                        tfL2.left = curStartX + xRel;
                        tfL2.top = topY - (yBaseRel - 6.5);
                        var caL2 = tfL2.textRange.characterAttributes;
                        caL2.size = 7.0;
                        caL2.horizontalScale = 50.0;
                        caL2.fillColor = col;
                        caL2.strokeColor = new NoColor();
                    } catch(eL2) {}
                }
            };

            addLeadLetter("C", getCmykColor(100, 0, 0, 0), 0.75, 7.0);
            addLeadLetter("M", getCmykColor(0, 100, 0, 0), 4.25, 7.0);
            addLeadLetter("Y", getCmykColor(0, 0, 100, 0), 0.75, 17.0);
            addLeadLetter("K", getCmykColor(0, 0, 0, 100), 4.25, 17.0);

            // 2. Os 26 patches idênticos ao Kodak Preps 9
            var patchLeftStart = curStartX + 8.0;

            for (var i = 0; i < patches.length; i++) {
                var pData = patches[i];
                var col = getCmykColor(pData[0], pData[1], pData[2], pData[3]);
                var px = patchLeftStart + (i * patchW);
                var isStar = pData[4];

                if (!isStar) {
                    var rect = barGroup.pathItems.rectangle(topY, px, patchW, barH);
                    rect.stroked = false;
                    rect.filled = true;
                    rect.fillColor = col;
                } else {
                    // Patch com estrela Siemens (Roseta de 36 fatias, raio 72 pt com clipping retangular no patch)
                    var starGroup = barGroup.groupItems.add();
                    starGroup.name = "Patch_" + (i + 1) + "_Star";

                    // Máscara de recorte do patch exato (13.54 x 18 pt)
                    var clipRect = starGroup.pathItems.rectangle(topY, px, patchW, barH);
                    clipRect.stroked = false;
                    clipRect.filled = false;
                    clipRect.clipping = true;

                    var centerX = px + (patchW / 2.0);
                    var centerY = topY - (barH / 2.0);
                    var radius = 72.0; // 72 pt original do colorbar.eps

                    for (var s = 0; s < 36; s++) {
                        var a1 = (2.5 + (s * 10.0)) * deg2rad;
                        var a2 = (7.5 + (s * 10.0)) * deg2rad;

                        var x1 = centerX + radius * Math.sin(a1);
                        var y1 = centerY + radius * Math.cos(a1);
                        var x2 = centerX + radius * Math.sin(a2);
                        var y2 = centerY + radius * Math.cos(a2);

                        var wedge = starGroup.pathItems.add();
                        wedge.setEntirePath([[centerX, centerY], [x1, y1], [x2, y2]]);
                        wedge.closed = true;
                        wedge.stroked = false;
                        wedge.filled = true;
                        wedge.fillColor = col;
                    }

                    try {
                        clipRect.zOrder(ZOrderMethod.BRINGTOFRONT);
                        starGroup.clipped = true;
                    } catch(eClip) {}
                }
            }
        }
    } catch (eBar) {}
}

// ── Marcas Mimaki FineCut (Todas as Variantes) ─────────────────────

function drawMimakiAllMarks(plan, doc, opt, originX, originY, mm2pt, regColor) {
    try {
        var markLayer = ensureTargetLayer(doc, "FC RegisterMark Layer");
        markLayer.printable = true;

        if (!plan.placements || plan.placements.length === 0) return;

        // Bounding box da grade imposta
        var minX = 1e300, maxX = -1e300, minY = 1e300, maxY = -1e300;
        for (var i = 0; i < plan.placements.length; i++) {
            var pl = plan.placements[i];
            var px = originX + (pl.xMm * mm2pt);
            var py = originY - (pl.yMm * mm2pt);
            var pw = pl.widthMm * mm2pt;
            var ph = pl.heightMm * mm2pt;
            if (px < minX) minX = px;
            if (px + pw > maxX) maxX = px + pw;
            if (py > maxY) maxY = py;
            if (py - ph < minY) minY = py - ph;
        }

        var marginMm = (opt.mimakiOffsetMm !== undefined && isFinite(opt.mimakiOffsetMm) && opt.mimakiOffsetMm >= 0) ? opt.mimakiOffsetMm : ((opt.marginMm !== undefined && isFinite(opt.marginMm) && opt.marginMm >= 0) ? opt.marginMm : 5.0);
        var marginPt = marginMm * mm2pt;
        var markSizeMm = (opt.mimakiMarkSizeMm !== undefined && isFinite(opt.mimakiMarkSizeMm) && opt.mimakiMarkSizeMm > 0) ? opt.mimakiMarkSizeMm : 10.0;
        var markSizePt = markSizeMm * mm2pt;
        var strokeWidthMm = (opt.mimakiStrokeMm !== undefined && isFinite(opt.mimakiStrokeMm) && opt.mimakiStrokeMm > 0) ? opt.mimakiStrokeMm : 1.0;
        var strokeWidthPt = strokeWidthMm * mm2pt;

        var marksType = opt.marksType || "mimaki_out_tombo";
        var isRoundFill = opt.mimakiRoundFill === true || marksType === "mimaki_fcrm";
        var addDirectionMark = opt.mimakiAddDirectionMark !== false;

        // Cores spot oficiais Mimaki FineCut
        var markColor = getOrCreateSpotColor(doc, "MimakiFCRM", 0, 0, 0, 100);
        var roundColor = getOrCreateSpotColor(doc, "MimakiFCRMRnd", 0, 0, 0, 0);
        var dirColor = getOrCreateSpotColor(doc, "MimakiFCRMDir", 0, 0, 0, 100);

        // Coordenadas das 4 marcas (Top-Left, Top-Right, Bottom-Right, Bottom-Left)
        // outerL/R/T/B delimitam o retângulo externo (grade + margem de segurança)
        var outerL = minX - marginPt;
        var outerR = maxX + marginPt;
        var outerT = maxY + marginPt;
        var outerB = minY - marginPt;

        // Fundo Branco de Contraste (RoundFill / MimakiFCRMRnd / RDG_WHITE)
        // Posicionado 100% EXTERNO à arte, envolvendo as marcas nos 4 cantos
        if (isRoundFill) {
            var padExtra = 2.0 * mm2pt;
            var padSize = markSizePt + padExtra;
            var corners = [
                [outerL - markSizePt - padExtra, outerT + markSizePt + padExtra], // TL
                [outerR, outerT + markSizePt + padExtra],                         // TR
                [outerR, outerB],                                                 // BR
                [outerL - markSizePt - padExtra, outerB]                          // BL (Origin)
            ];
            for (var c = 0; c < corners.length; c++) {
                var pad = markLayer.pathItems.rectangle(corners[c][1], corners[c][0], padSize, padSize);
                pad.filled = true;
                pad.fillColor = roundColor;
                pad.stroked = false;
                try {
                    var tPad = pad.tags.add();
                    tPad.name = "MimakiFineCutTomboRoundTag";
                    tPad.value = "MimakiFCRMRnd";
                } catch (eTP) {}
            }
        }

        if (marksType === "mimaki_square_tombo") {
            // ── SQUARE TOMBO (Zero-Margin para mesas de corte CF/CFX) ──
            // Blocos quadrados posicionados 100% EXTERNOS à área da arte/margem
            var squares = [
                [outerL - markSizePt, outerT + markSizePt],       // TL: acima e à esquerda
                [outerR, outerT + markSizePt],                    // TR: acima e à direita
                [outerR, outerB],                                 // BR: abaixo e à direita
                [outerL - markSizePt, outerB]                     // BL: abaixo e à esquerda (Origem)
            ];
            for (var s = 0; s < squares.length; s++) {
                var sq = markLayer.pathItems.rectangle(squares[s][1], squares[s][0], markSizePt, markSizePt);
                sq.filled = true;
                sq.fillColor = markColor;
                sq.stroked = false;
                try {
                    var tSq = sq.tags.add();
                    tSq.name = "MimakiFineCutTomboTag";
                    tSq.value = "MimakiFineCutSquareTomboTag";
                } catch (eTS) {}
            }
        } else if (marksType === "mimaki_gravo_tombo") {
            // ── GRAVO TOMBO (Cruzes de Registro CNC para fresadoras / routers) ──
            // Centros das cruzes posicionados 100% FORA da área útil
            var halfSize = markSizePt / 2.0;
            var crossCenters = [
                [outerL - halfSize, outerT + halfSize],
                [outerR + halfSize, outerT + halfSize],
                [outerR + halfSize, outerB - halfSize],
                [outerL - halfSize, outerB - halfSize]
            ];
            for (var g = 0; g < crossCenters.length; g++) {
                var cx = crossCenters[g][0];
                var cy = crossCenters[g][1];
                var hLine = markLayer.pathItems.add();
                hLine.setEntirePath([[cx - halfSize, cy], [cx + halfSize, cy]]);
                hLine.stroked = true;
                hLine.strokeWidth = strokeWidthPt;
                hLine.strokeColor = markColor;
                hLine.filled = false;

                var vLine = markLayer.pathItems.add();
                vLine.setEntirePath([[cx, cy - halfSize], [cx, cy + halfSize]]);
                vLine.stroked = true;
                vLine.strokeWidth = strokeWidthPt;
                vLine.strokeColor = markColor;
                vLine.filled = false;

                try {
                    var tCr = hLine.tags.add();
                    tCr.name = "MimakiFineCutTomboTag";
                    tCr.value = "MimakiFineCutGravoTomboTag";
                } catch (eTCr) {}
            }
        } else if (marksType === "mimaki_camera_dot") {
            // ── CAMERA DOT (Fiduciais circulares para reconhecimento CCD) ──
            // Círculos posicionados 100% FORA da área útil
            var dotDia = markSizePt * 0.5; // diâmetro padrão 5mm
            var dotRadius = dotDia / 2.0;
            var dotCenters = [
                [outerL - dotRadius, outerT + dotRadius],
                [outerR + dotRadius, outerT + dotRadius],
                [outerR + dotRadius, outerB - dotRadius],
                [outerL - dotRadius, outerB - dotRadius]
            ];
            for (var d = 0; d < dotCenters.length; d++) {
                var dcx = dotCenters[d][0];
                var dcy = dotCenters[d][1];
                var dot = markLayer.pathItems.ellipse(dcy + dotRadius, dcx - dotRadius, dotDia, dotDia);
                dot.filled = true;
                dot.fillColor = markColor;
                dot.stroked = false;
                try {
                    var tDot = dot.tags.add();
                    tDot.name = "MimakiFineCutTomboTag";
                    tDot.value = "MimakiFineCutCameraDotTag";
                } catch (eTDot) {}
            }
        } else if (marksType === "mimaki_in_tombo") {
            // ── IN-TOMBO (Tipo 2: Cantoneiras L orientadas com margem) ──
            function drawInCorner(vx, vy, hx, vy2) {
                var pth = markLayer.pathItems.add();
                pth.setEntirePath([[hx, vy], [vx, vy], [vx, vy2]]);
                pth.closed = false;
                pth.stroked = true;
                pth.strokeWidth = strokeWidthPt;
                pth.strokeColor = markColor;
                pth.filled = false;
                try {
                    var tIn = pth.tags.add();
                    tIn.name = "MimakiFineCutTomboTag";
                    tIn.value = "MimakiFineCutInTomboTag";
                } catch (eTI) {}
                return pth;
            }
            // Cantoneiras iniciando fora da arte
            drawInCorner(outerL - markSizePt, outerT + markSizePt, outerL, outerT);
            drawInCorner(outerR + markSizePt, outerT + markSizePt, outerR, outerT);
            drawInCorner(outerR + markSizePt, outerB - markSizePt, outerR, outerB);
            drawInCorner(outerL - markSizePt, outerB - markSizePt, outerL, outerB);
        } else {
            // ── OUT-TOMBO (Tipo 1: Cantoneiras L externas padrão Mimaki FineCut) ──
            // Vértices nos 4 cantos da margem com hastes apontando 100% para FORA da arte
            function drawOutCorner(vx, vy, hx, vy2) {
                var pth = markLayer.pathItems.add();
                pth.setEntirePath([[hx, vy], [vx, vy], [vx, vy2]]);
                pth.closed = false;
                pth.stroked = true;
                pth.strokeWidth = strokeWidthPt;
                pth.strokeColor = markColor;
                pth.filled = false;
                try {
                    var tOut = pth.tags.add();
                    tOut.name = "MimakiFineCutTomboTag";
                    tOut.value = isRoundFill ? "MimakiFCRM" : "MimakiFineCutSquareTomboTag";
                } catch (eTO) {}
                return pth;
            }
            // TL: vértice em (outerL, outerT); haste H vai para a esquerda (-X); haste V vai para cima (+Y)
            drawOutCorner(outerL, outerT, outerL - markSizePt, outerT + markSizePt);
            // TR: vértice em (outerR, outerT); haste H vai para a direita (+X); haste V vai para cima (+Y)
            drawOutCorner(outerR, outerT, outerR + markSizePt, outerT + markSizePt);
            // BR: vértice em (outerR, outerB); haste H vai para a direita (+X); haste V vai para baixo (-Y)
            drawOutCorner(outerR, outerB, outerR + markSizePt, outerB - markSizePt);
            // BL: vértice em (outerL, outerB); haste H vai para a esquerda (-X); haste V vai para baixo (-Y)
            drawOutCorner(outerL, outerB, outerL - markSizePt, outerB - markSizePt);
        }

        // Triângulo de Direção de Impressão / Alimentação (AddMark / MimakiFCRMDir)
        // Posicionado no TOPO junto com as marcas de corte, sem tocar em nenhuma delas
        if (addDirectionMark) {
            var triBaseW = 4.0 * mm2pt;
            var triH = 4.5 * mm2pt;
            // X centralizado no topo entre outerL e outerR (livre das cantoneiras TL e TR)
            var triBaseX = (outerL + outerR) / 2.0;
            // Y no topo: base alinhada com outerT + 1.5mm (acima da arte, na mesma altura das marcas)
            var triBaseY = outerT + (1.5 * mm2pt);
            var triTipY = triBaseY + triH;

            var dirTri = markLayer.pathItems.add();
            dirTri.setEntirePath([
                [triBaseX - (triBaseW / 2.0), triBaseY],
                [triBaseX + (triBaseW / 2.0), triBaseY],
                [triBaseX, triTipY]
            ]);
            dirTri.closed = true;
            dirTri.stroked = false;
            dirTri.filled = true;
            dirTri.fillColor = dirColor;
            try {
                var tDir = dirTri.tags.add();
                tDir.name = "MimakiFineCutTomboTag";
                tDir.value = "MimakiFCRMDir";
            } catch (eTD) {}
        }

        // Moldura Perimetral de Corte (MakeFrame / FC Frame Layer) se solicitada
        if (opt.shouldDrawFrame) {
            var frameLayer = ensureTargetLayer(doc, "FC Frame Layer");
            var frameRect = frameLayer.pathItems.rectangle(outerT, outerL, outerR - outerL, outerT - outerB);
            frameRect.filled = false;
            frameRect.stroked = true;
            frameRect.strokeWidth = 0.5;
            frameRect.strokeColor = markColor;
            try {
                var tFrame = frameRect.tags.add();
                tFrame.name = "MimakiFineCutExtractFrameTag";
                tFrame.value = "1";
            } catch (eTF) {}
        }
    } catch (eMimaki) {}
}

var drawMimakiFineCutMarks = drawMimakiAllMarks;
