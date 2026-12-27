// Contrato do tema Hybrid (claro/escuro), dos efeitos e da reserva do palco 3D.
// Roda FrontEnd/js/core/tema.js num contexto simulado, sem navegador.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const codigo = readFileSync("FrontEnd/js/core/tema.js", "utf8");
const ds = readFileSync("FrontEnd/css/ds.css", "utf8");

// ---------------------------------------------------------------- CSS
// O bloco por atributo (escolha da pessoa) e o da media query (sem JS) devem
// declarar os mesmos tokens com os mesmos valores.
function declaracoes(inicio) {
    const pos = ds.indexOf(inicio);
    assert.ok(pos >= 0, "bloco ausente em ds.css: " + inicio);
    const abre = ds.indexOf("{", pos + inicio.length - 1);
    const fecha = ds.indexOf("}", abre);
    return ds.slice(abre + 1, fecha).split(";").map((d) => d.trim()).filter(Boolean)
        .filter((d) => !d.startsWith("color-scheme"));
}
const porAtributo = declaracoes(':root[data-tema="escuro"] {');
const porSistema = declaracoes("@media (prefers-color-scheme: dark) {\n  :root:not([data-tema]) {");
assert.ok(porAtributo.length >= 30, "tema escuro deve redefinir os tokens de cor");
assert.deepEqual(porSistema, porAtributo, "tokens do tema escuro divergem entre data-tema e prefers-color-scheme");
assert.match(ds, /:root\[data-efeitos="reduzidos"\]/, "efeitos reduzidos precisam desligar animações no CSS");
assert.match(ds, /@media \(prefers-reduced-motion: reduce\)/, "movimento reduzido do sistema continua respeitado no CSS");

// ---------------------------------------------------------------- HTML
// Todas as páginas carregam tema.js no <head>, antes da primeira folha de
// estilo (sem defer: precisa rodar antes da pintura) e movimento.js com defer.
function paginas(dir) {
    return readdirSync(dir).flatMap((nome) => {
        const caminho = join(dir, nome);
        if (statSync(caminho).isDirectory()) return ["assets", "vendor", "js", "css"].includes(nome) ? [] : paginas(caminho);
        return nome.endsWith(".html") ? [caminho] : [];
    });
}
const lista = paginas("FrontEnd");
assert.ok(lista.length >= 30, "esperava as páginas do site em FrontEnd/");
for (const arquivo of lista) {
    const html = readFileSync(arquivo, "utf8");
    const head = html.slice(0, html.indexOf("</head>"));
    const tema = head.match(/<script src="[^"]*js\/core\/tema\.js"([^>]*)><\/script>/);
    assert.ok(tema, arquivo + ": tema.js deve estar no <head>");
    assert.doesNotMatch(tema[1], /\b(defer|async|type="module")\b/, arquivo + ": tema.js precisa rodar antes da pintura");
    const primeiraFolha = head.indexOf('rel="stylesheet"');
    assert.ok(primeiraFolha < 0 || head.indexOf(tema[0]) < primeiraFolha, arquivo + ": tema.js antes da primeira folha de estilo");
    const temPalco = /<main[^>]*\sdata-palco-cena="[a-z-]+"/.test(html);
    assert.equal(/\sdata-palco\b/.test(tema[1]), temPalco, arquivo + ": data-palco na tag de tema.js só nas páginas com <main data-palco-cena>");
    if (arquivo.endsWith("offline.html")) continue; // página offline não carrega o motor de movimento
    assert.match(html, /<script src="[^"]*js\/core\/movimento\.js" defer><\/script>/, arquivo + ": movimento.js com defer");
}

// ---------------------------------------------------------------- tema.js
const DIA = 24 * 60 * 60 * 1000;

