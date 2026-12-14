# Fronteira de isolamento CSS na lib

- **Jira:** MFM-92 · **Execução:** middag-io/middag-react#161 (sub-issue de middag-php-core#531)
- **Data:** 14/12/2026
- **Segura o corte da 2.0.0** (`release:2.0.0-blocker`)
- **Repos:** `middag-react` (engine), `middag-react-pro` (PRO), `moodle-local_middag` (consumidor)

## Intenção e porquê

A `middag-react#158` (0.59.0) isolou o app do CSS do host com `all: revert-layer`
dentro de `.middag-root`. O isolamento é real, mas tem buracos, e cada buraco já
cobrou caro em produção. O comentário em `moodle-local_middag/ui/src/entry-moodle.tsx`
é o registro: menu de ações renderizado com 71px de largura e ícones empilhados
sobre os rótulos; diálogo de confirmação sem fundo, sem largura e sem
empilhamento — o autor clica em Excluir, não vê nada, e a aba de rede não mostra
requisição nenhuma. Que é exatamente o que parece um botão quebrado.

O objetivo não é remendar os casos conhecidos. É mudar de quem é a
responsabilidade: hoje a **lib depende do host** para construir a própria
fronteira, e o host paga por isso com uma gambiarra que cresce a cada
fornecedor de portal novo.

## Objetivos

1. Nenhum portal da lib renderiza fora de `.middag-root`, qualquer que seja o
   fornecedor.
2. Pseudo-elementos do host deixam de atravessar a fronteira, ou o limite fica
   documentado e testado.
3. Utilitários `!important` do host deixam de vencer os da lib.
4. O isolamento é verificado em Chromium, Firefox e WebKit.
5. O `MutationObserver` do `entry-moodle.tsx` é **apagado**, com prova de que
   não é mais necessário.
6. A prova final é numa célula do mfm, com Moodle e Boost reais.

## Não-objetivos

- Os problemas da tabela em modo servidor (issue própria).
- Isolamento de saída (MIDDAG → Moodle). Já funciona e não está em questão.
- Trocar o `all: revert-layer` por outra estratégia. Ele fica.

## Anti-objetivos

Coisas que tornam o trabalho um fracasso mesmo se os testes passarem:

- **Deixar a gambiarra do consumidor viva "por segurança".** Ela mascara o
  resultado: adota os portais por classe de qualquer jeito, então a célula do
  mfm mostra verde com a lib certa ou errada. Manter as duas defesas é ficar
  sem oráculo.
- **Corrigir só os 30 pontos de hoje.** Se o próximo primitivo que entrar puder
  esquecer o `container`, não fechamos nada — adiamos.
- **Prefixar a engine e não a PRO.** As duas camadas passariam a falar
  vocabulários de classe diferentes no mesmo DOM.

## Restrições

- **Decisão da liderança, 14/12/2026 (MFM-92):** as classes CSS do cliente são
  prefixadas na 2.0.0; quebras são toleradas antes do corte; a nota de quebra
  entra no changelog da 2.0.0.
- O `react-pro` é um add-on, não um app Tailwind completo: não pode emitir
  preflight (`src/style.css`, cabeçalho, linha 16).
- Os tokens de runtime (`tokens.css`, `theme-bridge.css`, e o `theme.css` do
  `local_middag`) são contrato com o host. Não podem ser renomeados.
- A célula do mfm serve artefatos buildados e versionados
  (`amd/build/inertia_app.min.js`), não as fontes.
- O `local_middag/ui` **não tem** script de link para a engine local (a PRO tem,
  `engine:link`). Sem isso não há como provar a correção na célula.
- **O consumidor já derrota o `!important` do host, na marra.**
  `ui/plugins/vite-plugin-css-isolate.ts`, ligado em `vite.config.host.ts:76` e
  `vite.config.runtime-pro.ts:80`, tira os utilitários do `@layer`, reescopa
  tudo para `.middag-root` e marca cada declaração como `!important`. Está no
  CSS servido hoje:
  `.middag-root .bg-card,.middag-root.bg-card{background-color:var(--color-card) !important}`.
  Enquanto esse plugin existir, o objetivo 3 já está atendido no host real e a
  célula do mfm **não é oráculo para o prefixo** — fica verde com ou sem ele.

## Caminhos considerados

### A — Mecânico
Passar `container={getPortalContainer()}` nos 30 pontos, prefixo nas duas
entradas, pseudo-elementos na regra, dois browsers a mais no teste.

