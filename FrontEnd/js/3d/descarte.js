/**
 * descarte.js — libera a memória de vídeo de uma cena.
 *
 * Geometrias, materiais e texturas do Three.js ocupam a GPU até alguém chamar
 * dispose(). O palco chama descartar(cena) ao sair (troca de página, efeitos
 * desligados, contexto perdido), e as cenas chamam para cada objeto que tiram.
 * Um recurso compartilhado por vários objetos é liberado uma vez só.
 */

function descartarMaterial(material, vistos) {
    if (!material || vistos.has(material)) return;
    vistos.add(material);
    for (const valor of Object.values(material)) {
        if (valor && valor.isTexture && !vistos.has(valor)) {
            vistos.add(valor);
            valor.dispose();
        }
    }
    if (material.uniforms) {
        for (const uniforme of Object.values(material.uniforms)) {
            const valor = uniforme && uniforme.value;
            if (valor && valor.isTexture && !vistos.has(valor)) {
                vistos.add(valor);
                valor.dispose();
            }
        }
    }
    material.dispose();
}

export function descartar(raiz) {
    if (!raiz) return;
    const vistos = new Set();
    raiz.traverse((objeto) => {
        if (objeto.geometry && !vistos.has(objeto.geometry)) {
            vistos.add(objeto.geometry);
            objeto.geometry.dispose();
        }
        if (Array.isArray(objeto.material)) objeto.material.forEach((m) => descartarMaterial(m, vistos));
        else descartarMaterial(objeto.material, vistos);
        if (objeto.isInstancedMesh) objeto.dispose();
    });
}
