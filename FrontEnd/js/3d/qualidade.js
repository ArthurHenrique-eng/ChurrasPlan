/**
 * qualidade.js — quanto o aparelho aguenta.
 *
 * js/core/movimento.js decide se há 3D e em que nível ("alto" ou "medio"),
 * pela capacidade do aparelho. Aqui o nível vira números: densidade de pixels,
 * sombras e quantidade de partículas. Durante a cena, o palco mede o tempo de
 * cada quadro e desce um degrau quando o aparelho não acompanha (veja
 * Palco.medir em motor.js); o primeiro degrau é a densidade de pixels.
 */

export function escolherQualidade(nivel) {
    const densidade = Math.max(1, window.devicePixelRatio || 1);
    const alto = nivel === "alto";
    return {
        nivel,
        dpr: Math.min(densidade, alto ? 2 : 1.5),
        // Com densidade alta o antisserrilhado custa caro e quase não aparece
        antialias: densidade < 1.75,
        sombras: alto,
        brasas: alto ? 240 : 110,
        fumaca: alto ? 16 : 8,
        // Quadro máximo aceitável antes de reduzir (ms); 40 fps no pior caso
        quadroLimite: 25
    };
}

// Um degrau abaixo. Devolve false quando não há mais o que reduzir.
export function reduzirQualidade(qualidade) {
    if (qualidade.dpr > 1) {
        qualidade.dpr = Math.max(1, Math.round((qualidade.dpr - 0.5) * 4) / 4);
        return true;
    }
    if (qualidade.sombras) {
        qualidade.sombras = false;
        return true;
    }
    if (qualidade.brasas > 60) {
        qualidade.brasas = Math.round(qualidade.brasas / 2);
        qualidade.fumaca = Math.max(4, Math.round(qualidade.fumaca / 2));
        return true;
    }
    return false;
}
