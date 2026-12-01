# Raízes da Ilha — site

Site estático (HTML + CSS + JS puro). Não precisa instalar nada.

## Arquivos
- `index.html` — estrutura do site
- `styles.css` — visual (cores no topo do arquivo, em `:root`)
- `script.js` — comportamento (menu, galeria, formulário de WhatsApp)
- `data.js` — **todo o conteúdo**: textos, preços, fotos, contatos, cardápio, depoimentos
- `admin.html` — painel para editar tudo sem mexer em código
- `img/` — fotos

## Editar pelo painel
1. Abra `admin.html` no navegador.
2. Mude textos, preços e fotos (botão **Enviar foto**), e clique em **Salvar e ver**.
   O rascunho fica salvo só no seu navegador.
3. Para publicar: **Baixar data.js** e troque o `data.js` do projeto.

## Editar no VS Code
- Abra a pasta do projeto no VS Code e edite o `data.js`.
- Para ver ao vivo: instale a extensão **Live Server** e clique em "Go Live" no `index.html`.

## Fotos
Coloque os arquivos em `img/` (ex.: `img/guara.jpg`) e use esse caminho no `data.js` ou no painel.
