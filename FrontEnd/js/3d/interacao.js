/**
 * interacao.js — o palco responde à pessoa.
 *
 * Ponteiro: com mouse, a câmera inclina alguns graus na direção do cursor.
 * Arrastar: numa área marcada (data-palco-arrastar), arrastar na horizontal
 * gira o assunto, com inércia; a rolagem vertical do toque continua livre
 * (touch-action: pan-y no CSS). Sem mouse e sem arrasto, um balanço lento
 * mantém a cena viva. O canvas nunca recebe clique: os eventos vêm do
 * documento e das áreas, então nada na página fica coberto.
 */

export class Interacao {
    constructor({ areaArrastar } = {}) {
        this.alvo = { x: 0, y: 0 };
        this.atual = { x: 0, y: 0 };
        this.giro = 0;
        this.velocidadeGiro = 0;
        this.arrastando = false;
        this.ultimoX = 0;
        this.temMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        this.aoMover = (evento) => {
            if (evento.pointerType !== "mouse") return;
            this.alvo.x = (evento.clientX / window.innerWidth) * 2 - 1;
            this.alvo.y = (evento.clientY / window.innerHeight) * 2 - 1;
        };
        this.aoSair = () => {
            this.alvo.x = 0;
            this.alvo.y = 0;
        };
        window.addEventListener("pointermove", this.aoMover, { passive: true });
        document.documentElement.addEventListener("pointerleave", this.aoSair);
        this.areas = [];
        if (areaArrastar) this.permitirArrasto(areaArrastar);
    }

    permitirArrasto(elemento) {
        const inicio = (evento) => {
            if (evento.button !== 0) return;
            this.arrastando = true;
            this.ultimoX = evento.clientX;
            this.velocidadeGiro = 0;
            elemento.setPointerCapture?.(evento.pointerId);
        };
        const mover = (evento) => {
            if (!this.arrastando) return;
            const dx = evento.clientX - this.ultimoX;
            this.ultimoX = evento.clientX;
            const passo = (dx / Math.max(320, elemento.clientWidth)) * Math.PI;
            this.giro += passo;
            this.velocidadeGiro = passo * 60;
        };
        const fim = () => {
            this.arrastando = false;
        };
        elemento.addEventListener("pointerdown", inicio);
        elemento.addEventListener("pointermove", mover);
        elemento.addEventListener("pointerup", fim);
        elemento.addEventListener("pointercancel", fim);
        this.areas.push({ elemento, inicio, mover, fim });
    }

    atualizar(dt, tempo) {
        const k = 1 - Math.exp(-3 * dt);
        this.atual.x += (this.alvo.x - this.atual.x) * k;
        this.atual.y += (this.alvo.y - this.atual.y) * k;
        if (!this.arrastando) {
            this.giro += this.velocidadeGiro * dt;
            this.velocidadeGiro *= Math.exp(-2.6 * dt);
            // Volta devagar para a pose do capítulo
            this.giro *= Math.exp(-0.35 * dt);
        }
        const balanco = this.temMouse ? 0 : Math.sin(tempo * 0.35) * 0.08;
        return {
            azimute: this.atual.x * 0.16 + balanco + this.giro,
            elevacao: -this.atual.y * 0.06
        };
    }

    descartar() {
        window.removeEventListener("pointermove", this.aoMover);
        document.documentElement.removeEventListener("pointerleave", this.aoSair);
        for (const { elemento, inicio, mover, fim } of this.areas) {
            elemento.removeEventListener("pointerdown", inicio);
            elemento.removeEventListener("pointermove", mover);
            elemento.removeEventListener("pointerup", fim);
            elemento.removeEventListener("pointercancel", fim);
        }
        this.areas = [];
    }
}