function rodar({
    guardado = {}, escuro = false, reduzir = false, toque = false, webgl2 = true, sondaFunciona = true,
    palco = false, conexao, memoria, nucleos, host = "churrasplan.vercel.app", busca = ""
} = {}) {
    const atributos = new Map();
    const raiz = {
        setAttribute: (k, v) => atributos.set(k, String(v)),
        getAttribute: (k) => (atributos.has(k) ? atributos.get(k) : null),
        hasAttribute: (k) => atributos.has(k),
        removeAttribute: (k) => atributos.delete(k),
        style: { setProperty() {} },
        classList: { add() {}, remove() {} }
    };
    const sondas = [];
    const eventos = [];
    const document = {
        documentElement: raiz,
        currentScript: { hasAttribute: (nome) => nome === "data-palco" && palco },
        readyState: "complete",
        querySelectorAll: () => [],
        addEventListener() {},
        dispatchEvent: (evento) => eventos.push(evento),
        createElement: () => ({
            getContext(tipo, opcoes) {
                if (tipo !== "webgl2") return null;
                sondas.push(opcoes);
                return sondaFunciona ? { getExtension: () => ({ loseContext() {} }) } : null;
            }
        })
    };
    const armazenamento = new Map(Object.entries(guardado));
    const window = {
        localStorage: {
            getItem: (k) => (armazenamento.has(k) ? armazenamento.get(k) : null),
            setItem: (k, v) => armazenamento.set(k, String(v))
        },
        matchMedia: (consulta) => ({
            matches: consulta.includes("dark") ? escuro : consulta.includes("reduce") ? reduzir : consulta.includes("coarse") ? toque : false,
            addEventListener() {}
        }),
        location: { hostname: host, search: busca },
        addEventListener() {}
    };
    if (webgl2) window.WebGL2RenderingContext = function WebGL2RenderingContext() {};
    const navigator = { connection: conexao, deviceMemory: memoria, hardwareConcurrency: nucleos };
    class CustomEvent {
        constructor(tipo, opcoes) {
            this.type = tipo;
            this.detail = opcoes && opcoes.detail;
        }
    }
    vm.runInNewContext(codigo, { window, document, navigator, CustomEvent });
    return { attr: (k) => raiz.getAttribute(k), raiz, armazenamento, sondas, eventos, window };
}

// Tema: automático segue o aparelho; escolha guardada vale sobre o aparelho
let r = rodar();
assert.equal(r.attr("data-tema"), "claro");
assert.equal(r.attr("data-tema-preferencia"), "auto");
assert.equal(r.attr("data-efeitos"), "completos");
r = rodar({ escuro: true });
assert.equal(r.attr("data-tema"), "escuro");
r = rodar({ escuro: true, guardado: { "churrasplan.tema": "claro" } });
assert.equal(r.attr("data-tema"), "claro");
assert.equal(r.attr("data-tema-preferencia"), "claro");
r = rodar({ guardado: { "churrasplan.tema": "escuro" } });
assert.equal(r.attr("data-tema"), "escuro");
r = rodar({ escuro: true, guardado: { "churrasplan.tema": "roxo" } });
assert.equal(r.attr("data-tema-preferencia"), "auto", "valor desconhecido volta ao automático");
assert.equal(r.attr("data-tema"), "escuro");

// API pública muda e grava a escolha
r = rodar();
r.window.ChurrasPlanTema.definirTema("escuro");
assert.equal(r.attr("data-tema"), "escuro");
assert.equal(r.armazenamento.get("churrasplan.tema"), "escuro");
assert.equal(r.eventos.at(-1).type, "churrasplan:aparencia");
assert.equal(r.eventos.at(-1).detail.tema, "escuro");
r.window.ChurrasPlanTema.definirTema("qualquer");
assert.equal(r.armazenamento.get("churrasplan.tema"), "escuro", "valor inválido não é gravado");

// Efeitos: movimento reduzido do sistema sempre vence
r = rodar({ reduzir: true, guardado: { "churrasplan.efeitos": "completos" } });
assert.equal(r.attr("data-efeitos"), "reduzidos");
assert.equal(r.attr("data-palco"), "nao");
r = rodar({ guardado: { "churrasplan.efeitos": "reduzidos" }, palco: true });
assert.equal(r.attr("data-efeitos"), "reduzidos");
assert.equal(r.attr("data-palco"), "nao");
assert.equal(r.sondas.length, 0, "sem efeitos não abre contexto WebGL");
r = rodar({ palco: true });
r.window.ChurrasPlanTema.definirEfeitos("reduzidos");
assert.equal(r.attr("data-efeitos"), "reduzidos");
assert.equal(r.attr("data-palco"), "nao", "desligar efeitos tira a reserva do palco");

// Palco: página sem palco nunca abre contexto de teste
r = rodar();
assert.equal(r.attr("data-palco"), "sim");
assert.equal(r.sondas.length, 0);
assert.equal(r.armazenamento.has("churrasplan.webgl"), false);

// Página com palco: sonda uma vez, sem renderização por software, e guarda
r = rodar({ palco: true });
assert.equal(r.attr("data-palco"), "sim");
assert.equal(r.sondas.length, 1);
assert.equal(r.sondas[0].failIfMajorPerformanceCaveat, true);
assert.match(r.armazenamento.get("churrasplan.webgl"), /^1:\d+$/);
r = rodar({ palco: true, sondaFunciona: false });
assert.equal(r.attr("data-palco"), "nao", "WebGL recusado: a página nem reserva o espaço");
assert.match(r.armazenamento.get("churrasplan.webgl"), /^0:\d+$/);

