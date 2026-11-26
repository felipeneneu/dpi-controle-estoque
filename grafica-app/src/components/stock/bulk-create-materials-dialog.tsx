"use client";

import React, { useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBulkCreateStockItems } from "@/lib/queries/stock";
import { RiAddLine, RiDeleteBinLine, RiTableLine } from "@remixicon/react";

interface RowData {
  id: string;
  code: string;
  name: string;
  category: "PAPER_MEDIA" | "INK_SUPPLY" | "OTHER";
  unit: string;
  width: string;
  currentQuantity: string;
  minQuantity: string;
}

interface BulkCreateMaterialsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMachineId?: string;
  defaultMachineName?: string;
}

const DEFAULT_ROW: Omit<RowData, "id"> = {
  code: "",
  name: "",
  category: "PAPER_MEDIA",
  unit: "m",
  width: "1.06",
  currentQuantity: "0",
  minQuantity: "50",
};

export function BulkCreateMaterialsDialog({
  open,
  onOpenChange,
  defaultMachineId,
  defaultMachineName,
}: BulkCreateMaterialsDialogProps) {
  const [rows, setRows] = useState<RowData[]>([
    { id: "1", ...DEFAULT_ROW },
    { id: "2", ...DEFAULT_ROW, width: "1.27" },
    { id: "3", ...DEFAULT_ROW, width: "1.52" },
  ]);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const bulkCreate = useBulkCreateStockItems();

  function addRow() {
    setRows((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).slice(2, 9),
        ...DEFAULT_ROW,
      },
    ]);
  }

  function removeRow(id: string) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  function updateRow(id: string, field: keyof RowData, value: string) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const updated = { ...r, [field]: value };
        // Ajusta unidade e largura recomendadas por categoria
        if (field === "category") {
          if (value === "INK_SUPPLY") {
            updated.unit = "ml";
            updated.width = "";
          } else if (value === "PAPER_MEDIA") {
            updated.unit = "m";
            if (!updated.width) updated.width = "1.06";
          } else {
            updated.unit = "fls";
          }
        }
        return updated;
      })
    );
  }

  function handleParsePaste() {
    if (!pasteText.trim()) return;
    const lines = pasteText.trim().split("\n");
    const parsed: RowData[] = [];

    for (const line of lines) {
      const cols = line.split(/[\t,;]/).map((c) => c.trim().replace(/^"|"$/g, ""));
      if (cols.length === 0 || !cols[0]) continue;
      // Esperado: Código/SKU | Nome | Categoria | Unidade | Largura | Qtd Inicial
      parsed.push({
        id: Math.random().toString(36).slice(2, 9),
        code: cols[0] || "",
        name: cols[1] || cols[0] || "Material Sem Nome",
        category: (cols[2]?.toUpperCase().includes("INK") || cols[2]?.toUpperCase().includes("TINTA")
          ? "INK_SUPPLY"
          : cols[2]?.toUpperCase().includes("OTHER")
          ? "OTHER"
          : "PAPER_MEDIA") as "PAPER_MEDIA" | "INK_SUPPLY" | "OTHER",
        unit: cols[3] || (cols[2]?.toUpperCase().includes("TINTA") ? "ml" : "m"),
        width: cols[4] || "",
        currentQuantity: cols[5] || "0",
        minQuantity: cols[6] || "50",
      });
    }

    if (parsed.length > 0) {
      setRows(parsed);
      setPasteMode(false);
      setPasteText("");
      toast.success(`${parsed.length} linhas importadas da área de colagem.`);
    } else {
      toast.error("Nenhuma linha válida reconhecida.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validItems = rows.filter((r) => r.name.trim().length > 0);
    if (validItems.length === 0) {
      toast.error("Preencha o nome de pelo menos um material.");
      return;
    }

    const payload = validItems.map((r) => ({
      name: r.name.trim(),
      code: r.code.trim() || undefined,
      category: r.category,
      unit: r.unit.trim() || "m",
      width: r.width ? parseFloat(r.width.replace(",", ".")) : undefined,
      currentQuantity: r.currentQuantity ? parseFloat(r.currentQuantity.replace(",", ".")) : 0,
      minQuantity: r.minQuantity ? parseFloat(r.minQuantity.replace(",", ".")) : 0,
      machineIds: defaultMachineId ? [defaultMachineId] : undefined,
    }));

    try {
      const res = await bulkCreate.mutateAsync(payload);
      toast.success(`${res.createdCount} materiais criados com sucesso!`);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.message || "Falha ao criar materiais em massa");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[88vh] flex flex-col p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <RiTableLine className="size-5 text-primary" />
            Cadastrar Insumos em Massa
          </DialogTitle>
          <DialogDescription>
            {defaultMachineName ? (
              <span>
                Os materiais criados serão automaticamente vinculados à máquina{" "}
                <strong className="text-gray-900">{defaultMachineName}</strong>.
              </span>
            ) : (
              "Adicione múltiplos materiais e defina seus códigos SKU para identificação automática nos arquivos."
            )}
          </DialogDescription>
        </DialogHeader>

        {pasteMode ? (
          <div className="space-y-3 py-2 flex-1 flex flex-col">
            <Label className="text-xs text-muted-foreground font-semibold">
              Cole abaixo as linhas do Excel ou CSV (Colunas: Código, Nome, Categoria, Unidade, Largura, Qtd):
            </Label>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`0130\tDP100GTS Brilho 1.06m\tPAPER_MEDIA\tm\t1.06\t0\n0152\tRP400 Brilho 1.27m\tPAPER_MEDIA\tm\t1.27\t0`}
              className="w-full flex-1 min-h-[220px] p-3 text-xs font-mono border rounded-xl bg-muted/20 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPasteMode(false)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={handleParsePaste} className="font-semibold">
                Importar Linhas
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-muted-foreground">
                {rows.length} {rows.length === 1 ? "linha" : "linhas"}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPasteMode(true)}
                  className="h-8 text-xs font-semibold"
                >
                  Colar do Excel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                  className="h-8 text-xs font-semibold gap-1"
                >
                  <RiAddLine className="size-3.5" />
                  + Linha
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto border rounded-xl divide-y bg-card">
              <div className="grid grid-cols-12 gap-2 p-2.5 bg-muted/40 text-[11px] font-bold text-muted-foreground sticky top-0 z-10 border-b">
                <div className="col-span-2">SKU / CÓDIGO</div>
                <div className="col-span-3">NOME DO MATERIAL *</div>
                <div className="col-span-2">CATEGORIA</div>
                <div className="col-span-1">UNID.</div>
                <div className="col-span-1">LARG (m)</div>
                <div className="col-span-1">INICIAL</div>
                <div className="col-span-1">MÍN.</div>
                <div className="col-span-1 text-center">AÇÃO</div>
              </div>

              {rows.map((row) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 p-2 items-center hover:bg-muted/10 text-xs">
                  <div className="col-span-2">
                    <Input
                      value={row.code}
                      onChange={(e) => updateRow(row.id, "code", e.target.value)}
                      placeholder="Ex: 0130"
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      value={row.name}
                      onChange={(e) => updateRow(row.id, "name", e.target.value)}
                      placeholder="Ex: DP100GTS Brilho"
                      required
                      className="h-8 text-xs font-medium"
                    />
                  </div>
                  <div className="col-span-2">
                    <Select
                      value={row.category}
                      onValueChange={(val: any) => updateRow(row.id, "category", val)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PAPER_MEDIA">Mídia / Rolo</SelectItem>
                        <SelectItem value="INK_SUPPLY">Tinta / Suprimento</SelectItem>
                        <SelectItem value="OTHER">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-1">
                    <Input
                      value={row.unit}
                      onChange={(e) => updateRow(row.id, "unit", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1">
                    <Input
                      value={row.width}
                      onChange={(e) => updateRow(row.id, "width", e.target.value)}
                      placeholder="1.06"
                      disabled={row.category === "INK_SUPPLY"}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1">
                    <Input
                      value={row.currentQuantity}
                      onChange={(e) => updateRow(row.id, "currentQuantity", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1">
                    <Input
                      value={row.minQuantity}
                      onChange={(e) => updateRow(row.id, "minQuantity", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length <= 1}
                      className="size-7 text-muted-foreground hover:text-destructive"
                    >
                      <RiDeleteBinLine className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <DialogFooter className="mt-4 gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={bulkCreate.isPending} className="font-semibold">
                {bulkCreate.isPending ? "Cadastrando..." : `Cadastrar ${rows.length} Itens`}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
