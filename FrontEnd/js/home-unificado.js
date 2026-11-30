/* Página inicial: simulação rápida com o diagrama volumétrico.
 * Usa as mesmas bases do backend para almoço de 4 horas e perfil normal:
 * carne 0,40 kg por adulto e 0,20 kg por criança; água 0,75 L e refrigerante
 * 0,50 L por pessoa; carvão 0,5 kg por kg de carne; gelo 0,5 kg por pessoa.
 * O cálculo oficial continua no FastAPI. Os números escolhidos aqui só vão
 * para o rascunho quando a pessoa clica em "Planejar". */
(function (global) {
    "use strict";

    const LIMITE_PESSOAS = 500; // mesmo teto do planejador
    const PADRAO = { adultos: 12, criancas: 2 };

    function inteiro(valor) {
        const numero = Math.floor(Number(valor));
        return Number.isFinite(numero) && numero >= 0 ? numero : null;
    }

    function calcular({ adultos, criancas }) {
        const pessoas = adultos + criancas;
        const carne = adultos * 0.40 + criancas * 0.20;
        return [
            { chave: "carne", nome: "Carne", valor: carne, unidade: "kg" },
            { chave: "bebidas", nome: "Bebidas", valor: pessoas * (0.75 + 0.50), unidade: "L" },
            { chave: "carvao", nome: "Carvão", valor: carne * 0.50, unidade: "kg" },
            { chave: "gelo", nome: "Gelo", valor: pessoas * 0.50, unidade: "kg" },
        ];
    }

    const contar = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

    function convidadosSalvos() {
        try {
            if (typeof EstadoChurrasco === "undefined" || EstadoChurrasco.totalPessoas() <= 0) return null;
            const { adultos, criancas } = EstadoChurrasco.obter().convidados;
            return { adultos: adultos || 0, criancas: criancas || 0 };
        } catch {
            return null;
        }
    }

    function init() {
        const form = document.getElementById("hero-convidados");
        const figura = document.getElementById("volume-demo");
        if (!form || !figura) return;

        const campos = {
            adultos: document.getElementById("hero-adultos"),
            criancas: document.getElementById("hero-criancas"),
        };
        const passos = Array.from(form.querySelectorAll("[data-contador]"));
        const botao = document.getElementById("hero-planejar");
        const titulo = document.getElementById("volume-demo-titulo");
        const detalhe = document.getElementById("volume-demo-detalhe");
        const resumo = document.getElementById("volume-demo-resumo");
        const salvos = convidadosSalvos();

        let atual = salvos || { ...PADRAO };
        let timerResumo = 0;

        const formatar = (item) => (global.VolumeChurrasco
            ? global.VolumeChurrasco.formatar(item.valor, item.unidade)
            : `${item.valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${item.unidade}`);

        const itensIniciais = calcular(atual);
        const volume = global.VolumeChurrasco ? global.VolumeChurrasco.montar(figura, itensIniciais) : null;

        function escreverCampos() {
            campos.adultos.value = atual.adultos;
            campos.criancas.value = atual.criancas;
        }

        function atualizarLimites() {
            const total = atual.adultos + atual.criancas;
            passos.forEach((passo) => {
                const chave = passo.dataset.contador === "hero-adultos" ? "adultos" : "criancas";
                const delta = Number(passo.dataset.passo);
                passo.disabled = delta < 0 ? atual[chave] <= 0 || total <= 1 : total >= LIMITE_PESSOAS;
            });
        }

        function render({ animar = true } = {}) {
            const itens = calcular(atual);
            const total = atual.adultos + atual.criancas;
            botao.textContent = `Planejar para ${contar(total, "pessoa", "pessoas")}`;
            titulo.textContent = `Estimativa para ${contar(total, "pessoa", "pessoas")}`;
            const partes = [];
            if (atual.adultos) partes.push(contar(atual.adultos, "adulto", "adultos"));
            if (atual.criancas) partes.push(contar(atual.criancas, "criança", "crianças"));
            detalhe.textContent = partes.join(" e ");
            itens.forEach((item) => {
                const alvo = figura.querySelector(`[data-volume="${item.chave}"]`);
                if (alvo) alvo.textContent = formatar(item);
            });
            if (volume) volume.atualizar(itens, { animar });
            atualizarLimites();

            // Leitores de tela ouvem um resumo quando a pessoa para de ajustar
            global.clearTimeout(timerResumo);
            timerResumo = global.setTimeout(() => {
                const [carne, bebidas, carvao, gelo] = itens.map(formatar);
                resumo.textContent = `Para ${contar(total, "pessoa", "pessoas")}: ${carne} de carne, ${bebidas} de bebidas, ${carvao} de carvão e ${gelo} de gelo.`;
            }, 700);
        }

        // Aceita só combinações válidas: de 1 a 500 pessoas no total
        function aplicar(chave, valor) {
            const outro = chave === "adultos" ? atual.criancas : atual.adultos;
            let novo = Math.max(0, Math.min(valor, LIMITE_PESSOAS - outro));
            if (novo + outro < 1) novo = 1;
            if (novo === atual[chave]) return false;
            atual = { ...atual, [chave]: novo };
            return true;
        }

        passos.forEach((passo) => {
            passo.addEventListener("click", () => {
                const chave = passo.dataset.contador === "hero-adultos" ? "adultos" : "criancas";
                if (aplicar(chave, atual[chave] + Number(passo.dataset.passo))) {
                    escreverCampos();
                    render();
                }
            });
        });

        Object.entries(campos).forEach(([chave, campo]) => {
            // Digitando: atualiza quando o número é válido, sem reescrever o campo
            campo.addEventListener("input", () => {
                const valor = inteiro(campo.value);
                if (valor !== null && aplicar(chave, valor)) render({ animar: false });
            });
            // Ao sair do campo, mostra o valor efetivamente usado
            campo.addEventListener("change", () => {
                const valor = inteiro(campo.value);
                if (valor !== null) aplicar(chave, valor);
                escreverCampos();
                render({ animar: false });
            });
        });

        form.addEventListener("submit", (evento) => {
            evento.preventDefault();
            const mudou = !salvos || salvos.adultos !== atual.adultos || salvos.criancas !== atual.criancas;
            if (mudou && typeof EstadoChurrasco !== "undefined") {
                try {
                    EstadoChurrasco.salvar({ convidados: { adultos: atual.adultos, criancas: atual.criancas } });
                } catch {
                    /* Sem armazenamento local: o planejador começa do zero */
                }
            }
            global.location.href = "planejamento.html";
        });

        escreverCampos();
        render();
    }

    document.addEventListener("DOMContentLoaded", init);
})(window);
