# Guia de Integração: Componentes do `grafica-app` para ERP Externo

> **Objetivo deste documento:** Mapear tudo o que o `grafica-app` (e seu ecossistema no monorepo GraficaOS) possui hoje, organizado por **módulos de negócio** e **camadas técnicas**, para que você e o **Claude** avaliem a melhor estratégia de integração com o ERP.

---

## 1. Visão Geral da Arquitetura Atual

O `grafica-app` é composto por duas camadas principais:

| Camada | Onde fica | Stack Principal | Papel |
|---|---|---|---|
| **Frontend (UI)** | `grafica-app/src/` | Next.js 16.3.3 (static export), React 19.2.8, TypeScript 5, Tailwind CSS v4, shadcn/Radix UI, TanStack Query v5, TanStack Table v9, Zustand v5, Socket.IO Client, `pdf-lib`, `qrcode` | Interface web/desktop (também empacotada via Electron) |
| **Backend (API)** | `grafica-app/backend/src/` | Fastify 5, Drizzle ORM + LibSQL/SQLite (`@libsql/client`), JWT (`@fastify/jwt`), Socket.IO 4.8, Swagger/OpenAPI (`@fastify/swagger`), Baileys (WhatsApp), `node-schedule` | Regras de negócio, banco local/Turso, coleta de máquinas, filas e alertas |

---

## 2. O que o `grafica-app` é capaz de fazer hoje

Em termos de produto, o sistema cobre o ciclo completo de **estoque gráfico + chão de fábrica + alertas**, sem depender de digitação manual para cada impressão:

- **Controle de Estoque Gráfico Especializado:**
  - Gestão de materiais por unidade gráfica (folhas, m², rolos/bobinas, litros/ml de tinta e cartuchos), com criação/exclusão em lote e exportação para CSV/Excel.
  - Rastreio de **bobinas** (entrada de rolo, troca da bobina ativa na máquina, descarga/baixa) e de **garrafas/lotes de tinta** e **cartuchos** (vínculo com máquina, troca ativa e histórico de consumo).
  - Histórico completo de movimentações (entradas, saídas, estornos) e cadastro de fornecedores.
- **Coleta Automática & Telemetria de Máquinas (Chão de Fábrica):**
  - **HP Latex:** conecta no IP da impressora, baixa o relatório de *accounting* (XLS), detecta novos jobs automaticamente, coleta telemetria e faz **baixa automática** de mídia e tinta no estoque.
  - **Konica:** consulta a impressora na rede, lê níveis de toner (C/M/Y/K) e contadores de produção, detecta jobs (inclusive frente e verso / duplex) e deduz papel/toner automaticamente.
  - **Mimaki:** recebe jobs via integração M2M ou leitura automática de CSV do RasterLink, permite vincular material/bobina ao job e sincronizar a baixa no estoque.
  - **Gestão de Jobs:** dedução em lote, estorno de estoque caso um job seja cancelado/errado, e fila persistente com *retry* em caso de falha.
- **Geração de Etiquetas PDF & Cálculo de Rolo (no Navegador):**
  - Gera PDFs de etiquetas com **QR Code** (incluindo padrão 70x20mm) 100% no browser, prontos para impressão.
  - Calcula aproveitamento matemático de mídia em rolo.
- **Alertas via WhatsApp, Chat Interno & Relatórios:**
  - **WhatsApp:** conexão direta via QR Code (Baileys, sem API paga da Meta) para disparar alertas automáticos de estoque baixo/notificações para uma lista de destinatários.
  - **Notificações & Chat em Tempo Real (Socket.IO):** alertas ao vivo, chat interno por setor (`geral`, `estoque`, `producao`), DMs e comandos rápidos.
  - **Relatórios:** consumo consolidado por máquina e período, além de controle de usuários com JWT e perfis de acesso.

---

## 3. Estratégias de Integração (Qual caminho escolher?)

Antes de copiar arquivos, vale alinhar com o Claude qual destes **3 modelos** faz mais sentido para a stack do ERP:

