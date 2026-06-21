# Associador de Usuários v3.2

Versão com execução real como padrão.

## Mudança principal

O modo Simulação foi removido do fluxo de execução principal porque atrapalhava a produtividade: o botão Iniciar agora sempre executa de verdade e salva o usuário no sistema quando o botão + estiver liberado.

## Como validar antes de rodar

Use o botão **Validar planilha antes de iniciar**. Essa validação apenas checa a planilha, bancos, códigos vazios, usuários vazios e duplicados. Ela não navega no sistema e não tenta cadastrar nada.

## Status na planilha

A coluna `Status` é opcional.

Valores aceitos:

- `ATIVO`
- `INATIVO`
- vazio

Regras:

- `ATIVO`: busca normalmente.
- `INATIVO`: abre o filtro STATUS, marca Inativo e busca o código.
- vazio: busca em ativo primeiro; se não encontrar, tenta inativo.

## Formato recomendado da planilha

```txt
Código | Nome | Banco | Usuário | Status
1194   | João Silva | SAFRA | CBSU194090 | INATIVO
1195   | Maria Souza | BMG | vsmaria | ATIVO
1196   | Pedro Lima | DAYCOVAL | DC-PEDRO |
```

## Instalação

Substitua na pasta da extensão:

- popup.html
- popup.css
- popup.js
- content.js

Depois atualize a extensão em `chrome://extensions`, recarregue a página do sistema, clique em Resetar, carregue a planilha e clique em Iniciar.
