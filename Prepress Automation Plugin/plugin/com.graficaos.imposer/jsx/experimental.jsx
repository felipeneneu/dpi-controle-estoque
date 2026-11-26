/* ── GraficaOS Imposer — experimental.jsx (ExtendScript ES3) ── */
/* Módulo experimental isolado: Sangria Seletiva (Clip Preps), Frente/Verso (2 Pranchetas) e Cotas de Guilhotina (mm) */
/* NÃO altera impose.jsx nem marks.jsx */

function expEscapeJson(str) {
    return String(str || "")
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\r/g, "\\r")
        .replace(/\n/g, "\\n");
}

function expIsTechnicalLayerName(name) {
    if (!name) return false;
    var u = String(name).toUpperCase();
    return u.indexOf("MARCAS_") === 0 ||
           u.indexOf("GUIAS_") === 0 ||
           u.indexOf("TEMP_GRAFICAOS_") === 0 ||
           u.indexOf("EXP_MARCAS_") === 0 ||
           u.indexOf("EXP_GUIAS_") === 0;
}

function expUnlockLayerChain(layer) {
    var cur = layer;
    while (cur && cur.typename === "Layer") {
        try { cur.locked = false; } catch (e) {}
        try { cur.visible = true; } catch (e2) {}
        cur = cur.parent;
    }
}

function expEnsureLayer(doc, name, belowArtwork) {
    var layer = null;
    for (var i = 0; i < doc.layers.length; i++) {
        if (doc.layers[i].name === name) {
            layer = doc.layers[i];
            break;
        }
    }
    if (!layer) {
        layer = doc.layers.add();
        layer.name = name;
        if (belowArtwork) {
            try { layer.zOrder(ZOrderMethod.SENDTOBACK); } catch (e) {}
        }
    }
    expUnlockLayerChain(layer);
    return layer;
}

function expClearLayer(layer) {
    for (var i = layer.pageItems.length - 1; i >= 0; i--) {
        try { layer.pageItems[i].remove(); } catch (e) {}
    }
}

function expGetRegistrationColor(doc) {
    try {
        for (var i = 0; i < doc.swatches.length; i++) {
            var sw = doc.swatches[i];
            if (sw.color && sw.color.typename === "SpotColor" && sw.color.spot.colorType === ColorModel.REGISTRATION) {
                return sw.color;
            }
        }
        return doc.swatches["[Registration]"].color;
    } catch (e) {
        var c = new CMYKColor();
        c.cyan = 100; c.magenta = 100; c.yellow = 100; c.black = 100;
        return c;
    }
}

function expGetCmyk(c, m, y, k) {
    var col = new CMYKColor();
    col.cyan = c; col.magenta = m; col.yellow = y; col.black = k;
    return col;
}

function expRectIntersects(b1, b2) {
    return !(b1[2] < b2[0] || b1[0] > b2[2] || b1[3] > b2[1] || b1[1] < b2[3]);
}

function expGetClippingMask(group) {
    try {
        for (var i = 0; i < group.pageItems.length; i++) {
            var it = group.pageItems[i];
            if ((it.typename === "PathItem" && it.clipping) || (it.typename === "CompoundPathItem" && it.pathItems.length > 0 && it.pathItems[0].clipping)) {
                return it;
            }
        }
    } catch (e) {}
    return null;
}

function expGetRealItemBounds(item) {
    try {
        if (item.typename === "GroupItem" && item.clipped) {
            var mask = expGetClippingMask(item);
            if (mask) return mask.geometricBounds;
        }
        return item.visibleBounds;
    } catch (e) {
        return item.geometricBounds;
    }
}

function expGetItemsBounds(items) {
    var minX = 1e30, maxY = -1e30, maxX = -1e30, minY = 1e30;
    for (var i = 0; i < items.length; i++) {
        var b = expGetRealItemBounds(items[i]);
        if (b[0] < minX) minX = b[0];
        if (b[1] > maxY) maxY = b[1];
        if (b[2] > maxX) maxX = b[2];
        if (b[3] < minY) minY = b[3];
    }
    return [minX, maxY, maxX, minY];
}

