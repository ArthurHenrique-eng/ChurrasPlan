/**
 * construir-vendor.mjs — gera o recorte do Three.js hospedado pelo site.
 *
 * O site não usa CDN para o 3D: o arquivo fica em
 * FrontEnd/vendor/three-<versão>/three.min.js, servido pelo próprio domínio
 * (a CSP já permite 'self') e guardado com cache imutável, porque a versão
 * está no nome da pasta.
 *
 * Os nomes exportados saem de FrontEnd/js/3d/three.js, a lista única do que o
 * motor usa. O esbuild junta só esses módulos (tree shaking) num ESM
 * minificado. GLTFLoader e RoomEnvironment vêm dos addons do pacote.
 *
 * Uso (em scripts/3d, depois de npm ci):
 *   node construir-vendor.mjs              grava o arquivo
 *   node construir-vendor.mjs --verificar  confere se o arquivo gravado é
 *                                          idêntico ao que a lista gera
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..");
const PACOTE = join(AQUI, "node_modules", "three");
const VERSAO = JSON.parse(await readFile(join(PACOTE, "package.json"), "utf8")).version;
const DESTINO = join(RAIZ, "FrontEnd", "vendor", `three-${VERSAO}`);
const LISTA = join(RAIZ, "FrontEnd", "js", "3d", "three.js");
const VERIFICAR = process.argv.includes("--verificar");

// Nomes que não estão no núcleo: de onde cada um vem
const ADDONS = {
    GLTFLoader: "three/addons/loaders/GLTFLoader.js",
    RoomEnvironment: "three/addons/environments/RoomEnvironment.js"
};

export async function lerLista() {
    const fonte = await readFile(LISTA, "utf8");
    const bloco = fonte.match(/export\s*\{([^}]*)\}\s*from\s*"([^"]+)"/);
    if (!bloco) throw new Error("FrontEnd/js/3d/three.js não tem o bloco export { … } from …");
    const esperado = `../../vendor/three-${VERSAO}/three.min.js`;
    if (bloco[2] !== esperado) throw new Error(`three.js importa ${bloco[2]}, mas a versão instalada pede ${esperado}`);
    return bloco[1].split(",").map((n) => n.trim()).filter(Boolean);
}

async function gerar() {
    const nomes = await lerLista();
    const nucleo = nomes.filter((n) => !ADDONS[n]);
    const linhas = [`export { ${nucleo.join(", ")} } from "three";`];
    for (const nome of nomes.filter((n) => ADDONS[n])) linhas.push(`export { ${nome} } from "${ADDONS[nome]}";`);
    const resultado = await build({
        stdin: { contents: linhas.join("\n"), resolveDir: AQUI, sourcefile: "entrada-three.js", loader: "js" },
        bundle: true,
        format: "esm",
        minify: true,
        target: ["es2020"],
        legalComments: "none",
        write: false,
        banner: {
            js: `/*! three.js r${VERSAO.split(".")[1]} (${VERSAO}) | MIT License | Copyright 2010-2026 Three.js Authors | https://threejs.org\n * Recorte com ${nomes.length} nomes gerado por scripts/3d/construir-vendor.mjs a partir de FrontEnd/js/3d/three.js. Não edite à mão. */`
        }
    });
    return { bytes: Buffer.from(resultado.outputFiles[0].contents), nomes };
}

async function principal() {
    const { bytes, nomes } = await gerar();
    const arquivo = join(DESTINO, "three.min.js");
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    if (VERIFICAR) {
        let atual = null;
        try {
            atual = await readFile(arquivo);
        } catch {
            atual = null;
        }
        if (!atual || !atual.equals(bytes)) {
            console.error(`DIVERGE ${arquivo}: rode npm run vendor em scripts/3d e grave o resultado`);
            process.exit(1);
        }
        console.log(`ok three ${VERSAO}: ${bytes.length} bytes, ${nomes.length} nomes, sha256 ${hash}`);
        return;
    }
    await mkdir(DESTINO, { recursive: true });
    await writeFile(arquivo, bytes);
    await copyFile(join(PACOTE, "LICENSE"), join(DESTINO, "LICENSE"));
    console.log(`gravado ${arquivo}: ${bytes.length} bytes, ${nomes.length} nomes, sha256 ${hash}`);
}

principal().catch((erro) => {
    console.error(erro);
    process.exit(1);
});
