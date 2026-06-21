# Associador de Usuários v3.1

Versão com busca automática em códigos inativos.

## Novidades

- Coluna opcional `Status` na planilha.
- Se `Status = INATIVO`, o robô ativa o filtro STATUS > INATIVO antes de buscar o código.
- Se `Status = ATIVO`, o robô faz a busca normal.
- Se `Status` estiver vazio, o robô tenta a busca normal primeiro e, se não encontrar, ativa o filtro INATIVO e busca de novo.
- O log agora exporta `STATUS_CODIGO` e `STATUS_BUSCA`.
- A validação da planilha mostra quantos registros vieram como ATIVO, INATIVO ou status vazio.

## Arquivos atualizados

Substitua estes arquivos na pasta da extensão:

- `popup.html`
- `popup.css`
- `popup.js`
- `content.js`

Depois atualize a extensão em `chrome://extensions` e recarregue a página do sistema.

## Formato da planilha

Colunas mínimas:

| Código | Nome | Banco | Usuário | Status |
|---|---|---|---|---|
| 1194 | João Silva | SAFRA | CBSU194090 | INATIVO |
| 1195 | Maria Souza | BMG | vsmaria | ATIVO |
| 1196 | Pedro Lima | DAYCOVAL | DC-PEDRO |  |

A coluna `Status` é opcional.

Valores aceitos:

- `ATIVO`
- `INATIVO`
- vazio

Se ficar vazio, o robô tenta ativo primeiro e depois inativo.
