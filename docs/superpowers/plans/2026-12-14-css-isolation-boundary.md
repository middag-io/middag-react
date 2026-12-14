# Fronteira de isolamento CSS na engine — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lib passa a construir e possuir a própria fronteira de portais, de
modo que nenhum portal renderize fora de `.middag-root` e que um portal novo sem
container não consiga entrar no repo.

**Architecture:** `getPortalContainer()` deixa de consultar o DOM e passa a
garanti-lo: cria `#middag-portals` com a classe `middag-root` quando não existe,
revalida quando o nó sai do documento, e aplica o tema corrente. Cada primitivo
ganha um wrapper único de portal que já leva o container; um teste de varredura
impede regressão. A regra de isolamento cresce para os pseudo-elementos, e a
suíte passa a rodar nos três engines.

**Tech Stack:** TypeScript, React 19, Radix UI, Base UI, dnd-kit, Tailwind v4.2.4,
vitest (jsdom + node), playwright-core.

**Spec:** `docs/superpowers/specs/2026-12-14-css-isolation-boundary-design.md`

## Global Constraints

- Escopo deste plano: **só `middag-react`**, mais a cadeia de link local que
  torna o resultado testável. PRO e consumidor são planos próprios.
- **Nenhuma release no laço.** Tudo é provado numa célula do mfm com os três
  repos linkados localmente, antes de qualquer `v`. A Tarefa 1 existe para isso
  e vem primeiro: sem ela não há o que testar.
- **A seção 4 do desenho (prefixo) NÃO entra aqui.** Está contingente à decisão
  sobre `vite-plugin-css-isolate.ts` do consumidor.
- `all: revert-layer` permanece a estratégia. Não substituir.
- Comentários de código em inglês; commits convencionais, sem `Co-Authored-By`.
- `src/engine/HostSlot.tsx` portaliza para **fora** do root de propósito: nunca
  recebe container, e é isento da guarda.
- Os tokens de runtime (`--background`, `--popover`…) não mudam de nome.
- Rodar `npm run typecheck` e `npm run lint` antes de cada commit.

## Review Focus

Classes de entrada que a spec implica e que nenhum teste de tarefa exercitaria
sozinho. Cada linha tem seu teste alocado na tarefa dona.

1. **Host que nunca cria `#middag-portals`** — hoje cai em `document.body` calado,
   e até o sonner fica fora da fronteira. A lib tem de criar. → Tarefa 2
2. **O nó do container removido do DOM depois de cacheado** — o cache atual é
   módulo-global e devolveria um nó órfão; nada renderiza. → Tarefa 2
3. **Tema trocado depois da criação do container** — `appearance.ts:110` aplica
   `data-theme` varrendo `.middag-root` no boot; um container criado depois nasce
   sem tema. → Tarefa 2
4. **Portal de saída (`HostSlot`) tratado como vazamento** — forçá-lo para dentro
   quebra a integração com o host; a guarda precisa isentá-lo e provar que isenta.
   → Tarefa 5
5. **`all: revert-layer` em pseudo-elemento de controle de formulário** —
   `::placeholder` e `::file-selector-button` recebem reset do preflight; reverter
   camada demais pode apagar o estilo da própria lib. → Tarefa 6

---

### Task 1: A cadeia local — engine → PRO → plugin → célula

**Files:**
- Create: `ui/scripts/engine-link.mjs` em `/var/www/middag-work/moodle-local_middag`
- Modify: `ui/package.json` (mesmo repo) — scripts `engine:link`, `engine:link:if-sibling`
- Nenhum arquivo de `middag-react` muda nesta tarefa.

**Interfaces:**
- Produces: um caminho de um comando que põe a engine e a PRO locais dentro do
  plugin e o plugin dentro da célula, sem publicar nada e sem tocar
  `package.json`/`package-lock.json` das dependências.

A PRO já resolve isso com `scripts/engine-link.mjs` (symlink do irmão
`../middag-react`, `$MIDDAG_REACT_ENGINE_DIR` tem precedência). O consumidor não
tem equivalente, e nele não há irmão: `middag-work/moodle-local_middag` e
`middag-ui/middag-react` têm pais diferentes, então o caminho vem de env.

Mapa dos artefatos, que o desenho apontava errado: `amd/build/inertia_app.min.js`
é versionado, mas o CSS e o runtime React saem em `amd/build/esm/`, **gitignored
e normalmente produzido no CI** (`.gitignore:24`). Aqui ele passa a ser produzido
na mão, no host; o `deps-local.yml` monta `/var/www/middag-work/moodle-local_middag`
na célula, então o que for buildado no host é o que a célula serve.