*A favor:* menor diff, mais fácil de revisar.
*Contra:* o próximo primitivo esquece o `container`. E, sem garantia de
cobertura, não dá para apagar o `MutationObserver` — o que deixa a célula do mfm
sem poder distinguir corrigido de quebrado.

### B — Fronteira na lib **(escolhido)**
A lib passa a criar e possuir o `#middag-portals`; os portais recebem o
container por padrão, não por repetição; um teste falha se um portal novo
aparecer sem container. Aí a gambiarra do consumidor sai.

*A favor:* fecha a porta para quem vier depois, e é o único caminho que torna a
célula do mfm uma prova de verdade.
*Contra:* diff maior; mexe em arquivos que o A não tocaria.

### C — Shadow DOM
Mata a classe inteira de bug. Descartado: inviabiliza a integração com Moodle
(formulários, a11y, `theme-bridge`) e joga a 2.0.0 para longe.

**Escolhido: B.** O motivo decisivo é o oráculo. Com o `MutationObserver` no ar,
a célula do mfm mostra a tela certa mesmo com a lib errada; o A não permite
removê-lo com segurança, então entregaria uma URL que fica verde sempre.

## O desenho

### 1. A lib constrói a própria fronteira

Hoje `src/lib/portal-container.ts` faz:

```ts
cached = document.getElementById("middag-portals") ?? document.body;
```

O comentário diz que o nó é "created in inertia-app.tsx". **Esse arquivo não
existe em repo nenhum.** Quem cria é o consumidor, em `entry-moodle.tsx:200`.
Logo, num host que não o crie, o fallback silencioso manda tudo para
`document.body` — inclusive o sonner, o único portal hoje tido como corrigido.

`getPortalContainer()` passa a **criar** o nó quando não existe, com a classe
`middag-root`, e a devolver sempre um container dentro da fronteira. O fallback
para `document.body` sai. O cache atual é módulo-global e não lida com o nó
sendo removido do DOM; revalidar antes de devolver.

### 2. Container em todo portal, com guarda

Superfície verificada em `main` = `56b3328`:

| Fornecedor | Onde | Pontos | Como se passa o container |
|---|---|---|---|
| Radix | `src/primitives/reui/*` | 20 | `container` no `*Primitive.Portal` |
| Base UI | `autocomplete`, `combobox` | 2 | `container` (mesmo nome) |
| dnd-kit | `kanban.tsx:730`, `sortable.tsx:252,410` | 3 | 2º arg do `createPortal` |
| Lexical (PRO) | `VariablePlugin.tsx:134`, `MergeTagPlugin.tsx:86` | 2 | 2º arg do `createPortal` |

Confirmado em `node_modules`: o Radix resolve
`container = containerProp || document.body`, então passar `container` move o
`[data-radix-popper-content-wrapper]` junto — não é preciso tratá-lo à parte. O
Base UI aceita `HTMLElement | ShadowRoot | RefObject`.

Oito arquivos já têm wrapper próprio (`DialogPortal`, `SheetPortal`,
`DrawerPortal`, `MenubarPortal`, `DropdownMenuPortal`, `ContextMenuPortal`,
`AlertDialogPortal`, `AutocompletePortal`): o padrão entra ali. Cinco usam
`*Primitive.Portal` inline (`popover`, `tooltip`, `select`, `hover-card`,
`combobox`) e ganham wrapper, para que haja um lugar só por primitivo.

**A guarda é o que diferencia o B do A:** um teste que varre `src/primitives` e
falha se achar um `Portal` ou `createPortal` sem container. Sem ela, nada impede
a regressão e a remoção do `MutationObserver` vira aposta.

### 3. Pseudo-elementos

A regra em `src/tailwind.css:257-261` cobre `*`, `::before` e `::after`. Entram
`::placeholder`, `::marker`, `::selection` e `::file-selector-button`. O que não
der para cobrir fica escrito no cabeçalho do arquivo como limite conhecido, com
teste que fixa o comportamento — não como omissão.

### 4. Prefixo

Medido com a CLI do Tailwind 4.2.4, não suposto:

- `prefix()` **funciona** na forma dividida:
  `@import "tailwindcss/utilities.css" layer(utilities) prefix(mid)` emite
  `.mid\:flex`, idêntico ao import único. Não há problema de build na PRO.
