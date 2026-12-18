/**
 * carregador.js — carrega os kits GLB de FrontEnd/assets/3d/.
 *
 * Cada kit é um arquivo com vários modelos nomeados (veja
 * scripts/3d/preparar-reais.mjs e scripts/3d/gerar-modelos.mjs), pedido pelo
 * caminho com a versão ("v3/churrasco.glb"), uma vez por página. As cenas
 * pegam cópias dos modelos com modelo(kit, nome), que compartilham geometria
 * e material com o original. Quem precisar mudar a cor de uma cópia
 * sem afetar as outras usa materialProprio().
 *
 * As pastas são versionadas (v1, v2…): um modelo novo vai para a próxima, e o
 * cache imutável (sw.js, vercel.json, nginx.conf) continua correto.
 */
import { GLTFLoader } from "./three.js";

const kits = new Map();

export function urlKit(arquivo) {
    if (!/^v\d+\/[a-z0-9-]+\.glb$/.test(arquivo)) throw new Error(`Kit 3D sem versão no caminho: ${arquivo}`);
    return new URL(`../../assets/3d/${arquivo}`, import.meta.url).href;
}

export function carregarKit(arquivo) {
    if (!kits.has(arquivo)) {
        const pedido = new GLTFLoader().loadAsync(urlKit(arquivo)).then((gltf) => {
            const modelos = new Map();
            for (const filho of gltf.scene.children) modelos.set(filho.name, filho);
            return modelos;
        });
        // Falha de rede não fica guardada: a próxima tentativa pede de novo
        pedido.catch(() => kits.delete(arquivo));
        kits.set(arquivo, pedido);
    }
    return kits.get(arquivo);
}

export async function modelo(arquivo, nome) {
    const modelos = await carregarKit(arquivo);
    const original = modelos.get(nome);
    if (!original) throw new Error(`Modelo 3D ausente: ${arquivo}/${nome}`);
    return original.clone(true);
}

// Malha e material de um modelo simples (uma primitiva), para InstancedMesh
export async function malhaUnica(arquivo, nome) {
    const modelos = await carregarKit(arquivo);
    let achada = null;
    modelos.get(nome)?.traverse((o) => {
        if (!achada && o.isMesh) achada = o;
    });
    if (!achada) throw new Error(`Modelo 3D ausente: ${arquivo}/${nome}`);
    achada.updateWorldMatrix(true, false);
    return { geometria: achada.geometry, material: achada.material, matriz: achada.matrixWorld.clone() };
}

export function materialProprio(objeto, nomeMaterial) {
    const copias = [];
    objeto.traverse((o) => {
        if (o.isMesh && o.material && o.material.name === nomeMaterial) {
            o.material = o.material.clone();
            copias.push(o.material);
        }
    });
    return copias;
}
