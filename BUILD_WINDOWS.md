# Como Gerar o Executável Windows (.exe) do NovelForge

Este projeto já contém toda a estrutura Desktop (`electron/`, `electron-builder.yml`, `tsconfig.server.json`, `scripts/build-windows.mjs` e `build-windows.bat`) pronta para transformar o ZIP exportado em um aplicativo nativo do Windows com banco SQLite offline integrado.

## Pré-requisitos (no computador Windows)

1. Instale o **Node.js 20 LTS ou superior**: https://nodejs.org/
2. Extraia o arquivo `.zip` exportado do NovelForge em uma pasta local (ex.: `C:\NovelForge`).

## Opção 1 — 1 clique (recomendado)

1. Abra a pasta extraída no Windows Explorer.
2. Dê duplo clique em **`build-windows.bat`**.
3. Aguarde a instalação das dependências e compilação automática.
4. Ao terminar, a pasta **`release\`** será aberta com dois arquivos prontos:
   - **`NovelForge-Setup-1.0.0-x64.exe`** — instalador completo do Windows (cria atalho na Área de Trabalho e Menu Iniciar).
   - **`NovelForge-Portable-1.0.0-x64.exe`** — versão portátil que abre direto sem instalação.

## Opção 2 — Via terminal (PowerShell / CMD)

```bash
npm install
npm install --no-save electron electron-builder
npm run build:win
```

Para gerar **somente a versão portátil** (mais rápido):

```bash
npm run build:win:portable
```

## Onde ficam salvos os seus livros no Windows?

- Por padrão, o NovelForge salva os arquivos e banco local dentro da pasta de dados do próprio aplicativo (`%APPDATA%\NovelForge\data\stories\<nome-da-historia>`).
- Você pode escolher **uma pasta diferente para cada história** na criação/importação do projeto ou em **Configurações → Armazenamento & Pastas**.
