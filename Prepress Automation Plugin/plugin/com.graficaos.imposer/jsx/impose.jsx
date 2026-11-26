// ── Polyfill JSON (json2.js — domínio público) ─────────────────────
// O ExtendScript do Illustrator NÃO possui o objeto global JSON. Este
// polyfill (Crockford, JSON-js 2023-05-10) fornece parse/stringify.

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

    var gap;
    var indent;
    var meta;
    var rep;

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
        var i;
        var k;
        var v;
        var length;
        var mind = gap;
        var partial;
        var value = holder[key];

        if (value && typeof value === "object" && typeof value.toJSON === "function") {
            value = value.toJSON(key);
        }
        if (typeof rep === "function") {
            value = rep.call(holder, key, value);
        }

        switch (typeof value) {
        case "string":
            return quote(value);
        case "number":
            return (isFinite(value)) ? String(value) : "null";
        case "boolean":
        case "null":
            return String(value);
        case "object":
            if (!value) {
                return "null";
            }
            gap += indent;
            partial = [];
            if (Object.prototype.toString.apply(value) === "[object Array]") {
                length = value.length;
                for (i = 0; i < length; i += 1) {
                    partial[i] = str(i, value) || "null";
                }
                v = partial.length === 0
                    ? "[]"
                    : gap
                        ? ("[\n" + gap + partial.join(",\n" + gap) + "\n" + mind + "]")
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
                        if (v) {
                            partial.push(quote(k) + ((gap) ? ": " : ":") + v);
                        }
                    }
                }
            } else {
                for (k in value) {
                    if (Object.prototype.hasOwnProperty.call(value, k)) {
                        v = str(k, value);
                        if (v) {
                            partial.push(quote(k) + ((gap) ? ": " : ":") + v);
                        }
                    }
                }
            }
            v = partial.length === 0
                ? "{}"
                : gap
                    ? ("{\n" + gap + partial.join(",\n" + gap) + "\n" + mind + "}")
                    : "{" + partial.join(",") + "}";
            gap = mind;
            return v;
        }
    }

    if (typeof JSON.stringify !== "function") {
        meta = {
            "\b": "\\b",
            "\t": "\\t",
            "\n": "\\n",
            "\f": "\\f",
            "\r": "\\r",
            "\"": "\\\"",
            "\\": "\\\\"
        };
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
            if (replacer && typeof replacer !== "function"
                && (typeof replacer !== "object" || typeof replacer.length !== "number")) {
                throw new Error("JSON.stringify");
            }
            return str("", {"": value});
        };
    }

    if (typeof JSON.parse !== "function") {
        JSON.parse = function (text, reviver) {
            var j;

            function walk(holder, key) {
                var k;
                var v;
                var value = holder[key];
                if (value && typeof value === "object") {
                    for (k in value) {
                        if (Object.prototype.hasOwnProperty.call(value, k)) {
                            v = walk(value, k);
                            if (v !== undefined) {
                                value[k] = v;
                            } else {
                                delete value[k];
                            }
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

            if (
                rx_one.test(
                    text.replace(rx_two, "@").replace(rx_three, "]").replace(rx_four, "")
                )
            ) {
                j = eval("(" + text + ")");
                return (typeof reviver === "function") ? walk({"": j}, "") : j;
            }

            throw new SyntaxError("JSON.parse");
        };
    }
}());

// ── Prepress Automation — impose.jsx ──

// ── Inlined marks.jsx ──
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

// ── End Inlined marks.jsx ──
// Rotina ExtendScript (ES3) do painel CEP: apenas operações de DOM do
// Illustrator. O motor COM é invocado pelo painel via probe WSH (cscript),
// porque o ExtendScript 4.5.x do Illustrator não expõe ActiveXObject.
// Todas as funções recebem/retornam strings JSON.

// ── Funções chamadas pelo painel CEP ────────────────────────────────

function applyComputedPlan(json, optionsArg) {
    try {
        var result = parseJson(json);

        if (!result.success) return json;
        if (!result.placements || result.placements.length === 0) {
            return '{"success":false,"errorCode":"E_NO_PLACEMENTS","message":"Plano sem posicoes."}';
        }

        var opt = {};
        if (typeof optionsArg === "string") {
            try { opt = JSON.parse(optionsArg); } catch (e) {
                opt = { shouldDrawFrame: optionsArg === "true" };
            }
        } else if (typeof optionsArg === "boolean") {
            opt = { shouldDrawFrame: optionsArg };
        } else if (typeof optionsArg === "object" && optionsArg !== null) {
            opt = optionsArg;
        }

        var keepArtboard = (opt.keepArtboard === undefined) ? true : (opt.keepArtboard === true || opt.keepArtboard === "true");
        opt.keepArtboard = keepArtboard;

        applyPlacementsToActiveDoc(result, opt);

        // Moldura de Registro
        if (opt.marksType === "moldura" || opt.shouldDrawFrame === true) {
            drawMolduraFrame(result, opt);
        }

        // Marcas Preps, Mimaki e/ou Guias de TrimBox
        if (opt.marksType === "preps_sample_group" || opt.marksType === "preps_cropmarks" || opt.drawTrimBoxGuides || opt.marksType === "mimaki_finecut" || opt.marksType === "mimaki_fcrm" || (opt.marksType && opt.marksType.indexOf("mimaki_") === 0)) {
            drawPrepsSmartMarks(result, opt);
        }

        // Auto-Ajuste da Prancheta (Fit Artboard to Content)
        if (!keepArtboard) {
            fitArtboardToContent(result, opt);
        }

        return '{"success":true,"placementCount":' + result.placements.length + ',"message":"Bancada aplicada."}';
    } catch (e) {
        return '{"success":false,"errorCode":"E_APPLY","message":"' + escapeJson(e.message) + '"}';
    }
}

function getActiveArtboardBounds() {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"message":"Nenhum documento aberto."}';
        }
        var doc = app.activeDocument;
        var abIdx = doc.artboards.getActiveArtboardIndex();
        var ab = doc.artboards[abIdx];
        var rect = ab.artboardRect; // [left, top, right, bottom]
        var wPt = Math.abs(rect[2] - rect[0]);
        var hPt = Math.abs(rect[1] - rect[3]);
        var mm = 25.4 / 72.0;
        var wMm = Math.round((wPt * mm) * 10) / 10;
        var hMm = Math.round((hPt * mm) * 10) / 10;
        return '{"success":true,"widthMm":' + wMm + ',"heightMm":' + hMm + ',"index":' + abIdx + ',"name":"' + escapeJson(ab.name) + '"}';
    } catch (e) {
        return '{"success":false,"message":"' + escapeJson(e.message) + '"}';
    }
}

// ── Helpers de Medição e Máscaras de Recorte ────────────────────────

var TECHNICAL_LAYER_NAMES = {
    "Guias_TrimBox": true,
    "Marcas_Corte": true,
    "Marcas_Slugline": true,
    "Marcas_ColorBar": true,
    "Moldura_Registro": true,
    "Moldura": true,
    "FC RegisterMark Layer": true,
    "FC Frame Layer": true
};

function isTechnicalItem(item) {
    if (!item) return true;
    try {
        if (item.guides) return true; // Guia nativa do Illustrator
    } catch (eG) {}
    try {
        if (item.hidden) return true; // Item oculto
    } catch (eH) {}
    try {
        var lyr = item.layer;
        if (lyr && lyr.name) {
            if (TECHNICAL_LAYER_NAMES[lyr.name] === true) return true;
            if (lyr.name.indexOf("Temp_GraficaOS_") === 0) return true;
        }
    } catch (eL) {}
    return false;
}