### Opção A — Integração via API REST + WebSocket (Menor risco / Recomendada para MVP)
- O backend do `grafica-app` roda como um **serviço satélite** (ou microserviço de produção/chão de fábrica) e o ERP consome os endpoints.
- **Vantagens:** Já possui documentação OpenAPI/Swagger em `/documentation`, autenticação JWT (`POST /api/auth/login`), e eventos em tempo real via Socket.IO. Funciona independente da linguagem do ERP (PHP, Python, C#, Java, React, Vue, etc.).
- **Ideal quando:** O ERP quer consumir dados de máquinas, consumo de tinta, status de jobs, ou disparar imposições sem reescrever regras de hardware.

### Opção B — Extração de Componentes React / Módulos de UI
- Copiar componentes de `grafica-app/src/components/` e hooks/lógicas de `grafica-app/src/lib/` para dentro do frontend do ERP.
- **Pré-requisito:** O frontend do ERP precisa ser **React (preferencialmente 18/19) + TypeScript + Tailwind CSS + shadcn/Radix**.
- **Ponto de atenção:** Os componentes consomem `src/lib/api.ts` (token JWT em `localStorage`), `src/lib/queries/*` (TanStack Query) e `src/stores/auth-store.ts`. Para portar para o ERP, será necessário substituir a camada de `api.ts` pelo client HTTP/auth do ERP.

### Opção C — Extração Apenas de Utilitários Puros (Sem UI)
- Pegar apenas as bibliotecas/lógicas isoladas em TypeScript (ex.: cálculo de imposição em rolo, geradores de etiqueta PDF no browser, cálculo de saldo/unidades de tinta) para embutir direto no fluxo do ERP.
- **Vantagens:** Zero acoplamento com interface ou banco do `grafica-app`.

---

## 4. Catálogo do que pode ser fornecido (por Domínio)

### Módulo 1: Estoque Gráfico (Chapas, Mídias, Bobinas e Tintas)
Diferente de um estoque genérico, este módulo entende unidades gráficas (m², folhas, bobinas instaladas, garrafas/lotes de tinta e cartuchos).

- **Componentes UI (`grafica-app/src/components/`):**
  - Tabela e filtros: `stock/stock-data-table.tsx`, `stock/stock-columns.tsx`, `stock/stock-toolbar.tsx`, `stock/stock-search.tsx`, `stock/export-csv.ts`
  - Operações de estoque: `add-material-dialog.tsx`, `edit-stock-item-dialog.tsx`, `stock/bulk-create-materials-dialog.tsx`, `bulk-deduct-dialog.tsx`, `stock/stock-item-drilldown-dialog.tsx`
  - Controle de Bobinas e Tintas: `bobinas-list-dialog.tsx`, `change-bobina-dialog.tsx`, `garrafas-list-dialog.tsx`, `change-garrafa-dialog.tsx`, `stock/stock-ink-consumption-dialog.tsx`
- **Backend / Regras de Negócio (`grafica-app/backend/src/`):**
  - Rotas: `routes/stock.ts`, `routes/cartuchos.ts`, `routes/tinta-lotes.ts`, `routes/suppliers.ts`
  - Lógica pura: `lib/ink-balance.ts`, `lib/ink-units.ts`, `lib/sku-matcher.ts`, `lib/math.ts`
  - Tabelas (`db/schema.ts`): `stock_items`, `stock_transactions`, `bobinas`, `garrafas`, `tinta_lotes`, `ink_consumption_log`, `cartuchos`, `cartucho_consumo`, `suppliers`

### Módulo 2: Máquinas, Telemetria e Jobs de Impressão (Konica, Mimaki, HP Latex)
Monitoramento de equipamentos, vínculo de material/mídia com máquina e rastreamento de jobs impressos.

- **Componentes UI (`grafica-app/src/components/`):**
  - Genéricos de máquina: `machine-telemetry-panel.tsx`, `machine-jobs-tab.tsx`, `machine-jobs-table.tsx`, `machine-consumo-tab.tsx`, `machine-select-for-item.tsx`, `media-select-dialog.tsx`, `media-edit-dialog.tsx`
  - Específicos Konica: `konica-telemetry-panel.tsx`, `konica-consumo-tab.tsx`
  - Específicos Mimaki: `mimaki-info-panel.tsx`, `mimaki-jobs-tab.tsx`, `mimaki-jobs-table.tsx`, `mimaki-job-detail-view.tsx`, `mimaki-edit-job-dialog.tsx`, `mimaki-bind-dialog.tsx`, `mimaki-consumo-tab.tsx`, `mimaki-test-panel.tsx`
  - Gestão de fila/jobs: `delete-job-dialog.tsx`, `hide-job-dialog.tsx`
- **Backend / Agentes (`grafica-app/backend/src/`):**
  - Rotas: `routes/machines.ts`, `routes/jobs.ts`, `routes/mimaki.ts`, `routes/mimaki-test.ts`, `routes/queues.ts`
  - Agentes de coleta: `agents/brain`, `agents/hp-latex`, `agents/konica`
  - Parsers/Filas: `lib/mimaki-queue.ts`, `lib/mimaki-test-parser.ts`, `lib/mimaki-test-watcher.ts`, `lib/persistent-queue.ts`
  - Tabelas (`db/schema.ts`): `machines`, `machine_items`, `machine_telemetry`, `print_jobs`, `mimaki_jobs`, `mimaki_test_jobs`, `job_queue`

### Módulo 3: Geração de Etiquetas PDF & Cálculo de Rolo (Frontend)
Componentes e lógicas em TypeScript que rodam 100% no navegador, podendo ser reaproveitados **mesmo sem o resto do sistema**.

- **Imposição de Etiquetas no Navegador (Client-side puro, sem backend):**
  - `grafica-app/src/components/label-imposition-dialog.tsx`
  - `grafica-app/src/components/stock/label-70x20-imposition-dialog.tsx`
  - `grafica-app/src/lib/labels/imposition.ts` e `imposition-70x20.ts`
  - **Dependências leves:** Apenas `pdf-lib` e `qrcode`. Gera PDFs prontos para impressão com QR Code diretamente no browser.
- **Cálculo Matemático de Imposição em Rolo:**
  - `grafica-app/src/lib/imposition-roll-math.ts` (lógica TypeScript reutilizável para aproveitamento de mídia/rolo).

### Módulo 4: Alertas, WhatsApp, Chat Interno e Relatórios
- **Componentes UI:** `whatsapp-panel.tsx`, `notification-panel.tsx`, `notifications-provider.tsx`, `chat-sidebar.tsx`, página `src/app/(dashboard)/relatorios`
- **Backend:**
  - `routes/whatsapp.ts` + `lib/whatsapp.ts` (via `@whiskeysockets/baileys` — envio de alertas via QR Code sem API paga da Meta)
  - `routes/notifications.ts` + `lib/notification-resend.ts` + `lib/scheduler.ts`
  - `routes/chat.ts` (salas `geral`, `estoque`, `producao` e DMs via Socket.IO)
  - `routes/reports.ts` (métricas de consumo por máquina/período)

### Módulo 5: Base UI / Shell (Opcional)
- Componentes base em `grafica-app/src/components/ui/` (shadcn/Radix), `navigation/`, `connection-status.tsx`, `connection-dialog.tsx`, `title-bar.tsx`.
- *Nota:* Só vale portar se o ERP não tiver um Design System próprio.

---

## 5. Pontos de Atenção Técnicos (Para o Claude Avaliar)

1. **Acoplamento de API no Frontend:** Os componentes em `grafica-app/src/components/` importam helpers de `src/lib/api.ts`, `src/lib/queries/*` e `src/stores/auth-store.ts`. Para usar no ERP, será preciso criar um *adapter* (ou trocar o fetcher/baseURL/token).
2. **Versões de Stack:** O frontend usa **React 19 + Tailwind CSS v4 + TanStack Table v9**. Se o ERP estiver em React 18 ou Tailwind v3, componentes de UI precisarão de ajustes de sintaxe/dependências.
3. **Banco de Dados e Sincronização:** O backend usa **SQLite/LibSQL (Drizzle ORM)** com forte uso em rede local (chão de fábrica). Se o ERP for 100% nuvem (PostgreSQL/MySQL) e as máquinas estiverem na rede local da gráfica, o ideal é manter o backend do `grafica-app` como **agente local** sincronizando com o ERP na nuvem.

---

## 6. Checklist de Perguntas para Definir o Escopo (MVP)

Para o Claude desenhar o plano exato de integração, responda a estes 5 pontos sobre o ERP do seu patrão:

1. **Qual é a stack do ERP?** (Ex.: React/Next, Vue, Laravel, .NET, Node? Qual banco de dados?)
2. **Onde o ERP roda?** (Nuvem/SaaS ou servidor local na rede da gráfica?)
3. **Qual é a prioridade nº 1 (MVP)?**
   - [ ] Controle de estoque gráfico (bobinas/tintas/chapas)
   - [ ] Telemetria e captura de jobs das máquinas (Konica / Mimaki / HP)
   - [ ] Geração de etiquetas PDF / cálculo de aproveitamento de rolo
   - [ ] Alertas de estoque via WhatsApp
4. **Como preferem integrar?**
   - [ ] **Via API/Microserviço** (ERP chama a API do `grafica-app`)
   - [ ] **Portando código/componentes** para dentro do repositório do ERP
   - [ ] **Híbrido** (UI no ERP + agentes locais de máquina via API)
5. **Quem será a "fonte da verdade" (Source of Truth)?** O cadastro de produtos, usuários e saldos de estoque vai morar no ERP ou no `grafica-app`?