- [ ] **Step 1: Find out whether the consumer builds against the engine at all**

Antes de escrever script nenhum. O plugin pede `@middag-io/react ^0.56.1` e a
engine está em `0.68.0` — 92+ commits de distância, nenhum dos dois consumidores
roda a versão que tem a fronteira.

```bash
cd /var/www/middag-ui/middag-react && npm run build
cd /var/www/middag-work/moodle-local_middag/ui
MIDDAG_REACT_ENGINE_DIR=/var/www/middag-ui/middag-react node -e "
  const fs=require('fs'),p='node_modules/@middag-io/react';
  fs.rmSync(p,{recursive:true,force:true});
  fs.symlinkSync(process.env.MIDDAG_REACT_ENGINE_DIR,p,'dir');
"
npm run typecheck
```

**Uma falha aqui é o resultado da tarefa, não um obstáculo a contornar.** Anote
o que quebrou e pare: o salto de versão é trabalho próprio, e dimensioná-lo é o
que esta tarefa entrega. Não "conserte" a API do plugin de passagem.

- [ ] **Step 2: Write `ui/scripts/engine-link.mjs` in the consumer**

Espelhe o da PRO nos limites — popula `node_modules/@middag-io/react` e
`node_modules/@middag-io/react-pro` **sem tocar**
`package.json`/`package-lock.json`, para `npm ci` seguir hermético — mas **não**
no mecanismo.

**Ele empacota, não linka.** O modo dev da PRO usa symlink e para ela basta,
porque o build dela trata `react` como external. Aqui não: o `build:runtime` é
esbuild e colapsa React num chunk compartilhado. O esbuild resolve pelo caminho
real do symlink e empacota o `react` e o `react-dom` do repo da engine — duas
instâncias, singleton quebrado, `Cannot read properties of null (reading
'useEffect')` no primeiro hook. Medido em 14/12; a prova estava no sourcemap
(`...map: middag-ui/middag-react/node_modules/react-dom/cjs/react-dom`).

Então: `npm pack` na origem e extrair no destino, sem `node_modules` próprio.
Resolução: `$MIDDAG_REACT_ENGINE_DIR` e `$MIDDAG_REACT_PRO_DIR` primeiro, depois
`/var/www/middag-ui/<nome>`. Flags `--if-sibling` e `--published [v]`, como as
da PRO. Registre em `ui/package.json` como `engine:link`.

- [ ] **Step 3: Build the whole chain and confirm the artifact**

```bash
cd /var/www/middag-ui/middag-react     && npm run build && npm pack
cd /var/www/middag-ui/middag-react-pro && npm run engine:link && npm run build && npm pack
cd /var/www/middag-work/moodle-local_middag/ui && npm run engine:link \
  && npm run build:dist-zip
ls -la ../amd/build/esm/middag-app-lazy.min.js ../amd/build/esm/host-assets/*.css
```

**Use `build:dist-zip`, nunca os scripts soltos.** Ele é
`runtime && runtime-pro && host`, e a ordem é carga útil: o `build:runtime`
limpa o `outDir`, então rodar `host` antes dele apaga o `middag-app-lazy` que o
shim AMD pede — 404, e nada monta. Esquecer o `build:runtime` é o outro lado:
os chunks ficam do build anterior e, com uma engine antiga neles, a página
mostra "Invalid page contract", que parece erro de contrato e é erro de build.

Expected: `middag-app-lazy.min.js` existe e o CSS é mais novo que o anterior.
Confira também que nenhum sourcemap aponta para o `node_modules` da engine:
`grep -l "middag-react/node_modules/react" ../amd/build/esm/*.map` tem de sair
vazio — se não sair, o link virou symlink e o React está duplicado.

- [ ] **Step 4: Serve it from a cell and see it in the browser**

A célula padrão `45-83-pgsql` está em **modo zip** (`PLUGIN_ZIP=10.0.0-alpha.78`),
que não usa worktree nem `middag-work`. Suba uma célula em `DEPS_MODE=local`
(`compose/deps-local.yml`, que monta `${WORK_HOME}/moodle-local_middag`).
Pelo AGENTS.md do mfm, **célula que já existe só recebe `stop`/`start`, nunca
`recreate`** — use uma célula nova ou uma que já esteja nesse modo.