function sanitizeSelection(rawSel) {
    if (!rawSel || rawSel.length === 0) return [];
    var safeItems = [];

    // 1. Filtrar guias, itens ocultos e elementos de camadas técnicas do plugin
    for (var i = 0; i < rawSel.length; i++) {
        var it = rawSel[i];
        if (isTechnicalItem(it)) continue;
        safeItems.push(it);
    }

    if (safeItems.length <= 1) return safeItems;

    // 2. De-duplicar hierarquia (se o pai/ancestral já está no array, remove o filho para não duplicar 2x)
    var finalItems = [];
    for (var j = 0; j < safeItems.length; j++) {
        var candidate = safeItems[j];
        var isChildOfAnother = false;
        var curParent = candidate.parent;
        while (curParent && curParent.typename !== "Layer" && curParent.typename !== "Document") {
            for (var k = 0; k < safeItems.length; k++) {
                if (k !== j && safeItems[k] === curParent) {
                    isChildOfAnother = true;
                    break;
                }
            }
            if (isChildOfAnother) break;
            curParent = curParent.parent;
        }
        if (!isChildOfAnother) {
            finalItems.push(candidate);
        }
    }

    return finalItems;
}

function isClippingItem(item) {
    if (!item) return false;
    try {
        if (item.clipping) return true;
    } catch (e1) {}
    if (item.typename === "CompoundPathItem") {
        try {
            if (item.pathItems && item.pathItems.length > 0 && item.pathItems[0].clipping) {
                return true;
            }
        } catch (e2) {}
    }
    return false;
}

function getClippingMask(group) {
    if (!group || group.typename !== "GroupItem" || !group.clipped) return null;
    var items = group.pageItems;
    if (!items || items.length === 0) return null;

    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (isClippingItem(it)) {
            return it;
        }
    }
    // Fallback padrão do Illustrator: o primeiro item da pilha de um Clip Group é o clipping path
    return items[0];
}

function getItemVisibleBounds(item) {
    if (!item) return null;
    if (isTechnicalItem(item)) return null;

    // Grupo
    if (item.typename === "GroupItem") {
        var pItems = item.pageItems;
        if (!pItems || pItems.length === 0) return null;

        // Se o grupo é uma máscara de recorte (<Clip Group>):
        // Os limites visíveis são DITADOS pela máscara. O conteúdo que vaza fora da máscara é ignorado.
        if (item.clipped) {
            var mask = getClippingMask(item);
            if (mask && mask !== item) {
                var mb = getItemVisibleBounds(mask);
                if (mb) return mb;
            }
        }

        // Grupo comum ou fallback: união dos limites dos filhos
        var minL = 1e300, maxR = -1e300, maxT = -1e300, minB = 1e300;
        var hasValid = false;

        for (var i = 0; i < pItems.length; i++) {
            var cb = getItemVisibleBounds(pItems[i]);
            if (cb) {
                hasValid = true;
                if (cb[0] < minL) minL = cb[0];
                if (cb[1] > maxT) maxT = cb[1];
                if (cb[2] > maxR) maxR = cb[2];
                if (cb[3] < minB) minB = cb[3];
            }
        }

        if (hasValid) {
            return [minL, maxT, maxR, minB];
        }

        // Fallback: geometricBounds nativo do grupo se filhos não retornaram
        try {
            var ggb = item.geometricBounds;
            if (ggb && isFinite(ggb[0]) && isFinite(ggb[1]) && isFinite(ggb[2]) && isFinite(ggb[3])) {
                var ggl = Math.min(ggb[0], ggb[2]);
                var ggr = Math.max(ggb[0], ggb[2]);
                var ggt = Math.max(ggb[1], ggb[3]);
                var ggbVal = Math.min(ggb[1], ggb[3]);
                if (ggr > ggl && ggt > ggbVal) {
                    return [ggl, ggt, ggr, ggbVal];
                }
            }
        } catch (eGGB) {}

        return null;
    }

    // Demais tipos (PathItem, CompoundPathItem, PlacedItem, RasterItem, TextFrame, PluginItem, etc.)
    // IMPORTANTE PARA GRÁFICA / CORTE: geometricBounds fornece o contorno real do vetor
    // sem inflar com a espessura do traçado/CutContour (evita que 25×5mm vire 25.2×5.2mm).
    try {
        var gb = item.geometricBounds;
        if (gb && isFinite(gb[0]) && isFinite(gb[1]) && isFinite(gb[2]) && isFinite(gb[3])) {
            var l = Math.min(gb[0], gb[2]);
            var r = Math.max(gb[0], gb[2]);
            var t = Math.max(gb[1], gb[3]);
            var b = Math.min(gb[1], gb[3]);
            if (r > l && t > b) {
                return [l, t, r, b];
            }
        }
    } catch (eGB) {}

    // Fallback: visibleBounds se geometricBounds não estiver disponível (ex: certos tipos de TextFrame/Raster)
    try {
        var vb = item.visibleBounds;
        if (vb && isFinite(vb[0]) && isFinite(vb[1]) && isFinite(vb[2]) && isFinite(vb[3])) {
            var vl = Math.min(vb[0], vb[2]);
            var vr = Math.max(vb[0], vb[2]);
            var vt = Math.max(vb[1], vb[3]);
            var vbVal = Math.min(vb[1], vb[3]);
            if (vr > vl && vt > vbVal) {
                return [vl, vt, vr, vbVal];
            }
        }
    } catch (eVB) {}

    return null;
}

// Desbloqueia e torna visível a camada e toda a cadeia de camadas ancestrais
function unlockLayerChain(layer) {
    var cur = layer;
    while (cur && cur.typename === "Layer") {
        try { cur.locked = false; } catch (e1) {}
        try { cur.visible = true; } catch (e2) {}
        cur = cur.parent;
    }
}

// ── Medidas da seleção ──────────────────────────────────────────────

function getSelectionBounds() {
    try {
        var d = app.activeDocument;
        if (!d) return '{"selection":false,"message":"Nenhum documento aberto."}';
        var rawSel = d.selection;
        if (!rawSel || rawSel.length === 0) return '{"selection":false,"message":"Nenhum objeto selecionado."}';

        var sel = sanitizeSelection(rawSel);
        if (!sel || sel.length === 0) {
            return '{"selection":false,"message":"Seleção contém apenas marcas/guias técnicas."}';
        }

        var mm = 25.4 / 72.0;
        var minL = 1e300, maxR = -1e300, maxT = -1e300, minB = 1e300;
        var hasValid = false;

        for (var i = 0; i < sel.length; i++) {
            var b = getItemVisibleBounds(sel[i]);
            if (b) {
                hasValid = true;
                if (b[0] < minL) minL = b[0];
                if (b[1] > maxT) maxT = b[1];
                if (b[2] > maxR) maxR = b[2];
                if (b[3] < minB) minB = b[3];
            }
        }

        if (!hasValid) {
            return '{"selection":false,"message":"Nenhum objeto mensurável selecionado."}';
        }

        var wMm = Math.round((maxR - minL) * mm * 10) / 10;
        var hMm = Math.round((maxT - minB) * mm * 10) / 10;

        // Rejeita seleção vazia ou de tamanho inválido (regra R-013: !isFinite || <= 0)
        if (!isFinite(wMm) || !isFinite(hMm) || wMm <= 0 || hMm <= 0) {
            return '{"selection":false,"message":"Seleção com tamanho inválido."}';
        }
        return '{"selection":true,"widthMm":' + wMm + ',"heightMm":' + hMm + '}';
    } catch (e) {
        return '{"selection":false,"message":"' + escapeJson(e.message) + '"}';
    }
}

