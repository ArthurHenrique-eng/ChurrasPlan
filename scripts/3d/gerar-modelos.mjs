/**
 * gerar-modelos.mjs — gera os modelos 3D do site em FrontEnd/assets/3d/v1/.
 *
 * Os modelos são desenhados aqui, em código, com as geometrias do Three.js, e
 * gravados como GLB (glTF 2.0 binário). Nada vem de banco de modelos de
 * terceiros, então não há licença de arte a respeitar e qualquer pessoa pode
 * reproduzir os arquivos.
 *
 * Compactação sem decodificador: a CSP do site não permite WebAssembly, então
 * Draco e Meshopt ficam de fora. Em vez disso o arquivo usa
 * KHR_mesh_quantization, que o GLTFLoader lê direto: posição em int16
 * normalizado (com a escala e o centro no nó), normal em int8 normalizado e
 * índices em uint16. Cada vértice ocupa 12 bytes em vez de 24.
 *
 * Kits (um arquivo por capítulo da história, carregados sob demanda):
 *   churrasco.glb  churrasqueira, espetos, pedaços de carvão, prato
 *   mercado.glb    bebidas, gelo, saco de carvão, carrinho, loja, pino
 *
 * Uso (em scripts/3d, depois de npm ci):
 *   node gerar-modelos.mjs              grava os arquivos
 *   node gerar-modelos.mjs --verificar  confere se os arquivos gravados são
 *                                       idênticos aos que o código gera
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DESTINO = join(RAIZ, "FrontEnd", "assets", "3d", "v1");
const VERIFICAR = process.argv.includes("--verificar");
const DETALHE = process.argv.includes("--detalhe");

// ---------------------------------------------------------------- materiais
// Cores em sRGB (como no CSS); o gravador converte para linear, como o glTF pede.
// Os nomes são o contrato com js/3d/: as cenas trocam cor e brilho por nome
// (por exemplo "brasa" pulsa e "lata" segue o acento do tema).
const MATERIAIS = {
    "aco-escuro": { cor: "#2b2826", metal: 0.55, aspereza: 0.48 },
    "aco": { cor: "#a7a29c", metal: 0.92, aspereza: 0.32 },
    "madeira": { cor: "#8b5a36", metal: 0, aspereza: 0.72 },
    "carvao": { cor: "#1d1b1a", metal: 0, aspereza: 0.96 },
    "carne": { cor: "#74301f", metal: 0, aspereza: 0.55, verniz: 0.25 },
    "gordura": { cor: "#ead2a2", metal: 0, aspereza: 0.42, verniz: 0.35 },
    "linguica": { cor: "#9c4a2c", metal: 0, aspereza: 0.34, verniz: 0.65 },
    "queijo": { cor: "#f0d78e", metal: 0, aspereza: 0.6 },
    "tostado": { cor: "#a96a2a", metal: 0, aspereza: 0.7 },
    "pao": { cor: "#e0b475", metal: 0, aspereza: 0.78 },
    "alho": { cor: "#e9dca1", metal: 0, aspereza: 0.5, verniz: 0.2 },
    "coracao": { cor: "#6f2a22", metal: 0, aspereza: 0.4, verniz: 0.45 },
    "louca": { cor: "#f8f5f0", metal: 0, aspereza: 0.28, verniz: 0.5 },
    "kraft": { cor: "#a8824f", metal: 0, aspereza: 0.92 },
    "rotulo": { cor: "#a64b32", metal: 0, aspereza: 0.6 },
    "aluminio": { cor: "#c9ccd1", metal: 1, aspereza: 0.26 },
    "lata": { cor: "#a64b32", metal: 0.6, aspereza: 0.32, verniz: 0.6 },
    "vidro-ambar": { cor: "#7a4215", metal: 0, aspereza: 0.08, alfa: 0.78 },
    "refrigerante": { cor: "#3d1d12", metal: 0, aspereza: 0.06, alfa: 0.86 },
    "pet": { cor: "#d7ecf4", metal: 0, aspereza: 0.05, alfa: 0.42 },
    "tampa": { cor: "#2f6d9c", metal: 0, aspereza: 0.45 },
    "tampa-clara": { cor: "#f3e7d3", metal: 0, aspereza: 0.45 },
    "gelo": { cor: "#e3f3fb", metal: 0, aspereza: 0.12, alfa: 0.68 },
    "arame": { cor: "#b9bdc3", metal: 0.9, aspereza: 0.34 },
    "alca": { cor: "#a64b32", metal: 0, aspereza: 0.5 },
    "borracha": { cor: "#2b2826", metal: 0, aspereza: 0.85 },
    "parede": { cor: "#f3e7d3", metal: 0, aspereza: 0.86 },
    "toldo-a": { cor: "#a64b32", metal: 0, aspereza: 0.8 },
    "toldo-b": { cor: "#f8f5f0", metal: 0, aspereza: 0.8 },
    "vidro": { cor: "#a9cbd8", metal: 0, aspereza: 0.06, alfa: 0.55 },
    "porta": { cor: "#5b3b29", metal: 0, aspereza: 0.6 },
    "placa": { cor: "#24211e", metal: 0, aspereza: 0.5 },
    "pino": { cor: "#d9581f", metal: 0, aspereza: 0.38, verniz: 0.5 },
    "pino-centro": { cor: "#fffdf9", metal: 0, aspereza: 0.4 }
};

// ---------------------------------------------------------------- geometria
// Toda peça vira geometria indexada só com posição e normal, para poder fundir.
function limpar(geo, { suave = false } = {}) {
    let g = geo.index ? geo : geo;
    for (const nome of Object.keys(g.attributes)) {
        if (nome !== "position" && nome !== "normal") g.deleteAttribute(nome);
    }
    if (suave) {
        g.deleteAttribute("normal");
        g = mergeVertices(g, 1e-5);
        g.computeVertexNormals();
    } else if (!g.index) {
        // Funde vértices repetidos (mesma posição e mesma normal): as faces
        // planas continuam planas e o arquivo encolhe
        g = mergeVertices(g, 1e-5);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
}

function caixa(l, a, p, raio = 0, segmentos = 1) {
    if (raio > 0) return limpar(new RoundedBoxGeometry(l, a, p, segmentos, raio));
    return limpar(new THREE.BoxGeometry(l, a, p));
}

function cilindro(rTopo, rBase, altura, lados = 12, aberto = false) {
    return limpar(new THREE.CylinderGeometry(rTopo, rBase, altura, lados, 1, aberto));
}

// Haste entre dois pontos (fios, pernas, espetos)
function haste(de, ate, raio, lados = 6) {
    const a = new THREE.Vector3(...de);
    const b = new THREE.Vector3(...ate);
    const eixo = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.CylinderGeometry(raio, raio, eixo.length(), lados, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), eixo.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return limpar(g);
}

// Revolução de um perfil (x = raio, y = altura) em volta do eixo Y
function torno(perfil, lados = 24) {
    return limpar(new THREE.LatheGeometry(perfil.map(([x, y]) => new THREE.Vector2(x, y)), lados), { suave: true });
}

// Tubo por uma poligonal (aros do carrinho, alças)
function tubo(pontos, raio, { fechado = false, segmentos = 48, lados = 6 } = {}) {
    const caminho = new THREE.CatmullRomCurve3(pontos.map((p) => new THREE.Vector3(...p)), fechado, "catmullrom", 0.05);
    return limpar(new THREE.TubeGeometry(caminho, segmentos, raio, lados, fechado));
}

// Setor de anel extrudado: a fatia de picanha dobrada em "C"
function setorAnel(rInterno, rExterno, inicio, fim, profundidade, { chanfro = 0.004, curvas = 9 } = {}) {
    const forma = new THREE.Shape();
    forma.absarc(0, 0, rExterno, inicio, fim, false);
    forma.absarc(0, 0, rInterno, fim, inicio, true);
    forma.closePath();
    const g = new THREE.ExtrudeGeometry(forma, {
        depth: profundidade - 2 * chanfro,
        bevelEnabled: true,
        bevelThickness: chanfro,
        bevelSize: chanfro,
        bevelSegments: 1,
        curveSegments: curvas
    });
    g.translate(0, 0, -(profundidade - 2 * chanfro) / 2);
    return limpar(g, { suave: true });
}

// Dobra uma peça alongada em X num arco do plano XY (linguiça)
function dobrar(geo, raio) {
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 1) {
        v.fromBufferAttribute(pos, i);
        const angulo = v.x / raio;
        const r = raio - v.y;
        pos.setXYZ(i, Math.sin(angulo) * r, raio - Math.cos(angulo) * r, v.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
}

function mover(geo, x = 0, y = 0, z = 0) {
    geo.translate(x, y, z);
    return geo;
}

function girar(geo, eixo, angulo) {
    if (eixo === "x") geo.rotateX(angulo);
    else if (eixo === "y") geo.rotateY(angulo);
    else geo.rotateZ(angulo);
    return geo;
}

function escalar(geo, x, y, z) {
    geo.scale(x, y, z);
    return geo;
}

// Gerador pseudoaleatório com semente: os arquivos saem idênticos a cada execução
function sorteio(semente) {
    let s = semente >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------- modelos
// Unidade: metro. As cenas escalam cada kit; as proporções entre peças são reais.

function churrasqueira() {
    const L = 1.0, P = 0.46, A = 0.24, e = 0.014, y0 = 0.62; // caixa apoiada a 62 cm do chão
    const pecas = [];
    const corpo = [];
    corpo.push(mover(caixa(L, e, P, 0.004), 0, y0, 0)); // fundo
    corpo.push(mover(caixa(L, A, e, 0.004), 0, y0 + A / 2, P / 2)); // frente
    corpo.push(mover(caixa(L, A, e, 0.004), 0, y0 + A / 2, -P / 2)); // fundo traseiro
    corpo.push(mover(caixa(e, A, P, 0.004), L / 2, y0 + A / 2, 0));
    corpo.push(mover(caixa(e, A, P, 0.004), -L / 2, y0 + A / 2, 0));
    // pernas levemente abertas e prateleira de baixo
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            corpo.push(haste([sx * (L / 2 - 0.05), y0, sz * (P / 2 - 0.04)], [sx * (L / 2 - 0.01), 0, sz * (P / 2 + 0.01)], 0.014, 8));
        }
    }
    corpo.push(mover(caixa(L - 0.06, 0.012, P - 0.02, 0.003), 0, 0.2, 0));
    pecas.push({ material: "aco-escuro", geo: corpo });

    // borda polida e grelha
    const aco = [];
    aco.push(mover(caixa(L + 0.03, 0.012, 0.03, 0.004), 0, y0 + A, P / 2));
    aco.push(mover(caixa(L + 0.03, 0.012, 0.03, 0.004), 0, y0 + A, -P / 2));
    aco.push(mover(caixa(0.03, 0.012, P + 0.03, 0.004), L / 2, y0 + A, 0));
    aco.push(mover(caixa(0.03, 0.012, P + 0.03, 0.004), -L / 2, y0 + A, 0));
    const yGrelha = y0 + A - 0.07;
    for (let x = -L / 2 + 0.05; x <= L / 2 - 0.049; x += 0.045) {
        aco.push(haste([x, yGrelha, -P / 2 + 0.01], [x, yGrelha, P / 2 - 0.01], 0.0035, 5));
    }
    aco.push(haste([-L / 2 + 0.01, yGrelha - 0.004, P / 2 - 0.03], [L / 2 - 0.01, yGrelha - 0.004, P / 2 - 0.03], 0.005, 6));
    aco.push(haste([-L / 2 + 0.01, yGrelha - 0.004, -P / 2 + 0.03], [L / 2 - 0.01, yGrelha - 0.004, -P / 2 + 0.03], 0.005, 6));
    // alças laterais
    for (const sx of [-1, 1]) {
        aco.push(tubo([
            [sx * (L / 2 + 0.01), y0 + A - 0.06, -0.09],
            [sx * (L / 2 + 0.07), y0 + A - 0.06, -0.06],
            [sx * (L / 2 + 0.07), y0 + A - 0.06, 0.06],
            [sx * (L / 2 + 0.01), y0 + A - 0.06, 0.09]
        ], 0.008, { segmentos: 16, lados: 6 }));
    }
    pecas.push({ material: "aco", geo: aco });

    // aparador de madeira à direita, em ripas
    const madeira = [];
    for (let i = 0; i < 4; i += 1) {
        madeira.push(mover(caixa(0.28, 0.018, 0.095, 0.006), L / 2 + 0.2, y0 + A - 0.02, -0.165 + i * 0.11));
    }
    madeira.push(haste([L / 2 + 0.07, y0 + A - 0.03, 0], [L / 2 + 0.33, y0 + A - 0.03, 0], 0.01, 6));
    pecas.push({ material: "madeira", geo: madeira });
    return pecas;
}

function espeto(comprimento = 0.82, xCabo = -0.38) {
    const aco = [haste([xCabo, 0, 0], [comprimento / 2, 0, 0], 0.0032, 6)];
    // ponta afinada
    aco.push(mover(girar(cilindro(0, 0.0032, 0.03, 6), "z", -Math.PI / 2), comprimento / 2 + 0.015, 0, 0));
    const cabo = mover(girar(cilindro(0.011, 0.012, 0.12, 10), "z", Math.PI / 2), xCabo - 0.06, 0, 0);
    return [{ material: "aco", geo: aco }, { material: "madeira", geo: [cabo] }];
}

function espetoPicanha() {
    const carne = [];
    const gordura = [];
    const aleatorio = sorteio(11);
    const posicoes = [-0.2, -0.07, 0.06, 0.19];
    for (const x of posicoes) {
        const r = 0.034 + aleatorio() * 0.006;
        const t = 0.026 + aleatorio() * 0.004;
        const w = 0.066 + aleatorio() * 0.01;
        const g = 0.007;
        const inicio = -0.3 - aleatorio() * 0.1;
        const fim = Math.PI + 0.3 + aleatorio() * 0.1;
        const yCentro = (r + t / 2) * 0.3;
        const inclinar = (aleatorio() - 0.5) * 0.25;
        const fatia = setorAnel(r, r + t - g, inicio, fim, w);
        const capa = setorAnel(r + t - g, r + t, inicio, fim, w);
        for (const [lista, geo] of [[carne, fatia], [gordura, capa]]) {
            girar(geo, "y", Math.PI / 2); // a fatia fica no plano YZ, atravessada pelo espeto em X
            girar(geo, "x", inclinar);
            mover(geo, x, yCentro, 0);
            lista.push(geo);
        }
    }
    return [{ material: "carne", geo: carne }, { material: "gordura", geo: gordura }, ...espeto()];
}

function linguicaUnidade(comprimento, raio) {
    const perfil = [];
    const passos = 18;
    for (let i = 0; i <= passos; i += 1) {
        const t = i / passos; // 0 a 1 ao longo do comprimento
        const y = (t - 0.5) * comprimento;
        const borda = Math.abs(2 * t - 1);
        const r = raio * Math.pow(Math.max(0, 1 - Math.pow(borda, 6)), 0.5);
        perfil.push([Math.max(r, i === 0 || i === passos ? 0 : 0.0008), y]);
    }
    const g = torno(perfil, 14);
    girar(g, "z", -Math.PI / 2); // comprimento em X
    return g;
}

function espetoLinguica() {
    const linguica = [];
    const posicoes = [-0.19, -0.03, 0.13];
    for (const [i, x] of posicoes.entries()) {
        const g = dobrar(linguicaUnidade(0.15, 0.016), 0.34 - i * 0.04);
        girar(g, "x", (i - 1) * 0.35);
        mover(g, x + 0.075, -0.004, 0);
        linguica.push(g);
    }
    return [{ material: "linguica", geo: linguica }, ...espeto()];
}

function queijoCoalho() {
    const queijo = [mover(caixa(0.15, 0.042, 0.042, 0.009, 2), 0.05, 0, 0)];
    const marcas = [];
    for (let i = 0; i < 3; i += 1) {
        const m = girar(caixa(0.012, 0.003, 0.046), "y", 0.5);
        marcas.push(mover(m, 0.0 + i * 0.045, 0.0215, 0));
        const m2 = girar(caixa(0.012, 0.003, 0.046), "y", 0.5);
        marcas.push(mover(girar(m2, "x", Math.PI), 0.0 + i * 0.045, -0.0215, 0));
    }
    const palito = [haste([-0.17, 0, 0], [0.1, 0, 0], 0.003, 6)];
    return [{ material: "queijo", geo: queijo }, { material: "tostado", geo: marcas }, { material: "madeira", geo: palito }];
}

function espetoPaoDeAlho() {
    const pao = [];
    const alho = [];
    for (const [i, x] of [-0.17, -0.06, 0.05, 0.16].entries()) {
        const g = escalar(limpar(new THREE.SphereGeometry(0.04, 12, 8)), 1.05, 0.72, 0.8);
        pao.push(mover(g, x, 0, 0));
        // creme de alho por cima, numa calota achatada
        const c = escalar(limpar(new THREE.SphereGeometry(0.036, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2.4)), 1, 0.5, 0.86);
        alho.push(mover(girar(c, "y", i * 0.7), x, 0.012, 0));
    }
    return [{ material: "pao", geo: pao }, { material: "alho", geo: alho }, ...espeto()];
}

function espetoCoracao() {
    const coracao = [];
    const aleatorio = sorteio(29);
    for (let i = 0; i < 7; i += 1) {
        const perfil = [];
        for (let j = 0; j <= 10; j += 1) {
            const t = j / 10;
            const r = 0.016 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - 0.25 * t);
            perfil.push([Math.max(r, j === 0 || j === 10 ? 0 : 0.0005), (t - 0.45) * 0.042]);
        }
        const g = torno(perfil, 10);
        girar(g, "x", Math.PI / 2 + (aleatorio() - 0.5) * 0.6);
        girar(g, "y", (aleatorio() - 0.5) * 0.8);
        coracao.push(mover(g, -0.2 + i * 0.062, 0, 0));
    }
    return [{ material: "coracao", geo: coracao }, ...espeto()];
}

// Três formatos de pedaço de carvão (facetados), multiplicados nas cenas
function pedacoCarvao(semente) {
    const aleatorio = sorteio(semente);
    const g = new THREE.IcosahedronGeometry(0.022, 0);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const cache = new Map();
    for (let i = 0; i < pos.count; i += 1) {
        v.fromBufferAttribute(pos, i);
        const chave = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
        if (!cache.has(chave)) cache.set(chave, 0.75 + aleatorio() * 0.45);
        v.multiplyScalar(cache.get(chave));
        pos.setXYZ(i, v.x * 1.25, v.y * 0.8, v.z);
    }
    g.computeVertexNormals();
    return [{ material: "carvao", geo: [limpar(g)] }];
}

function prato() {
    const perfil = [
        [0, 0.004], [0.06, 0.004], [0.075, 0.006], [0.082, 0.012], [0.095, 0.017],
        [0.118, 0.02], [0.124, 0.019], [0.122, 0.015], [0.098, 0.011], [0.08, 0.004],
        [0.07, 0], [0, 0]
    ];
    return [{ material: "louca", geo: [torno(perfil, 32)] }];
}

function lata() {
    const corpo = torno([[0, 0.004], [0.026, 0.0], [0.033, 0.012], [0.033, 0.106], [0.029, 0.117], [0.027, 0.12]], 24);
    const tampa = torno([[0.027, 0.12], [0.0275, 0.123], [0.025, 0.121], [0, 0.119]], 24);
    const anel = mover(girar(limpar(new THREE.TorusGeometry(0.006, 0.0015, 4, 12)), "x", Math.PI / 2), 0.012, 0.1215, 0);
    return [{ material: "lata", geo: [corpo] }, { material: "aluminio", geo: [tampa, anel] }];
}

function longNeck() {
    const vidro = torno([
        [0, 0.002], [0.026, 0], [0.03, 0.006], [0.03, 0.14], [0.027, 0.16], [0.014, 0.19],
        [0.012, 0.215], [0.013, 0.222], [0.012, 0.226], [0, 0.226]
    ], 22);
    const rotulo = torno([[0.0305, 0.05], [0.0306, 0.11]], 22);
    const tampa = mover(cilindro(0.0135, 0.0135, 0.008, 16), 0, 0.229, 0);
    return [{ material: "vidro-ambar", geo: [vidro] }, { material: "rotulo", geo: [rotulo] }, { material: "aco", geo: [tampa] }];
}

function garrafaPet(altura, raio, conteudo, corTampa) {
    const perfil = [[0, 0.004], [raio * 0.55, 0], [raio * 0.85, 0.008]];
    // gomos do corpo
    for (let i = 0; i <= 8; i += 1) {
        const y = 0.02 + i * (altura * 0.6) / 8;
        perfil.push([raio * (i % 2 === 0 ? 1 : 0.95), y]);
    }
    perfil.push([raio * 0.98, altura * 0.68], [raio * 0.62, altura * 0.82], [raio * 0.3, altura * 0.9], [raio * 0.28, altura * 0.95], [0, altura * 0.95]);
    const garrafa = torno(perfil, 20);
    const rotulo = torno([[raio * 1.01, altura * 0.3], [raio * 1.01, altura * 0.5]], 20);
    const tampa = mover(cilindro(raio * 0.32, raio * 0.32, altura * 0.05, 14), 0, altura * 0.975, 0);
    return [{ material: conteudo, geo: [garrafa] }, { material: "rotulo", geo: [rotulo] }, { material: corTampa, geo: [tampa] }];
}

function cuboGelo() {
    return [{ material: "gelo", geo: [caixa(0.032, 0.032, 0.032, 0.006, 2)] }];
}

function sacoCarvao() {
    const saco = [caixa(0.3, 0.4, 0.13, 0.03, 2)];
    saco.push(mover(caixa(0.29, 0.05, 0.03, 0.012, 2), 0, 0.215, 0)); // dobra do topo
    const rotulo = [mover(caixa(0.302, 0.11, 0.132, 0.02, 2), 0, -0.02, 0)];
    return [{ material: "kraft", geo: saco }, { material: "rotulo", geo: rotulo }];
}

function carrinho() {
    const arame = [];
    const yb = 0.42, ya = 0.74; // fundo e topo da cesta
    const frente = (y) => 0.27 - (y - yb) * 0.16; // a cesta abre para cima e para trás
    const tras = -0.3;
    const meia = (y) => 0.18 + (y - yb) * 0.1;
    // aros horizontais
    for (const y of [yb, yb + 0.16, ya]) {
        const z = meia(y);
        arame.push(tubo([[tras, y, -z], [frente(y), y, -z], [frente(y), y, z], [tras, y, z]], 0.0045, { fechado: true, segmentos: 40, lados: 5 }));
    }
    // fios verticais nas laterais, na frente e atrás
    for (let i = 0; i <= 8; i += 1) {
        const t = i / 8;
        for (const s of [-1, 1]) {
            const xb = tras + t * (frente(yb) - tras);
            const xa = tras + t * (frente(ya) - tras);
            arame.push(haste([xb, yb, s * meia(yb)], [xa, ya, s * meia(ya)], 0.0025, 4));
        }
    }
    for (let i = 1; i < 6; i += 1) {
        const t = i / 6;
        arame.push(haste([frente(yb), yb, -meia(yb) + t * 2 * meia(yb)], [frente(ya), ya, -meia(ya) + t * 2 * meia(ya)], 0.0025, 4));
        arame.push(haste([tras, yb, -meia(yb) + t * 2 * meia(yb)], [tras, ya, -meia(ya) + t * 2 * meia(ya)], 0.0025, 4));
        arame.push(haste([tras, yb, -meia(yb) + t * 2 * meia(yb)], [frente(yb), yb, -meia(yb) + t * 2 * meia(yb)], 0.0025, 4));
    }
    // chassi e rodas
    for (const s of [-1, 1]) {
        arame.push(haste([tras, yb, s * 0.17], [tras - 0.02, 0.05, s * 0.2], 0.008, 6));
        arame.push(haste([frente(yb) - 0.04, yb, s * 0.16], [frente(yb) - 0.06, 0.05, s * 0.16], 0.008, 6));
        arame.push(haste([tras - 0.02, 0.05, s * 0.2], [frente(yb) - 0.06, 0.05, s * 0.16], 0.008, 6));
        arame.push(haste([tras, ya, s * meia(ya)], [tras - 0.08, ya + 0.1, s * meia(ya)], 0.007, 6));
    }
    const rodas = [];
    for (const [x, z] of [[tras - 0.02, -0.2], [tras - 0.02, 0.2], [frente(yb) - 0.06, -0.16], [frente(yb) - 0.06, 0.16]]) {
        rodas.push(mover(girar(cilindro(0.04, 0.04, 0.022, 10), "x", Math.PI / 2), x, 0.04, z));
    }
    const alca = [haste([tras - 0.08, ya + 0.1, -meia(ya) - 0.02], [tras - 0.08, ya + 0.1, meia(ya) + 0.02], 0.013, 10)];
    return [{ material: "arame", geo: arame }, { material: "borracha", geo: rodas }, { material: "alca", geo: alca }];
}

function loja() {
    const L = 1.1, A = 0.86, P = 0.5;
    const parede = [mover(caixa(L, A, P, 0.01), 0, A / 2, 0)];
    parede.push(mover(caixa(L + 0.06, 0.05, P + 0.06, 0.01), 0, A + 0.025, 0)); // platibanda
    const placa = [mover(caixa(0.62, 0.13, 0.03), 0, A - 0.04, P / 2 + 0.02)];
    const vidro = [mover(caixa(0.4, 0.34, 0.02), -0.25, 0.36, P / 2 + 0.005)];
    const porta = [mover(caixa(0.24, 0.5, 0.025), 0.28, 0.25, P / 2 + 0.006)];
    const moldura = [];
    moldura.push(mover(caixa(0.44, 0.025, 0.04), -0.25, 0.18, P / 2 + 0.01));
    moldura.push(mover(caixa(0.44, 0.025, 0.04), -0.25, 0.54, P / 2 + 0.01));
    // toldo listrado inclinado
    const toldoA = [];
    const toldoB = [];
    const listras = 9;
    const larguraListra = (L + 0.04) / listras;
    for (let i = 0; i < listras; i += 1) {
        const g = caixa(larguraListra + 0.001, 0.012, 0.26);
        girar(g, "x", 0.42);
        mover(g, -(L + 0.04) / 2 + larguraListra * (i + 0.5), 0.68, P / 2 + 0.12);
        (i % 2 === 0 ? toldoA : toldoB).push(g);
        // babado
        const b = mover(caixa(larguraListra + 0.001, 0.05, 0.01), -(L + 0.04) / 2 + larguraListra * (i + 0.5), 0.6, P / 2 + 0.235);
        (i % 2 === 0 ? toldoA : toldoB).push(b);
    }
    return [
        { material: "parede", geo: parede },
        { material: "placa", geo: placa },
        { material: "vidro", geo: vidro },
        { material: "porta", geo: porta },
        { material: "aco-escuro", geo: moldura },
        { material: "toldo-a", geo: toldoA },
        { material: "toldo-b", geo: toldoB }
    ];
}

function pino() {
    const perfil = [[0, 0]];
    for (let i = 1; i <= 16; i += 1) {
        const t = i / 16; // da ponta ao topo
        const y = t * 0.16;
        const r = t < 0.55 ? 0.055 * Math.pow(t / 0.55, 0.9) * Math.sin((t / 0.55) * Math.PI / 2) : 0.055 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.45, 2)) ) * 1.0;
        perfil.push([Math.max(r, i === 16 ? 0 : 0.0005), y]);
    }
    const corpo = torno(perfil, 20);
    const centro = mover(limpar(new THREE.SphereGeometry(0.022, 10, 7)), 0, 0.095, 0.035);
    return [{ material: "pino", geo: [corpo] }, { material: "pino-centro", geo: [centro] }];
}

const KITS = {
    "churrasco.glb": {
        "churrasqueira": churrasqueira,
        "espeto-picanha": espetoPicanha,
        "espeto-linguica": espetoLinguica,
        "espeto-pao-de-alho": espetoPaoDeAlho,
        "espeto-coracao": espetoCoracao,
        "queijo-coalho": queijoCoalho,
        "carvao-1": () => pedacoCarvao(3),
        "carvao-2": () => pedacoCarvao(5),
        "carvao-3": () => pedacoCarvao(8),
        "prato": prato
    },
    "mercado.glb": {
        "lata": lata,
        "long-neck": longNeck,
        "garrafa-refrigerante": () => garrafaPet(0.33, 0.052, "refrigerante", "tampa"),
        "garrafa-agua": () => garrafaPet(0.3, 0.045, "pet", "tampa-clara"),
        "gelo": cuboGelo,
        "saco-carvao": sacoCarvao,
        "carrinho": carrinho,
        "loja": loja,
        "pino": pino
    }
};

// ---------------------------------------------------------------- gravador GLB
function linear(hex) {
    const c = new THREE.Color(hex); // Three converte sRGB -> linear ao ler hex
    return [c.r, c.g, c.b].map((v) => Number(v.toFixed(5)));
}

function montarGlb(modelos) {
    const json = {
        asset: { version: "2.0", generator: "ChurrasPlan gerar-modelos.mjs (three 0.187.0)" },
        extensionsUsed: ["KHR_mesh_quantization"],
        extensionsRequired: ["KHR_mesh_quantization"],
        scene: 0,
        scenes: [{ nodes: [] }],
        nodes: [],
        meshes: [],
        materials: [],
        accessors: [],
        bufferViews: [],
        buffers: [{ byteLength: 0 }]
    };
    const partes = [];
    let tamanho = 0;
    const indiceMaterial = new Map();
    const extensoes = new Set(["KHR_mesh_quantization"]);

    function anexar(bytes, alvo, passo) {
        while (tamanho % 4 !== 0) {
            partes.push(new Uint8Array(1));
            tamanho += 1;
        }
        const vista = { buffer: 0, byteOffset: tamanho, byteLength: bytes.byteLength, target: alvo };
        if (passo) vista.byteStride = passo;
        partes.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
        tamanho += bytes.byteLength;
        json.bufferViews.push(vista);
        return json.bufferViews.length - 1;
    }

    function material(nome) {
        if (indiceMaterial.has(nome)) return indiceMaterial.get(nome);
        const m = MATERIAIS[nome];
        if (!m) throw new Error(`Material desconhecido: ${nome}`);
        const saida = {
            name: nome,
            pbrMetallicRoughness: {
                baseColorFactor: [...linear(m.cor), m.alfa ?? 1],
                metallicFactor: m.metal,
                roughnessFactor: m.aspereza
            }
        };
        if (m.alfa !== undefined) saida.alphaMode = "BLEND";
        if (m.emissivo) {
            saida.emissiveFactor = linear(m.emissivo);
            if (m.intensidade && m.intensidade !== 1) {
                saida.extensions = { ...(saida.extensions || {}), KHR_materials_emissive_strength: { emissiveStrength: m.intensidade } };
                extensoes.add("KHR_materials_emissive_strength");
            }
        }
        if (m.verniz) {
            saida.extensions = { ...(saida.extensions || {}), KHR_materials_clearcoat: { clearcoatFactor: m.verniz, clearcoatRoughnessFactor: 0.25 } };
            extensoes.add("KHR_materials_clearcoat");
        }
        json.materials.push(saida);
        indiceMaterial.set(nome, json.materials.length - 1);
        return json.materials.length - 1;
    }

    for (const [nome, desenhar] of Object.entries(modelos)) {
        const pecas = desenhar();
        if (DETALHE) {
            for (const p of pecas) {
                const v = p.geo.reduce((soma, g) => soma + g.attributes.position.count, 0);
                console.log(`  ${nome}/${p.material}: ${p.geo.length} peças, ${v} vértices`);
            }
        }
        // Funde as peças de cada material numa primitiva
        const grupos = pecas.map((p) => ({ material: p.material, geo: mergeGeometries(p.geo, false) }));
        for (const g of grupos) {
            if (!g.geo) throw new Error(`Falha ao fundir ${nome}/${g.material}`);
        }
        // Caixa comum do modelo: a quantização usa o mesmo centro e a mesma escala
        const caixaModelo = new THREE.Box3();
        for (const g of grupos) {
            g.geo.computeBoundingBox();
            caixaModelo.union(g.geo.boundingBox);
        }
        const centro = caixaModelo.getCenter(new THREE.Vector3());
        const tamanhoCaixa = caixaModelo.getSize(new THREE.Vector3());
        const escala = Math.max(tamanhoCaixa.x, tamanhoCaixa.y, tamanhoCaixa.z) / 2 || 1;

        const primitivas = [];
        for (const g of grupos) {
            const pos = g.geo.attributes.position;
            const nor = g.geo.attributes.normal;
            const n = pos.count;
            if (n > 65535) throw new Error(`${nome}/${g.material}: vértices demais para uint16 (${n})`);
            const qPos = new Int16Array(n * 4); // passo de 8 bytes (alinhamento de 4)
            const qNor = new Int8Array(n * 4);
            const min = [32767, 32767, 32767];
            const max = [-32767, -32767, -32767];
            for (let i = 0; i < n; i += 1) {
                const q = [
                    Math.round(((pos.getX(i) - centro.x) / escala) * 32767),
                    Math.round(((pos.getY(i) - centro.y) / escala) * 32767),
                    Math.round(((pos.getZ(i) - centro.z) / escala) * 32767)
                ];
                for (let k = 0; k < 3; k += 1) {
                    q[k] = Math.max(-32767, Math.min(32767, q[k]));
                    qPos[i * 4 + k] = q[k];
                    if (q[k] < min[k]) min[k] = q[k];
                    if (q[k] > max[k]) max[k] = q[k];
                }
                const v = new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)).normalize();
                qNor[i * 4] = Math.round(v.x * 127);
                qNor[i * 4 + 1] = Math.round(v.y * 127);
                qNor[i * 4 + 2] = Math.round(v.z * 127);
            }
            const indices = n < 256 ? Uint8Array.from(g.geo.index.array) : Uint16Array.from(g.geo.index.array);

            const vPos = anexar(qPos, 34962, 8);
            json.accessors.push({ bufferView: vPos, componentType: 5122, normalized: true, count: n, type: "VEC3", min, max });
            const aPos = json.accessors.length - 1;
            const vNor = anexar(qNor, 34962, 4);
            json.accessors.push({ bufferView: vNor, componentType: 5120, normalized: true, count: n, type: "VEC3" });
            const aNor = json.accessors.length - 1;
            const vIdx = anexar(indices, 34963);
            json.accessors.push({ bufferView: vIdx, componentType: n < 256 ? 5121 : 5123, count: indices.length, type: "SCALAR" });
            const aIdx = json.accessors.length - 1;
            primitivas.push({ attributes: { POSITION: aPos, NORMAL: aNor }, indices: aIdx, material: material(g.material), mode: 4 });
        }
        json.meshes.push({ name: nome, primitives: primitivas });
        // Nó da malha com a desquantização; nó pai com o nome do modelo
        json.nodes.push({
            name: `${nome}-malha`,
            mesh: json.meshes.length - 1,
            translation: [centro.x, centro.y, centro.z].map((v) => Number(v.toFixed(6))),
            scale: [escala, escala, escala].map((v) => Number(v.toFixed(6)))
        });
        const filho = json.nodes.length - 1;
        json.nodes.push({ name: nome, children: [filho] });
        json.scenes[0].nodes.push(json.nodes.length - 1);
    }

    json.extensionsUsed = [...extensoes].sort();
    while (tamanho % 4 !== 0) {
        partes.push(new Uint8Array(1));
        tamanho += 1;
    }
    json.buffers[0].byteLength = tamanho;

    let texto = JSON.stringify(json);
    while (Buffer.byteLength(texto) % 4 !== 0) texto += " ";
    const blocoJson = Buffer.from(texto);
    const blocoBin = Buffer.concat(partes.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
    const total = 12 + 8 + blocoJson.length + 8 + blocoBin.length;
    const cabeca = Buffer.alloc(12);
    cabeca.writeUInt32LE(0x46546c67, 0); // "glTF"
    cabeca.writeUInt32LE(2, 4);
    cabeca.writeUInt32LE(total, 8);
    const cabecaJson = Buffer.alloc(8);
    cabecaJson.writeUInt32LE(blocoJson.length, 0);
    cabecaJson.writeUInt32LE(0x4e4f534a, 4); // "JSON"
    const cabecaBin = Buffer.alloc(8);
    cabecaBin.writeUInt32LE(blocoBin.length, 0);
    cabecaBin.writeUInt32LE(0x004e4942, 4); // "BIN\0"
    return {
        bytes: Buffer.concat([cabeca, cabecaJson, blocoJson, cabecaBin, blocoBin]),
        vertices: json.accessors.filter((a) => a.type === "VEC3" && a.componentType === 5122).reduce((s, a) => s + a.count, 0)
    };
}

// ---------------------------------------------------------------- execução
async function principal() {
    await mkdir(DESTINO, { recursive: true });
    let divergencias = 0;
    for (const [arquivo, modelos] of Object.entries(KITS)) {
        const { bytes, vertices } = montarGlb(modelos);
        const caminho = join(DESTINO, arquivo);
        const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
        if (VERIFICAR) {
            let atual = null;
            try {
                atual = await readFile(caminho);
            } catch {
                atual = null;
            }
            if (!atual || !atual.equals(bytes)) {
                divergencias += 1;
                console.error(`DIVERGE ${arquivo}: o arquivo gravado não é o que o código gera (rode npm run modelos)`);
            } else {
                console.log(`ok ${arquivo} ${bytes.length} bytes, ${vertices} vértices, sha256 ${hash}`);
            }
            continue;
        }
        await writeFile(caminho, bytes);
        console.log(`gravado ${arquivo}: ${bytes.length} bytes, ${vertices} vértices, sha256 ${hash}, modelos: ${Object.keys(modelos).join(", ")}`);
    }
    if (divergencias) process.exit(1);
}

principal().catch((erro) => {
    console.error(erro);
    process.exit(1);
});
