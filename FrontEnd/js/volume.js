/**
 * volume.js — diagrama volumétrico das quantidades (assinatura do Padrão 3d).
 *
 * Cada item (carne, bebidas, carvão, gelo) vira um prisma isométrico cuja
 * altura é proporcional ao número exibido, em kg ou litros. O SVG é desenhado
 * na largura real do palco (1 unidade = 1 px), então os rótulos mantêm o
 * tamanho do texto da interface no celular e no desktop. A altura do palco vem
 * do CSS, que a reserva antes do script rodar; nada empurra o conteúdo.
 *
 * O desenho é só apresentação: os números vêm de quem chama (a simulação da
 * home ou o resultado calculado pelo backend). Sem JavaScript, ou para leitores
 * de tela, a lista .volume__fallback dentro do <figure> traz os mesmos valores.
 *
 * Uso:
 *   const v = VolumeChurrasco.montar(figure, itens);
 *   v.atualizar(novosItens);                  // anima a mudança (clique)
 *   v.atualizar(novosItens, { animar: false }); // valor digitado: sem animação
 * itens: [{ chave: "carne", nome: "Carne", valor: 5.2, unidade: "kg" }, ...]
 */
(function (global) {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const RAZAO_ISO = 1 / Math.sqrt(3); // isometria de 30°
    const REFERENCIA_MINIMA = 20; // até 20 kg/L a escala fica fixa; acima, encolhe
    const ALTURA_MIN = 4;
    const MENOR_MINIATURA = 3; // px do menor bloco das miniaturas em turmas pequenas
    const DURACAO_ENTRADA = 360;
    const DURACAO_RESPOSTA = 200;

    // "Efeitos 3D e animações" desligado em Aparência (js/core/tema.js grava
    // data-efeitos="reduzidos") vale como movimento reduzido do sistema.
    const reduzirMovimento = () =>
        global.document.documentElement.getAttribute("data-efeitos") === "reduzidos"
        || Boolean(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function formatar(valor, unidade) {
        const numero = Number(valor) || 0;
        const casas = numero >= 100 ? 0 : 1;
        const texto = numero.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
        return `${texto} ${unidade}`;
    }

    function el(nome, atributos = {}) {
        const no = document.createElementNS(SVG_NS, nome);
        for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
        return no;
    }

    function pontos(lista) {
        return lista.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    }

    // Geometria derivada do tamanho real do palco
    function medidas(largura, altura, quantidade) {
        const L = Math.max(200, Math.round(largura));
        const A = Math.max(160, Math.round(altura));
        const margem = L < 480 ? 4 : 16;
        const passo = (L - 2 * margem) / Math.max(1, quantidade);
        const a = Math.min(48, passo * 0.34); // metade da largura do losango
        const b = a * RAZAO_ISO;
        const frente = A - 34; // vértice frontal inferior; o nome fica abaixo
        const alturaMax = Math.max(40, frente - 2 * b - 32); // espaço para o valor acima
        return { L, A, margem, passo, a, b, frente, alturaMax };
    }

    // Faces visíveis de um prisma com vértice frontal inferior em (cx, frente)
    function faces(m, cx, h) {
        const { a, b, frente: y } = m;
        return {
            sombra: [[cx + a * 0.2, y + 1], [cx + a * 1.25, y - b * 0.55], [cx + a * 0.9, y - b * 1.25], [cx - a * 0.1, y - b * 0.6]],
            esquerda: [[cx - a, y - b], [cx, y], [cx, y - h], [cx - a, y - b - h]],
            direita: [[cx, y], [cx + a, y - b], [cx + a, y - b - h], [cx, y - h]],
            topo: [[cx, y - h], [cx + a, y - b - h], [cx, y - 2 * b - h], [cx - a, y - b - h]],
        };
    }

    function fatorEscala(m, itens) {
        const maior = Math.max(REFERENCIA_MINIMA, ...itens.map((item) => Number(item.valor) || 0));
        return m.alturaMax / maior;
    }

    function montar(figure, itensIniciais) {
        if (!figure || !Array.isArray(itensIniciais) || !itensIniciais.length) return null;

        let palco = figure.querySelector(".volume__palco");
        if (!palco) {
            palco = document.createElement("div");
            palco.className = "volume__palco";
            figure.insertBefore(palco, figure.firstChild);
        }

        const svg = el("svg", { class: "volume__svg", "aria-hidden": "true", focusable: "false" });
        const chao = el("line", { class: "volume__chao" });
        svg.append(chao);
        palco.append(svg);
        figure.classList.add("is-ready");

        let itens = itensIniciais;
        let blocos = [];
        let m = null;
        let quadro = 0;
        let revelado = false;

        function construirBlocos() {
            blocos.forEach((bloco) => bloco.grupo.remove());
            blocos = itens.map((item) => {
                const grupo = el("g", { class: `volume__bloco volume__bloco--${item.chave}` });
                const sombra = el("polygon", { class: "volume__sombra" });
                const esquerda = el("polygon", { class: "volume__face volume__face--esquerda" });
                const direita = el("polygon", { class: "volume__face volume__face--direita" });
                const topo = el("polygon", { class: "volume__face volume__face--topo" });
                const valor = el("text", { class: "volume__valor", "text-anchor": "middle" });
                const nome = el("text", { class: "volume__nome", "text-anchor": "middle" });
                grupo.append(sombra, esquerda, direita, topo, valor, nome);
                svg.append(grupo);
                return { chave: item.chave, grupo, sombra, esquerda, direita, topo, valor, nome, cx: 0, alturaAtual: 0 };
            });
        }

        // Caixa de conteúdo do palco: um padding vindo do CSS não pode
        // empurrar o desenho para fora da altura reservada
        function areaUtil() {
            const estilo = global.getComputedStyle(palco);
            return {
                largura: palco.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight),
                altura: palco.clientHeight - parseFloat(estilo.paddingTop) - parseFloat(estilo.paddingBottom),
            };
        }

        function aplicarMedidas() {
            const area = areaUtil();
            m = medidas(area.largura, area.altura, blocos.length);
            svg.setAttribute("viewBox", `0 0 ${m.L} ${m.A}`);
            svg.setAttribute("width", m.L);
            svg.setAttribute("height", m.A);
            const yChao = (m.frente - m.b).toFixed(1);
            chao.setAttribute("x1", m.margem);
            chao.setAttribute("x2", m.L - m.margem);
            chao.setAttribute("y1", yChao);
            chao.setAttribute("y2", yChao);
            blocos.forEach((bloco, i) => {
                bloco.cx = m.margem + m.passo * i + m.passo / 2;
                bloco.valor.setAttribute("x", bloco.cx.toFixed(1));
                bloco.nome.setAttribute("x", bloco.cx.toFixed(1));
                bloco.nome.setAttribute("y", (m.frente + 22).toFixed(1));
            });
        }

        function desenhar(alturas) {
            blocos.forEach((bloco, i) => {
                const h = Math.max(ALTURA_MIN, alturas[i] || 0);
                const f = faces(m, bloco.cx, h);
                bloco.sombra.setAttribute("points", pontos(f.sombra));
                bloco.esquerda.setAttribute("points", pontos(f.esquerda));
                bloco.direita.setAttribute("points", pontos(f.direita));
                bloco.topo.setAttribute("points", pontos(f.topo));
                bloco.valor.setAttribute("y", (m.frente - 2 * m.b - h - 10).toFixed(1));
                bloco.alturaAtual = alturas[i] || 0;
            });
        }

        function rotular() {
            blocos.forEach((bloco, i) => {
                const item = itens[i];
                bloco.nome.textContent = item.nome;
                bloco.valor.textContent = formatar(item.valor, item.unidade);
            });
        }

        function destino() {
            const fator = fatorEscala(m, itens);
            return itens.map((item) => (Number(item.valor) || 0) * fator);
        }

        function animarPara(alvo, duracao) {
            global.cancelAnimationFrame(quadro);
            if (reduzirMovimento()) {
                desenhar(alvo);
                return;
            }
            const origem = blocos.map((bloco) => bloco.alturaAtual);
            const inicio = global.performance.now();
            const passo = (agora) => {
                const t = Math.min(1, (agora - inicio) / duracao);
                const suave = 1 - Math.pow(1 - t, 5); // ease-out forte, como cubic-bezier(0.23, 1, 0.32, 1)
                desenhar(origem.map((de, i) => de + (alvo[i] - de) * suave));
                if (t < 1) quadro = global.requestAnimationFrame(passo);
            };
            quadro = global.requestAnimationFrame(passo);
        }

        // animar: false para mudanças digitadas (teclado responde na hora)
        function atualizar(novos, { animar = true } = {}) {
            if (!Array.isArray(novos) || !novos.length) return;
            const mudouConjunto = novos.length !== itens.length
                || novos.some((item, i) => item.chave !== itens[i].chave);
            itens = novos;
            if (mudouConjunto) {
                construirBlocos();
                aplicarMedidas();
                desenhar(blocos.map(() => 0));
            }
            rotular();
            if (!revelado) return;
            if (animar) {
                animarPara(destino(), DURACAO_RESPOSTA);
            } else {
                global.cancelAnimationFrame(quadro);
                desenhar(destino());
            }
        }

        function revelar() {
            if (revelado) return;
            revelado = true;
            animarPara(destino(), DURACAO_ENTRADA);
        }

        construirBlocos();
        aplicarMedidas();
        rotular();

        // Redesenha na nova largura sem animar
        let larguraAnterior = palco.clientWidth;
        const aoRedimensionar = () => {
            const largura = palco.clientWidth;
            if (Math.abs(largura - larguraAnterior) < 1) return;
            larguraAnterior = largura;
            global.cancelAnimationFrame(quadro);
            aplicarMedidas();
            desenhar(revelado ? destino() : blocos.map(() => 0));
        };
        if ("ResizeObserver" in global) new ResizeObserver(aoRedimensionar).observe(palco);
        else global.addEventListener("resize", aoRedimensionar);

        // A primeira subida acontece quando o diagrama aparece na tela
        if (!reduzirMovimento() && "IntersectionObserver" in global) {
            desenhar(blocos.map(() => 0));
            const observador = new IntersectionObserver((entradas) => {
                if (entradas.some((entrada) => entrada.isIntersecting)) {
                    observador.disconnect();
                    revelar();
                }
            }, { threshold: 0.35 });
            observador.observe(palco);
        } else {
            revelado = true;
            desenhar(destino());
        }

        return { atualizar };
    }

    /*
     * Miniaturas: um prisma por elemento [data-miniatura="<chave>"], todos na
     * mesma escala do diagrama grande, para as linhas da conta na home. Cada
     * alvo tem largura e altura fixas no CSS (o espaço fica reservado antes do
     * script); o desenho segue o tamanho real do alvo, 1 unidade = 1 px.
     *
     *   const v = VolumeChurrasco.miniaturas(lista, itens);
     *   v.atualizar(novosItens);                    // cresce ou encolhe em 200 ms
     *   v.atualizar(novosItens, { animar: false }); // valor digitado: sem animação
     */
    function montarMiniaturas(raiz, itensIniciais) {
        if (!raiz || !Array.isArray(itensIniciais) || !itensIniciais.length) return null;

        const alvos = itensIniciais.map((item) => raiz.querySelector(`[data-miniatura="${item.chave}"]`));
        if (alvos.some((alvo) => !alvo)) return null;

        const blocos = itensIniciais.map((item, i) => {
            const svg = el("svg", { class: "volume__svg", "aria-hidden": "true", focusable: "false" });
            const chao = el("line", { class: "volume__chao" });
            const grupo = el("g", { class: `volume__bloco volume__bloco--${item.chave}` });
            const sombra = el("polygon", { class: "volume__sombra" });
            const esquerda = el("polygon", { class: "volume__face volume__face--esquerda" });
            const direita = el("polygon", { class: "volume__face volume__face--direita" });
            const topo = el("polygon", { class: "volume__face volume__face--topo" });
            grupo.append(sombra, esquerda, direita, topo);
            svg.append(chao, grupo);
            alvos[i].replaceChildren(svg);
            return { svg, chao, sombra, esquerda, direita, topo, alturaAtual: 0 };
        });

        let itens = itensIniciais;
        let m = null;
        let quadro = 0;
        let revelado = false;

        // Losango de no máximo 36 px; o topo do prisma mais alto fica dentro do alvo
        function aplicarMedidas() {
            const L = Math.max(16, Math.round(alvos[0].clientWidth));
            const A = Math.max(24, Math.round(alvos[0].clientHeight));
            const a = Math.min(18, L * 0.38);
            const b = a * RAZAO_ISO;
            const frente = A - 3;
            m = { L, A, a, b, frente, alturaMax: Math.max(8, frente - 2 * b - 2) };
            const yChao = (frente - b).toFixed(1);
            blocos.forEach((bloco) => {
                bloco.svg.setAttribute("viewBox", `0 0 ${L} ${A}`);
                bloco.svg.setAttribute("width", L);
                bloco.svg.setAttribute("height", A);
                bloco.chao.setAttribute("x1", 0);
                bloco.chao.setAttribute("x2", L);
                bloco.chao.setAttribute("y1", yChao);
                bloco.chao.setAttribute("y2", yChao);
            });
        }

        function desenhar(alturas) {
            blocos.forEach((bloco, i) => {
                const f = faces(m, m.L / 2, Math.max(2, alturas[i] || 0));
                bloco.sombra.setAttribute("points", pontos(f.sombra));
                bloco.esquerda.setAttribute("points", pontos(f.esquerda));
                bloco.direita.setAttribute("points", pontos(f.direita));
                bloco.topo.setAttribute("points", pontos(f.topo));
                bloco.alturaAtual = alturas[i] || 0;
            });
        }

        // Mesma escala nas quatro linhas e altura proporcional ao valor. Fixa até
        // 20 kg/L e encolhe acima, como no diagrama grande; em turmas pequenas
        // cresce até o menor bloco ter MENOR_MINIATURA px, para os quatro não
        // virarem a mesma lâmina, sem passar da altura do alvo.
        function destino() {
            const valores = itens.map((item) => Number(item.valor) || 0);
            const positivos = valores.filter((valor) => valor > 0);
            let fator = fatorEscala(m, itens);
            if (positivos.length) {
                const teto = m.alturaMax / Math.max(...positivos);
                fator = Math.max(fator, Math.min(MENOR_MINIATURA / Math.min(...positivos), teto));
            }
            return valores.map((valor) => valor * fator);
        }

        function animarPara(alvo, duracao) {
            global.cancelAnimationFrame(quadro);
            if (reduzirMovimento()) {
                desenhar(alvo);
                return;
            }
            const origem = blocos.map((bloco) => bloco.alturaAtual);
            const inicio = global.performance.now();
            const passo = (agora) => {
                const t = Math.min(1, (agora - inicio) / duracao);
                const suave = 1 - Math.pow(1 - t, 5);
                desenhar(origem.map((de, i) => de + (alvo[i] - de) * suave));
                if (t < 1) quadro = global.requestAnimationFrame(passo);
            };
            quadro = global.requestAnimationFrame(passo);
        }

        function atualizar(novos, { animar = true } = {}) {
            if (!Array.isArray(novos) || novos.length !== blocos.length) return;
            itens = novos;
            if (!revelado) return;
            if (animar) {
                animarPara(destino(), DURACAO_RESPOSTA);
            } else {
                global.cancelAnimationFrame(quadro);
                desenhar(destino());
            }
        }

        aplicarMedidas();

        // Troca de tamanho do alvo (celular e desktop): redesenha sem animar
        let tamanhoAnterior = `${alvos[0].clientWidth}x${alvos[0].clientHeight}`;
        const aoRedimensionar = () => {
            const tamanho = `${alvos[0].clientWidth}x${alvos[0].clientHeight}`;
            if (tamanho === tamanhoAnterior) return;
            tamanhoAnterior = tamanho;
            global.cancelAnimationFrame(quadro);
            aplicarMedidas();
            desenhar(revelado ? destino() : blocos.map(() => 0));
        };
        if ("ResizeObserver" in global) new ResizeObserver(aoRedimensionar).observe(alvos[0]);
        else global.addEventListener("resize", aoRedimensionar);

        // Os volumes sobem uma vez, quando a lista aparece na tela
        if (!reduzirMovimento() && "IntersectionObserver" in global) {
            desenhar(blocos.map(() => 0));
            const observador = new IntersectionObserver((entradas) => {
                if (entradas.some((entrada) => entrada.isIntersecting)) {
                    observador.disconnect();
                    revelado = true;
                    animarPara(destino(), DURACAO_ENTRADA);
                }
            }, { threshold: 0.35 });
            observador.observe(raiz);
        } else {
            revelado = true;
            desenhar(destino());
        }

        return { atualizar };
    }

    global.VolumeChurrasco = { montar, miniaturas: montarMiniaturas, formatar };
})(window);
