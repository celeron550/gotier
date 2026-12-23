# Goti - Go TierMaker

Aplicação desktop multiplataforma para criar, editar e compartilhar Tier Lists de forma rápida e offline, construída com **Go** e **Wails v3**.

## Funcionalidades

- **Suporte a imagens locais:** selecione imagens diretamente do computador para criar os cards no Pool.
- **Tiers totalmente personalizáveis:** crie, renomeie, altere a cor e exclua tiers (ao excluir uma tier, os itens retornam automaticamente para o Pool).
- **Título editável:** clique diretamente no título principal da Tier List para renomeá-lo.
- **Formato `.tier` portátil:** salve e abra suas listas em um único arquivo `.tier` (arquivo ZIP contendo `dados.json` e a pasta `images/` com todas as mídias empacotadas).


## Tecnologias

- [Go](https://go.dev/)
- [Wails v3](https://wails.io/)
- HTML, CSS e JavaScript (Vite)

## Pré-requisitos

- **Go** (1.26 ou conforme definido no `go.mod`)
- **Node.js** e **npm** (para o frontend)
- **Wails v3 CLI** (`go install github.com/wailsapp/wails/v3/cmd/wails3@latest`)
- **Linux (apenas para build local):** `libgtk-4-dev` e `libwebkitgtk-6.0-dev`

## Como rodar em desenvolvimento

```bash
# Clone o repositório
git clone https://github.com/celeron550/gotier.git
cd gotier

# Execute em modo de desenvolvimento
wails3 dev
```

## Versão web para GitHub Pages

O frontend desktop continua em `frontend/` e usa a API Go/Wails.
A implementação independente do navegador fica em `web/` e pode ser executada
separadamente:

```bash
cd web
npm install
npm run dev
```

O workflow `.github/workflows/pages.yml` gera `web/dist/` e publica essa versão
no GitHub Pages.

## Como compilar

```bash
# Compile o aplicativo para o sistema operacional atual
wails3 build
```

Os binários compilados serão gerados na pasta bin/.

Também é possível gerar pacotes específicos com o Taskfile do projeto:

```bash
# Linux: AppImage, DEB, RPM e pacote AUR
wails3 task linux:package

# Windows: executável ou pacote de instalação
wails3 task windows:package

# macOS: aplicativo ou DMG
wails3 task darwin:package
```

## Executar os testes

Os testes do pacote de Tier List podem ser executados diretamente com Go:

```bash
go test ./...
```

## Estrutura do projeto

- `main.go` — inicialização da aplicação desktop Wails.
- `tierlistservice.go` — serviços expostos ao frontend para gerenciar listas e arquivos.
- `tierlist/` — modelo, regras de negócio e persistência em arquivos `.tier`.
- `frontend/` — interface web construída com HTML, CSS e JavaScript.
- `build/` — configurações e scripts de empacotamento por plataforma.

## Como contribuir

1. Faça um fork do repositório.
2. Crie uma branch para sua alteração:

   ```bash
   git switch -c minha-alteracao
   ```

3. Faça as alterações e execute `go test ./...`.
4. Abra um Pull Request descrevendo o problema e a solução.

## Licença

Consulte o arquivo [LICENSE](LICENSE) para conhecer os termos de uso do projeto.