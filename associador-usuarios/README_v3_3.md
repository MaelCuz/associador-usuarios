# Associador v3.3 - Correção JA_EXISTE por prefixo

## Correção principal

Corrigido o falso `JA_EXISTE` quando um usuário era prefixo de outros usuários.

Exemplo do problema anterior:

- Usuário existente: `92741`
- Usuários da planilha: `92741_KEREN`, `92741_ANAFLAVIA`, `92741_LORENA`

O robô considerava todos como já existentes porque usava comparação parcial com `includes`.

## Nova regra

- Banco ainda aceita aproximação/alias, porque pode vir `FACTABANK` na planilha e `FACTA` no sistema.
- Usuário agora precisa bater EXATO.

Assim:

- `92741` só bate com `92741`
- `92741_KEREN` só bate com `92741_KEREN`
- `92741_ANAFLAVIA` só bate com `92741_ANAFLAVIA`

## Como instalar

Substitua os arquivos da extensão pelos arquivos deste pacote, principalmente:

- `content.js`

Depois:

1. Abra `chrome://extensions`
2. Clique em Atualizar na extensão
3. Recarregue a página do sistema
4. Abra a extensão
5. Clique em Resetar
6. Leia a planilha de novo
7. Inicie