// Resultado guardado evita a sonda; recusa antiga é testada de novo
r = rodar({ palco: true, guardado: { "churrasplan.webgl": "1:" + Date.now() } });
assert.equal(r.attr("data-palco"), "sim");
assert.equal(r.sondas.length, 0);
r = rodar({ palco: true, guardado: { "churrasplan.webgl": "0:" + Date.now() } });
assert.equal(r.attr("data-palco"), "nao");
assert.equal(r.sondas.length, 0);
r = rodar({ guardado: { "churrasplan.webgl": "0:" + Date.now() } });
assert.equal(r.attr("data-palco"), "nao", "recusa guardada vale também fora da home");
r = rodar({ palco: true, guardado: { "churrasplan.webgl": "0:" + (Date.now() - 31 * DIA) } });
assert.equal(r.sondas.length, 1, "recusa com mais de 30 dias é testada de novo");
assert.equal(r.attr("data-palco"), "sim");
r = rodar({ palco: true, guardado: { "churrasplan.webgl": "0" } });
assert.equal(r.sondas.length, 1, "formato sem data é tratado como desconhecido");

// Aparelhos e redes que não recebem 3D
for (const caso of [
    { webgl2: false },
    { conexao: { saveData: true } },
    { conexao: { effectiveType: "2g" } },
    { conexao: { effectiveType: "slow-2g" } },
    { memoria: 1 },
    { nucleos: 1 }
]) {
    r = rodar({ palco: true, ...caso });
    assert.equal(r.attr("data-palco"), "nao", "sem palco para " + JSON.stringify(caso));
    assert.equal(r.sondas.length, 0, "sem sonda para " + JSON.stringify(caso));
    assert.equal(r.window.ChurrasPlanCapacidade.nivel3d(), null);
}

// Nível de qualidade
r = rodar({ palco: true, memoria: 8, nucleos: 8 });
assert.equal(r.window.ChurrasPlanCapacidade.nivel3d(), "alto");
assert.equal(r.sondas.length, 1, "nivel3d reaproveita a sonda da carga");
assert.equal(rodar({ palco: true, memoria: 8, nucleos: 8, toque: true }).window.ChurrasPlanCapacidade.nivel3d(), "medio");
assert.equal(rodar({ palco: true, memoria: 2, nucleos: 8 }).window.ChurrasPlanCapacidade.nivel3d(), "medio");
assert.equal(rodar({ palco: true, reduzir: true }).window.ChurrasPlanCapacidade.nivel3d(), null);

// Renderizador que não abriu: lembra a recusa
r = rodar({ palco: true });
r.window.ChurrasPlanCapacidade.recusarWebgl();
assert.match(r.armazenamento.get("churrasplan.webgl"), /^0:\d+$/);
assert.equal(r.window.ChurrasPlanCapacidade.nivel3d(), null);

// Teste local forçado: só em localhost, aceita software e não grava nada
r = rodar({ palco: true, host: "127.0.0.1", busca: "?efeitos3d=forcar", memoria: 1 });
assert.equal(r.attr("data-palco"), "sim");
assert.equal(r.sondas[0].failIfMajorPerformanceCaveat, false);
assert.equal(r.armazenamento.has("churrasplan.webgl"), false);
assert.equal(r.window.ChurrasPlanCapacidade.forcar3d, true);
r = rodar({ palco: true, busca: "?efeitos3d=forcar", memoria: 1 });
assert.equal(r.attr("data-palco"), "nao", "?efeitos3d=forcar não vale fora de localhost");
assert.equal(r.window.ChurrasPlanCapacidade.forcar3d, false);

// Scripts que respeitam o movimento reduzido do sistema também respeitam
// "Efeitos 3D e animações" desligado em Aparência (data-efeitos="reduzidos")
function scripts(dir) {
    return readdirSync(dir).flatMap((nome) => {
        const caminho = join(dir, nome);
        if (statSync(caminho).isDirectory()) return scripts(caminho);
        return nome.endsWith(".js") ? [caminho] : [];
    });
}
for (const arquivo of scripts("FrontEnd/js")) {
    if (arquivo === join("FrontEnd/js/core/tema.js")) continue; // é quem decide data-efeitos
    const fonte = readFileSync(arquivo, "utf8");
    if (!fonte.includes("prefers-reduced-motion")) continue;
    assert.ok(fonte.includes('"data-efeitos"'), arquivo + ": movimento reduzido deve valer também para data-efeitos=\"reduzidos\"");
}

console.log("Tema Hybrid, efeitos e reserva do palco 3D: OK (" + lista.length + " páginas).");
