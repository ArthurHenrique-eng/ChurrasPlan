// Contrato do palco 3D: biblioteca hospedada, modelos GLB, cache e CSP.
// Não precisa de navegador nem de node_modules.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const RAIZ_3D = "FrontEnd/js/3d";

// ---------------------------------------------------------------- biblioteca
// FrontEnd/js/3d/three.js é a lista única dos nomes usados do Three.js; o
// recorte em FrontEnd/vendor/three-<versão>/ precisa exportar exatamente esses.
const ponte = readFileSync(join(RAIZ_3D, "three.js"), "utf8");
const exportacao = ponte.match(/export\s*\{([^}]+)\}\s*from\s*"\.\.\/\.\.\/vendor\/three-(\d+\.\d+\.\d+)\/three\.min\.js"/);
assert.ok(exportacao, "js/3d/three.js deve reexportar de vendor/three-<versão>/three.min.js");
const nomes = exportacao[1].split(",").map((n) => n.trim()).filter(Boolean);
const versao = exportacao[2];
const pastaVendor = `FrontEnd/vendor/three-${versao}`;
const recorte = readFileSync(join(pastaVendor, "three.min.js"), "utf8");
assert.ok(existsSync(join(pastaVendor, "LICENSE")), "licença MIT do Three.js deve acompanhar o recorte");
assert.ok(recorte.slice(0, 300).includes(`three.js r${versao.split(".")[1]} (${versao}) | MIT License`), "cabeçalho com versão e licença");
const final = recorte.match(/export\{([^}]+)\};?\s*$/);
assert.ok(final, "recorte deve ser um módulo ES com export no final");
const exportados = final[1].split(",").map((par) => par.trim().split(/\s+as\s+/).pop());
assert.deepEqual([...exportados].sort(), [...nomes].sort(), "recorte e js/3d/three.js listam nomes diferentes: rode npm run vendor em scripts/3d");
assert.ok(recorte.length < 700 * 1024, "recorte do Three.js cresceu além de 700 KB sem compressão");

// Os módulos 3D importam o Three.js só pela ponte, e cada nome importado existe
const modulos = readdirSync(RAIZ_3D, { recursive: true }).filter((f) => f.endsWith(".js") && f !== "three.js");
assert.ok(modulos.length >= 9, "esperava os módulos do motor 3D");
for (const arquivo of modulos) {
    const fonte = readFileSync(join(RAIZ_3D, arquivo), "utf8");
    for (const m of fonte.matchAll(/import\s*\{([^}]+)\}\s*from\s*"([^"]+)"/g)) {
        const origem = m[2];
        assert.ok(origem.startsWith("./") || origem.startsWith("../"), `${arquivo}: import "${origem}" deve ser relativo (sem CDN nem pacote)`);
        assert.ok(!origem.includes("vendor/"), `${arquivo}: importe o Three.js por js/3d/three.js`);
        if (/(^|\/)three\.js$/.test(origem)) {
            for (const nome of m[1].split(",").map((n) => n.trim()).filter(Boolean)) {
                assert.ok(nomes.includes(nome), `${arquivo}: ${nome} não está no recorte do Three.js`);
            }
        }
    }
    assert.doesNotMatch(fonte, /\b(gsap|ScrollTrigger|Lenis|lottie|DRACOLoader|MeshoptDecoder|KTX2Loader)\b/, `${arquivo}: dependência fora do combinado (CSP sem WASM, sem GSAP/Lenis/Lottie)`);
}

// ---------------------------------------------------------------- modelos
function lerGlb(caminho) {
    const dados = readFileSync(caminho);
    assert.equal(dados.toString("ascii", 0, 4), "glTF", caminho + ": assinatura glTF");
    assert.equal(dados.readUInt32LE(4), 2, caminho + ": glTF 2.0");
    assert.equal(dados.readUInt32LE(8), dados.length, caminho + ": tamanho no cabeçalho");
    const tamanhoJson = dados.readUInt32LE(12);
    assert.equal(dados.toString("ascii", 16, 20), "JSON", caminho + ": primeiro bloco JSON");
    const json = JSON.parse(dados.toString("utf8", 20, 20 + tamanhoJson));
    const inicioBin = 20 + tamanhoJson;
    assert.equal(dados.toString("ascii", inicioBin + 4, inicioBin + 8), "BIN\0", caminho + ": segundo bloco binário");
    assert.equal(json.buffers.length, 1);
    assert.equal(json.buffers[0].byteLength, dados.readUInt32LE(inicioBin), caminho + ": buffer declarado = bloco binário");
    return { json, tamanho: dados.length };
}

