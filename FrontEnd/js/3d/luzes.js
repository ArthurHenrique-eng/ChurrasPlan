/**
 * luzes.js — iluminação que acompanha o tema.
 *
 * Claro: luz de tarde, céu quente e sombra suave sobre o papel da página.
 * Escuro: a brasa vira a luz principal, com contraluz frio para separar as
 * formas do fundo. A troca de tema interpola as luzes em ~0,6 s, no mesmo
 * ritmo da revelação circular de js/core/tema.js.
 *
 * As cores de marca vêm do CSS (ds.css), lidas com corDoTema(), para o 3D
 * nunca divergir dos tokens.
 */
import { Color, DirectionalLight, HemisphereLight, PointLight } from "./three.js";

let sonda = null;

// Converte qualquer cor CSS (inclusive color-mix) em THREE.Color pelo canvas 2D
export function corDoTema(variavel, reserva = "#a64b32") {
    const valor = getComputedStyle(document.documentElement).getPropertyValue(variavel).trim() || reserva;
    if (!sonda) {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        sonda = canvas.getContext("2d", { willReadFrequently: true });
    }
    sonda.clearRect(0, 0, 1, 1);
    sonda.fillStyle = reserva;
    sonda.fillStyle = valor;
    sonda.fillRect(0, 0, 1, 1);
    const [r, g, b] = sonda.getImageData(0, 0, 1, 1).data;
    return new Color(`rgb(${r}, ${g}, ${b})`);
}

const PERFIS = {
    claro: {
        ceu: "#fff3e2", chao: "#cdb79a", hemisferio: 1.15,
        chave: "#fff0dc", chaveForca: 2.4,
        brasa: "#ff7a2e", brasaForca: 2.2,
        contorno: "#ffffff", contornoForca: 0.35,
        ambiente: 0.85, exposicao: 1.0, sombra: 0.17
    },
    escuro: {
        ceu: "#3b3a46", chao: "#1b1511", hemisferio: 0.5,
        chave: "#ffd7ab", chaveForca: 1.25,
        brasa: "#ff6418", brasaForca: 7.5,
        contorno: "#7f9dc2", contornoForca: 1.1,
        ambiente: 0.32, exposicao: 1.08, sombra: 0.5
    }
};

export class Iluminacao {
    constructor(cena, renderizador, { sombras }) {
        this.cena = cena;
        this.renderizador = renderizador;
        this.hemisferio = new HemisphereLight(0xffffff, 0x000000, 1);
        this.chave = new DirectionalLight(0xffffff, 1);
        this.chave.position.set(-2.2, 4.2, 3.2);
        this.contorno = new DirectionalLight(0xffffff, 1);
        this.contorno.position.set(2.5, 2.2, -3.5);
        // A brasa: luz pontual que tremula, posicionada pela cena
        this.brasa = new PointLight(0xff7a2e, 1, 3.2, 2);
        this.brasa.position.set(0, 0.8, 0);
        this.definirSombras(sombras);
        cena.add(this.hemisferio, this.chave, this.chave.target, this.contorno, this.brasa);
        this.atual = null;
        this.destino = null;
        this.mistura = 1;
        this.tremor = 0;
        this.sombraForca = 0.2;
    }

    definirSombras(ligadas) {
        this.chave.castShadow = ligadas;
        if (ligadas) {
            const s = this.chave.shadow;
            s.mapSize.set(1024, 1024);
            s.camera.near = 0.5;
            s.camera.far = 12;
            s.camera.left = -2.4;
            s.camera.right = 2.4;
            s.camera.top = 2.4;
            s.camera.bottom = -2.4;
            s.radius = 4;
            s.bias = -0.0006;
            s.normalBias = 0.02;
        }
    }

    // Lê o perfil do tema atual; com animar, interpola a partir do estado presente
    aplicarTema(tema, { animar = true } = {}) {
        const perfil = PERFIS[tema === "escuro" ? "escuro" : "claro"];
        const destino = {
            ceu: new Color(perfil.ceu), chao: new Color(perfil.chao), hemisferio: perfil.hemisferio,
            chave: new Color(perfil.chave), chaveForca: perfil.chaveForca,
            brasa: new Color(perfil.brasa), brasaForca: perfil.brasaForca,
            contorno: new Color(perfil.contorno), contornoForca: perfil.contornoForca,
            ambiente: perfil.ambiente, exposicao: perfil.exposicao, sombra: perfil.sombra
        };
        if (!animar || !this.atual) {
            this.atual = destino;
            this.destino = destino;
            this.mistura = 1;
            this.escrever(destino);
            return;
        }
        this.origem = this.copiar();
        this.destino = destino;
        this.mistura = 0;
    }

    copiar() {
        return {
            ceu: this.hemisferio.color.clone(), chao: this.hemisferio.groundColor.clone(), hemisferio: this.hemisferio.intensity,
            chave: this.chave.color.clone(), chaveForca: this.chave.intensity,
            brasa: this.brasa.color.clone(), brasaForca: this.atual.brasaForca,
            contorno: this.contorno.color.clone(), contornoForca: this.contorno.intensity,
            ambiente: this.cena.environmentIntensity, exposicao: this.renderizador.toneMappingExposure,
            sombra: this.sombraForca
        };
    }

    escrever(p) {
        this.hemisferio.color.copy(p.ceu);
        this.hemisferio.groundColor.copy(p.chao);
        this.hemisferio.intensity = p.hemisferio;
        this.chave.color.copy(p.chave);
        this.chave.intensity = p.chaveForca;
        this.brasa.color.copy(p.brasa);
        this.contorno.color.copy(p.contorno);
        this.contorno.intensity = p.contornoForca;
        this.cena.environmentIntensity = p.ambiente;
        this.renderizador.toneMappingExposure = p.exposicao;
        this.sombraForca = p.sombra;
        this.atual = { ...this.atual, ...p };
    }

    // Chamado a cada quadro: transição de tema e tremor da brasa
    atualizar(dt, tempo, calor = 1) {
        if (this.mistura < 1) {
            this.mistura = Math.min(1, this.mistura + dt / 0.6);
            const t = this.mistura * this.mistura * (3 - 2 * this.mistura);
            const o = this.origem;
            const d = this.destino;
            this.escrever({
                ceu: o.ceu.clone().lerp(d.ceu, t), chao: o.chao.clone().lerp(d.chao, t),
                hemisferio: o.hemisferio + (d.hemisferio - o.hemisferio) * t,
                chave: o.chave.clone().lerp(d.chave, t), chaveForca: o.chaveForca + (d.chaveForca - o.chaveForca) * t,
                brasa: o.brasa.clone().lerp(d.brasa, t), brasaForca: o.brasaForca + (d.brasaForca - o.brasaForca) * t,
                contorno: o.contorno.clone().lerp(d.contorno, t), contornoForca: o.contornoForca + (d.contornoForca - o.contornoForca) * t,
                ambiente: o.ambiente + (d.ambiente - o.ambiente) * t,
                exposicao: o.exposicao + (d.exposicao - o.exposicao) * t,
                sombra: o.sombra + (d.sombra - o.sombra) * t
            });
        }
        // Tremor: soma de senoides, sem aleatoriedade por quadro (não pisca)
        this.tremor = 0.82 + 0.1 * Math.sin(tempo * 7.3) + 0.06 * Math.sin(tempo * 13.1 + 1.7) + 0.04 * Math.sin(tempo * 23.7);
        this.brasa.intensity = this.atual.brasaForca * this.tremor * calor;
    }
}