function expCollectArtboardItems(doc, abIndex) {
    var abRect = doc.artboards[abIndex].artboardRect;
    var items = [];
    for (var li = 0; li < doc.layers.length; li++) {
        var lyr = doc.layers[li];
        if (!lyr.visible || expIsTechnicalLayerName(lyr.name)) continue;
        for (var pi = 0; pi < lyr.pageItems.length; pi++) {
            var it = lyr.pageItems[pi];
            if (it.hidden) continue;
            try {
                if (expRectIntersects(expGetRealItemBounds(it), abRect)) {
                    items.push(it);
                }
            } catch (e) {}
        }
    }
    return items;
}

function expCollectSelectedItems(doc) {
    var items = [];
    if (!doc.selection || doc.selection.length === 0) return items;
    for (var i = 0; i < doc.selection.length; i++) {
        var it = doc.selection[i];
        try {
            if (it.layer && expIsTechnicalLayerName(it.layer.name)) continue;
            items.push(it);
        } catch (e) {}
    }
    return items;
}

function expBuildCellGroup(targetLayer, srcItems, srcBounds, centerX, centerY, clipLeft, clipTop, clipW, clipH, rotateDeg) {
    var grp = targetLayer.groupItems.add();
    var srcCX = (srcBounds[0] + srcBounds[2]) / 2.0;
    var srcCY = (srcBounds[1] + srcBounds[3]) / 2.0;
    var dx = centerX - srcCX;
    var dy = centerY - srcCY;

    var innerGrp = grp.groupItems.add();
    for (var i = 0; i < srcItems.length; i++) {
        try {
            var dup = srcItems[i].duplicate(innerGrp, ElementPlacement.PLACEATEND);
            dup.translate(dx, dy);
        } catch (eDup) {}
    }

    if (rotateDeg && rotateDeg !== 0) {
        try {
            innerGrp.rotate(rotateDeg, true, true, true, true, Transformation.CENTER);
        } catch (eRot) {}
    }

    var mask = grp.pathItems.rectangle(clipTop, clipLeft, clipW, clipH);
    mask.stroked = false;
    mask.filled = false;
    mask.clipping = true;
    mask.move(grp, ElementPlacement.PLACEATBEGINNING);
    grp.clipped = true;
    return grp;
}

function expDrawLine(layer, x1, y1, x2, y2, color, strokePt) {
    var p = layer.pathItems.add();
    p.setEntirePath([[x1, y1], [x2, y2]]);
    p.filled = false;
    p.stroked = true;
    p.strokeColor = color;
    p.strokeWidth = strokePt;
    return p;
}

function expDrawLabel(layer, textStr, x, y, color, fontSizePt, rotationDeg) {
    var tf = layer.textFrames.pointText([x, y]);
    tf.contents = textStr;
    tf.textRange.characterAttributes.size = fontSizePt;
    tf.textRange.characterAttributes.fillColor = color;
    try { tf.textRange.characterAttributes.textFont = app.textFonts.getByName("ArialMT"); } catch (e) {}
    if (rotationDeg && rotationDeg !== 0) {
        tf.rotate(rotationDeg, true, true, true, true, Transformation.CENTER);
    }
    return tf;
}

function expFormatCota(v1, v2, cotaRef) {
    if (cotaRef === "base_left") return v1.toFixed(1);
    if (cotaRef === "top_right") return v2.toFixed(1);
    return v1.toFixed(1) + "/" + v2.toFixed(1);
}

