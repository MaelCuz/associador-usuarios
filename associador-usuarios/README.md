# Associador de Usuários

Extensão Chrome para automatizar a associação de usuários/digitadores a bancos dentro de um sistema web, usando uma planilha Excel ou CSV como base.

O projeto foi criado para reduzir trabalho manual repetitivo, evitar duplicidade de associações e acompanhar em tempo real o que o robô está fazendo na tela.

---

## Objetivo

Automatizar o fluxo de associação de usuários existentes a códigos/bancos no sistema.

A extensão lê uma planilha com os dados de usuário, código e banco, acessa o sistema, pesquisa o código, entra na tela de edição, abre a aba **Usuários Banco** e associa os usuários aos bancos correspondentes.

---

## Funcionalidades

- Importação de planilha Excel/CSV.
- Leitura das colunas:
  - `Usuário`
  - `Código` ou `CODIGO`
  - `Banco`
  - `Nome` opcional
- Agrupamento automático por código.
- Remoção de duplicados dentro da própria planilha.
- Pesquisa automática do código no sistema.
- Entrada automática na edição do registro.
- Acesso automático à aba **Usuários Banco**.
- Seleção automática do banco.
- Preenchimento automático do usuário/digitador.
- Clique automático no botão de adicionar.
- Verificação se o usuário já está associado.
- Registro de sucesso, erro e já existente.
- Painel flutuante com status do robô.
- Monitor flutuante com passo a passo das ações.
- Exportação do log em Excel `.xlsx`.

---

## Estrutura do Projeto

```txt
associador-usuarios/
├── manifest.json
├── background.js
├── popup.html
├── popup.css
├── popup.js
├── content.js
└── libs/
    └── xlsx.full.min.js