```bash
cd /var/www/docker-moodle-middag-for-moodle
make ls JSON=1          # ver qual célula está em deps=local
make login AS=admin     # link de 60 s
```

Expected: a URL da célula abre e o CSS servido é o que você acabou de buildar
(confira por um valor que você mudou de propósito no build).

- [ ] **Step 5: Write down the loop**

Grave o laço em `docs/` do repo dono do script (o plugin), em pt-BR: os quatro
comandos, de onde vem cada caminho, e a observação de que `amd/build/esm/` é
gitignored e não deve ser commitado. O AGENTS.md do mfm proíbe correção de
plugin ou lib naquele repo, então isto não vai para o mfm.

- [ ] **Step 6: Commit (no repo do plugin)**

```bash
git add ui/scripts/engine-link.mjs ui/package.json docs/
git commit -m "feat(ui): link the local engine and PRO for testing before a release"
```


### Task 2: `getPortalContainer()` passa a garantir a fronteira

**Files:**
- Modify: `src/lib/portal-container.ts` (arquivo inteiro, 16 linhas)
- Test: `tests/lib/portal-container.test.ts` (criar)

**Interfaces:**
- Consumes: nada.
- Produces: `getPortalContainer(): HTMLElement` — devolve sempre um elemento
  dentro da fronteira, criando-o se preciso. Sem fallback para `document.body`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/lib/portal-container.test.ts  (jsdom)
it("creates #middag-portals when the host did not", () => {
  const el = getPortalContainer();
  expect(el.id).toBe("middag-portals");
  expect(el.classList.contains("middag-root")).toBe(true);
  expect(el.parentElement).toBe(document.body);
});

it("reuses the node the host already created", () => {
  const host = document.createElement("div");
  host.id = "middag-portals";
  host.classList.add("middag-root");
  document.body.appendChild(host);
  expect(getPortalContainer()).toBe(host);
});

it("recreates the container after it is detached", () => {
  const first = getPortalContainer();
  first.remove();
  const second = getPortalContainer();
  expect(second).not.toBe(first);
  expect(second.isConnected).toBe(true);
});

it("carries the current data-theme onto a container it creates", () => {
  applyTheme("dark");
  expect(getPortalContainer().getAttribute("data-theme")).toBe("dark");
});

it("never returns document.body", () => {
  expect(getPortalContainer()).not.toBe(document.body);
});
```

Cada teste precisa de DOM limpo e do cache do módulo zerado — use
`beforeEach` com `document.body.innerHTML = ""` e `vi.resetModules()` com
import dinâmico.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/lib/portal-container.test.ts`
Expected: FAIL — hoje devolve `document.body` e não cria nada.

- [ ] **Step 3: Rewrite `src/lib/portal-container.ts`**

`getPortalContainer(): HTMLElement`. Revalide o cache com `isConnected` antes de
devolver. Ao criar: `id="middag-portals"`, classe `middag-root`, anexado ao
`document.body`, e o `data-theme` corrente aplicado. Para o tema, exporte de
`src/base/theme/appearance.ts` uma leitura do tema efetivo atual e use-a aqui —
não duplique a regra de detecção. Atualize o comentário do topo: ele afirma hoje
que o nó é "created in inertia-app.tsx", arquivo que não existe em repo nenhum.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/lib/portal-container.test.ts`
Expected: PASS (5 testes)

- [ ] **Step 5: Make `applyTheme` reach a container created later**

Em `src/base/theme/appearance.ts:110`, `applyTheme` varre `.middag-root` uma vez.
Um container criado depois fica sem tema. Garanta a propriedade pelo teste de
`data-theme` acima **e** por um teste em `tests/theme/appearance.test.ts` que
troca o tema depois de o container existir e confere que ele acompanhou.

- [ ] **Step 6: Commit**

```bash
git add src/lib/portal-container.ts src/base/theme/appearance.ts tests/lib/portal-container.test.ts tests/theme/appearance.test.ts
git commit -m "fix(isolation): the library owns the portal boundary it depends on"
```

---

### Task 3: Todo primitivo portaliza pelo seu wrapper, com container

**Files:**
- Modify (já têm wrapper, só passar o container): `src/primitives/reui/`
  `alert-dialog.tsx`, `dialog.tsx`, `sheet.tsx`, `drawer.tsx`, `menubar.tsx`,
  `dropdown-menu.tsx`, `context-menu.tsx`, `autocomplete.tsx`
- Modify (criar wrapper e usá-lo): `popover.tsx`, `tooltip.tsx`, `select.tsx`,
  `hover-card.tsx`, `combobox.tsx`
- Test: `tests/primitives/portal-container.test.tsx` (criar)

**Interfaces:**
- Consumes: `getPortalContainer()` da Tarefa 2.
- Produces: cada primitivo exporta `<Nome>Portal`, que aceita `container` e usa
  `getPortalContainer()` como padrão. 25 pontos JSX ao todo.

Radix resolve `container = containerProp || document.body`, então passar
`container` leva junto o `[data-radix-popper-content-wrapper]`. Base UI
(`autocomplete`, `combobox`) aceita `container` com o mesmo nome.

- [ ] **Step 1: Write the failing test**

Um teste por formato, montando o primitivo aberto e conferindo que o conteúdo
está dentro de `#middag-portals`. Cubra os cinco formatos que o consumidor
catalogou — são os que vazaram de verdade:

```tsx
it.each([
  ["dropdown-menu", renderOpenDropdown],
  ["dialog",        renderOpenDialog],
  ["select",        renderOpenSelect],      // posicionamento por item: sem wrapper
  ["combobox",      renderOpenCombobox],    // Base UI
  ["tooltip",       renderOpenTooltip],
])("%s renders inside the portal container", async (_name, open) => {
  await open();
  const container = document.getElementById("middag-portals")!;
  expect(container.querySelector("[data-slot]")).not.toBeNull();
  expect(document.body.querySelector(":scope > [data-radix-popper-content-wrapper]")).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/primitives/portal-container.test.tsx`
Expected: FAIL — o conteúdo está em `document.body`.

- [ ] **Step 3: Pass the container in the eight files that already have a wrapper**

No wrapper, não em cada uso: `container` com `getPortalContainer()` por padrão,
preservando o `container` que o chamador passar.

- [ ] **Step 4: Add wrappers to the five that portal inline**

`popover`, `tooltip`, `select`, `hover-card`, `combobox` usam
`<X>Primitive.Portal` direto. Crie `<X>Portal` no mesmo formato dos outros oito,
exporte-o junto com os demais, e troque o uso inline por ele — um lugar só por
primitivo é o que torna a guarda da Tarefa 5 possível.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/primitives/portal-container.test.tsx && npm run typecheck`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/primitives/reui tests/primitives/portal-container.test.tsx
git commit -m "fix(primitives): every portal renders inside the app root"
```

---

### Task 4: Overlays de arrastar do dnd-kit

**Files:**
- Modify: `src/primitives/reui/kanban.tsx:730`, `src/primitives/reui/sortable.tsx:252`, `:410`
- Test: `tests/primitives/portal-container.test.tsx` (estender)

**Interfaces:**
- Consumes: `getPortalContainer()` da Tarefa 2.
- Produces: nada novo.

Os três são `createPortal(…, document.body)` fixo — `DragOverlay`, não Radix. Não
aparecem no escopo escrito do #161 e vazam igual.

- [ ] **Step 1: Write the failing test**

