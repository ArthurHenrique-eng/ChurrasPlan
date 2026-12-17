/* Página inicial: a conta à mostra.
 * A folha da primeira tela mostra, para a turma escolhida, quanto comprar de
 * carne, bebidas, carvão e gelo e a regra de cada número, escrita com os
 * números da turma. As regras são as do servidor para um almoço de 4 horas
 * com perfil normal (BackEnd/Python/config.py, REGRAS_PADRAO), e o teste
 * BackEnd/Python/tests/test_regras_home.py confere que continuam iguais.
 * O cálculo oficial continua no FastAPI. Os números escolhidos aqui só vão
 * para o rascunho quando a pessoa clica em "Planejar". */
(function (global) {
    "use strict";

    const LIMITE_PESSOAS = 500; // mesmo teto do planejador
    const PADRAO = { adultos: 12, criancas: 2 };

    // Gramas e mililitros por pessoa: contas inteiras, sem erro de arredondamento
    const REGRAS = Object.freeze({
        carneAdultoG: 400,
        carneCriancaG: 200,
        aguaMlPessoa: 750,
        refrigeranteMlPessoa: 500,
        carvaoPorKgCarne: 0.5,
        geloGPessoa: 500,
    });

    function inteiro(valor) {
        const numero = Math.floor(Number(valor));
        return Number.isFinite(numero) && numero >= 0 ? numero : null;
    }

    // 5,2 kg; 16,25 L; 125 L. Nunca arredonda: a conta escrita tem que fechar.
    function medida(valor, unidade) {
        const casas = valor >= 100 && Number.isInteger(valor) ? 0 : 1;
        const texto = valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: 2 });
        return `${texto} ${unidade}`;
    }

    // Quantidade por pessoa, sempre com duas casas: 0,40 kg; 1,25 L
    const taxa = (valor, unidade) =>
        `${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${unidade}`;

    const contar = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

    function calcular({ adultos, criancas }) {
        const pessoas = adultos + criancas;
        const carneG = adultos * REGRAS.carneAdultoG + criancas * REGRAS.carneCriancaG;
        const bebidasMl = pessoas * (REGRAS.aguaMlPessoa + REGRAS.refrigeranteMlPessoa);
        return [
            { chave: "carne", nome: "Carne", valor: carneG / 1000, unidade: "kg" },
            { chave: "bebidas", nome: "Bebidas", valor: bebidasMl / 1000, unidade: "L" },
            { chave: "carvao", nome: "Carvão", valor: (carneG * REGRAS.carvaoPorKgCarne) / 1000, unidade: "kg" },
            { chave: "gelo", nome: "Gelo", valor: (pessoas * REGRAS.geloGPessoa) / 1000, unidade: "kg" },
        ];
    }

    // Monta a regra de um item como nós de texto e <b>, sem innerHTML
    function regra(chave, { adultos, criancas }, itens) {
        const pessoas = adultos + criancas;
        const nos = [];
        const numero = (texto) => {
            const b = document.createElement("b");
            b.textContent = texto;
            nos.push(b);
        };
        const texto = (conteudo) => nos.push(document.createTextNode(conteudo));
        const trecho = (classe, conteudo) => {
            const span = document.createElement("span");
            span.className = classe;
            span.textContent = conteudo;
            nos.push(span);
        };

        if (chave === "carne") {
            if (adultos) {
                numero(adultos.toLocaleString("pt-BR"));
                texto(` ${adultos === 1 ? "adulto" : "adultos"} × `);
                numero(taxa(REGRAS.carneAdultoG / 1000, "kg"));
            }
            if (adultos && criancas) texto(" + ");
            if (criancas) {
                numero(criancas.toLocaleString("pt-BR"));
                texto(` ${criancas === 1 ? "criança" : "crianças"} × `);
                numero(taxa(REGRAS.carneCriancaG / 1000, "kg"));
            }
        } else if (chave === "bebidas") {
            numero(pessoas.toLocaleString("pt-BR"));
            texto(` ${pessoas === 1 ? "pessoa" : "pessoas"} × `);
            numero(taxa((REGRAS.aguaMlPessoa + REGRAS.refrigeranteMlPessoa) / 1000, "L"));
            texto(" ");
            trecho("conta-linha__extenso",
                `(${taxa(REGRAS.aguaMlPessoa / 1000, "L")} de água e ${taxa(REGRAS.refrigeranteMlPessoa / 1000, "L")} de refrigerante)`);
            trecho("conta-linha__curto", "de água e refrigerante");
        } else if (chave === "carvao") {
            texto("metade do peso da carne: ");
            numero(medida(itens[0].valor, "kg"));
            texto(" × ");
            numero(REGRAS.carvaoPorKgCarne.toLocaleString("pt-BR"));
        } else if (chave === "gelo") {
            numero(pessoas.toLocaleString("pt-BR"));
            texto(` ${pessoas === 1 ? "pessoa" : "pessoas"} × `);
            numero(taxa(REGRAS.geloGPessoa / 1000, "kg"));
        }
        return nos;
    }

    // A cena 3D (js/3d/cenas/home.js) desenha a turma com estes mesmos números.
    // Só apresentação: nenhuma conta sai daqui além da que a folha já mostra.
    function avisarConta(itens, { adultos, criancas }) {
        const detalhe = Object.freeze({
            adultos,
            criancas,
            pessoas: adultos + criancas,
            itens: Object.freeze(itens.map((item) => Object.freeze({ ...item }))),
        });
        global.ChurrasPlanContaHome = detalhe;
        try {
            document.dispatchEvent(new CustomEvent("churrasplan:conta", { detail: detalhe }));
        } catch {
            /* Navegador sem CustomEvent: o 3D lê ChurrasPlanContaHome ao iniciar */
        }
    }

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
        const lista = document.getElementById("conta-linhas");
        if (!form || !lista) return;

        const campos = {
            adultos: document.getElementById("hero-adultos"),
            criancas: document.getElementById("hero-criancas"),
        };
        const passos = Array.from(form.querySelectorAll("[data-contador]"));
        const botao = document.getElementById("hero-planejar");
        const pessoasTitulo = document.getElementById("conta-pessoas");
        const resumo = document.getElementById("volume-demo-resumo");
        const salvos = convidadosSalvos();

        let atual = salvos || { ...PADRAO };
        let timerResumo = 0;

        const volumes = global.VolumeChurrasco ? global.VolumeChurrasco.miniaturas(lista, calcular(atual)) : null;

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
            const pessoas = contar(total, "pessoa", "pessoas");
            botao.textContent = `Planejar para ${pessoas}`;
            pessoasTitulo.textContent = pessoas;
            itens.forEach((item) => {
                const totalItem = lista.querySelector(`[data-volume="${item.chave}"]`);
                const regraItem = lista.querySelector(`[data-regra="${item.chave}"]`);
                if (totalItem) totalItem.textContent = medida(item.valor, item.unidade);
                if (regraItem) regraItem.replaceChildren(...regra(item.chave, atual, itens));
            });
            if (volumes) volumes.atualizar(itens, { animar });
            atualizarLimites();
            avisarConta(itens, atual);

            // Leitores de tela ouvem um resumo quando a pessoa para de ajustar
            global.clearTimeout(timerResumo);
            timerResumo = global.setTimeout(() => {
                const [carne, bebidas, carvao, gelo] = itens.map((item) => medida(item.valor, item.unidade));
                resumo.textContent = `Para ${pessoas}: ${carne} de carne, ${bebidas} de bebidas, ${carvao} de carvão e ${gelo} de gelo.`;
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
        render({ animar: false });
    }

    document.addEventListener("DOMContentLoaded", init);
})(window);