// ── Ajuste Automático das Dimensões da Prancheta Ativa ──────────────

function setArtboardDimensions(wMm, hMm) {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"message":"Nenhum documento aberto."}';
        }
        var w = parseFloat(wMm);
        var h = parseFloat(hMm);
        if (!isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) {
            return '{"success":false,"message":"Dimensões inválidas para a prancheta."}';
        }
        var doc = app.activeDocument;
        var abIdx = doc.artboards.getActiveArtboardIndex();
        var ab = doc.artboards[abIdx];
        var rect = ab.artboardRect; // [left, top, right, bottom]
        var left = rect[0];
        var top = rect[1];
        var mm2pt = 72.0 / 25.4;
        var wPt = w * mm2pt;
        var hPt = h * mm2pt;
        ab.artboardRect = [left, top, left + wPt, top - hPt];
        app.redraw();
        return '{"success":true,"widthMm":' + w + ',"heightMm":' + h + ',"index":' + abIdx + ',"name":"' + escapeJson(ab.name) + '"}';
    } catch (e) {
        return '{"success":false,"message":"' + escapeJson(e.message) + '"}';
    }
}

// ── Multiplicação Linear (Step & Repeat) ─────────────────────────────

function applyLinearMultiplication(direction, countArg, gapMmArg, fitToSheetArg, teteBecheArg, shiftMmArg, insetMmArg, colmeiaArg) {
    try {
        if (app.documents.length === 0) {
            return '{"success":false,"errorCode":"E_NO_DOC","message":"Nenhum documento aberto no Illustrator."}';
        }
        var doc = app.activeDocument;
        var rawSel = doc.selection;
        var sel = sanitizeSelection(rawSel);
        if (!sel || sel.length === 0) {
            return '{"success":false,"errorCode":"E_NO_SELECTION","message":"Selecione os objetos de arte para multiplicar."}';
        }

        var dir = (direction === "horizontal") ? "horizontal" : "vertical";
        var gapMm = (gapMmArg !== undefined && isFinite(parseFloat(gapMmArg))) ? parseFloat(gapMmArg) : 0;
        var count = parseInt(countArg, 10);
        var fitToSheet = (fitToSheetArg === true || fitToSheetArg === "true");

        var isTeteBeche = (teteBecheArg === true || teteBecheArg === "true");
        var isColmeia = (colmeiaArg === true || colmeiaArg === "true");
        var shiftMm = (shiftMmArg !== undefined && isFinite(parseFloat(shiftMmArg))) ? parseFloat(shiftMmArg) : 0;
        var insetMm = (insetMmArg !== undefined && isFinite(parseFloat(insetMmArg))) ? parseFloat(insetMmArg) : 0;

        var mm2pt = 72.0 / 25.4;
        var gapPt = gapMm * mm2pt;
        var shiftPt = shiftMm * mm2pt;
        var insetPt = insetMm * mm2pt;

        // Limites da seleção sanitizada
        var minL = 1e300, maxR = -1e300, maxT = -1e300, minB = 1e300;
        for (var i = 0; i < sel.length; i++) {
            var b = getItemVisibleBounds(sel[i]);
            if (b) {
                if (b[0] < minL) minL = b[0];
                if (b[1] > maxT) maxT = b[1];
                if (b[2] > maxR) maxR = b[2];
                if (b[3] < minB) minB = b[3];
            }
        }
        var blockW = maxR - minL;
        var blockH = maxT - minB;
        if (blockW <= 0 || blockH <= 0) {
            return '{"success":false,"errorCode":"E_INVALID_SIZE","message":"Tamanho da seleção inválido."}';
        }

        var stepDistX = Math.max(0.1, blockW - insetPt) + gapPt;
        var stepDistY = Math.max(0.1, blockH - insetPt) + gapPt;

        if (isColmeia) {
            if (dir === "horizontal") {
                stepDistX = (blockW + gapPt) * 0.8660254;
            } else {
                stepDistY = (blockH + gapPt) * 0.8660254;
            }
        }

        // Se fitToSheet for verdadeiro, calcula automaticamente quantas cópias cabem na prancheta
        if (fitToSheet || !isFinite(count) || count < 2) {
            var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()];
            var abRect = ab.artboardRect;
            var abW = Math.abs(abRect[2] - abRect[0]);
            var abH = Math.abs(abRect[1] - abRect[3]);

            if (dir === "vertical") {
                // Do topo atual da seleção até a base da prancheta
                var currentTopOffset = Math.abs(abRect[1] - maxT);
                var availableH = abH - currentTopOffset;
                count = Math.floor((availableH + gapPt) / stepDistY);
            } else {
                // Da esquerda atual da seleção até a direita da prancheta
                var currentLeftOffset = minL - abRect[0];
                var availableW = abW - currentLeftOffset;
                count = Math.floor((availableW + gapPt) / stepDistX);
            }
            if (count < 2) count = 2; // Ao menos 1 repetição além da pose original
        }

        app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

        // Separar itens por camada
        var layersList = [];
        for (var si = 0; si < sel.length; si++) {
            var sItem = sel[si];
            try { sItem.locked = false; } catch (eSIL) {}
            var lyr = sItem.layer;
            unlockLayerChain(lyr);

            var found = null;
            for (var lk = 0; lk < layersList.length; lk++) {
                if (layersList[lk].layer === lyr) {
                    found = layersList[lk];
                    break;
                }
            }
            if (!found) {
                found = { layer: lyr, items: [] };
                layersList.push(found);
            }
            found.items.push(sItem);
        }

        var totalCreated = 0;
        // step = 1 porque step = 0 é a pose original que já reside no documento
        for (var step = 1; step < count; step++) {
            var isOdd = (step % 2 === 1);
            var rotate180 = (isTeteBeche && isOdd);

            var deltaX = 0;
            var deltaY = 0;

            if (dir === "vertical") {
                deltaY = -step * stepDistY;
                if (rotate180) {
                    deltaX = shiftPt; // Deslocamento transversal X nas poses invertidas
                } else if (isColmeia && isOdd) {
                    deltaX = (blockW + gapPt) / 2.0; // Deslocamento colmeia 50%
                }
            } else {
                deltaX = step * stepDistX;
                if (rotate180) {
                    deltaY = shiftPt; // Deslocamento transversal Y nas poses invertidas
                } else if (isColmeia && isOdd) {
                    deltaY = (blockH + gapPt) / 2.0; // Deslocamento colmeia 50%
                }
            }

            // Para rotação de 180° com preservação da geometria relativa de todos os itens do bloco,
            // agrupa temporariamente antes de girar e distribuir
            var tempGrp = null;
            if (rotate180 && layersList.length > 0) {
                tempGrp = layersList[0].layer.groupItems.add();
            }

            var dupItems = [];
            for (var li = 0; li < layersList.length; li++) {
                var lEntry = layersList[li];
                unlockLayerChain(lEntry.layer);
                for (var it = 0; it < lEntry.items.length; it++) {
                    var origItm = lEntry.items[it];
                    try {
                        var targetContainer = rotate180 ? tempGrp : lEntry.layer;
                        var dup = origItm.duplicate(targetContainer, ElementPlacement.PLACEATEND);
                        dupItems.push({ item: dup, originalLayer: lEntry.layer });
                        totalCreated++;
                    } catch (eDup) {}
                }
            }

            if (rotate180 && tempGrp) {
                try {
                    tempGrp.rotate(180, true, true, true, true, Transformation.CENTER);
                } catch (eR) {}
                tempGrp.translate(deltaX, deltaY);

                // Devolver os itens rotacionados para suas camadas originais
                for (var di = dupItems.length - 1; di >= 0; di--) {
                    var dEntry = dupItems[di];
                    try {
                        dEntry.item.move(dEntry.originalLayer, ElementPlacement.PLACEATEND);
                    } catch (eM) {}
                }
                try { tempGrp.remove(); } catch (eTR) {}
            } else {
                for (var di0 = 0; di0 < dupItems.length; di0++) {
                    try {
                        dupItems[di0].item.translate(deltaX, deltaY);
                    } catch (eT) {}
                }
            }
        }

        app.redraw();
        app.userInteractionLevel = UserInteractionLevel.DISPLAYALERTS;

        var msgSuffix = isTeteBeche ? " com Tête-Bêche (180° intercalado)" : (isColmeia ? " com Colmeia Hexagonal" : "");
        return '{"success":true,"copiesCreated":' + totalCreated + ',"totalSteps":' + count + ',"message":"Multiplicação ' + dir + msgSuffix + ' concluída (' + count + ' repetições)."}';
    } catch (e) {
        app.userInteractionLevel = UserInteractionLevel.DISPLAYALERTS;
        return '{"success":false,"errorCode":"E_MULTIPLY","message":"' + escapeJson(e.message) + '"}';
    }
}