function expDrawGuillotineCotasOnly(doc, placements, originX, originY, sheetWMm, sheetHMm, mm2pt, opt) {
    if (!opt.showCotas) return;
    if (opt.marksType !== "preps_sample_group" && opt.marksType !== "preps_cropmarks") return;

    var cropLayer = expEnsureLayer(doc, "Marcas_Corte", false);
    var regColor = expGetRegistrationColor(doc);
    var offsetPt = (opt.markOffsetPt !== undefined && isFinite(opt.markOffsetPt)) ? opt.markOffsetPt : 9.0;
    var lengthPt = (opt.markLengthPt !== undefined && isFinite(opt.markLengthPt)) ? opt.markLengthPt : 18.0;
    var outsideOnly = (opt.outsideOnly !== undefined) ? opt.outsideOnly : true;
    var cotaRef = opt.cotaRef || "base_left";

    // Remover apenas cotas anteriores geradas pelo experimental
    for (var ri = cropLayer.pageItems.length - 1; ri >= 0; ri--) {
        try {
            if (cropLayer.pageItems[ri].name === "EXP_COTA_MM") {
                cropLayer.pageItems[ri].remove();
            }
        } catch (eR) {}
    }

    if (!outsideOnly) return;

    var minX = 1e30, maxX = -1e30, maxTop = -1e30, minBottom = 1e30;
    var xCutMap = {};
    var yCutMap = {};

    for (var i = 0; i < placements.length; i++) {
        var pl = placements[i];
        var tL = originX + pl.trimXMm * mm2pt;
        var tR = tL + pl.trimWMm * mm2pt;
        var tT = originY - pl.trimYMm * mm2pt;
        var tB = tT - pl.trimHMm * mm2pt;

        var bL = tL - pl.bLeftMm * mm2pt;
        var bR = tR + pl.bRightMm * mm2pt;
        var bT = tT + pl.bTopMm * mm2pt;
        var bB = tB - pl.bBottomMm * mm2pt;

        if (bL < minX) minX = bL;
        if (bR > maxX) maxX = bR;
        if (bT > maxTop) maxTop = bT;
        if (bB < minBottom) minBottom = bB;

        xCutMap[(Math.round(tL * 10) / 10).toFixed(1)] = tL;
        xCutMap[(Math.round(tR * 10) / 10).toFixed(1)] = tR;
        yCutMap[(Math.round(tT * 10) / 10).toFixed(1)] = tT;
        yCutMap[(Math.round(tB * 10) / 10).toFixed(1)] = tB;
    }

    for (var kx in xCutMap) {
        if (!xCutMap.hasOwnProperty(kx)) continue;
        var cutX = xCutMap[kx];
        var distLeft = (cutX - originX) / mm2pt;
        var distRight = sheetWMm - distLeft;
        var txtX = expFormatCota(distLeft, distRight, cotaRef);

        var tfTop = expDrawLabel(cropLayer, txtX, cutX, maxTop + offsetPt, regColor, 4.8, 0);
        tfTop.name = "EXP_COTA_MM";
        tfTop.left = cutX + 1.8;
        tfTop.top = maxTop + offsetPt + (lengthPt + tfTop.height) / 2.0;

        var tfBot = expDrawLabel(cropLayer, txtX, cutX, minBottom - offsetPt, regColor, 4.8, 0);
        tfBot.name = "EXP_COTA_MM";
        tfBot.left = cutX + 1.8;
        tfBot.top = minBottom - offsetPt - (lengthPt - tfBot.height) / 2.0;
    }

    for (var ky in yCutMap) {
        if (!yCutMap.hasOwnProperty(ky)) continue;
        var cutY = yCutMap[ky];
        var distTop = (originY - cutY) / mm2pt;
        var distBottom = sheetHMm - distTop;
        var txtY = expFormatCota(distBottom, distTop, cotaRef);

        var tfLeft = expDrawLabel(cropLayer, txtY, minX - offsetPt, cutY, regColor, 4.8, 90);
        tfLeft.name = "EXP_COTA_MM";
        tfLeft.left = minX - offsetPt - (lengthPt + tfLeft.width) / 2.0;
        tfLeft.top = cutY + tfLeft.height + 1.5;

        var tfRight = expDrawLabel(cropLayer, txtY, maxX + offsetPt, cutY, regColor, 4.8, 90);
        tfRight.name = "EXP_COTA_MM";
        tfRight.left = maxX + offsetPt + (lengthPt - tfRight.width) / 2.0;
        tfRight.top = cutY + tfRight.height + 1.5;
    }
}

