"use client"

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { useUpdateMachineMaterials } from "@/lib/queries/machines"
import { useCreateStockItem } from "@/lib/queries/stock"
import { toast } from "sonner"
import { isKonicaMachine, type Machine, type StockCategory, type StockItem } from "@/lib/api"

interface AddMaterialDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  machine: Machine
  allItems: StockItem[]
  currentlyLinkedIds: string[]
}

export function AddMaterialDialog({
  open,
  onOpenChange,
  machine,
  allItems,
  currentlyLinkedIds,
}: AddMaterialDialogProps) {
  const defaultUnit = isKonicaMachine(machine) ? "fls" : "m"

  const [mode, setMode] = useState<"link" | "create">("link")
  const [search, setSearch] = useState("")
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // Campos para criar novo insumo direto no canal da máquina
  const [newName, setNewName] = useState("")
  const [newCategory, setNewCategory] = useState<StockCategory>("PAPER_MEDIA")
  const [newUnit, setNewUnit] = useState(defaultUnit)
  const [newQty, setNewQty] = useState("")
  const [newMinQty, setNewMinQty] = useState("")
  const [newWidth, setNewWidth] = useState("")

  const updateMaterials = useUpdateMachineMaterials()
  const createStockItem = useCreateStockItem()

  // Filtrar apenas materiais PAPER_MEDIA
  const paperMediaItems = useMemo(() => {
    return allItems.filter((item) => item.category === "PAPER_MEDIA")
  }, [allItems])

  // Filtrar por busca
  const filteredItems = useMemo(() => {
    if (!search.trim()) return paperMediaItems
    const lowerSearch = search.toLowerCase()
    return paperMediaItems.filter((item) =>
      item.name.toLowerCase().includes(lowerSearch)
    )
  }, [paperMediaItems, search])

  // Itens já vinculados (desabilitados)
  const linkedItems = useMemo(() => {
    return filteredItems.filter((item) => currentlyLinkedIds.includes(item.id))
  }, [filteredItems, currentlyLinkedIds])

  // Itens disponíveis para seleção
  const availableItems = useMemo(() => {
    return filteredItems.filter((item) => !currentlyLinkedIds.includes(item.id))
  }, [filteredItems, currentlyLinkedIds])

  function toggleItem(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  function resetForm() {
    setSelectedIds([])
    setSearch("")
    setNewName("")
    setNewCategory("PAPER_MEDIA")
    setNewUnit(defaultUnit)
    setNewQty("")
    setNewMinQty("")
    setNewWidth("")
    setMode("link")
  }

  async function handleAdd() {
    if (selectedIds.length === 0) return

    try {
      const newItemIds = [...currentlyLinkedIds, ...selectedIds]
      await updateMaterials.mutateAsync({
        id: machine.id,
        stockItemIds: newItemIds,
      })

      toast.success(
        `${selectedIds.length} material(is) adicionado(s) com sucesso!`
      )
      resetForm()
      onOpenChange(false)
    } catch {
      toast.error("Falha ao adicionar materiais")
    }
  }

  async function handleCreate() {
    const trimmedName = newName.trim()
    if (!trimmedName) {
      toast.error("Informe o nome do insumo.")
      return
    }
    const qtyNum = Number(newQty) || 0
    const minNum = Number(newMinQty) || 0
    const widthNum = newUnit === "m" && newWidth ? Number(newWidth) : undefined

    try {
      await createStockItem.mutateAsync({
        name: trimmedName,
        category: newCategory,
        unit: newUnit,
        width: widthNum,
        currentQuantity: qtyNum,
        minQuantity: minNum,
        machineIds: [machine.id],
      })

      toast.success(
        `Insumo "${trimmedName}" criado (${qtyNum} ${newUnit}) e vinculado à ${machine.name}!`
      )
      resetForm()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao criar insumo")
    }
  }

  function handleClose() {
    resetForm()
    onOpenChange(false)
  }

  function handleCategoryChange(cat: StockCategory) {
    setNewCategory(cat)
    if (cat === "INK_SUPPLY") {
      setNewUnit("ml")
    } else if (cat === "PAPER_MEDIA") {
      setNewUnit(defaultUnit)
    } else {
      setNewUnit("fls")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Material para {machine.name}</DialogTitle>
          <DialogDescription>
            Vincule um material já cadastrado no estoque ou crie um novo insumo já vinculado a esta máquina.
          </DialogDescription>
        </DialogHeader>

        {/* Seletor de modo */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-gray-100">
          <button
            type="button"
            onClick={() => setMode("link")}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              mode === "link"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Vincular Existente
          </button>
          <button
            type="button"
            onClick={() => setMode("create")}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              mode === "create"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            + Criar Novo Insumo
          </button>
        </div>

        {mode === "link" ? (
          <div className="flex-1 overflow-hidden flex flex-col gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                Buscar Material
              </Label>
              <Input
                placeholder="Digite o nome do material..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {filteredItems.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {search
                    ? "Nenhum material encontrado para a busca."
                    : "Nenhum material do tipo Mídia disponível."}
                </p>
              ) : (
                <>
                  {linkedItems.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground uppercase">
                        Já Vinculados
                      </p>
                      {linkedItems.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-3 rounded-xl px-3 py-2.5 border border-gray-100 bg-gray-50 text-sm cursor-not-allowed opacity-60"
                        >
                          <input
                            type="checkbox"
                            disabled
                            className="size-4 accent-[var(--brand-teal)]"
                          />
                          <span className="flex-1 font-medium text-gray-600">
                            {item.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.currentQuantity} {item.unit}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {availableItems.length > 0 && (
                    <div className="space-y-1">
                      {linkedItems.length > 0 && (
                        <p className="text-xs font-semibold text-muted-foreground uppercase">
                          Disponíveis
                        </p>
                      )}
                      {availableItems.map((item) => (
                        <label
                          key={item.id}
                          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 border text-sm cursor-pointer transition-colors ${
                            selectedIds.includes(item.id)
                              ? "border-primary/60 bg-primary/5"
                              : "border-gray-150 hover:bg-gray-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => toggleItem(item.id)}
                            className="size-4 accent-[var(--brand-teal)]"
                          />
                          <span className="flex-1 font-medium text-gray-800">
                            {item.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.currentQuantity} {item.unit}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                Nome do Insumo
              </Label>
              <Input
                placeholder={
                  isKonicaMachine(machine)
                    ? "Ex: Couché 33x48 250g"
                    : "Ex: Vinil Fosco 1.37m"
                }
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                  Categoria
                </Label>
                <select
                  value={newCategory}
                  onChange={(e) => handleCategoryChange(e.target.value as StockCategory)}
                  className="h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring"
                >
                  <option value="PAPER_MEDIA">Papel / Mídia</option>
                  <option value="INK_SUPPLY">Tinta / Toner</option>
                  <option value="OTHER">Outro</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                  Unidade
                </Label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring"
                >
                  <option value="fls">Folhas (fls)</option>
                  <option value="m">Metros (m)</option>
                  <option value="ml">Mililitros (ml)</option>
                  <option value="L">Litros (L)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                  Entrada Inicial ({newUnit})
                </Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="Ex: 500"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                  Estoque Mínimo ({newUnit})
                </Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="Ex: 100"
                  value={newMinQty}
                  onChange={(e) => setNewMinQty(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
            </div>

            {newUnit === "m" && newCategory === "PAPER_MEDIA" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                  Largura da Bobina (m)
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ex: 1.52"
                  value={newWidth}
                  onChange={(e) => setNewWidth(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
            )}

            <p className="text-xs text-muted-foreground bg-gray-50 border border-gray-100 rounded-xl px-3 py-2">
              Este insumo será criado no <strong>Estoque Global</strong> com registro de entrada inicial (IN) e já ficará vinculado à máquina <strong>{machine.name}</strong>.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          {mode === "link" ? (
            <Button
              onClick={handleAdd}
              disabled={selectedIds.length === 0 || updateMaterials.isPending}
              className="rounded-xl font-semibold"
            >
              {updateMaterials.isPending
                ? "Adicionando…"
                : `Vincular ${selectedIds.length > 0 ? `(${selectedIds.length})` : ""}`}
            </Button>
          ) : (
            <Button
              onClick={handleCreate}
              disabled={!newName.trim() || createStockItem.isPending}
              className="rounded-xl font-semibold"
            >
              {createStockItem.isPending ? "Criando…" : "Criar e Vincular"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