// Kits da home: objetos reais (digitalizações CC BY) preparados por
// scripts/3d/preparar-reais.mjs a partir de scripts/3d/modelos-reais.json.
// As texturas ficam em .webp ao lado do .glb: embutidas, o GLTFLoader as
// leria por blob:, que a CSP (connect-src) não libera.
const manifesto = JSON.parse(readFileSync("scripts/3d/modelos-reais.json", "utf8"));
const pastaModelos = manifesto.destino;
assert.match(pastaModelos, /^FrontEnd\/assets\/3d\/v\d+$/, "destino dos kits com a versão no caminho");
const pastaKit = pastaModelos.split("/").pop();
const arquivosPasta = readdirSync(pastaModelos);
const kits = {};
let bytesTotal = 0;
for (const [arquivo, esperadas] of Object.entries(manifesto.kits)) {
    const caminho = join(pastaModelos, arquivo);
    const { json, tamanho } = lerGlb(caminho);
    assert.ok(tamanho < 560 * 1024, `${arquivo} passou de 560 KB`);
    // Sem extensões que exigem decodificador WASM (a CSP não tem 'wasm-unsafe-eval')
    for (const ext of json.extensionsRequired || []) {
        assert.ok(["KHR_mesh_quantization", "EXT_texture_webp"].includes(ext), `${arquivo}: extensão obrigatória não suportada sem WASM: ${ext}`);
    }
    for (const ext of json.extensionsUsed || []) {
        assert.doesNotMatch(ext, /draco|meshopt|texture_basisu|KHR_texture_transform/i, `${arquivo}: ${ext} exige decodificador`);
    }
    // Texturas: arquivos .webp do próprio kit, nunca embutidas no binário
    const base = arquivo.replace(/\.glb$/, "");
    let bytesTexturas = 0;
    for (const imagem of json.images || []) {
        assert.equal(imagem.bufferView, undefined, `${arquivo}: textura embutida seria lida por blob: (bloqueado pela CSP)`);
        assert.match(imagem.uri || "", new RegExp(`^${base}-\\d+\\.webp$`), `${arquivo}: textura fora do padrão ${base}-<n>.webp`);
        assert.ok(existsSync(join(pastaModelos, imagem.uri)), `${arquivo}: textura ${imagem.uri} ausente`);
        bytesTexturas += readFileSync(join(pastaModelos, imagem.uri)).length;
    }
    const usadas = new Set((json.images || []).map((i) => i.uri));
    for (const solto of arquivosPasta.filter((f) => f.startsWith(base + "-") && f.endsWith(".webp"))) {
        assert.ok(usadas.has(solto), `${solto} sobrou na pasta sem uso pelo kit`);
    }
    assert.ok(bytesTexturas < 300 * 1024, `${arquivo}: texturas passaram de 300 KB`);
    bytesTotal += tamanho + bytesTexturas;
    const raizes = json.scenes[json.scene ?? 0].nodes.map((i) => json.nodes[i].name);
    assert.deepEqual(raizes, esperadas, `${arquivo}: modelos diferentes de modelos-reais.json (rode npm run reais em scripts/3d)`);
    kits[`${pastaKit}/${arquivo}`] = { raizes: new Set(raizes), materiais: new Set(json.materials.map((m) => m.name)) };
}
assert.ok(bytesTotal < 1400 * 1024, `kits da home somam ${Math.round(bytesTotal / 1024)} KB (limite 1400 KB)`);

// Créditos: cada modelo de terceiros aparece na página de créditos, que a
// home liga no rodapé (CC BY exige autor, título, link e licença)
const creditos = readFileSync("FrontEnd/creditos-3d.html", "utf8");
for (const [nome, modelo] of Object.entries(manifesto.modelos)) {
    assert.equal(modelo.licenca, "CC BY 4.0", `${nome}: licença fora do combinado`);
    assert.match(modelo.sha256, /^[0-9a-f]{64}$/, `${nome}: original sem SHA-256`);
    for (const campo of ["titulo", "autor", "url"]) {
        const valor = modelo[campo].replace(/&/g, "&amp;");
        assert.ok(creditos.includes(valor), `creditos-3d.html não cita ${campo} de ${nome}: ${modelo[campo]}`);
    }
}
assert.ok(readFileSync("FrontEnd/index.html", "utf8").includes('href="creditos-3d.html"'), "a home liga a página de créditos dos modelos 3D");