function addGuillotineCotasToExistingMarks(optionsJson) {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"message":"Nenhum documento aberto no Illustrator."}';
        }
        var doc = app.activeDocument;
        var opt = typeof optionsJson === "string" ? JSON.parse(optionsJson) : (optionsJson || {});
        var mm2pt = 72.0 / 25.4;
        var cotaRef = opt.cotaRef || "base_left";
        var regColor = expGetRegistrationColor(doc);

        var cropLayer = null;
        for (var i = 0; i < doc.layers.length; i++) {
            if (doc.layers[i].name === "Marcas_Corte") {
                cropLayer = doc.layers[i];
                break;
            }
        }
        if (!cropLayer) {
            return '{"success":false,"message":"Camada Marcas_Corte nao encontrada. Gere a imposicao primeiro."}';
        }
        expUnlockLayerChain(cropLayer);

        // Limpa cotas anteriores
        for (var ri = cropLayer.pageItems.length - 1; ri >= 0; ri--) {
            try {
                if (cropLayer.pageItems[ri].name === "EXP_COTA_MM") cropLayer.pageItems[ri].remove();
            } catch (eR) {}
        }

        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()];
        var abRect = ab.artboardRect;
        var originX = abRect[0];
        var originY = abRect[1];
        var sheetWMm = Math.abs(abRect[2] - abRect[0]) / mm2pt;
        var sheetHMm = Math.abs(abRect[1] - abRect[3]) / mm2pt;

        var count = 0;
        for (var pi = 0; pi < cropLayer.pathItems.length; pi++) {
            var path = cropLayer.pathItems[pi];
            if (!path.pathPoints || path.pathPoints.length !== 2) continue;
            var p1 = path.pathPoints[0].anchor;
            var p2 = path.pathPoints[1].anchor;
            var dx = Math.abs(p1[0] - p2[0]);
            var dy = Math.abs(p1[1] - p2[1]);

            if (dx < 0.2 && dy > 2.0) {
                // Marca vertical (em pe) -> texto 0 deg ao lado
                var cutX = (p1[0] + p2[0]) / 2.0;
                var yTop = Math.max(p1[1], p2[1]);
                var yBot = Math.min(p1[1], p2[1]);
                var distLeft = (cutX - originX) / mm2pt;
                var distRight = sheetWMm - distLeft;
                var txtX = expFormatCota(distLeft, distRight, cotaRef);

                var tfV = expDrawLabel(cropLayer, txtX, cutX, yTop, regColor, 4.8, 0);
                tfV.name = "EXP_COTA_MM";
                tfV.left = cutX + 1.8;
                tfV.top = (yTop + yBot) / 2.0 + (tfV.height / 2.0);
                count++;
            } else if (dy < 0.2 && dx > 2.0) {
                // Marca horizontal (deitada) -> texto 90 deg acima
                var cutY = (p1[1] + p2[1]) / 2.0;
                var xLeft = Math.min(p1[0], p2[0]);
                var xRight = Math.max(p1[0], p2[0]);
                var distTop = (originY - cutY) / mm2pt;
                var distBottom = sheetHMm - distTop;
                var txtY = expFormatCota(distBottom, distTop, cotaRef);

                var tfH = expDrawLabel(cropLayer, txtY, xLeft, cutY, regColor, 4.8, 90);
                tfH.name = "EXP_COTA_MM";
                tfH.left = (xLeft + xRight) / 2.0 - (tfH.width / 2.0);
                tfH.top = cutY + tfH.height + 1.5;
                count++;
            }
        }

        app.redraw();
        return '{"success":true,"count":' + count + '}';
    } catch (e) {
        return '{"success":false,"message":"' + expEscapeJson(e.message) + '"}';
    }
}

