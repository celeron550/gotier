# Goti - Go TierMaker

Aplicação desktop multiplataforma para criar, editar e compartilhar Tier Lists de forma rápida e offline, construída com **Go** e **Wails v3**.

## Funcionalidades

- **Suporte a imagens locais:** selecione imagens diretamente do computador para criar os cards no Pool.
- **Tiers totalmente personalizáveis:** crie, renomeie, altere a cor e exclua tiers (ao excluir uma tier, os itens retornam automaticamente para o Pool).
- **Título editável:** clique diretamente no título principal da Tier List para renomeá-lo.
- **Formato `.tier` portátil:** salve e abra suas listas em um único arquivo `.tier` (arquivo ZIP contendo `dados.json` e a pasta `images/` com todas as mídias empacotadas).
- **Releases automatizadas:** pipeline via GitHub Actions para compilar e publicar binários prontos para Windows e Linux.

## Tecnologias

- [Go](https://go.dev/)
- [Wails v3](https://wails.io/)
- HTML, CSS e JavaScript (Vite)

## Pré-requisitos

- **Go** (1.23+ ou conforme definido no `go.mod`)
- **Node.js** e **npm** (para o frontend)
- **Wails v3 CLI** (`go install github.com/wailsapp/wails/v3/cmd/wails3@latest`)
- **Linux (apenas para build local):** `libgtk-3-dev` e `libwebkit2gtk-4.1-dev`

## Como rodar em desenvolvimento

```bash
# Clone o repositório
git clone [https://github.com/celeron550/gotier.git](https://github.com/celeron550/gotier.git)
cd gotier

# Execute em modo de desenvolvimento
wails3 dev
```

## Como compilar

```bash
# Clone o repositório
git clone [https://github.com/celeron550/gotier.git](https://github.com/celeron550/gotier.git)
cd gotier

# Execute em modo de desenvolvimento
wails3 dev
```
Os binários compilados serão gerados na pasta bin/.