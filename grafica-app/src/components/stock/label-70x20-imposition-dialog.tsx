"use client";

import React, { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { StockItem } from "@/lib/api";
import {
  calculate70x20Layout,
  generate70x20ImpositionPdf,
  openPdfBlobInNewTab,
  type Label70x20Item,
} from "@/lib/labels/imposition-70x20";
import { RiPrinterLine, RiGridLine, RiScissorsLine, RiFilePdfLine } from "@remixicon/react";

interface Label70x20ImpositionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedItems: StockItem[];
}

export function Label70x20ImpositionDialog({
  open,
  onOpenChange,
  selectedItems,
}: Label70x20ImpositionDialogProps) {
  // Quantidade de cópias para cada item selecionado (default: 1)
  const [copiesMap, setCopiesMap] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const item of selectedItems) {
      initial[item.id] = 1;
    }
    return initial;
  });

  // Gap entre etiquetas em milímetros (padrão: 2mm)
  const [gapMm, setGapMm] = useState<number>(2);
  const [isGenerating, setIsGenerating] = useState(false);

  // Sincroniza cópias quando itens selecionados mudam ou o modal abre
  React.useEffect(() => {
    if (open) {
      setCopiesMap((prev) => {
        const next = { ...prev };
        for (const item of selectedItems) {
          if (next[item.id] === undefined) {
            next[item.id] = 1;
          }
        }
        return next;
      });
    }
  }, [open, selectedItems]);

  // Recalcula a grade da folha
  const layout = useMemo(() => calculate70x20Layout(gapMm), [gapMm]);

  // Lista com dados e cópias normalizadas
  const itemsWithCopies: Label70x20Item[] = useMemo(() => {
    return selectedItems.map((item) => ({
      id: item.id,
      sku: item.code || "SEM-SKU",
      name: item.name,
      copies: copiesMap[item.id] ?? 1,
    }));
  }, [selectedItems, copiesMap]);

  const totalLabels = useMemo(() => {
    return itemsWithCopies.reduce((acc, curr) => acc + (curr.copies ?? 1), 0);
  }, [itemsWithCopies]);

  const totalSheets = useMemo(() => {
    return Math.ceil(totalLabels / layout.capacityPerSheet) || 1;
  }, [totalLabels, layout.capacityPerSheet]);

  function updateCopies(id: string, count: number) {
    setCopiesMap((prev) => ({
      ...prev,
      [id]: Math.max(1, count),
    }));
  }

  function fillFullSheet(id: string) {
    setCopiesMap((prev) => ({
      ...prev,
      [id]: layout.capacityPerSheet,
    }));
  }

  async function handleGeneratePdf() {
    if (itemsWithCopies.length === 0) {
      toast.error("Nenhum item selecionado para impressão.");
      return;
    }

    try {
      setIsGenerating(true);
      const pdfBytes = await generate70x20ImpositionPdf(itemsWithCopies, gapMm);
      openPdfBlobInNewTab(pdfBytes, `etiquetas_70x20_${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success(`PDF de ${totalSheets} folha(s) gerado com sucesso!`);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.message || "Erro ao gerar PDF de imposição.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <RiScissorsLine className="size-5 text-primary" />
            Imposição de Etiquetas 70x20mm (Chapa 330x480mm)
          </DialogTitle>
          <DialogDescription>
            Gera PDF pronto para impressão na Konica com 6mm de margem e linhas de corte retangulares
            demarcatórias para estilete.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 my-2 flex-1 min-h-0 overflow-y-auto">
          {/* Coluna 1: Lista de Itens e Cópias (7 cols) */}
          <div className="md:col-span-7 flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700">
                Materiais Selecionados ({selectedItems.length})
              </span>
              <span className="text-xs font-semibold text-primary">
                Total: {totalLabels} etiquetas
              </span>
            </div>

            <div className="flex-1 overflow-y-auto border rounded-xl divide-y bg-card max-h-[340px]">
              {selectedItems.map((item) => {
                const copies = copiesMap[item.id] ?? 1;
                return (
                  <div key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-muted/20">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono font-bold text-[10px] bg-muted/30">
                          {item.code || "SEM-SKU"}
                        </Badge>
                        <span className="font-semibold text-gray-900 truncate" title={item.name}>
                          {item.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {item.category === "PAPER_MEDIA" ? "Mídia" : item.category === "INK_SUPPLY" ? "Tinta" : "Outro"} · {item.width ? `${item.width}m` : item.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <Label className="text-[10px] text-muted-foreground">Cópias:</Label>
                        <Input
                          type="number"
                          min={1}
                          value={copies}
                          onChange={(e) => updateCopies(item.id, parseInt(e.target.value) || 1)}
                          className="w-16 h-8 text-xs text-center font-bold"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => fillFullSheet(item.id)}
                        className="h-8 text-[11px] px-2 text-primary hover:bg-primary/10 font-semibold"
                        title="Preencher folha inteira com este item"
                      >
                        1 Folha
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Parâmetro de Gap */}
            <div className="p-3 bg-muted/20 border rounded-xl flex items-center justify-between">
              <div>
                <Label className="text-xs font-bold text-gray-800">Gap entre etiquetas (mm):</Label>
                <p className="text-[11px] text-muted-foreground">Espaçamento de corte entre as células</p>
              </div>
              <div className="flex items-center gap-2">
                {[0, 1, 2, 3].map((g) => (
                  <Button
                    key={g}
                    type="button"
                    variant={gapMm === g ? "default" : "outline"}
                    size="sm"
                    onClick={() => setGapMm(g)}
                    className="h-8 w-11 text-xs font-bold"
                  >
                    {g}mm
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* Coluna 2: Preview da Folha e Resumo Geométrico (5 cols) */}
          <div className="md:col-span-5 flex flex-col space-y-3">
            <span className="text-xs font-bold text-gray-700">Resumo da Imposição</span>

            <div className="p-4 bg-muted/30 border rounded-xl space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Formato da Folha:</span>
                <span className="font-bold text-gray-900">330 x 480 mm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Margens:</span>
                <span className="font-semibold text-gray-900">6 mm em toda a borda</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tamanho da Etiqueta:</span>
                <span className="font-bold text-emerald-700">70 x 20 mm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Aproveitamento:</span>
                <span className="font-bold text-primary">
                  {layout.capacityPerSheet} un/folha ({layout.cols} col x {layout.rows} lin)
                </span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-bold text-gray-800">Total de Folhas:</span>
                <span className="font-black text-sm text-primary">
                  {totalSheets} {totalSheets === 1 ? "folha" : "folhas"} ({totalLabels} etiquetas)
                </span>
              </div>
            </div>

            {/* Simulação visual da folha */}
            <div className="flex-1 flex flex-col items-center justify-center p-3 bg-muted/10 border rounded-xl min-h-[160px]">
              <div
                className="bg-white border-2 border-gray-400 shadow-sm relative flex flex-col justify-between"
                style={{
                  width: "132px",
                  height: "192px", // Proporção 330x480 (~1:1.45)
                }}
              >
                {/* Margem 6mm visual */}
                <div className="absolute inset-[3px] border border-dashed border-red-300 pointer-events-none" />
                {/* Grade interna simulada */}
                <div
                  className="absolute inset-[4px] grid gap-[1px]"
                  style={{
                    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${Math.min(10, layout.rows)}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: layout.cols * Math.min(10, layout.rows) }).map((_, i) => (
                    <div key={i} className="border border-gray-300 bg-gray-50/50 rounded-[0.5px]" />
                  ))}
                </div>
                <div className="absolute bottom-1 right-1 text-[8px] font-bold text-gray-400 font-mono">
                  330x480
                </div>
              </div>
              <span className="text-[10px] text-muted-foreground mt-2">
                Linhas de corte pretas demarcadas para corte no estilete
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 mt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleGeneratePdf}
            disabled={isGenerating || selectedItems.length === 0}
            className="font-bold gap-2 bg-primary hover:bg-primary/90 text-white shadow-sm"
          >
            <RiFilePdfLine className="size-4" />
            {isGenerating ? "Gerando PDF..." : `Gerar PDF Imposto (${totalSheets} Folha${totalSheets > 1 ? "s" : ""})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