- O prefixo é do tipo variante: a classe vira `mid:flex`, não `mid-flex`.
- O prefixo **renomeia as chaves do `@theme`** (`--color-background` →
  `--mid-color-background`), mas **não toca o lado direito**
  (`var(--background)` continua `var(--background)`). Os tokens de runtime e o
  contrato `tailwind-theme.css` sobrevivem sem edição.

Entra nas duas entradas (`middag-react/src/tailwind.css` e
`middag-react-pro/src/style.css`), com o mesmo valor. Um teste compara os dois
builds e falha se divergirem — é o modo de falha que o cabeçalho da PRO já
descreve como fatal.

Prefixo a escolher na implementação; `mid` nos testes.

**Custo real, medido — não é mudança de build.** O prefixo do v4 é de variante:
muda a classe *escrita no markup*, não só a entrada CSS.

| Onde | Superfície |
|---|---|
| `middag-react/src` | **6.455** `className` em **1.050** arquivos |
| `middag-react-pro/src` | **670** `className` |
| `local_middag/ui/src` | 30 arquivos `.tsx` |

Mais os 42 `@utility` de `src/base/theme/design-tokens.css`, as strings
construídas por `cn()`/cva que o comentário em `src/tailwind.css:40-48` diz que
o Tailwind não extrai, e `src/base/theme/sidebar-safelist.txt`. Uma classe
montada por `cn()` que não receber o prefixo **falha calada**.

**Esta seção está contingente.** Dado o `vite-plugin-css-isolate` (ver
Restrições), o prefixo custa ~7.100 migrações de classe para resolver algo que
o host real já resolve. A decisão da liderança de 14/12 é anterior a este
achado. Enquanto o destino do plugin não for decidido — fica ou morre — esta
seção não deve ser implementada. As seções 1, 2, 3 e 5 não dependem dela.

### 5. Três browsers

`tests/css/host-isolation.test.ts` importa só `chromium` do `playwright-core`.
Passa a rodar nos três engines sobre a mesma suíte. Exige instalar firefox e
webkit no CI; o pulo local quando não há browser (`if (process.env.CI) throw`)
continua.

### 6. A cadeia: ordem e versões

1. **`middag-react`** — fronteira, container, guarda, pseudo-elementos,
   prefixo, três browsers. Release.
2. **`middag-react-pro`** — sobe a engine, espelha o prefixo, container nos dois
   portais do Lexical, remove o `className="middag-root …"` de
   `VariablePlugin.tsx:143` se a fronteira o tornar redundante. Release.
3. **`moodle-local_middag`** — sobe as duas, migra as classes literais, apaga o
   `MutationObserver` e o bloco que cria o `#middag-portals`.

Superfície da migração no consumidor: **30 arquivos `.tsx`**.

Uma contagem anterior apontava 18 `.mustache` como o risco silencioso. **Estava
errada**: aqueles arquivos usam vocabulário Bootstrap/Boost (`d-flex`, `px-2`,
`container`, `row`), servido pelo tema, que o prefixo do Tailwind não toca. Não
há classe só-Tailwind em nenhum dos 52 templates. O erro veio de um `grep` cujo
`\bflex\b` casava dentro de `d-flex`.

O consumidor tem ainda **a própria entrada Tailwind** (`ui/src/tailwind.css`,
um `@import "tailwindcss"` cru, compilado em 4 configs vite), que não importa o
contrato de tema. Hoje as classes próprias dele pegam carona nos utilitários que
a engine por acaso emitiu — `hello-block.tsx:21` usa `bg-card` sem ter
`--color-card` no próprio tema. Se o prefixo entrar, decidir o que passa a
emitir utilitários para os arquivos dele.

Nota: hoje o consumidor usa `@middag-io/react ^0.56.1` e a PRO `^0.56.0`,
enquanto a engine está na v0.68.0 — **nenhum dos dois roda a versão que tem a
fronteira**. O salto de versão faz parte do trabalho e traz 92+ commits de
mudança junto; não tratar como bump de rotina.

### 7. Prova no mfm

A suíte do `middag-react` é sintética: compila o CSS e carrega junto de regras
parecidas com as do host. Ela não prova a integração. A prova é a célula:

