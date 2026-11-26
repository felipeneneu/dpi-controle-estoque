"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  RiCheckboxCircleFill,
  RiTimeLine,
  RiArrowRightLine,
  RiAddLine,
  RiPrinterLine,
  RiDropLine,
  RiSparklingFill,
  RiCloseLine,
} from "@remixicon/react";

export interface OnboardingSetupCardProps {
  totalItems: number;
  totalMachines: number;
  hasLinkedMaterials: boolean;
  hasActiveBobina: boolean;
  onOpenBulkCreate?: () => void;
}

export function OnboardingSetupCard({
  totalItems,
  totalMachines,
  hasLinkedMaterials,
  hasActiveBobina,
  onOpenBulkCreate,
}: OnboardingSetupCardProps) {
  const [dismissed, setDismissed] = useState(false);

  // Se já tiver materiais, máquinas com insumos e bobina ativa, o setup inicial está 100% completo
  const isComplete = totalItems > 0 && hasLinkedMaterials && hasActiveBobina;
  if (dismissed) return null;

  const steps = [
    {
      num: 1,
      title: "Cadastrar Insumos (Mídias e Tintas com SKU)",
      description:
        "O estoque foi zerado para os novos testes. Cadastre os materiais um a um ou em massa via planilha. O código SKU é obrigatório para que os débitos automáticos ocorram pelo nome do arquivo.",
      completed: totalItems > 0,
      icon: RiDropLine,
      ctaLabel: totalItems > 0 ? "Ver Estoque" : "+ Criar Insumos em Massa",
      ctaHref: "/estoque",
      onAction: onOpenBulkCreate,
    },
    {
      num: 2,
      title: "Vincular Insumos e Tintas às Máquinas",
      description:
        "Acesse cada máquina (HP Latex, Mimaki, Konica) e vincule as mídias compatíveis e canais de tinta para rastreabilidade de consumo.",
      completed: hasLinkedMaterials,
      icon: RiPrinterLine,
      ctaLabel: "Gerenciar Canais de Máquinas",
      ctaHref: "/maquinas",
    },
    {
      num: 3,
      title: "Criar e Carregar Bobina Inicial",
      description:
        "Adicione o primeiro rolo físico e carregue-o na máquina ativa (tecla F2 ou Trocar Bobina). Sem bobina ativa, os jobs aguardarão vinculação pendente.",
      completed: hasActiveBobina,
      icon: RiSparklingFill,
      ctaLabel: "Carregar Bobina (F2)",
      ctaHref: "/maquinas",
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  return (
    <Card className="rounded-[24px] border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-white to-sky-50/40 p-6 shadow-sm overflow-hidden relative">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge className="bg-primary text-white font-bold px-2.5 py-0.5 text-xs">
              Ambiente de Testes Pronto
            </Badge>
            <span className="text-xs font-semibold text-muted-foreground">
              Passo {completedCount} de {steps.length} concluídos ({progressPercent}%)
            </span>
          </div>
          <h3 className="text-xl font-black text-gray-900 tracking-tight">
            Guia de Inicialização do Operador
          </h3>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Siga os passos abaixo para configurar o fluxo de impressão do zero. O sistema
            só debitará mídias se o SKU correspondente estiver no nome do arquivo (sem debitar estoque de tinta).
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDismissed(true)}
          className="size-8 p-0 rounded-full text-muted-foreground hover:text-gray-900"
          title="Fechar guia temporariamente"
        >
          <RiCloseLine className="size-4" />
        </Button>
      </div>

      {/* Barra de Progresso */}
      <div className="w-full bg-gray-200/70 h-2 rounded-full overflow-hidden mb-6">
        <div
          className="bg-primary h-full transition-all duration-500 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Grid de Passos */}
      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className={`rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                step.completed
                  ? "bg-emerald-50/60 border-emerald-200/80 text-emerald-950"
                  : "bg-white border-gray-200 shadow-2xs text-gray-800"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div
                    className={`size-8 rounded-xl flex items-center justify-center font-bold text-xs ${
                      step.completed
                        ? "bg-emerald-600 text-white"
                        : "bg-primary/10 text-primary"
                    }`}
                  >
                    {step.completed ? (
                      <RiCheckboxCircleFill className="size-5" />
                    ) : (
                      `0${step.num}`
                    )}
                  </div>
                  {step.completed ? (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                      Concluído
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <RiTimeLine className="size-3" /> Pendente
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 leading-snug">
                    {step.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 mt-2 border-t border-gray-100/80">
                {step.onAction ? (
                  <Button
                    size="sm"
                    onClick={step.onAction}
                    className="w-full text-xs font-semibold h-8 rounded-xl gap-1.5"
                    variant={step.completed ? "outline" : "default"}
                  >
                    <RiAddLine className="size-3.5" />
                    {step.ctaLabel}
                  </Button>
                ) : (
                  <Link href={step.ctaHref} className="block w-full">
                    <Button
                      size="sm"
                      className="w-full text-xs font-semibold h-8 rounded-xl gap-1.5"
                      variant={step.completed ? "outline" : "default"}
                    >
                      {step.ctaLabel}
                      <RiArrowRightLine className="size-3.5" />
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