// Cada modelo pedido pela cena existe no kit que o método carrega
const cena = readFileSync(join(RAIZ_3D, "cenas/home.js"), "utf8");
for (const m of cena.matchAll(/carregarKit\("([^"]+)"\)/g)) assert.ok(kits[m[1]], `a cena carrega ${m[1]}, que não existe`);
const pedidos = [];
let chamadasConferidas = 0;
for (const trecho of cena.split(/\n    async /).slice(1)) {
    const kit = trecho.match(/const kit = "([^"]+)";/);
    const chamadas = trecho.match(/\b(?:modelo|malhaUnica)\(/g) || [];
    if (!chamadas.length) continue;
    assert.ok(kit, `método "${trecho.slice(0, 30)}" pede modelos sem const kit = "<versão>/<kit>.glb"`);
    for (const m of trecho.matchAll(/\b(?:modelo|malhaUnica)\(kit,\s*"([a-z-]+)"\)/g)) pedidos.push([kit[1], m[1]]);
    const variaveis = [...trecho.matchAll(/\b(?:modelo|malhaUnica)\(kit,\s*([A-Za-z_]\w*)\)/g)].map((m) => m[1]);
    for (const variavel of variaveis) {
        assert.equal(variavel, "tipo", "chamada de modelo com nome variável não coberta por este teste");
        const tipos = cena.match(/const TIPOS_PECA = \[([^\]]+)\]/);
        assert.ok(tipos, "lista TIPOS_PECA não encontrada");
        for (const nome of tipos[1].match(/"([a-z-]+)"/g)) pedidos.push([kit[1], nome.slice(1, -1)]);
    }
    chamadasConferidas += chamadas.length;
    assert.equal(chamadas.length, [...trecho.matchAll(/\b(?:modelo|malhaUnica)\(kit,\s*(?:"[a-z-]+"|tipo)\)/g)].length, "toda chamada de modelo/malhaUnica precisa ser conferida");
}
assert.equal(chamadasConferidas, (cena.match(/\b(?:modelo|malhaUnica)\(/g) || []).length, "chamada de modelo fora de um método montar*");
assert.ok(pedidos.length >= 18, "esperava os modelos da história da home");
for (const [kit, nome] of pedidos) {
    assert.ok(kits[kit], `${kit} não existe`);
    assert.ok(kits[kit].raizes.has(nome), `${kit} não tem o modelo "${nome}": rode npm run reais em scripts/3d`);
}
// Materiais desenhados que recebem a cor de acento do tema
const acento = cena.match(/\[("toldo-a"[^\]]*)\]\.includes\(o\.material\.name\)/);
assert.ok(acento, "lista de materiais de acento não encontrada");
const todosMateriais = new Set(Object.values(kits).flatMap((k) => [...k.materiais]));
for (const nome of acento[1].match(/"([a-z-]+)"/g)) {
    assert.ok(todosMateriais.has(nome.slice(1, -1)), `material de acento ${nome} não existe nos kits`);
}

// Cada degrau de reduzirQualidade chega à cena: densidade e sombras no palco
// (motor.js), quantidade de partículas nas nuvens já montadas (aoReduzir).
const qualidadeJs = readFileSync(join(RAIZ_3D, "qualidade.js"), "utf8").replace(/^export /gm, "");
const contextoQualidade = { window: { devicePixelRatio: 2 } };
vm.runInNewContext(qualidadeJs, contextoQualidade);
for (const nivel of ["alto", "medio"]) {
    const q = contextoQualidade.escolherQualidade(nivel);
    const inicial = { brasas: q.brasas, fumaca: q.fumaca };
    let degraus = 0;
    while (contextoQualidade.reduzirQualidade(q)) {
        degraus += 1;
        assert.ok(degraus <= 10, `nível ${nivel}: reduzirQualidade deve chegar ao último degrau`);
    }
    assert.ok(q.brasas < inicial.brasas && q.fumaca < inicial.fumaca, `nível ${nivel}: a redução deve chegar às partículas`);
}
const inicioAoReduzir = cena.indexOf("aoReduzir(qualidade) {");
assert.ok(inicioAoReduzir > 0, "CenaHome.aoReduzir não encontrado");
const aoReduzir = cena.slice(inicioAoReduzir, cena.indexOf("\n    }\n", inicioAoReduzir));
for (const nuvem of ["brasas", "fumaca"]) {
    assert.ok(aoReduzir.includes(`this.${nuvem}.geometry.setDrawRange(0, qualidade.${nuvem})`), `aoReduzir deve aplicar qualidade.${nuvem} à nuvem já montada`);
}