// ── Listener de seleção → painel (requestAnimationFrame-like via CSXSEvent) ──

var _selectionDoc = null;
var _selectionHandlersBound = false;

function ensureSelectionEvents() {
    try {
        var doc = app.activeDocument;
        if (!doc) return;
        if (_selectionHandlersBound && doc === _selectionDoc) return;

        if (_selectionHandlersBound && _selectionDoc && _selectionDoc.removeEventListener) {
            try { _selectionDoc.removeEventListener('selectionChanged', onSelectionChanged, false); } catch (e2) {}
        }

        doc.addEventListener('selectionChanged', onSelectionChanged, false);
        _selectionDoc = doc;
        _selectionHandlersBound = true;
    } catch (e) {
        _selectionHandlersBound = false;
    }
}

function ensurePlugPlugLoaded() {
    if (typeof CSXSEvent === 'undefined') {
        try {
            new ExternalObject("lib:PlugPlugExternalObject");
        } catch (e) {
            // Se o módulo nativo não estiver acessível, o polling do painel assume
        }
    }
}

function onSelectionChanged() {
    try {
        // Se trocou de documento ativo, re-registra o listener
        if (_selectionDoc !== app.activeDocument) ensureSelectionEvents();

        var raw = getSelectionBounds();
        var parsed;
        try { parsed = JSON.parse(raw); } catch (e) { return; }
        if (!parsed || !parsed.selection) return;

        ensurePlugPlugLoaded();
        if (typeof CSXSEvent !== 'undefined') {
            var evt = new CSXSEvent();
            evt.type = 'com.graficaos.imposer.selection';
            evt.data = JSON.stringify(parsed);
            evt.dispatch();
        }
    } catch (e) {
        // best-effort — nunca lança
    }
}

function pickPdfFile() {
    try {
        var f = File.openDialog("Selecionar PDF", "*.pdf");
        if (f === null) return '{"path":null}';
        return '{"path":"' + escapeJson(f.fsName.replace(/\\/g, "/")) + '"}';
    } catch (e) {
        return '{"path":null,"error":"' + escapeJson(e.message) + '"}';
    }
}

// ── Aplicar imposição no documento ativo ────────────────────────────