function expDrawMarksUsingMainEngine(doc, placements, abIndex, sheetWMm, sheetHMm, mm2pt, opt) {
    var oldIdx = doc.artboards.getActiveArtboardIndex();
    doc.artboards.setActiveArtboardIndex(abIndex);
    var abRect = doc.artboards[abIndex].artboardRect;
    var originX = abRect[0];
    var originY = abRect[1];

    // Monta o objeto plan no formato exato esperado por drawPrepsSmartMarks (marks.jsx / impose.jsx)
    var stdPlacements = [];
    for (var i = 0; i < placements.length; i++) {
        var pl = placements[i];
        stdPlacements.push({
            xMm: pl.trimXMm,
            yMm: pl.trimYMm,
            widthMm: pl.trimWMm,
            heightMm: pl.trimHMm
        });
    }
    var plan = {
        sheet: { widthMm: sheetWMm, heightMm: sheetHMm },
        placements: stdPlacements
    };
    var stdOpt = {
        keepArtboard: true,
        markOffsetPt: opt.markOffsetPt,
        markLengthPt: opt.markLengthPt,
        strokeWidthPt: opt.strokeWidthPt,
        outsideOnly: opt.outsideOnly,
        bleedTopMm: opt.bleedTopMm,
        bleedBottomMm: opt.bleedBottomMm,
        bleedLeftMm: opt.bleedLeftMm,
        bleedRightMm: opt.bleedRightMm,
        marksType: opt.marksType,
        artSizeMode: "trim",
        drawTrimBoxGuides: opt.drawTrimBoxGuides
    };

    if (typeof drawPrepsSmartMarks === "function") {
        drawPrepsSmartMarks(plan, stdOpt);
    }

    // Apenas adiciona as medidas em mm junto as marcas existentes (se marcado)
    expDrawGuillotineCotasOnly(doc, placements, originX, originY, sheetWMm, sheetHMm, mm2pt, opt);
    doc.artboards.setActiveArtboardIndex(oldIdx);
}

function expGetBaseRotation(refOrient) {
    if (refOrient === "head_right") return -90;
    if (refOrient === "head_down") return 180;
    if (refOrient === "head_left") return 90;
    return 0;
}

function expGetCellExtraRotation(headFoot, row, col) {
    if (headFoot === "head_to_head" && (row % 2 === 1)) return 180;
    if (headFoot === "foot_to_foot" && (row % 2 === 0)) return 180;
    if (headFoot === "tete_beche_row" && (row % 2 === 1)) return 180;
    if (headFoot === "tete_beche_col" && (col % 2 === 1)) return 180;
    return 0;
}