// ---------------------------------------------------------------- cache
// Pastas versionadas são imutáveis: o SW serve do cache sem ir à rede; o
// código da aplicação (inclusive js/3d) continua indo à rede a cada visita.
const sw = readFileSync("FrontEnd/sw.js", "utf8");
const ouvintes = new Map();
const pedidosRede = [];
const guardados = new Map([
    ["http://localhost:8080/vendor/three-" + versao + "/three.min.js", new Response("recorte em cache")],
    ["http://localhost:8080/assets/3d/v2/churrasco.glb", new Response("glb em cache")],
    ["http://localhost:8080/assets/3d/v2/churrasco-1.webp", new Response("textura em cache")],
    ["http://localhost:8080/js/3d/motor.js", new Response("motor antigo")]
]);
const caches = {
    match: async (pedido) => {
        const url = typeof pedido === "string" ? "http://localhost:8080" + pedido : pedido.url;
        return guardados.has(url) ? guardados.get(url).clone() : undefined;
    },
    open: async () => ({ put: async () => {} })
};
const fetchSimulado = async (pedido, opcoes) => {
    pedidosRede.push({ url: pedido.url, opcoes });
    return new Response("da rede", { status: 200 });
};
vm.runInNewContext(sw, {
    self: { location: { origin: "http://localhost:8080" }, addEventListener: (evento, fn) => ouvintes.set(evento, fn) },
    caches, fetch: fetchSimulado, URL, Response
});
async function pedir(caminho) {
    let resposta;
    ouvintes.get("fetch")({ request: { url: "http://localhost:8080" + caminho, method: "GET", mode: "cors" }, respondWith: (p) => { resposta = p; } });
    assert.ok(resposta, "SW deve atender " + caminho);
    return (await resposta).text();
}
assert.equal(await pedir(`/vendor/three-${versao}/three.min.js`), "recorte em cache");
assert.equal(await pedir("/assets/3d/v2/churrasco.glb"), "glb em cache");
assert.equal(await pedir("/assets/3d/v2/churrasco-1.webp"), "textura em cache");
assert.equal(pedidosRede.length, 0, "arquivo versionado em cache não vai à rede");
assert.equal(await pedir("/js/3d/motor.js"), "da rede", "código da aplicação sempre confere a rede");
assert.equal(pedidosRede.at(-1).opcoes.cache, "no-store");

const vercel = JSON.parse(readFileSync("FrontEnd/vercel.json", "utf8"));
const cabecalhos = (fonte) => Object.fromEntries((vercel.headers.find((h) => h.source === fonte) || { headers: [] }).headers.map((h) => [h.key, h.value]));
for (const fonte of ["/vendor/(.*)", "/assets/3d/(.*)"]) {
    assert.equal(cabecalhos(fonte)["Cache-Control"], "public, max-age=31536000, immutable", `Vercel: ${fonte} imutável por um ano`);
}
// Só o .glb leva o tipo do glTF: as texturas .webp mantêm image/webp
assert.equal(cabecalhos("/assets/3d/(.*)")["Content-Type"], undefined, "Vercel: Content-Type do glTF não pode valer para as texturas");
assert.equal(cabecalhos("/assets/3d/(.*)\\.glb")["Content-Type"], "model/gltf-binary");
const politica = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy").value;
const scriptSrc = politica.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src "));
assert.equal(scriptSrc, "script-src 'self' https://cdn.jsdelivr.net", "o 3D não pode abrir a CSP de scripts");
assert.doesNotMatch(politica, /wasm-unsafe-eval|unsafe-eval/, "sem eval nem WASM na CSP");

const nginx = readFileSync("FrontEnd/nginx.conf", "utf8");
for (const local of ["/vendor/", "/assets/3d/"]) {
    const inicio = nginx.indexOf(`location ^~ ${local}`);
    assert.ok(inicio >= 0, `Nginx: location ${local}`);
    const proximo = nginx.indexOf("location ", inicio + 10);
    const bloco = nginx.slice(inicio, proximo < 0 ? undefined : proximo);
    assert.match(bloco, /Cache-Control "public, max-age=31536000, immutable"/, `Nginx: ${local} imutável`);
    if (local === "/assets/3d/") assert.match(bloco, /types \{ model\/gltf-binary glb; image\/webp webp; \}/, "Nginx: tipos do .glb e das texturas .webp");
}

console.log(`Palco 3D: recorte Three.js r${versao.split(".")[1]} com ${nomes.length} nomes, ${pedidos.length} modelos em ${Object.keys(kits).length} kits (${Math.round(bytesTotal / 1024)} KB com texturas), créditos, cache e CSP: OK.`);