function applyPlacementsToActiveDoc(plan, opt) {
    var keepArtboard = (typeof opt === 'object') ? (opt.keepArtboard !== undefined ? opt.keepArtboard : true) : opt;
    var mm2pt = 72.0 / 25.4;

    if (app.documents.length === 0) {
        throw new Error("Nenhum documento aberto no Illustrator.");
    }
    var doc = app.activeDocument;
    var rawSel = doc.selection;
    if (!rawSel || rawSel.length === 0) {
        throw new Error("Selecione um objeto na bancada antes de impor.");
    }

    var sel = sanitizeSelection(rawSel);
    if (!sel || sel.length === 0) {
        throw new Error("A seleção atual contém apenas guias ou marcas de imposições anteriores. Por favor, selecione a arte gráfica original.");
    }

    app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

    var tempLayer = null;

    try {
        // Limpar qualquer camada temporária residual de execuções anteriores que falharam
        for (var tl = doc.layers.length - 1; tl >= 0; tl--) {
            try {
                var lName = doc.layers[tl].name;
                if (lName && lName.indexOf("Temp_GraficaOS_") === 0) {
                    var lRem = doc.layers[tl];
                    if (doc.activeLayer === lRem && doc.layers.length > 1) {
                        for (var cl = 0; cl < doc.layers.length; cl++) {
                            if (doc.layers[cl] !== lRem) {
                                doc.activeLayer = doc.layers[cl];
                                break;
                            }
                        }
                    }
                    unlockLayerChain(lRem);
                    lRem.remove();
                }
            } catch (eClean) {}
        }

        // Agrupar itens da seleção pela sua camada real
        var layersList = [];
        for (var i = 0; i < sel.length; i++) {
            var item = sel[i];
            try { item.locked = false; } catch (eIL) {}
            var lyr = item.layer;
            unlockLayerChain(lyr);

            var found = null;
            for (var k = 0; k < layersList.length; k++) {
                if (layersList[k].layer === lyr || layersList[k].name === lyr.name) {
                    found = layersList[k];
                    break;
                }
            }
            if (!found) {
                found = {
                    name: lyr.name,
                    layer: lyr,
                    items: []
                };
                layersList.push(found);
            }
            found.items.push(item);
        }

        // Desbloquear a camada ativa atual antes de adicionar a camada temporária
        if (doc.activeLayer) {
            unlockLayerChain(doc.activeLayer);
        }

        // Determinar coordenadas e redimensionamento da prancheta
        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()];
        var abRect = ab.artboardRect;
        var originX = abRect[0];
        var originY = abRect[1];
        var abW = Math.abs(abRect[2] - abRect[0]);
        var abH = Math.abs(abRect[1] - abRect[3]);

        // ── Ajuste de Geometria por Contorno (Colmeia / Hexagonal e Tête-Bêche com Encaixe) ──
        if (plan.placements && plan.placements.length > 0 && opt) {
            var isColmeiaCol = (opt.headFoot === "colmeia_col");
            var isColmeiaRow = (opt.headFoot === "colmeia_row");
            var isTeteCol = (opt.headFoot === "tete_beche_col");
            var isTeteRow = (opt.headFoot === "tete_beche_row");
            var nInsetMm = (opt.nestingInsetMm !== undefined && isFinite(opt.nestingInsetMm)) ? parseFloat(opt.nestingInsetMm) : 0;
            var nShiftMm = (opt.nestingShiftMm !== undefined && isFinite(opt.nestingShiftMm)) ? parseFloat(opt.nestingShiftMm) : 0;

            var refP = plan.placements[0];
            var baseCellW = refP.widthMm;
            var baseCellH = refP.heightMm;
            var baseGapX = (plan.grid && plan.grid.gapXMm !== undefined) ? plan.grid.gapXMm : ((plan.grid && plan.grid.gapMm !== undefined) ? plan.grid.gapMm : 0);
            var baseGapY = (plan.grid && plan.grid.gapYMm !== undefined) ? plan.grid.gapYMm : ((plan.grid && plan.grid.gapMm !== undefined) ? plan.grid.gapMm : baseGapX);

            if (isColmeiaCol) {
                var stepX = (baseCellW + baseGapX) * 0.8660254;
                var stepY = baseCellH + baseGapY;
                var staggerY = stepY / 2.0;
                for (var ci = 0; ci < plan.placements.length; ci++) {
                    var plc = plan.placements[ci];
                    plc.xMm = plc.col * stepX;
                    plc.yMm = plc.row * stepY + ((plc.col % 2 === 1) ? staggerY : 0);
                }
            } else if (isColmeiaRow) {
                var stepX2 = baseCellW + baseGapX;
                var stepY2 = (baseCellH + baseGapY) * 0.8660254;
                var staggerX = stepX2 / 2.0;
                for (var ri = 0; ri < plan.placements.length; ri++) {
                    var plr = plan.placements[ri];
                    plr.xMm = plr.col * stepX2 + ((plr.row % 2 === 1) ? staggerX : 0);
                    plr.yMm = plr.row * stepY2;
                }
            } else if (isTeteCol && nInsetMm > 0) {
                var effStepX = Math.max(0.1, baseCellW - nInsetMm) + baseGapX;
                var effStepY = baseCellH + baseGapY;
                for (var ti = 0; ti < plan.placements.length; ti++) {
                    var plt = plan.placements[ti];
                    plt.xMm = plt.col * effStepX;
                    plt.yMm = plt.row * effStepY + ((plt.col % 2 === 1) ? nShiftMm : 0);
                }
            } else if (isTeteRow && nInsetMm > 0) {
                var effStepX2 = baseCellW + baseGapX;
                var effStepY2 = Math.max(0.1, baseCellH - nInsetMm) + baseGapY;
                for (var tr = 0; tr < plan.placements.length; tr++) {
                    var pltr = plan.placements[tr];
                    pltr.xMm = pltr.col * effStepX2 + ((pltr.row % 2 === 1) ? nShiftMm : 0);
                    pltr.yMm = pltr.row * effStepY2;
                }
            }
        }

        // Helpers de extensão de grade
        function getPlacementsSpanX(plcList) {
            if (!plcList || plcList.length === 0) return 0;
            var minX = 1e300, maxX = -1e300;
            for (var k = 0; k < plcList.length; k++) {
                var x = plcList[k].xMm * mm2pt;
                var w = plcList[k].widthMm * mm2pt;
                if (x < minX) minX = x;
                if (x + w > maxX) maxX = x + w;
            }
            return maxX - minX;
        }

        function getPlacementsSpanY(plcList) {
            if (!plcList || plcList.length === 0) return 0;
            var minY = 1e300, maxY = -1e300;
            for (var k = 0; k < plcList.length; k++) {
                var y = plcList[k].yMm * mm2pt;
                var h = plcList[k].heightMm * mm2pt;
                if (y < minY) minY = y;
                if (y + h > maxY) maxY = y + h;
            }
            return maxY - minY;
        }

        // ── Encaixe Obrigatório na Prancheta Selecionada (A4, SRA3, etc.) ──
        // Garante que a grade de peças + marcas caiba estritamente dentro da prancheta,
        // eliminando colunas ou linhas excedentes se necessário
        if (keepArtboard && plan.placements && plan.placements.length > 0) {
            var markAllowanceX = 0;
            var markAllowanceY = 0;

            if (opt.marksType && (opt.marksType.indexOf("mimaki_") === 0 || opt.marksType === "moldura")) {
                var mOffPt = (opt.mimakiOffsetPt !== undefined) ? opt.mimakiOffsetPt : ((opt.marginMm !== undefined) ? opt.marginMm * mm2pt : 5.0 * mm2pt);
                var mSzPt = (opt.mimakiMarkSizeMm !== undefined) ? (opt.mimakiMarkSizeMm * mm2pt) : (10.0 * mm2pt);
                var mPadPt = 2.0 * mm2pt;
                var mDirH = 5.0 * mm2pt;
                markAllowanceX = (mOffPt + mSzPt + mPadPt) * 2.0;
                markAllowanceY = (mOffPt + mSzPt + mPadPt) + (mOffPt + mSzPt + mDirH + mPadPt);
            } else if (opt.marksType === "preps_sample_group" || opt.marksType === "preps_cropmarks") {
                var pOffPt = (opt.markOffsetPt !== undefined) ? opt.markOffsetPt : 9.0;
                var pLenPt = (opt.markLengthPt !== undefined) ? opt.markLengthPt : 18.0;
                markAllowanceX = (pOffPt + pLenPt + 3.0) * 2.0;
                markAllowanceY = (pOffPt + pLenPt + (opt.marksType === "preps_sample_group" ? 36.0 : 4.0)) * 2.0;
            }

            var maxAllowedGridW = Math.max(0.1, abW - markAllowanceX);
            var maxAllowedGridH = Math.max(0.1, abH - markAllowanceY);

            // Reduz colunas até a grade de peças caber na largura disponível
            while (getPlacementsSpanX(plan.placements) > maxAllowedGridW) {
                var highestCol = -1;
                for (var ci0 = 0; ci0 < plan.placements.length; ci0++) {
                    if (plan.placements[ci0].col > highestCol) highestCol = plan.placements[ci0].col;
                }
                if (highestCol <= 0) break; // Resta apenas 1 coluna
                var filteredCols = [];
                for (var ci1 = 0; ci1 < plan.placements.length; ci1++) {
                    if (plan.placements[ci1].col < highestCol) filteredCols.push(plan.placements[ci1]);
                }
                plan.placements = filteredCols;
            }

            // Reduz linhas até a grade de peças caber na altura disponível
            while (getPlacementsSpanY(plan.placements) > maxAllowedGridH) {
                var highestRow = -1;
                for (var ri0 = 0; ri0 < plan.placements.length; ri0++) {
                    if (plan.placements[ri0].row > highestRow) highestRow = plan.placements[ri0].row;
                }
                if (highestRow <= 0) break; // Resta apenas 1 linha
                var filteredRows = [];
                for (var ri1 = 0; ri1 < plan.placements.length; ri1++) {
                    if (plan.placements[ri1].row < highestRow) filteredRows.push(plan.placements[ri1]);
                }
                plan.placements = filteredRows;
            }

            if (plan.grid) {
                plan.grid.plannedUnits = plan.placements.length;
            }
        }

        // Centralização absoluta na prancheta ativa do Illustrator (ou alinhamento relativo para auto-ajuste)
        if (plan.placements && plan.placements.length > 0) {
            var minGX = 1e300, maxGX = -1e300, minGY = 1e300, maxGY = -1e300;
            for (var pi0 = 0; pi0 < plan.placements.length; pi0++) {
                var pl0 = plan.placements[pi0];
                var px0 = pl0.xMm * mm2pt;
                var py0 = pl0.yMm * mm2pt;
                var pw0 = pl0.widthMm * mm2pt;
                var ph0 = pl0.heightMm * mm2pt;
                if (px0 < minGX) minGX = px0;
                if (px0 + pw0 > maxGX) maxGX = px0 + pw0;
                if (py0 < minGY) minGY = py0;
                if (py0 + ph0 > maxGY) maxGY = py0 + ph0;
            }
            var gridTotalW = maxGX - minGX;
            var gridTotalH = maxGY - minGY;

            var centerDeltaX, centerDeltaY;
            if (keepArtboard) {
                var targetLeft = Math.max(0, (abW - gridTotalW) / 2.0);
                var targetTop = Math.max(0, (abH - gridTotalH) / 2.0);
                centerDeltaX = targetLeft - minGX;
                centerDeltaY = targetTop - minGY;
            } else {
                centerDeltaX = -minGX;
                centerDeltaY = -minGY;
            }

            // Atualiza plan.placements para que marcas, guias e posições usem o mesmo centro/referência
            for (var pi0 = 0; pi0 < plan.placements.length; pi0++) {
                plan.placements[pi0].xMm += (centerDeltaX / mm2pt);
                plan.placements[pi0].yMm += (centerDeltaY / mm2pt);
            }
        }

        // Criar camada temporária segura
        tempLayer = doc.layers.add();
        tempLayer.name = "Temp_GraficaOS_" + new Date().getTime();
        tempLayer.locked = false;
        tempLayer.visible = true;

        var maxCopias = plan.grid.plannedUnits;
        var geradas = 0;

        // Cache dos deltas de alinhamento com a máscara (calculados por ângulo para não penalizar performance)
        var offsetCache = {};

        for (var pi = 0; pi < plan.placements.length; pi++) {
            if (geradas >= maxCopias) break;

            var p = plan.placements[pi];
            var targetX = originX + (p.xMm * mm2pt);
            var targetY = originY - (p.yMm * mm2pt);
            var cellW = p.widthMm * mm2pt;
            var cellH = p.heightMm * mm2pt;

            var masterGroup = tempLayer.groupItems.add();

            var subPairs = [];
            for (var li = 0; li < layersList.length; li++) {
                var lEntry = layersList[li];
                var subGroup = masterGroup.groupItems.add();
                var itemsToDup = lEntry.items;
                for (var it = 0; it < itemsToDup.length; it++) {
                    var itm = itemsToDup[it];
                    try { itm.locked = false; } catch (eLD) {}
                    try {
                        itm.duplicate(subGroup, ElementPlacement.PLACEATEND);
                    } catch (eDup) {}
                }
                subPairs.push({ sub: subGroup, targetLayer: lEntry.layer });
            }

            // Orientação Preps / Tête-Bêche (Head to Head, Foot to Foot, Head to Foot, Foot to Head, Tête-Bêche Col/Row/Checker)
            var isHeadFootRotated = false;
            if (opt && opt.headFoot === "tete_beche_col") {
                if (p.col % 2 === 1) isHeadFootRotated = true;
            } else if (opt && (opt.headFoot === "tete_beche_row" || opt.headFoot === "head_to_head")) {
                if (p.row % 2 === 1) isHeadFootRotated = true;
            } else if (opt && opt.headFoot === "tete_beche_checker") {
                if ((p.col + p.row) % 2 === 1) isHeadFootRotated = true;
            } else if (opt && opt.headFoot === "foot_to_foot") {
                if (p.row % 2 === 0) isHeadFootRotated = true;
            } else if (opt && opt.headFoot === "foot_to_head") {
                if (p.row % 2 === 1) isHeadFootRotated = true;
            }

            // Kodak Preps Reference Page Orientation (Head Up, Head Right, Head Down, Head Left)
            var baseRot = 0;
            if (opt && opt.referenceOrientation) {
                if (opt.referenceOrientation === "head_right") baseRot = -90;
                else if (opt.referenceOrientation === "head_down") baseRot = 180;
                else if (opt.referenceOrientation === "head_left") baseRot = 90;
            }

            var totalRot = baseRot;
            if (p.rotated) totalRot -= 90;
            if (isHeadFootRotated) totalRot += 180;

            if (totalRot !== 0) {
                try {
                    masterGroup.rotate(totalRot, true, true, true, true, Transformation.CENTER);
                } catch (eRot) {}
            }

            // Centralizar a arte dentro da célula teórica respeitando limites visuais / máscaras de corte
            var rotKey = "r_" + totalRot;
            var off = offsetCache[rotKey];
            if (!off) {
                var mgb = getItemVisibleBounds(masterGroup);
                if (mgb) {
                    off = {
                        visW: Math.abs(mgb[2] - mgb[0]),
                        visH: Math.abs(mgb[1] - mgb[3]),
                        deltaLeft: masterGroup.left - mgb[0],
                        deltaTop: masterGroup.top - mgb[1]
                    };
                } else {
                    off = {
                        visW: masterGroup.width,
                        visH: masterGroup.height,
                        deltaLeft: 0,
                        deltaTop: 0
                    };
                }
                offsetCache[rotKey] = off;
            }

            var desiredLeft = targetX - (off.visW - cellW) / 2.0;
            var desiredTop = targetY + (off.visH - cellH) / 2.0;

            // Deslocamento transversal de encaixe Tête-Bêche (para encaixar faca especial no vão da cabeça/pé se não foi aplicado na grade)
            if (isHeadFootRotated && opt && opt.nestingShiftMm && !(opt.nestingInsetMm > 0)) {
                var shiftPt = opt.nestingShiftMm * mm2pt;
                if (opt.headFoot === "tete_beche_col") {
                    desiredTop += shiftPt; // Desloca Y nas colunas invertidas
                } else if (opt.headFoot === "tete_beche_row" || opt.headFoot === "head_to_head") {
                    desiredLeft += shiftPt; // Desloca X nas linhas invertidas
                }
            }

            masterGroup.left = desiredLeft + off.deltaLeft;
            masterGroup.top = desiredTop + off.deltaTop;

            // Distribuir itens de volta para as camadas de destino correspondentes
            for (var sp = 0; sp < subPairs.length; sp++) {
                var sub = subPairs[sp].sub;
                var tLayer = subPairs[sp].targetLayer;
                unlockLayerChain(tLayer);
                for (var pIdx = sub.pageItems.length - 1; pIdx >= 0; pIdx--) {
                    var pItem = sub.pageItems[pIdx];
                    try { pItem.locked = false; } catch (ePL) {}
                    try {
                        pItem.move(tLayer, ElementPlacement.PLACEATEND);
                    } catch (eMove) {}
                }
            }

            try { masterGroup.remove(); } catch (eRMG) {}
            geradas++;
        }

        // Trocar a camada ativa para outra antes de remover tempLayer
        if (doc.layers.length > 1) {
            for (var dl = 0; dl < doc.layers.length; dl++) {
                if (doc.layers[dl] !== tempLayer) {
                    doc.activeLayer = doc.layers[dl];
                    break;
                }
            }
        }
        if (tempLayer) {
            unlockLayerChain(tempLayer);
            try { tempLayer.remove(); tempLayer = null; } catch (eRemTL) {}
        }

        // Remover os itens originais selecionados
        for (var lr = 0; lr < layersList.length; lr++) {
            unlockLayerChain(layersList[lr].layer);
            var origItems = layersList[lr].items;
            for (var j = 0; j < origItems.length; j++) {
                try { origItems[j].locked = false; } catch (eOL) {}
                try { origItems[j].remove(); } catch (eOR) {}
            }
        }

        try {
            if (doc.views && doc.views.length > 0) doc.views[0].zoom = 0.35;
        } catch (eZ) {}
        app.redraw();

    } finally {
        if (tempLayer) {
            try {
                if (doc.layers.length > 1) {
                    for (var fl = 0; fl < doc.layers.length; fl++) {
                        if (doc.layers[fl] !== tempLayer) {
                            doc.activeLayer = doc.layers[fl];
                            break;
                        }
                    }
                }
                unlockLayerChain(tempLayer);
                tempLayer.remove();
            } catch (eFinTL) {}
        }
        app.userInteractionLevel = UserInteractionLevel.DISPLAYALERTS;
    }
}