Teste que inicia um arrasto no `Sortable` e confere que o `DragOverlay` está em
`#middag-portals`, não em `document.body`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/primitives/portal-container.test.tsx -t "drag overlay"`
Expected: FAIL

- [ ] **Step 3: Replace the hardcoded target in the three sites**

Segundo argumento do `createPortal` passa a ser `getPortalContainer()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/primitives/portal-container.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/primitives/reui/kanban.tsx src/primitives/reui/sortable.tsx tests/primitives/portal-container.test.tsx
git commit -m "fix(dnd): drag overlays render inside the app root"
```

---

### Task 5: A guarda contra o próximo portal sem container

**Files:**
- Test: `tests/css/portal-guard.test.ts` (criar)

**Interfaces:**
- Consumes: a convenção estabelecida nas Tarefas 3 e 4.
- Produces: nada em runtime. É a tarefa que permite, no plano 3, apagar o
  `MutationObserver` do consumidor com prova em vez de aposta.

- [ ] **Step 1: Write the test**

Varre `src/**/*.tsx` e falha listando arquivo e linha para:
- `<X Primitive.Portal` ou `<XPortal` sem `container` que não esteja na
  definição de um wrapper;
- `createPortal(` cujo segundo argumento não seja `getPortalContainer()`.

A isenção é explícita e tem teste próprio:

```ts
const OUTWARD_PORTALS = ["src/engine/HostSlot.tsx"]; // portals into the host on purpose

it("exempts the outward portal and nothing else", () => {
  expect(OUTWARD_PORTALS).toEqual(["src/engine/HostSlot.tsx"]);
  expect(violations()).toEqual([]);
});

it("catches a portal that forgets the container", () => {
  expect(scanSource(`<DialogPrimitive.Portal>x</DialogPrimitive.Portal>`)).toHaveLength(1);
});
```

O segundo teste é o que importa: uma guarda que não falha quando deveria não é
guarda. Fatore a varredura como função pura sobre uma string para poder testá-la.

- [ ] **Step 2: Run test to verify it passes on the fixed tree and fails on a planted violation**

Run: `npx vitest run tests/css/portal-guard.test.ts`
Expected: PASS. Depois plante um `Portal` sem container num arquivo, rode de
novo, confirme FAIL, e desfaça.

- [ ] **Step 3: Commit**

```bash
git add tests/css/portal-guard.test.ts
git commit -m "test(isolation): fail the build when a portal forgets its container"
```

---

### Task 6: Pseudo-elementos na regra de isolamento

**Files:**
- Modify: `src/tailwind.css:242-261` (regra e o comentário acima dela)
- Modify: `src/tailwind.css:1-25` (bloco PORTALS do cabeçalho, agora falso)
- Test: `tests/css/host-isolation.test.ts` (estender)

**Interfaces:**
- Consumes: nada.
- Produces: nada em código.

A regra cobre hoje `*`, `::before`, `::after`. O teste só exercita `::before`.

- [ ] **Step 1: Write the failing tests**

No padrão do arquivo (`render([REBOOT_WITH_PSEUDO, libraryCss], …)` e `style()`
com o terceiro argumento). Um teste por pseudo-elemento, com regra hostil no
host: `::placeholder`, `::marker`, `::selection`, `::file-selector-button`.
Cada um: revertido dentro de `.middag-root`, intacto fora.

Inclua o caso do Review Focus 5: um `input` com `placeholder` **estilizado pela
própria lib** continua com o estilo da lib depois do revert — a regra não pode
apagar o que a lib define.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/css/host-isolation.test.ts -t "pseudo"`
Expected: FAIL — o host ainda estiliza.

- [ ] **Step 3: Extend the isolation rule**

Acrescente os pseudo-elementos à regra. `:is()` não aceita pseudo-elemento, por
isso eles já vêm listados fora — mantenha o formato. O que não der para cobrir
vai para o comentário como limite conhecido, **com o teste que fixa o
comportamento**, não como omissão.

- [ ] **Step 4: Correct the header's PORTALS block**

Linhas 21-24 afirmam que só o sonner renderiza em `#middag-portals` e que
diálogos e menus vão para `document.body`. Depois das Tarefas 2-4 isso é falso.
Reescreva dizendo quem cria o container e qual a regra para portal novo.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/css/host-isolation.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/tailwind.css tests/css/host-isolation.test.ts
git commit -m "fix(isolation): host pseudo-element rules stop crossing the boundary"
```

---

### Task 7: A suíte de isolamento nos três engines

**Files:**
- Modify: `tests/css/host-isolation.test.ts:26,51-62` (import e `launch()`)
- Modify: `.github/workflows/` (o workflow que roda `npm test`)

**Interfaces:**
- Consumes: os testes das Tarefas 2-6.
- Produces: a mesma suíte, parametrizada por engine.

- [ ] **Step 1: Parameterize the suite by browser engine**

`describe.each([chromium, firefox, webkit])`. Preserve o comportamento atual de
pulo: sem browser instalado, pula local e lança no CI (`if (process.env.CI) throw`).
O fallback `channel: "chrome"` é só do Chromium.

- [ ] **Step 2: Run locally with the engines installed**

Run: `npx playwright install firefox webkit && npx vitest run tests/css/host-isolation.test.ts`
Expected: PASS nos três. **Uma falha só no Firefox ou no WebKit é resultado, não
ruído** — é a brecha 4 do #161 aparecendo. Registre antes de corrigir.

- [ ] **Step 3: Install the engines in CI**

Acrescente firefox e webkit ao passo de instalação do workflow.

- [ ] **Step 4: Verify the suite passes in CI**

Run: push da branch; confira o workflow.
Expected: a suíte roda nos três e passa.

- [ ] **Step 5: Commit**

```bash
git add tests/css/host-isolation.test.ts .github/workflows
git commit -m "test(isolation): pin the boundary in Chromium, Firefox and WebKit"
```
