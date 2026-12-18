/**
 * preparar-reais.mjs — monta os kits de modelos reais da home na pasta
 * "destino" de modelos-reais.json (FrontEnd/assets/3d/v<n>/). A pasta tem a
 * versão no nome porque é servida como imutável: kit novo, versão nova.
 *
 * Os modelos são escaneamentos e modelagens de objetos de verdade publicados
 * no Sketchfab com licença CC BY 4.0 e espelhados no conjunto Objaverse
 * (Hugging Face). Para cada um, o script:
 *   1. baixa o arquivo original para .fontes/ (fora do Git) e confere o SHA-256;
 *   2. recorta o que não é o objeto (tábua, chão), quando o manifesto pede;
 *   3. reduz a malha (meshoptimizer), recalcula normais e põe o objeto em
 *      metros, centrado, com a base em y = 0;
 *   4. regrava as texturas em WebP no tamanho do manifesto, só com os mapas
 *      que aparecem na tela;
 *   5. quantiza a geometria (KHR_mesh_quantization).
 * Depois junta os modelos em kits (um arquivo por momento da página), com a
 * loja e o pino desenhados copiados do kit v1.
 *
 * Os modelos da seção "blender" do manifesto (tábua, prato e gelo) não vêm do
 * Objaverse: são feitos por scripts/3d/blender/modelar.py e os .glb gerados
 * ficam versionados em scripts/3d/blender/. Passam pelas mesmas etapas 3 a 5,
 * depois de conferido o SHA-256.
 *
 * Sem decodificador: a CSP do site não permite WebAssembly, então Draco,
 * Meshopt e KTX2 ficam de fora. O GLTFLoader lê KHR_mesh_quantization e
 * EXT_texture_webp direto.
 *
 * As texturas ficam em arquivos .webp ao lado do .glb (o GLB aponta para eles
 * por uri). Embutidas, o GLTFLoader as abriria por endereços blob: com fetch,
 * e a CSP (connect-src) não permite blob:; separadas, vêm do próprio site.
 *
 * Uso (em scripts/3d, depois de npm ci):
 *   node preparar-reais.mjs              baixa o que faltar e grava os kits
 *   node preparar-reais.mjs --verificar  refaz os kits na memória e confere,
 *                                        byte a byte, com os arquivos gravados
 *                                        (precisa das fontes; não roda no CI)
 *   node preparar-reais.mjs --so-modelo churrasqueira
 *                                        grava só esse modelo em .fontes/saida/
 *                                        (para conferir ajustes)
 *
 * A rede só é usada para baixar as fontes. Se o download falhar, o erro diz
 * qual endereço baixar e onde gravar.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, Format, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMeshQuantization } from "@gltf-transform/extensions";
import {
    center,
    clearNodeTransform,
    dedup,
    flatten,
    getBounds,
    join as juntar,
    mergeDocuments,
    metalRough,
    prune,
    quantize,
    simplify,
    textureCompress,
    transformMesh,
    unpartition,
    weld
} from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..");
const FONTES = join(AQUI, ".fontes");
const manifesto = JSON.parse(await readFile(join(AQUI, "modelos-reais.json"), "utf8"));
const DESTINO = join(RAIZ, manifesto.destino);
const VERIFICAR = process.argv.includes("--verificar");
const SO_MODELO = process.argv.includes("--so-modelo") ? process.argv[process.argv.indexOf("--so-modelo") + 1] : null;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "sharp": sharp });

// Extensões que os originais trazem e que o site não usa: a luz da cena
// substitui o "sem luz" dos escaneamentos, e o verniz não aparece no tamanho
// em que os objetos são vistos.
const EXTENSOES_DESCARTADAS = ["KHR_materials_unlit", "KHR_materials_clearcoat", "KHR_materials_specular", "KHR_materials_ior", "KHR_texture_transform"];

// ---------------------------------------------------------------- fontes
// Só se baixa do espelho do Objaverse, por caminho no formato dele; o nome do
// arquivo é o uid do modelo. Assim o manifesto não consegue apontar o script
// para outro endereço.
const ORIGEM_FONTES = "https://huggingface.co/datasets/allenai/objaverse/resolve/main/";
const ARQUIVO_FONTE = /^glbs\/\d{3}-\d{3}\/([0-9a-f]{32})\.glb$/;

function conferirHash(nome, bytes, esperado, origem) {
    const hash = createHash("sha256").update(bytes).digest("hex");
    if (hash !== esperado) throw new Error(`${nome}: SHA-256 de ${origem} é ${hash}, o manifesto diz ${esperado}`);
}

// Baixa para a memória e só grava depois de conferir o SHA-256. A gravação é
// exclusiva (flag "wx"): se outro processo criou o arquivo no meio tempo, o
// script para em vez de sobrescrever.
async function baixar(nome, cfg, caminho) {
    if (manifesto.fonte !== ORIGEM_FONTES) throw new Error(`modelos-reais.json: "fonte" precisa ser ${ORIGEM_FONTES}`);
    const formato = ARQUIVO_FONTE.exec(cfg.arquivo);
    if (!formato || formato[1] !== cfg.uid) throw new Error(`${nome}: "arquivo" fora do formato glbs/NNN-NNN/<uid>.glb`);
    const url = new URL(cfg.arquivo, ORIGEM_FONTES).href;
    let resposta;
    try {
        resposta = await fetch(url, { signal: AbortSignal.timeout(120000) });
    } catch (erro) {
        throw new Error(`${nome}: falha ao baixar ${url} (${erro.message}). Baixe o arquivo e grave em ${caminho}.`);
    }
    if (!resposta.ok) throw new Error(`${nome}: ${url} respondeu ${resposta.status}. Baixe o arquivo e grave em ${caminho}.`);
    const bytes = Buffer.from(await resposta.arrayBuffer());
    conferirHash(nome, bytes, cfg.sha256, url);
    await writeFile(caminho, bytes, { flag: "wx" });
    return bytes;
}

// Modelos feitos no Blender: só arquivos .glb da pasta scripts/3d/blender
const ARQUIVO_BLENDER = /^scripts\/3d\/blender\/[a-z-]+\.glb$/;

async function fonteBlender(nome, cfg) {
    if (!ARQUIVO_BLENDER.test(cfg.arquivo)) throw new Error(`${nome}: "arquivo" fora de scripts/3d/blender/<nome>.glb`);
    const caminho = join(RAIZ, cfg.arquivo);
    conferirHash(nome, await readFile(caminho), cfg.sha256, caminho);
    return caminho;
}

async function baixarFonte(nome, cfg) {
    await mkdir(FONTES, { recursive: true });
    const caminho = join(FONTES, `${cfg.uid}.glb`);
    let bytes;
    try {
        bytes = await readFile(caminho);
    } catch (erro) {
        if (erro.code !== "ENOENT") throw erro;
        bytes = await baixar(nome, cfg, caminho);
    }
    conferirHash(nome, bytes, cfg.sha256, caminho);
    return caminho;
}

// ---------------------------------------------------------------- etapas
function contarTriangulos(doc) {
    let total = 0;
    for (const malha of doc.getRoot().listMeshes()) {
        for (const p of malha.listPrimitives()) {
            const indices = p.getIndices();
            total += (indices ? indices.getCount() : p.getAttribute("POSITION").getCount()) / 3;
        }
    }
    return Math.round(total);
}

// Mantém só os triângulos com o centro dentro da caixa (unidades do original,
// depois de aplicar as transformações dos nós)
function recortar(doc, { min, max }) {
    for (const malha of doc.getRoot().listMeshes()) {
        for (const p of malha.listPrimitives()) {
            const posicao = p.getAttribute("POSITION");
            const indices = p.getIndices();
            const n = indices ? indices.getCount() : posicao.getCount();
            const manter = [];
            const a = [];
            const b = [];
            const c = [];
            for (let i = 0; i < n; i += 3) {
                const ia = indices ? indices.getScalar(i) : i;
                const ib = indices ? indices.getScalar(i + 1) : i + 1;
                const ic = indices ? indices.getScalar(i + 2) : i + 2;
                posicao.getElement(ia, a);
                posicao.getElement(ib, b);
                posicao.getElement(ic, c);
                let dentro = true;
                for (let k = 0; k < 3; k += 1) {
                    const centro = (a[k] + b[k] + c[k]) / 3;
                    if (centro < min[k] || centro > max[k]) dentro = false;
                }
                if (dentro) manter.push(ia, ib, ic);
            }
            const Tipo = posicao.getCount() > 65535 ? Uint32Array : Uint16Array;
            const novos = doc.createAccessor().setType("SCALAR").setArray(new Tipo(manter)).setBuffer(posicao.getBuffer());
            p.setIndices(novos);
            if (indices && indices.listParents().length <= 1) indices.dispose();
        }
    }
}

function limparMateriais(doc, nome, cfg) {
    const mapas = new Set(cfg.mapas || ["base"]);
    const materiais = doc.getRoot().listMaterials();
    materiais.forEach((m, i) => {
        m.setName(materiais.length === 1 ? nome : `${nome}-${i + 1}`);
        if (!mapas.has("base")) m.setBaseColorTexture(null);
        if (!mapas.has("normal")) m.setNormalTexture(null);
        if (!mapas.has("oclusao")) m.setOcclusionTexture(null);
        m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
        if (!mapas.has("mr")) {
            // Sem o mapa, o fator vale para o objeto inteiro: metal 1 viraria espelho
            m.setMetallicRoughnessTexture(null);
            m.setMetallicFactor(cfg.metal ?? 0);
            m.setRoughnessFactor(cfg.aspereza ?? 0.8);
        }
        if (cfg.cor) {
            const hex = cfg.cor.replace("#", "");
            const linear = [0, 2, 4].map((k) => {
                const v = parseInt(hex.slice(k, k + 2), 16) / 255;
                return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            });
            m.setBaseColorFactor([...linear, 1]);
        }
        m.setAlphaMode("OPAQUE").setDoubleSided(false);
    });
    for (const ext of doc.getRoot().listExtensionsUsed()) {
        if (EXTENSOES_DESCARTADAS.includes(ext.extensionName)) ext.dispose();
    }
    if (!mapas.has("base")) {
        for (const malha of doc.getRoot().listMeshes()) {
            for (const p of malha.listPrimitives()) {
                for (const semantica of p.listSemantics()) {
                    if (semantica.startsWith("TEXCOORD_") || semantica.startsWith("COLOR_")) p.setAttribute(semantica, null);
                }
            }
        }
    }
    for (const malha of doc.getRoot().listMeshes()) {
        for (const p of malha.listPrimitives()) {
            // Escaneamentos: as normais do original separam cada face e impedem
            // a redução, então são refeitas depois dela (suavizarNormais).
            // Modelos feitos à mão mantêm as normais, com as quinas.
            if (cfg.normais !== "originais") p.setAttribute("NORMAL", null);
            p.setAttribute("TANGENT", null);
            for (const semantica of p.listSemantics()) {
                if (semantica.startsWith("TEXCOORD_") && semantica !== "TEXCOORD_0") p.setAttribute(semantica, null);
                if (semantica.startsWith("COLOR_") || semantica.startsWith("JOINTS_") || semantica.startsWith("WEIGHTS_")) p.setAttribute(semantica, null);
            }
        }
    }
}

// Normais suaves pela média das faces que tocam cada posição (inclusive nas
// costuras de textura, onde o vértice é repetido com outra coordenada UV)
function suavizarNormais(doc) {
    for (const malha of doc.getRoot().listMeshes()) {
        for (const p of malha.listPrimitives()) {
            if (p.getAttribute("NORMAL")) continue;
            const posicao = p.getAttribute("POSITION");
            const indices = p.getIndices();
            const nv = posicao.getCount();
            const chave = new Array(nv);
            const somas = new Map();
            const v = [];
            for (let i = 0; i < nv; i += 1) {
                posicao.getElement(i, v);
                chave[i] = v.map((x) => Math.round(x * 1e5)).join(",");
                if (!somas.has(chave[i])) somas.set(chave[i], [0, 0, 0]);
            }
            const n = indices ? indices.getCount() : nv;
            const a = [];
            const b = [];
            const c = [];
            for (let i = 0; i < n; i += 3) {
                const ids = indices ? [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)] : [i, i + 1, i + 2];
                posicao.getElement(ids[0], a);
                posicao.getElement(ids[1], b);
                posicao.getElement(ids[2], c);
                const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
                const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
                // Produto vetorial: direção da face, com peso pela área
                const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
                for (const id of ids) {
                    const s = somas.get(chave[id]);
                    s[0] += f[0];
                    s[1] += f[1];
                    s[2] += f[2];
                }
            }
            const normais = new Float32Array(nv * 3);
            for (let i = 0; i < nv; i += 1) {
                const s = somas.get(chave[i]);
                const comprimento = Math.hypot(s[0], s[1], s[2]) || 1;
                normais.set([s[0] / comprimento, s[1] / comprimento, s[2] / comprimento], i * 3);
            }
            p.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(normais).setBuffer(posicao.getBuffer()));
        }
    }
}

// Pinta retângulos de uma textura (frações da imagem): "base" é a cor, "mr" o
// mapa de aspereza (verde) e metal (azul). Usado para trocar o rótulo de marca
// fictícia da lata por uma pintura lisa, com brilho de alumínio.
async function pintar(doc, areas) {
    for (const material of doc.getRoot().listMaterials()) {
        for (const mapa of ["base", "mr"]) {
            const textura = mapa === "base" ? material.getBaseColorTexture() : material.getMetallicRoughnessTexture();
            const desta = areas.filter((a) => (a.mapa || "base") === mapa);
            if (!textura || !desta.length) continue;
            const [largura, altura] = textura.getSize();
            const retangulos = desta.map(({ retangulo: [x0, y0, x1, y1], cor }) =>
                `<rect x="${Math.round(x0 * largura)}" y="${Math.round(y0 * altura)}" width="${Math.round((x1 - x0) * largura)}" height="${Math.round((y1 - y0) * altura)}" fill="${cor}"/>`).join("");
            const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}">${retangulos}</svg>`);
            const imagem = await sharp(Buffer.from(textura.getImage())).composite([{ input: svg }]).png().toBuffer();
            textura.setImage(new Uint8Array(imagem)).setMimeType("image/png");
        }
    }
}

function matrizEscala(s) {
    return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
}

function matrizGiro([x, y, z]) {
    const cx = Math.cos(x);
    const sx = Math.sin(x);
    const cy = Math.cos(y);
    const sy = Math.sin(y);
    const cz = Math.cos(z);
    const sz = Math.sin(z);
    // R = Rz * Ry * Rx, em colunas (como o glTF)
    return [
        cz * cy, sz * cy, -sy, 0,
        cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, 0,
        cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx, 0,
        0, 0, 0, 1
    ];
}

function medir(doc, { eixo, metros }) {
    const caixa = getBounds(doc.getRoot().listScenes()[0]);
    const tamanho = caixa.max.map((v, i) => v - caixa.min[i]);
    const atual = eixo === "maior" ? Math.max(...tamanho) : tamanho[{ x: 0, y: 1, z: 2 }[eixo]];
    if (!(atual > 0)) throw new Error("modelo sem tamanho");
    return metros / atual;
}

export async function prepararModelo(nome, cfg, caminho) {
    const doc = await io.read(caminho);
    const raizDoc = doc.getRoot();
    if (raizDoc.listExtensionsUsed().some((e) => e.extensionName === "KHR_materials_pbrSpecularGlossiness")) {
        await doc.transform(metalRough());
    }
    // Uma cena, objetos na raiz, transformações aplicadas na geometria
    await doc.transform(flatten());
    for (const no of raizDoc.listNodes()) if (no.getMesh()) clearNodeTransform(no);
    limparMateriais(doc, nome, cfg);
    if (cfg.recorte) recortar(doc, cfg.recorte);
    const transformacoes = [juntar({ keepNamed: false }), weld()];
    if (cfg.simplificar) transformacoes.push(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.simplificar.razao, error: cfg.simplificar.erro }));
    await doc.transform(...transformacoes);
    suavizarNormais(doc);
    if (cfg.giro) for (const malha of raizDoc.listMeshes()) transformMesh(malha, matrizGiro(cfg.giro));
    const escala = medir(doc, cfg.medida);
    for (const malha of raizDoc.listMeshes()) transformMesh(malha, matrizEscala(escala));
    await doc.transform(center({ pivot: "below" }), prune(), dedup());
    if (cfg.pintar) await pintar(doc, cfg.pintar);
    if (raizDoc.listTextures().length) {
        // Cor no tamanho do manifesto; os mapas de relevo e de brilho, que
        // pesam menos no que se vê, na metade
        const cor = cfg.textura || 512;
        const detalhe = cfg.texturaDetalhe || Math.max(128, cor / 2);
        const qualidade = cfg.qualidade || 78;
        await doc.transform(
            textureCompress({ encoder: sharp, targetFormat: "webp", slots: /^baseColor/, resize: [cor, cor], quality: qualidade }),
            textureCompress({ encoder: sharp, targetFormat: "webp", slots: /^(normal|metallicRoughness|occlusion)/, resize: [detalhe, detalhe], quality: qualidade })
        );
    }
    await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14 }), prune());
    for (const ext of raizDoc.listExtensionsUsed()) {
        if (EXTENSOES_DESCARTADAS.includes(ext.extensionName)) ext.dispose();
    }

    // Um nó raiz com o nome do modelo: é por ele que a cena encontra o objeto
    const cena = raizDoc.listScenes()[0];
    const raiz = doc.createNode(nome);
    for (const filho of cena.listChildren()) {
        cena.removeChild(filho);
        raiz.addChild(filho);
    }
    cena.addChild(raiz);
    return doc;
}

async function desenhado(nome, arquivo) {
    const doc = await io.read(join(RAIZ, "FrontEnd", "assets", "3d", arquivo));
    const cena = doc.getRoot().listScenes()[0];
    for (const no of cena.listChildren()) if (no.getName() !== nome) no.dispose();
    if (!cena.listChildren().length) throw new Error(`${arquivo} não tem o modelo ${nome}`);
    await doc.transform(prune());
    return doc;
}

async function montarKit(arquivo, nomes, preparados) {
    const kit = new Document();
    kit.createBuffer();
    const cena = kit.createScene(arquivo.replace(".glb", ""));
    kit.getRoot().setDefaultScene(cena);
    for (const nome of nomes) {
        const fonte = preparados.get(nome);
        const mapa = mergeDocuments(kit, fonte);
        for (const outra of fonte.getRoot().listScenes()) {
            const copia = mapa.get(outra);
            for (const no of copia.listChildren()) {
                copia.removeChild(no);
                cena.addChild(no);
            }
            copia.dispose();
        }
    }
    kit.createExtension(KHRMeshQuantization).setRequired(true);
    if (kit.getRoot().listTextures().length) kit.createExtension(EXTTextureWebP).setRequired(true);
    for (const ext of kit.getRoot().listExtensionsUsed()) {
        // Verniz: só nos modelos desenhados do kit v1 (pino), lido sem decodificador
        if (!["KHR_mesh_quantization", "EXT_texture_webp", "KHR_materials_clearcoat"].includes(ext.extensionName)) {
            throw new Error(`${arquivo}: extensão inesperada ${ext.extensionName}`);
        }
    }
    await kit.transform(unpartition(), dedup({ keepUniqueNames: true }), prune());
    const raizes = cena.listChildren().map((n) => n.getName());
    if (raizes.join() !== nomes.join()) throw new Error(`${arquivo}: modelos ${raizes} diferentes de ${nomes}`);
    return kit;
}

// GLB com a geometria no bloco binário e as texturas em arquivos ao lado
async function gravarKit(arquivo, kit) {
    const base = arquivo.replace(/\.glb$/, "");
    kit.getRoot().listTextures().forEach((t, i) => t.setURI(`${base}-${i + 1}.webp`));
    const { json, resources } = await io.writeJSON(kit, { format: Format.GLTF, basename: base });
    const bin = resources[`${base}.bin`];
    if (!bin || json.buffers.length !== 1) throw new Error(`${arquivo}: esperava um buffer`);
    delete json.buffers[0].uri;
    const alinhar = (bytes, preenchimento) => {
        const resto = (4 - (bytes.length % 4)) % 4;
        return Buffer.concat([Buffer.from(bytes), Buffer.alloc(resto, preenchimento)]);
    };
    const blocoJson = alinhar(Buffer.from(JSON.stringify(json)), 0x20);
    const blocoBin = alinhar(bin, 0);
    const cabecalho = Buffer.alloc(12);
    cabecalho.write("glTF", 0, "ascii");
    cabecalho.writeUInt32LE(2, 4);
    cabecalho.writeUInt32LE(12 + 8 + blocoJson.length + 8 + blocoBin.length, 8);
    const pedaco = (tipo, dados) => {
        const c = Buffer.alloc(8);
        c.writeUInt32LE(dados.length, 0);
        c.write(tipo, 4, "ascii");
        return Buffer.concat([c, dados]);
    };
    const glb = Buffer.concat([cabecalho, pedaco("JSON", blocoJson), pedaco("BIN\0", blocoBin)]);
    // O kit inteiro (GLB e cada textura ao lado) comparado byte a byte com o
    // que está na pasta: nomes que faltam, sobram ou diferem
    const esperados = new Map([[arquivo, glb], ...Object.entries(resources).filter(([nome]) => nome.endsWith(".webp"))]);
    const gravados = (await readdir(DESTINO)).filter((nome) => nome === arquivo || (nome.startsWith(`${base}-`) && nome.endsWith(".webp")));
    const diferentes = gravados.filter((nome) => !esperados.has(nome));
    for (const [nome, dados] of esperados) {
        if (!existsSync(join(DESTINO, nome)) || !Buffer.from(dados).equals(await readFile(join(DESTINO, nome)))) diferentes.push(nome);
    }
    if (VERIFICAR) {
        if (diferentes.length) throw new Error(`${diferentes.join(", ")} difere(m) do que preparar-reais.mjs gera: rode npm run reais`);
        return { glb: glb.length, texturas: [...esperados.values()].reduce((t, d) => t + d.length, 0) - glb.length };
    }
    // A pasta do kit é servida como imutável (cache de um ano no vercel.json
    // e cache-first no service worker): um kit já gravado nunca muda no lugar,
    // nem só numa textura
    if (existsSync(join(DESTINO, arquivo)) && diferentes.length) {
        throw new Error(`${manifesto.destino}/${arquivo} já existe e ${diferentes.join(", ")} mudaria(m), mas quem já visitou o site guarda essa pasta por um ano. Mude "destino" em modelos-reais.json para a próxima versão (e o caminho dos kits em js/3d/cenas/home.js); se a pasta ainda não foi publicada, apague-a antes.`);
    }
    // Texturas antigas deste kit saem antes das novas entrarem
    for (const nome of await readdir(DESTINO)) {
        if (nome.startsWith(`${base}-`) && nome.endsWith(".webp")) await rm(join(DESTINO, nome));
    }
    await writeFile(join(DESTINO, arquivo), glb);
    let texturas = 0;
    for (const [nome, dados] of Object.entries(resources)) {
        if (!nome.endsWith(".webp")) continue;
        await writeFile(join(DESTINO, nome), dados);
        texturas += dados.length;
    }
    return { glb: glb.length, texturas };
}

// ---------------------------------------------------------------- principal
await MeshoptSimplifier.ready;
const preparados = new Map();
const nomes = SO_MODELO ? [SO_MODELO] : Object.values(manifesto.kits).flat();
for (const nome of nomes) {
    if (manifesto.desenhados[nome]) {
        preparados.set(nome, await desenhado(nome, manifesto.desenhados[nome]));
        continue;
    }
    const doBlender = manifesto.blender && Object.hasOwn(manifesto.blender, nome) ? manifesto.blender[nome] : null;
    const cfg = doBlender || manifesto.modelos[nome];
    if (!cfg) throw new Error(`${nome} não está em modelos-reais.json`);
    const caminho = doBlender ? await fonteBlender(nome, cfg) : await baixarFonte(nome, cfg);
    const doc = await prepararModelo(nome, cfg, caminho);
    preparados.set(nome, doc);
    const caixa = getBounds(doc.getRoot().listScenes()[0]);
    const peso = (await io.writeBinary(doc)).length;
    console.log(`${nome}: ${contarTriangulos(doc)} triângulos, ${doc.getRoot().listTextures().length} texturas, ${(peso / 1024).toFixed(0)} KB, ${caixa.max.map((v, i) => (v - caixa.min[i]).toFixed(3)).join(" x ")} m, extensões ${doc.getRoot().listExtensionsUsed().map((e) => e.extensionName).join(" ") || "-"}`);
}

if (SO_MODELO) {
    const saida = join(FONTES, "saida");
    await mkdir(saida, { recursive: true });
    await io.write(join(saida, `${SO_MODELO}.glb`), preparados.get(SO_MODELO));
    console.log(`gravado ${join(saida, SO_MODELO + ".glb")}`);
} else {
    await mkdir(DESTINO, { recursive: true });
    for (const [arquivo, lista] of Object.entries(manifesto.kits)) {
        const kit = await montarKit(arquivo, lista, preparados);
        const { glb, texturas } = await gravarKit(arquivo, kit);
        console.log(`${VERIFICAR ? "ok " : ""}${arquivo}: ${(glb / 1024).toFixed(0)} KB de geometria, ${kit.getRoot().listTextures().length} texturas com ${(texturas / 1024).toFixed(0)} KB, ${contarTriangulos(kit)} triângulos`);
    }
}