// ── Moldura de Registro / Contorno da Chapa ────────────────────────

function drawMolduraFrame(plan, optionsArg) {
    var opt = (typeof optionsArg === "object" && optionsArg !== null) ? optionsArg : { keepArtboard: !!optionsArg };
    var keepArtboard = (opt.keepArtboard !== undefined) ? (opt.keepArtboard === true || opt.keepArtboard === "true") : true;
    var mm2pt = 72.0 / 25.4;
    var doc = app.activeDocument;

    // Se o tipo de marca for Mimaki, o nome da camada segue o padrão Mimaki FineCut: "FC Frame Layer"
    var isMimaki = (opt.marksType === "mimaki_finecut" || opt.marksType === "mimaki_fcrm");
    var layerName = isMimaki ? "FC Frame Layer" : "Moldura_Registro";

    var molduraLayer = null;
    try {
        molduraLayer = doc.layers.getByName(layerName);
    } catch (e1) {
        try {
            molduraLayer = doc.layers.getByName("Moldura_Registro");
        } catch (e2) {
            try {
                molduraLayer = doc.layers.getByName("Moldura");
            } catch (e3) {
                molduraLayer = null;
            }
        }
    }

    if (!molduraLayer) {
        if (doc.activeLayer) {
            unlockLayerChain(doc.activeLayer);
        }
        molduraLayer = doc.layers.add();
        molduraLayer.name = layerName;
    } else {
        molduraLayer.name = layerName;
    }

    // SEMPRE desbloquear e tornar visível ANTES de remover itens!
    unlockLayerChain(molduraLayer);

    for (var fIdx = molduraLayer.pageItems.length - 1; fIdx >= 0; fIdx--) {
        try { molduraLayer.pageItems[fIdx].locked = false; } catch (eFL) {}
        try { molduraLayer.pageItems[fIdx].remove(); } catch (eFR) {}
    }

    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()];
    var originX = ab ? ab.artboardRect[0] : 0;
    var originY = ab ? ab.artboardRect[1] : 0;

    var rectLeft, rectTop, rectWidth, rectHeight;

    if (keepArtboard && ab) {
        rectLeft = ab.artboardRect[0];
        rectTop = ab.artboardRect[1];
        rectWidth = Math.abs(ab.artboardRect[2] - ab.artboardRect[0]);
        rectHeight = Math.abs(ab.artboardRect[1] - ab.artboardRect[3]);
    } else if (plan.placements && plan.placements.length > 0) {
        var placements = plan.placements;
        var minX = placements[0].xMm;
        var minY = placements[0].yMm;
        var maxX = placements[0].xMm + placements[0].widthMm;
        var maxY = placements[0].yMm + placements[0].heightMm;

        for (var i = 1; i < placements.length; i++) {
            var pp = placements[i];
            if (pp.xMm < minX) minX = pp.xMm;
            if (pp.yMm < minY) minY = pp.yMm;
            if (pp.xMm + pp.widthMm > maxX) maxX = pp.xMm + pp.widthMm;
            if (pp.yMm + pp.heightMm > maxY) maxY = pp.yMm + pp.heightMm;
        }

        var marginMm = (opt.marginMm !== undefined && isFinite(opt.marginMm) && opt.marginMm > 0) ? opt.marginMm : 0;
        var marginPt = marginMm * mm2pt;

        rectLeft = originX + (minX * mm2pt) - marginPt;
        rectTop = originY - (minY * mm2pt) + marginPt;
        rectWidth = ((maxX - minX) * mm2pt) + (2.0 * marginPt);
        rectHeight = ((maxY - minY) * mm2pt) + (2.0 * marginPt);
    } else if (plan.sheet && isFinite(plan.sheet.widthMm) && isFinite(plan.sheet.heightMm) && plan.sheet.widthMm > 0 && plan.sheet.heightMm > 0) {
        rectLeft = originX;
        rectTop = originY;
        rectWidth = plan.sheet.widthMm * mm2pt;
        rectHeight = plan.sheet.heightMm * mm2pt;
    } else {
        return;
    }

    var frameRect = molduraLayer.pathItems.rectangle(rectTop, rectLeft, rectWidth, rectHeight);
    frameRect.filled = false;
    frameRect.stroked = true;
    frameRect.strokeWidth = 0.5;

    // Se Mimaki, anexar tag nativa FineCut
    if (isMimaki) {
        try {
            var tFrame = frameRect.tags.add();
            tFrame.name = "MimakiFineCutExtractFrameTag";
            tFrame.value = "1";
        } catch (eTF) {}
    }

    // Cor do stroke conforme espaço de cor do documento
    if (doc.documentColorSpace === DocumentColorSpace.CMYK) {
        var strokeCmyk = new CMYKColor();
        strokeCmyk.cyan = 0;
        strokeCmyk.magenta = 0;
        strokeCmyk.yellow = 0;
        strokeCmyk.black = 100;
        frameRect.strokeColor = strokeCmyk;
    } else {
        var strokeRgb = new RGBColor();
        strokeRgb.red = 0;
        strokeRgb.green = 0;
        strokeRgb.blue = 0;
        frameRect.strokeColor = strokeRgb;
    }

    // Trazer camada para o topo com proteção defensiva
    try {
        if (doc.layers.length > 1 && doc.layers[0] !== molduraLayer) {
            molduraLayer.zOrder(ZOrderMethod.BRINGTOFRONT);
        }
    } catch (eZO) {}
}