- Célula padrão do mfm (Moodle 4.5 + PHP 8.3 + pgsql), Boost real.
- Roteiro mínimo, derivado dos quatro formatos que o `entry-moodle.tsx`
  catalogou: abrir um menu de ações numa linha de tabela; abrir o diálogo de
  confirmação de exclusão (automação ou formulário); abrir um `select` com
  posicionamento por item; abrir o combobox do `entity_picker`; abrir o
  typeahead de variáveis (digitar `{` num campo de workflow).
- Cada um: renderiza dentro de `#middag-portals`, com os estilos da lib.
- **Com o `MutationObserver` já removido** — senão o teste não vale.

Falta um caminho para pôr a engine local dentro da célula, e ele é maior do que
um script. `local_middag/ui` não tem `engine:link` (a PRO tem,
`scripts/engine-link.mjs`). Pior: o artefato que importa **não é**
`amd/build/inertia_app.min.js` — esse é versionado, mas o CSS e o runtime React
vivem em `amd/build/esm/`, que é **gitignored e produzido no CI**
(`.gitignore:24`, desvio deliberado da convenção Moodle). Nada em `bin/` do mfm
builda o `ui/` do plugin.

Decidir de onde sai o build da prova: worktree na mão, `vite.config.moodle-dev.ts`,
ou prerelease publicada. E como a PRO também consome a engine, ela entra no mesmo
laço. Este caminho não tem repo óbvio: o AGENTS.md do mfm proíbe correção de
plugin ou lib naquele repo.

**O laço, como ele funciona de verdade.** Montado e provado em 14/12. Três
armadilhas apareceram só na prática, e cada uma custou um ciclo:

1. **Symlink não serve para este plugin.** O `engine-link.mjs` da PRO liga a
   engine por symlink no modo dev, e para a PRO isso basta — o build dela trata
   `react` como external. O plugin é outra história: o `build:runtime` é
   esbuild e colapsa React num chunk compartilhado (o singleton). O esbuild
   resolve pelo caminho real do symlink, então foi buscar `react` e `react-dom`
   em `middag-ui/middag-react/node_modules/` — **duas instâncias de React**,
   singleton quebrado, `Cannot read properties of null (reading 'useEffect')`.
   O script do consumidor tem de **empacotar** (`npm pack` + extrair), não
   linkar. É o que o modo `--published` da PRO faz, e agora sabemos por quê.
2. **A ordem importa.** `build:dist-zip` é `runtime && runtime-pro && host`,
   com **host por último**. O `build:runtime` limpa o `outDir`; rodar os
   scripts soltos na ordem errada apaga o `middag-app-lazy` que o host gerou, o
   shim AMD recebe 404 e nada monta.
3. **`build:runtime` não pode ser esquecido.** Rodar só `build:host` deixa os
   chunks do runtime da build anterior. Com uma engine antiga ali, o schema de
   contrato é mais velho que o payload que o PHP emite e a página mostra
   "Invalid page contract" — que parece erro de contrato e é erro de build.

O laço correto, em um comando por repo:

```sh
cd /var/www/middag-ui/middag-react      && npm run build && npm pack
cd /var/www/middag-ui/middag-react-pro  && npm run engine:link && npm run build && npm pack
# extrair as DUAS tarballs em <plugin>/ui/node_modules/@middag-io/{react,react-pro}
cd <plugin>/ui && npm run build:dist-zip
cd /var/www/docker-moodle-middag-for-moodle && make cache-purge M=5.0 P=8.3 DB=pgsql
```

## O que fica com quem implementa

- O valor do prefixo.
- A forma da guarda (teste que varre a fonte, regra de ESLint, ou as duas).
- Se o wrapper por primitivo recebe o container por padrão ou por contexto
  (`PortalContainerProvider`), desde que o host consiga injetar o seu.
- Como revalidar o cache do `getPortalContainer()`.
- Se o `className="middag-root"` do `VariablePlugin` ainda é preciso depois da
  fronteira — decidir com teste, não por leitura.
- A ordem da migração dos 30 arquivos `.tsx` do consumidor.

Dois pontos já decididos, vindos da revisão do desenho:

- A guarda que varre portais **precisa isentar** `src/engine/HostSlot.tsx:116`,
  que portaliza para fora, dentro do host, de propósito.
- `src/base/theme/appearance.ts:110` aplica `data-theme` via
  `querySelectorAll(".middag-root")` no boot. Um container criado
  preguiçosamente nasce depois disso e fica sem tema: a criação tem de
  reaplicar o tema, ou `appearance.ts` passa a observar o nó.
