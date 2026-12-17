/**
 * camera.js — enquadramento da câmera no palco fixo.
 *
 * O canvas cobre a janela inteira, atrás do conteúdo. Cada capítulo da página
 * reserva uma área livre (o "foco") e o assunto 3D tem de aparecer centrado
 * nela, no tamanho dela. Em vez de mover o objeto, a câmera desloca a lente
 * (setViewOffset): o ponto observado cai no centro do foco, e a distância é a
 * que faz a meia largura e a meia altura do assunto caberem no foco.
 *
 * Todos os valores seguem uma mola amortecida, então a câmera desliza quando
 * a página rola ou o capítulo muda, sem trancos.
 */
import { MathUtils, Vector3 } from "./three.js";

// Aproximação exponencial: independente da taxa de quadros
export function amortecer(atual, alvo, rapidez, dt) {
    return MathUtils.damp(atual, alvo, rapidez, dt);
}

export class Enquadramento {
    constructor(camera) {
        this.camera = camera;
        this.alvo = new Vector3(0, 0.8, 0);
        this.estado = { azimute: 0.4, elevacao: 0.35, x: 0.5, y: 0.5, escala: 0.4, focoX: 0, focoY: 0.8, focoZ: 0 };
        this.desejado = { ...this.estado };
        this.extra = { azimute: 0, elevacao: 0 };
        this.primeiro = true;
    }

    // pose: { azimute, elevacao (rad), meia: [meia largura, meia altura] do
    //         assunto visto da câmera (m), foco: [x, y, z] }
    // area: retângulo do foco na tela, em px CSS; tela: { largura, altura }
    definir(pose, area, tela) {
        const d = this.desejado;
        d.azimute = pose.azimute;
        d.elevacao = pose.elevacao;
        d.focoX = pose.foco[0];
        d.focoY = pose.foco[1];
        d.focoZ = pose.foco[2];
        // Centro do foco em fração da tela
        d.x = (area.x + area.largura / 2) / tela.largura;
        d.y = (area.y + area.altura / 2) / tela.altura;
        // Pixels por metro que fazem o assunto caber no foco, com folga de 8%
        const porMetro = Math.min((area.largura * 0.92) / (2 * pose.meia[0]), (area.altura * 0.92) / (2 * pose.meia[1]));
        d.escala = Math.max(0.02, porMetro / tela.altura);
        if (this.primeiro) {
            Object.assign(this.estado, d);
            this.primeiro = false;
        }
    }

    atualizar(dt, tela, rapidez = 4.5) {
        const e = this.estado;
        const d = this.desejado;
        for (const chave of Object.keys(d)) e[chave] = amortecer(e[chave], d[chave], chave === "y" || chave === "x" ? rapidez * 1.6 : rapidez, dt);

        const camera = this.camera;
        const fov = MathUtils.degToRad(camera.fov);
        // Distância em que um metro ocupa e.escala da altura da tela
        const distancia = 1 / (2 * Math.tan(fov / 2) * e.escala);
        const azimute = e.azimute + this.extra.azimute;
        const elevacao = MathUtils.clamp(e.elevacao + this.extra.elevacao, -0.2, 1.45);
        this.alvo.set(e.focoX, e.focoY, e.focoZ);
        camera.position.set(
            this.alvo.x + Math.sin(azimute) * Math.cos(elevacao) * distancia,
            this.alvo.y + Math.sin(elevacao) * distancia,
            this.alvo.z + Math.cos(azimute) * Math.cos(elevacao) * distancia
        );
        camera.lookAt(this.alvo);
        camera.near = Math.max(0.02, distancia - 4);
        camera.far = distancia + 8;
        // Lente deslocada: o centro da imagem vai para o centro do foco
        const largura = tela.largura;
        const altura = tela.altura;
        camera.aspect = largura / altura;
        camera.setViewOffset(largura, altura, largura * (0.5 - e.x), altura * (0.5 - e.y), largura, altura);
        camera.updateProjectionMatrix();
        return distancia;
    }
}