// ── Auto-Ajuste da Prancheta (Fit Artboard to Content) ───────────────

function fitArtboardToContent(plan, opt) {
    try {
        var doc = app.activeDocument;
        var abIdx = doc.artboards.getActiveArtboardIndex();
        var ab = doc.artboards[abIdx];
        var targetBounds = null;

        // 1. Prioridade: Se moldura foi gerada, alinha exatamente no tamanho da moldura
        if (opt.marksType === "moldura" || opt.shouldDrawFrame === true) {
            var molduraLayer = null;
            try { molduraLayer = doc.layers.getByName("Moldura_Registro"); } catch (eM1) {
                try { molduraLayer = doc.layers.getByName("FC Frame Layer"); } catch (eM2) {}
            }
            if (molduraLayer && molduraLayer.pageItems.length > 0) {
                targetBounds = getLayerVisibleBounds(molduraLayer);
            }
        }

        // 2. Prioridade: Se marcas Mimaki foram geradas, alinha no tamanho das marcas
        if (!targetBounds && (opt.marksType === "mimaki_finecut" || opt.marksType === "mimaki_fcrm" || (opt.marksType && opt.marksType.indexOf("mimaki_") === 0))) {
            var mimakiLayers = [];
            try { mimakiLayers.push(doc.layers.getByName("FC RegisterMark Layer")); } catch (eML1) {}
            try { mimakiLayers.push(doc.layers.getByName("FC Frame Layer")); } catch (eML2) {}
            targetBounds = getLayersUnionBounds(mimakiLayers);
        }

        // 3. Prioridade: Se marcas Preps foram geradas, alinha no tamanho das marcas
        if (!targetBounds && (opt.marksType === "preps_sample_group" || opt.marksType === "preps_cropmarks")) {
            var prepsLayers = [];
            try { prepsLayers.push(doc.layers.getByName("Marcas_Corte")); } catch (ePL1) {}
            try { prepsLayers.push(doc.layers.getByName("Marcas_ColorBar")); } catch (ePL2) {}
            try { prepsLayers.push(doc.layers.getByName("Marcas_Slugline")); } catch (ePL3) {}
            targetBounds = getLayersUnionBounds(prepsLayers);
        }

        // 4. Fallback: Se nenhuma marca ou moldura, alinha nos limites da arte imposta
        if (!targetBounds) {
            targetBounds = getArtworkGridBounds(plan, ab);
        }

        if (targetBounds && targetBounds.length === 4) {
            // [left, top, right, bottom]
            ab.artboardRect = [targetBounds[0], targetBounds[1], targetBounds[2], targetBounds[3]];
        }
    } catch (eFit) {}
}

