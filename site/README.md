# Deu Régua — site (versão standalone)

Versão do site exportada do artifact do Claude, em HTML/CSS/JS puros, sem build e sem servidor.

- `index.html`: estrutura e markup das telas.
- `styles.css`: estilos.
- `app.js`: toda a lógica. Inclui um backend local (port do `server.js`) que guarda os dados no `localStorage` de cada visitante.

## Como abrir

Abra `site/index.html` no navegador ou sirva a pasta com qualquer servidor estático:

```bash
npx serve site
```

## Diferença para a pasta `public/`

A pasta `public/` é o front-end ligado ao `server.js` (Express + volume do Railway). Esta pasta `site/` funciona sozinha: os dados ficam no navegador e não passam pela API.
