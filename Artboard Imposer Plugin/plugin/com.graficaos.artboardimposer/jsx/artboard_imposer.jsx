// ── GraficaOS — artboard_imposer.jsx ──────────────────────────────────
// Motor de Automação de Imposição de Pranchetas em Chapas para Adobe Illustrator.
// Cria um novo arquivo .AI com pranchetas de chapa nomeadas por data e dimensões,
// preservando integralmente todas as camadas nativas (Faca, Arte, Branco, Verniz, etc.)
// e a sequência contínua de numeração.

// ── 1. Polyfill JSON (json2.js — Crockford) ───────────────────────────
if (typeof JSON !== "object") {
    JSON = {};
}

(function () {
    "use strict";

    var rx_one = /^[\],:{}\s]*$/;
    var rx_two = /\\(?:["\\\/bfnrt]|u[0-9a-fA-F]{4})/g;
    var rx_three = /"[^"\\\n\r]*"|true|false|null|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?/g;
    var rx_four = /(?:^|:|,)(?:\s*\[)+/g;
    var rx_escapable = /[\\"\u0000-\u001f\u007f-\u009f\u00ad\u0600-\u0604\u070f\u17b4\u17b5\u200c-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff0-\uffff]/g;
    var rx_dangerous = /[\u0000\u00ad\u0600-\u0604\u070f\u17b4\u17b5\u200c-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff0-\uffff]/g;

    function f(n) { return (n < 10) ? "0" + n : n; }
    function this_value() { return this.valueOf(); }

    if (typeof Date.prototype.toJSON !== "function") {
        Date.prototype.toJSON = function () {
            return isFinite(this.valueOf())
                ? (this.getUTCFullYear() + "-" + f(this.getUTCMonth() + 1) + "-" + f(this.getUTCDate())
                    + "T" + f(this.getUTCHours()) + ":" + f(this.getUTCMinutes()) + ":" + f(this.getUTCSeconds()) + "Z")
                : null;
        };
        Boolean.prototype.toJSON = this_value;
        Number.prototype.toJSON = this_value;
        String.prototype.toJSON = this_value;
    }

    var gap, indent, meta, rep;

    function quote(string) {
        rx_escapable.lastIndex = 0;
        return rx_escapable.test(string)
            ? "\"" + string.replace(rx_escapable, function (a) {
                var c = meta[a];
                return typeof c === "string" ? c
                    : "\\u" + ("0000" + a.charCodeAt(0).toString(16)).slice(-4);
            }) + "\""
            : "\"" + string + "\"";
    }

    function str(key, holder) {
        var i, k, v, length, mind = gap, partial, value = holder[key];
        if (value && typeof value === "object" && typeof value.toJSON === "function") {
            value = value.toJSON(key);
        }
        if (typeof rep === "function") {
            value = rep.call(holder, key, value);
        }
        switch (typeof value) {
        case "string": return quote(value);
        case "number": return (isFinite(value)) ? String(value) : "null";
        case "boolean":
        case "null": return String(value);
        case "object":
            if (!value) return "null";
            gap += indent;
            partial = [];
            if (Object.prototype.toString.apply(value) === "[object Array]") {
                length = value.length;
                for (i = 0; i < length; i += 1) {
                    partial[i] = str(i, value) || "null";
                }
                v = partial.length === 0 ? "[]" : gap
                    ? "[\n" + gap + partial.join(",\n" + gap) + "\n" + mind + "]"
                    : "[" + partial.join(",") + "]";
                gap = mind;
                return v;
            }
            if (rep && typeof rep === "object") {
                length = rep.length;
                for (i = 0; i < length; i += 1) {
                    if (typeof rep[i] === "string") {
                        k = rep[i];
                        v = str(k, value);
                        if (v) partial.push(quote(k) + ((gap) ? ": " : ":") + v);
                    }
                }
            } else {
                for (k in value) {
                    if (Object.prototype.hasOwnProperty.call(value, k)) {
                        v = str(k, value);
                        if (v) partial.push(quote(k) + ((gap) ? ": " : ":") + v);
                    }
                }
            }
            v = partial.length === 0 ? "{}" : gap
                ? "{\n" + gap + partial.join(",\n" + gap) + "\n" + mind + "}"
                : "{" + partial.join(",") + "}";
            gap = mind;
            return v;
        }
    }

    meta = { "\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", "\"": "\\\"", "\\": "\\\\" };

    JSON.stringify = function (value, replacer, space) {
        var i;
        gap = "";
        indent = "";
        if (typeof space === "number") {
            for (i = 0; i < space; i += 1) { indent += " "; }
        } else if (typeof space === "string") {
            indent = space;
        }
        rep = replacer;
        return str("", { "": value });
    };

    JSON.parse = function (text, reviver) {
        var j;
        function walk(holder, key) {
            var k, v, value = holder[key];
            if (value && typeof value === "object") {
                for (k in value) {
                    if (Object.prototype.hasOwnProperty.call(value, k)) {
                        v = walk(value, k);
                        if (v !== undefined) { value[k] = v; } else { delete value[k]; }
                    }
                }
            }
            return reviver.call(holder, key, value);
        }
        text = String(text);
        rx_dangerous.lastIndex = 0;
        if (rx_dangerous.test(text)) {
            text = text.replace(rx_dangerous, function (a) {
                return "\\u" + ("0000" + a.charCodeAt(0).toString(16)).slice(-4);
            });
        }
        if (rx_one.test(text.replace(rx_two, "@").replace(rx_three, "]").replace(rx_four, ""))) {
            j = eval("(" + text + ")");
            return (typeof reviver === "function") ? walk({ "": j }, "") : j;
        }
        throw new SyntaxError("JSON.parse error");
    };
}());

// ── 2. Introspecção do Documento Ativo ─────────────────────────────────

var MM_TO_PT = 72.0 / 25.4;
var PT_TO_MM = 25.4 / 72.0;

function getActiveDocInfo() {
    if (app.documents.length === 0) {
        return JSON.stringify({ exists: false });
    }

    var doc = app.activeDocument;
    var abCount = doc.artboards.length;
    var activeIdx = doc.artboards.getActiveArtboardIndex();
    var ab = doc.artboards[activeIdx];
    var rect = ab.artboardRect; // [left, top, right, bottom]

    var widthPt = rect[2] - rect[0];
    var heightPt = rect[1] - rect[3];

    var widthMm = Math.round((widthPt * PT_TO_MM) * 100) / 100;
    var heightMm = Math.round((heightPt * PT_TO_MM) * 100) / 100;

    return JSON.stringify({
        exists: true,
        docName: doc.name,
        artboardCount: abCount,
        activeArtboardIndex: activeIdx,
        widthMm: widthMm,
        heightMm: heightMm,
        colorSpace: (doc.documentColorSpace === DocumentColorSpace.CMYK) ? "CMYK" : "RGB"
    });
}

// ── 3. Motor de Imposição e Criação do Arquivo .AI ─────────────────────

function executeArtboardImposition(jsonParams) {
    if (app.documents.length === 0) {
        return JSON.stringify({ success: false, error: "Nenhum documento aberto no Illustrator." });
    }

    var prevInteractionLevel = app.userInteractionLevel;
    app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

    try {
        var params = (typeof jsonParams === "string") ? JSON.parse(jsonParams) : jsonParams;
        var docSource = app.activeDocument;

        if (docSource.artboards.length === 0) {
            throw new Error("O documento de origem não contém pranchetas.");
        }

        var sourceAb = docSource.artboards[0];
        var sourceRect = sourceAb.artboardRect;
        var artboardWMm = (sourceRect[2] - sourceRect[0]) * PT_TO_MM;
        var artboardHMm = (sourceRect[1] - sourceRect[3]) * PT_TO_MM;
        var totalArtboards = docSource.artboards.length;

        var sheetW = params.sheetW || 330.0;
        var sheetH = params.sheetH || 480.0;
        var mLeft = params.mLeft || 0.0;
        var mRight = params.mRight || 0.0;
        var mTop = params.mTop || 0.0;
        var mBottom = params.mBottom || 0.0;
        var gutter = (params.gutter !== undefined) ? params.gutter : 3.0;
        var allowRot = !!params.allowRotation;
        var isManual = (params.gridMode === "manual");
        var isCloned = (params.distMode === "cloned");
        var genMarks = (params.generateMarks !== false);
        var nameTemplate = params.nameTemplate || "{date}_{sheet_w}x{sheet_h}mm_S{index:02}";

        var usableW = sheetW - mLeft - mRight;
        var usableH = sheetH - mTop - mBottom;

        if (usableW <= 0 || usableH <= 0) {
            throw new Error("Área útil da chapa inválida (" + usableW.toFixed(1) + "x" + usableH.toFixed(1) + " mm) após descontar margens.");
        }

        // Resolução da grade
        var cols = 1, rows = 1, rotated = false, cap = 1;
        var slotW = artboardWMm, slotH = artboardHMm;

        if (isManual) {
            cols = params.gridCols || 1;
            rows = params.gridRows || 1;
            cap = cols * rows;

            var reqW0 = (cols * artboardWMm) + ((cols - 1) * gutter);
            var reqH0 = (rows * artboardHMm) + ((rows - 1) * gutter);
            var reqW90 = (cols * artboardHMm) + ((cols - 1) * gutter);
            var reqH90 = (rows * artboardWMm) + ((rows - 1) * gutter);

            if (reqW0 <= usableW + 0.1 && reqH0 <= usableH + 0.1) {
                rotated = false;
                slotW = artboardWMm;
                slotH = artboardHMm;
            } else if (allowRot && reqW90 <= usableW + 0.1 && reqH90 <= usableH + 0.1) {
                rotated = true;
                slotW = artboardHMm;
                slotH = artboardWMm;
            } else {
                throw new Error("A grade manual " + cols + "x" + rows + " excede a área útil da chapa.");
            }
        } else {
            // Auto Best Fit
            var c0 = Math.floor((usableW + gutter + 0.1) / (artboardWMm + gutter));
            var r0 = Math.floor((usableH + gutter + 0.1) / (artboardHMm + gutter));
            var cap0 = c0 * r0;

            var c90 = allowRot ? Math.floor((usableW + gutter + 0.1) / (artboardHMm + gutter)) : 0;
            var r90 = allowRot ? Math.floor((usableH + gutter + 0.1) / (artboardWMm + gutter)) : 0;
            var cap90 = c90 * r90;

            if (cap0 <= 0 && cap90 <= 0) {
                throw new Error("A prancheta de origem não cabe na área útil da chapa.");
            }

            if (cap90 > cap0) {
                cols = c90;
                rows = r90;
                rotated = true;
                slotW = artboardHMm;
                slotH = artboardWMm;
                cap = cap90;
            } else {
                cols = c0;
                rows = r0;
                rotated = false;
                slotW = artboardWMm;
                slotH = artboardHMm;
                cap = cap0;
            }
        }

        var totalPieces = isCloned ? cap : totalArtboards;
        var totalSheets = isCloned ? 1 : Math.ceil(totalPieces / cap);

        var gridW = (cols * slotW) + ((cols - 1) * gutter);
        var gridH = (rows * slotH) + ((rows - 1) * gutter);

        var offsetXMm = mLeft + Math.max(0.0, (usableW - gridW) / 2.0);
        var offsetYMm = mTop + Math.max(0.0, (usableH - gridH) / 2.0);

        // Desbloquear camadas do documento de origem temporariamente
        for (var li = 0; li < docSource.layers.length; li++) {
            docSource.layers[li].locked = false;
            docSource.layers[li].visible = true;
        }

        // Criar cópia limpa do arquivo em pasta temporária para preservar camadas nativas
        var tempFile = new File(Folder.temp + "/GraficaOS_Imposition_" + (+new Date()) + ".ai");
        docSource.saveCopyAs(tempFile);

        // Abre o novo documento gerado a partir da cópia fiel
        var docDest = app.open(tempFile);
        var originalAbCount = docDest.artboards.length;

        // Desbloquear todos os itens para evitar erros de transformação
        unlockAllItems(docDest);

        // Formatação de data
        var now = new Date();
        var dateStr = now.getFullYear().toString() +
            f2(now.getMonth() + 1) +
            f2(now.getDate());

        var sheetWPt = sheetW * MM_TO_PT;
        var sheetHPt = sheetH * MM_TO_PT;
        var spacingPt = 40.0 * MM_TO_PT; // Espaçamento entre chapas na prancheta de trabalho

        // Criação das novas pranchetas de chapa
        // Posicionadas lado a lado à direita do conteúdo existente
        var maxRight = 0;
        for (var a = 0; a < originalAbCount; a++) {
            var r = docDest.artboards[a].artboardRect;
            if (r[2] > maxRight) maxRight = r[2];
        }
        var startSheetX = maxRight + (100.0 * MM_TO_PT);

        var sheetArtboards = [];
        for (var s = 0; s < totalSheets; s++) {
            var sLeft = startSheetX + (s * (sheetWPt + spacingPt));
            var sTop = 0;
            var sRight = sLeft + sheetWPt;
            var sBottom = sTop - sheetHPt;

            var newAb = docDest.artboards.add([sLeft, sTop, sRight, sBottom]);
            var sIndex = s + 1;
            newAb.name = formatSheetName(nameTemplate, dateStr, sheetW, sheetH, sIndex);
            sheetArtboards.push({
                index: sIndex,
                artboard: newAb,
                rect: [sLeft, sTop, sRight, sBottom],
                left: sLeft,
                top: sTop
            });
        }

        // Mapeamento e duplicação/translação das peças
        if (isCloned) {
            // Modo Clonado: pega os itens da prancheta 0 e replica em todos os slots da Chapa 1
            var origItems = getItemsOnArtboard(docDest, docDest.artboards[0].artboardRect);
            var sheetObj = sheetArtboards[0];

            for (var rIdx = 0; rIdx < rows; rIdx++) {
                for (var cIdx = 0; cIdx < cols; cIdx++) {
                    var slotXPt = sheetObj.left + ((offsetXMm + cIdx * (slotW + gutter)) * MM_TO_PT);
                    var slotYPt = sheetObj.top - ((offsetYMm + rIdx * (slotH + gutter)) * MM_TO_PT);

                    // Duplica itens para cada slot
                    for (var it = 0; it < origItems.length; it++) {
                        var sourceItem = origItems[it];
                        var targetLayer = sourceItem.layer;
                        var dup = sourceItem.duplicate(targetLayer, ElementPlacement.PLACEATEND);

                        // Move para o slot
                        var abRect = docDest.artboards[0].artboardRect;
                        var dx = slotXPt - abRect[0];
                        var dy = slotYPt - abRect[1];

                        if (rotated) {
                            var centerX = abRect[0] + ((abRect[2] - abRect[0]) / 2.0);
                            var centerY = abRect[1] - ((abRect[1] - abRect[3]) / 2.0);
                            dup.rotate(90, true, true, true, true, Transformation.CENTER);
                        }
                        dup.translate(dx, dy);
                    }
                }
            }

            // Remove itens da prancheta original
            for (var del = 0; del < origItems.length; del++) {
                try { origItems[del].remove(); } catch (_) {}
            }
        } else {
            // Modo Sequencial: pranchetas 1..N
            var currentPiece = 0;

            for (var sIdx = 0; sIdx < totalSheets; sIdx++) {
                var currentSheet = sheetArtboards[sIdx];

                for (var rIdx = 0; rIdx < rows; rIdx++) {
                    for (var cIdx = 0; cIdx < cols; cIdx++) {
                        if (currentPiece >= totalArtboards) break;

                        var sourceAbRect = docDest.artboards[currentPiece].artboardRect;
                        var artItems = getItemsOnArtboard(docDest, sourceAbRect);

                        var slotLeftPt = currentSheet.left + ((offsetXMm + cIdx * (slotW + gutter)) * MM_TO_PT);
                        var slotTopPt = currentSheet.top - ((offsetYMm + rIdx * (slotH + gutter)) * MM_TO_PT);

                        // Se necessário rodar 90°
                        if (rotated) {
                            for (var it = 0; it < artItems.length; it++) {
                                artItems[it].rotate(90, true, true, true, true, Transformation.CENTER);
                            }
                        }

                        // Calcular delta para posicionar no slot da chapa
                        // Acha bounding box dos itens rotacionados ou o rect da prancheta
                        var dx = slotLeftPt - sourceAbRect[0];
                        var dy = slotTopPt - sourceAbRect[1];

                        for (var it = 0; it < artItems.length; it++) {
                            artItems[it].translate(dx, dy);
                        }

                        currentPiece++;
                    }
                    if (currentPiece >= totalArtboards) break;
                }
            }
        }

        // Deletar as pranchetas de origem (0 até originalAbCount - 1)
        for (var d = originalAbCount - 1; d >= 0; d--) {
            try {
                docDest.artboards.remove(d);
            } catch (_) {}
        }

        // Gerar marcas de corte se solicitado
        if (genMarks) {
            drawImpositionCutMarks(docDest, sheetArtboards, cols, rows, slotW, slotH, gutter, offsetXMm, offsetYMm);
        }

        return JSON.stringify({
            success: true,
            message: "Imposição concluída com sucesso! " + totalPieces + " peças em " + totalSheets + " chapa(s).",
            totalSheets: totalSheets,
            totalPieces: totalPieces,
            cols: cols,
            rows: rows,
            rotated: rotated
        });

    } catch (e) {
        return JSON.stringify({
            success: false,
            error: e.message || String(e)
        });
    } finally {
        app.userInteractionLevel = prevInteractionLevel;
    }
}

// ── 4. Funções Auxiliares ─────────────────────────────────────────────

function f2(n) {
    return (n < 10) ? "0" + n : String(n);
}

function formatSheetName(template, dateStr, sheetW, sheetH, sIndex) {
    var str = template || "{date}_{sheet_w}x{sheet_h}mm_S{index:02}";
    return str.replace("{date}", dateStr)
              .replace("{sheet_w}", String(Math.round(sheetW)))
              .replace("{sheet_h}", String(Math.round(sheetH)))
              .replace("{unit}", "mm")
              .replace("{index:02}", f2(sIndex))
              .replace("{index}", String(sIndex));
}

function unlockAllItems(doc) {
    for (var i = 0; i < doc.layers.length; i++) {
        var layer = doc.layers[i];
        layer.locked = false;
        layer.visible = true;
        for (var p = 0; p < layer.pageItems.length; p++) {
            try { layer.pageItems[p].locked = false; } catch (_) {}
        }
    }
}

function getItemsOnArtboard(doc, abRect) {
    var items = [];
    var abLeft = abRect[0];
    var abTop = abRect[1];
    var abRight = abRect[2];
    var abBottom = abRect[3];

    for (var l = 0; l < doc.layers.length; l++) {
        var layer = doc.layers[l];
        for (var p = 0; p < layer.pageItems.length; p++) {
            var item = layer.pageItems[p];
            var b = item.geometricBounds; // [left, top, right, bottom]
            var centerX = (b[0] + b[2]) / 2.0;
            var centerY = (b[1] + b[3]) / 2.0;

            // Se o centro do item reside na prancheta
            if (centerX >= abLeft && centerX <= abRight && centerY <= abTop && centerY >= abBottom) {
                items.push(item);
            }
        }
    }
    return items;
}

function drawImpositionCutMarks(doc, sheetArtboards, cols, rows, slotWMm, slotHMm, gutterMm, offXMm, offYMm) {
    var marksLayer;
    try {
        marksLayer = doc.layers.getByName("GraficaOS_Marcas");
    } catch (_) {
        marksLayer = doc.layers.add();
        marksLayer.name = "GraficaOS_Marcas";
    }
    marksLayer.locked = false;
    marksLayer.visible = true;

    var regColor;
    try {
        regColor = doc.swatches.getByName("[Registration]").color;
    } catch (_) {
        var c = new CMYKColor();
        c.cyan = 100;
        c.magenta = 100;
        c.yellow = 100;
        c.black = 100;
        regColor = c;
    }

    var markLenPt = 5.0 * MM_TO_PT; // 5 mm de comprimento
    var strokeW = 0.25;

    for (var s = 0; s < sheetArtboards.length; s++) {
        var sheet = sheetArtboards[s];
        var sLeft = sheet.left;
        var sTop = sheet.top;

        // Desenhar marcas para cada slot
        for (var r = 0; r < rows; r++) {
            for (var c = 0; c < cols; c++) {
                var xPt = sLeft + ((offXMm + c * (slotWMm + gutterMm)) * MM_TO_PT);
                var yPt = sTop - ((offYMm + r * (slotHMm + gutterMm)) * MM_TO_PT);
                var wPt = slotWMm * MM_TO_PT;
                var hPt = slotHMm * MM_TO_PT;

                // Canto Top-Left
                addCutLine(marksLayer, xPt, yPt + markLenPt, xPt, yPt, regColor, strokeW);
                addCutLine(marksLayer, xPt - markLenPt, yPt, xPt, yPt, regColor, strokeW);

                // Canto Top-Right
                addCutLine(marksLayer, xPt + wPt, yPt + markLenPt, xPt + wPt, yPt, regColor, strokeW);
                addCutLine(marksLayer, xPt + wPt + markLenPt, yPt, xPt + wPt, yPt, regColor, strokeW);

                // Canto Bottom-Left
                addCutLine(marksLayer, xPt, yPt - hPt - markLenPt, xPt, yPt - hPt, regColor, strokeW);
                addCutLine(marksLayer, xPt - markLenPt, yPt - hPt, xPt, yPt - hPt, regColor, strokeW);

                // Canto Bottom-Right
                addCutLine(marksLayer, xPt + wPt, yPt - hPt - markLenPt, xPt + wPt, yPt - hPt, regColor, strokeW);
                addCutLine(marksLayer, xPt + wPt + markLenPt, yPt - hPt, xPt + wPt, yPt - hPt, regColor, strokeW);
            }
        }
    }
}

function addCutLine(layer, x1, y1, x2, y2, color, strokeWidth) {
    try {
        var line = layer.pathItems.add();
        line.setEntirePath([[x1, y1], [x2, y2]]);
        line.stroked = true;
        line.filled = false;
        line.strokeColor = color;
        line.strokeWidth = strokeWidth;
    } catch (_) {}
}
