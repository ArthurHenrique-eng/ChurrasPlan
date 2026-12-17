# Bibliotecas hospedadas

Arquivos de terceiros servidos pelo próprio site, sem CDN. Cada pasta leva o
nome e a versão (`<nome>-<versão>/`) e nunca muda depois de publicada: o
service worker, a Vercel (`vercel.json`) e o Nginx (`nginx.conf`) guardam
tudo em `/vendor/` por um ano como imutável. Para atualizar, crie uma pasta
nova com a versão nova e aponte o código para ela; não edite os arquivos de
uma pasta existente.

| Pasta | Origem | Licença | Usado por |
|---|---|---|---|
| `three-0.187.0/` | Three.js r187 (npm `three@0.187.0`), recorte com os nomes listados em `js/3d/three.js` | MIT (`three-0.187.0/LICENSE`) | `js/3d/` (palco 3D da página inicial) |

## Como o recorte é gerado

O recorte é gerado, não copiado à mão:

```bash
cd scripts/3d
npm ci
npm run vendor      # refaz vendor/three-<versão>/three.min.js e LICENSE
npm run verificar   # refaz em memória e compara byte a byte com o repositório
```

`scripts/3d/construir-vendor.mjs` lê a lista de nomes de `FrontEnd/js/3d/three.js`,
confere que o caminho de importação bate com a versão instalada e empacota só
esses nomes com o esbuild (módulo ES, minificado, com o cabeçalho de licença).
Para usar um nome novo do Three.js: acrescente-o em `js/3d/three.js`, rode
`npm run vendor` e grave o arquivo gerado. O CI roda `npm run verificar` e
`scripts/test_palco_3d.mjs`, que falham se a lista e o arquivo divergirem.

Os modelos de `assets/3d/v<n>/` seguem a mesma regra (pasta versionada).
`v1` é gerada por `npm run modelos` (desenhos em código); `v2`, a que a home
usa, por `npm run reais` (objetos reais, CC BY 4.0, lista e créditos em
`scripts/3d/modelos-reais.json`). Veja `docs/ChurrasPlanSaaS.md`, seções 24
e 25.