function runExperimentalImposition(optionsJson) {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"message":"Nenhum documento aberto no Illustrator."}';
        }
        var doc = app.activeDocument;
        var opt = typeof optionsJson === "string" ? JSON.parse(optionsJson) : (optionsJson || {});
        var mm2pt = 72.0 / 25.4;

        var activeAbIdx = doc.artboards.getActiveArtboardIndex();
        var activeAbRect = doc.artboards[activeAbIdx].artboardRect;
        var keepArtboard = (opt.keepArtboard !== false);

        var sheetW = keepArtboard ? (Math.abs(activeAbRect[2] - activeAbRect[0]) / mm2pt) : (Number(opt.sheetWMm) || 330);
        var sheetH = keepArtboard ? (Math.abs(activeAbRect[1] - activeAbRect[3]) / mm2pt) : (Number(opt.sheetHMm) || 480);

        var baseRot = expGetBaseRotation(opt.referenceOrientation || "head_up");
        var swapWH = (Math.abs(baseRot) === 90);
        var trimW = swapWH ? (Number(opt.trimHMm) || 50) : (Number(opt.trimWMm) || 90);
        var trimH = swapWH ? (Number(opt.trimWMm) || 90) : (Number(opt.trimHMm) || 50);

        var gapX = Number(opt.gapXMm) || 0;
        var gapY = Number(opt.gapYMm) || 0;
        var bTop = Number(opt.bleedTopMm) || 0;
        var bBot = Number(opt.bleedBottomMm) || 0;
        var bLeft = Number(opt.bleedLeftMm) || 0;
        var bRight = Number(opt.bleedRightMm) || 0;
        var zeroInternal = !!opt.zeroInternalBleed;
        var duplexEnabled = !!opt.duplexEnabled;
        var duplexFlip = opt.duplexFlip || "horizontal";
        var centerOnSheet = (opt.centerOnSheet !== false);
        var targetCopies = Number(opt.targetCopies) || 0;

        if (duplexEnabled && doc.artboards.length < 2) {
            return '{"success":false,"message":"Modo Frente e Verso exige pelo menos 2 pranchetas (Prancheta 1 = Frente, Prancheta 2 = Verso)."}';
        }

        // Coletar itens de entrada (sempre da seleção no modo 1 lado; das 2 pranchetas no modo F/V)
        var frontItems = duplexEnabled ? expCollectArtboardItems(doc, 0) : expCollectSelectedItems(doc);
        if (frontItems.length === 0) {
            return '{"success":false,"message":"' + (duplexEnabled ? 'Nenhum objeto encontrado na Prancheta 1 (Frente).' : 'Selecione um objeto na bancada antes de impor.') + '"}';
        }
        var frontBounds = expGetItemsBounds(frontItems);

        var backItems = [];
        var backBounds = null;
        if (duplexEnabled) {
            backItems = expCollectArtboardItems(doc, 1);
            if (backItems.length === 0) {
                return '{"success":false,"message":"Nenhum objeto encontrado na Prancheta 2 (Verso)."}';
            }
            backBounds = expGetItemsBounds(backItems);
        }

        // Calcular grade
        var marginMm = Number(opt.marginMm) || 0;
        var availW = sheetW - 2 * marginMm;
        var availH = sheetH - 2 * marginMm;
        var cols = Math.max(1, Math.floor((availW + gapX + 0.05) / (trimW + gapX)));
        var rows = Math.max(1, Math.floor((availH + gapY + 0.05) / (trimH + gapY)));

        var maxCells = cols * rows;
        var totalToPlace = (targetCopies > 0 && targetCopies < maxCells) ? targetCopies : maxCells;
        var usedRows = Math.ceil(totalToPlace / cols);
        var usedCols = (usedRows === 1) ? totalToPlace : cols;

        var gridW = usedCols * trimW + (usedCols - 1) * gapX;
        var gridH = usedRows * trimH + (usedRows - 1) * gapY;
        var startX = centerOnSheet ? (sheetW - gridW) / 2.0 : marginMm;
        var startY = centerOnSheet ? (sheetH - gridH) / 2.0 : marginMm;

        // Limpar apenas marcas/guias experimentais anteriores
        if (duplexEnabled) {
            expClearLayer(expEnsureLayer(doc, "EXP_Imposto_Frente", false));
            expClearLayer(expEnsureLayer(doc, "EXP_Imposto_Verso", false));
        }
        expClearLayer(expEnsureLayer(doc, "EXP_Marcas_Corte", false));
        expClearLayer(expEnsureLayer(doc, "EXP_Guias_TrimBox", false));
        expClearLayer(expEnsureLayer(doc, "EXP_Marcas_Slugline", false));
        expClearLayer(expEnsureLayer(doc, "EXP_Marcas_ColorBar", false));

        var frontLayer = duplexEnabled ? expEnsureLayer(doc, "EXP_Imposto_Frente", false) : (frontItems[0].layer || doc.activeLayer);
        expUnlockLayerChain(frontLayer);
        var backLayer = duplexEnabled ? expEnsureLayer(doc, "EXP_Imposto_Verso", false) : null;

        var sheetWPt = sheetW * mm2pt;
        var sheetHPt = sheetH * mm2pt;
        var gapAbPt = 25 * mm2pt;

        var frontAbIdx = duplexEnabled ? 0 : activeAbIdx;
        var fAbRect = doc.artboards[frontAbIdx].artboardRect;
        var originFrontX = fAbRect[0];
        var originFrontY = fAbRect[1];
        if (!keepArtboard) {
            doc.artboards[frontAbIdx].artboardRect = [originFrontX, originFrontY, originFrontX + sheetWPt, originFrontY - sheetHPt];
        }

        var originBackX = originFrontX + sheetWPt + gapAbPt;
        var originBackY = originFrontY;
        if (duplexEnabled) {
            doc.artboards[1].artboardRect = [originBackX, originBackY, originBackX + sheetWPt, originBackY - sheetHPt];
        }

        var frontPlacements = [];
        var backPlacements = [];
        var placed = 0;

        for (var r = 0; r < usedRows && placed < totalToPlace; r++) {
            for (var c = 0; c < usedCols && placed < totalToPlace; c++) {
                placed++;
                var fTrimX = startX + c * (trimW + gapX);
                var fTrimY = startY + r * (trimH + gapY);

                var effTop = (zeroInternal && gapY === 0 && r > 0) ? 0 : bTop;
                var effBot = (zeroInternal && gapY === 0 && r < usedRows - 1) ? 0 : bBot;
                var effLeft = (zeroInternal && gapX === 0 && c > 0) ? 0 : bLeft;
                var effRight = (zeroInternal && gapX === 0 && c < usedCols - 1) ? 0 : bRight;

                var cellRot = baseRot + expGetCellExtraRotation(opt.headFoot || "head_to_foot", r, c);

                var fCX = originFrontX + (fTrimX + trimW / 2.0) * mm2pt;
                var fCY = originFrontY - (fTrimY + trimH / 2.0) * mm2pt;
                var fClipL = originFrontX + (fTrimX - effLeft) * mm2pt;
                var fClipT = originFrontY - (fTrimY - effTop) * mm2pt;
                var fClipW = (trimW + effLeft + effRight) * mm2pt;
                var fClipH = (trimH + effTop + effBot) * mm2pt;

                expBuildCellGroup(frontLayer, frontItems, frontBounds, fCX, fCY, fClipL, fClipT, fClipW, fClipH, cellRot);
                frontPlacements.push({
                    trimXMm: fTrimX, trimYMm: fTrimY, trimWMm: trimW, trimHMm: trimH,
                    bTopMm: effTop, bBottomMm: effBot, bLeftMm: effLeft, bRightMm: effRight
                });

                if (duplexEnabled) {
                    var vTrimX = (duplexFlip === "horizontal") ? (sheetW - fTrimX - trimW) : fTrimX;
                    var vTrimY = (duplexFlip === "vertical") ? (sheetH - fTrimY - trimH) : fTrimY;
                    var vbL = (duplexFlip === "horizontal") ? effRight : effLeft;
                    var vbR = (duplexFlip === "horizontal") ? effLeft : effRight;
                    var vbT = (duplexFlip === "vertical") ? effBot : effTop;
                    var vbB = (duplexFlip === "vertical") ? effTop : effBot;
                    var vRot = cellRot + ((duplexFlip === "vertical" && opt.rotateBack180) ? 180 : 0);

                    var vCX = originBackX + (vTrimX + trimW / 2.0) * mm2pt;
                    var vCY = originBackY - (vTrimY + trimH / 2.0) * mm2pt;
                    var vClipL = originBackX + (vTrimX - vbL) * mm2pt;
                    var vClipT = originBackY - (vTrimY - vbT) * mm2pt;
                    var vClipW = (trimW + vbL + vbR) * mm2pt;
                    var vClipH = (trimH + vbT + vbB) * mm2pt;

                    expBuildCellGroup(backLayer, backItems, backBounds, vCX, vCY, vClipL, vClipT, vClipW, vClipH, vRot);
                    backPlacements.push({
                        trimXMm: vTrimX, trimYMm: vTrimY, trimWMm: trimW, trimHMm: trimH,
                        bTopMm: vbT, bBottomMm: vbB, bLeftMm: vbL, bRightMm: vbR
                    });
                }
            }
        }

        // Remover os itens originais selecionados (igual ao fluxo padrão do impose.jsx)
        for (var fi = 0; fi < frontItems.length; fi++) {
            try { frontItems[fi].locked = false; frontItems[fi].remove(); } catch (eMF) {}
        }
        for (var bi2 = 0; bi2 < backItems.length; bi2++) {
            try { backItems[bi2].locked = false; backItems[bi2].remove(); } catch (eMB) {}
        }

        expDrawMarksUsingMainEngine(doc, frontPlacements, frontAbIdx, sheetW, sheetH, mm2pt, opt);
        if (duplexEnabled) {
            expDrawMarksUsingMainEngine(doc, backPlacements, 1, sheetW, sheetH, mm2pt, opt);
        }

        app.redraw();
        return '{"success":true,"cols":' + usedCols + ',"rows":' + usedRows + ',"total":' + placed + ',"sheetW":' + sheetW + ',"sheetH":' + sheetH + ',"duplex":' + duplexEnabled + '}';
    } catch (e) {
        return '{"success":false,"message":"' + expEscapeJson(e.message) + '"}';
    }
}