function getLayerVisibleBounds(layer) {
    if (!layer || layer.pageItems.length === 0) return null;
    return getItemsVisibleBounds(layer.pageItems);
}

function getLayersUnionBounds(layers) {
    var allItems = [];
    for (var i = 0; i < layers.length; i++) {
        var l = layers[i];
        if (l && l.pageItems.length > 0) {
            for (var j = 0; j < l.pageItems.length; j++) {
                allItems.push(l.pageItems[j]);
            }
        }
    }
    if (allItems.length === 0) return null;
    return getItemsVisibleBounds(allItems);
}

function getItemsVisibleBounds(items) {
    if (!items || items.length === 0) return null;
    var minX = 1e300, maxY = -1e300, maxX = -1e300, minY = 1e300;
    var found = false;
    for (var i = 0; i < items.length; i++) {
        try {
            var b = items[i].visibleBounds;
            if (b && b.length === 4 && isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3])) {
                if (b[0] < minX) minX = b[0];
                if (b[1] > maxY) maxY = b[1];
                if (b[2] > maxX) maxX = b[2];
                if (b[3] < minY) minY = b[3];
                found = true;
            }
        } catch (eB) {}
    }
    return found ? [minX, maxY, maxX, minY] : null;
}

function getArtworkGridBounds(plan, ab) {
    if (!plan || !plan.placements || plan.placements.length === 0) return null;
    var mm2pt = 72.0 / 25.4;
    var originX = ab ? ab.artboardRect[0] : 0;
    var originY = ab ? ab.artboardRect[1] : 0;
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
    return [minX, maxY, maxX, minY];
}

// ── Helpers ─────────────────────────────────────────────────────────

function parseJson(str) {
    try {
        return JSON.parse(str);
    } catch (e) {
        throw new Error("JSON invalido do motor: " + e.message);
    }
}

function escapeJson(str) {
    if (!str) return "";
    return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "");
}

// ── Criação e Padronização de Camadas de Pré-Impressão ─────────────
function createPrepressLayers() {
    if (!app || app.documents.length === 0) {
        return JSON.stringify({
            success: false,
            message: "Nenhum documento aberto no Illustrator. Abra ou crie um documento primeiro."
        });
    }

    var doc = app.activeDocument;
    var resultInfo = [];

    function findLayerCaseInsensitive(name) {
        var lower = name.toLowerCase();
        for (var i = 0; i < doc.layers.length; i++) {
            if (doc.layers[i].name.toLowerCase() === lower) {
                return doc.layers[i];
            }
        }
        return null;
    }

    var defaultLayer = null;
    if (doc.layers.length === 1) {
        var onlyL = doc.layers[0];
        var lNameLower = onlyL.name.toLowerCase();
        if (lNameLower === "camada 1" || lNameLower === "layer 1") {
            defaultLayer = onlyL;
        }
    }

    // 1. Camada BRANCO (base)
    var brancoLayer = findLayerCaseInsensitive("branco");
    if (!brancoLayer) {
        brancoLayer = doc.layers.add();
        brancoLayer.name = "Branco";
        resultInfo.push("Camada Branco criada");
    } else {
        resultInfo.push("Camada Branco já existente");
    }
    brancoLayer.printable = true;
    try {
        var cBranco = new RGBColor();
        cBranco.red = 0; cBranco.green = 200; cBranco.blue = 255;
        brancoLayer.color = cBranco;
    } catch (eCb) {}

    // 2. Camada ARTE (meio)
    var arteLayer = findLayerCaseInsensitive("arte");
    if (!arteLayer) {
        if (defaultLayer && defaultLayer !== brancoLayer) {
            defaultLayer.name = "Arte";
            arteLayer = defaultLayer;
            resultInfo.push("Camada padrão renomeada para Arte");
        } else {
            arteLayer = doc.layers.add();
            arteLayer.name = "Arte";
            resultInfo.push("Camada Arte criada");
        }
    } else {
        resultInfo.push("Camada Arte já existente");
    }
    arteLayer.printable = true;
    try {
        var cArte = new RGBColor();
        cArte.red = 79; cArte.green = 128; cArte.blue = 255;
        arteLayer.color = cArte;
    } catch (eCa) {}

    // 3. Camada FACA (topo, não exportável / não imprimível)
    var facaLayer = findLayerCaseInsensitive("faca");
    if (!facaLayer) {
        facaLayer = doc.layers.add();
        facaLayer.name = "Faca";
        resultInfo.push("Camada Faca criada");
    } else {
        resultInfo.push("Camada Faca já existente");
    }
    facaLayer.printable = false; // NÃO EXPORTÁVEL / NÃO IMPRIMÍVEL
    try {
        var cFaca = new RGBColor();
        cFaca.red = 255; cFaca.green = 0; cFaca.blue = 255;
        facaLayer.color = cFaca;
    } catch (eCf) {}

    // 4. Garantir ordenação: Faca (topo) -> Arte (meio) -> Branco (base)
    try {
        facaLayer.move(doc, ElementPlacement.PLACEATBEGINNING);
        arteLayer.move(facaLayer, ElementPlacement.PLACEAFTER);
        brancoLayer.move(arteLayer, ElementPlacement.PLACEAFTER);
    } catch (eOrder) {}

    // 5. Ativar a camada Arte para o operador começar a desenhar
    try {
        doc.activeLayer = arteLayer;
    } catch (eAct) {}

    return JSON.stringify({
        success: true,
        message: "Camadas configuradas: Faca (não-imprimível), Arte e Branco.",
        details: resultInfo
    });
}

// Registrar listener de seleção na inicialização (best-effort)
try { ensureSelectionEvents(); } catch (e) { /* se falhar, o painel lê na troca de aba/ação */ }

// Exposição explícita no escopo global ExtendScript ($) para o CEP
$.getActiveArtboardBounds = getActiveArtboardBounds;
$.setArtboardDimensions = setArtboardDimensions;
$.applyComputedPlan = applyComputedPlan;
$.applyLinearMultiplication = applyLinearMultiplication;
$.getSelectionBounds = getSelectionBounds;
$.drawPrepsSmartMarks = drawPrepsSmartMarks;
$.drawMolduraFrame = drawMolduraFrame;
$.fitArtboardToContent = fitArtboardToContent;
$.pickPdfFile = pickPdfFile;
$.createPrepressLayers = createPrepressLayers;
$._graficaos_engine_loaded = true;

