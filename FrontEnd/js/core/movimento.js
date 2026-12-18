/**
 * movimento.js — motor de movimento e porta de entrada do 3D.
 *
 * Carregado com defer em todas as páginas, depois de js/core/tema.js. Faz
 * três coisas, sempre como camada por cima de uma página que já funciona:
 *
 * 1. Capacidade: pergunta a window.ChurrasPlanCapacidade (definida em
 *    js/core/tema.js) se o aparelho recebe 3D e em que nível ("alto" ou
 *    "medio"), por WebGL 2 com aceleração, memória, núcleos e economia de
 *    dados.
 * 2. Movimento por perfil de página (classe do <body>):
 *      intenso     páginas públicas: revelação ao rolar, botões magnéticos,
 *                  cartões com perspectiva e luz que segue o ponteiro
 *      contextual  planejador e resultado: só revelação curta dos blocos
 *      discreto    conta, painéis, login e pagamento: nada além do CSS
 *    Tudo some com "Efeitos reduzidos" (botão Aparência) ou movimento
 *    reduzido no sistema; o conteúdo nunca depende do movimento para aparecer.
 * 3. Palco 3D: em páginas com <main data-palco-cena="…">, carrega a cena de
 *    js/3d/cenas/ quando o navegador fica ocioso depois do carregamento. Se
 *    algo falhar, a página volta ao layout sem 3D.
 *
 * GSAP foi avaliado e não entrou: o que a página precisa (revelação, mola,
 * contadores, mapa de rolagem do 3D) cabe em IntersectionObserver, Web
 * Animations e CSS, sem 46 KB a mais. Veja docs/ChurrasPlanSaaS.md §24.
 */
(function () {
    "use strict";

    var raiz = document.documentElement;
    var scriptAtual = document.currentScript;
    var base = scriptAtual && scriptAtual.src ? scriptAtual.src : window.location.href;
    var capacidade = window.ChurrasPlanCapacidade || null;
    var forcarLocal = Boolean(capacidade && capacidade.forcar3d);
    // Teto da espera pelo evento "load" antes de montar o palco 3D
    var ESPERA_LOAD_MS = 2500;

    function efeitosLigados() {
        return raiz.getAttribute("data-efeitos") !== "reduzidos";
    }

    // ------------------------------------------------------------ perfis
    function perfil() {
        var corpo = document.body;
        if (!corpo) return "discreto";
        var lista = corpo.classList;
        if (lista.contains("home-body") || lista.contains("commercial-page") || lista.contains("guide-page") || lista.contains("invite-page")) return "intenso";
        if (lista.contains("flow-page")) return "contextual";
        return "discreto";
    }

    // Blocos que entram ao rolar, por perfil. Só elementos que começam fora da
    // tela recebem o estado inicial escondido; o que já está visível fica.
    var SELETORES = {
        intenso: [
            "[data-revelar]",
            "main section .section-head",
            "main section .container-page > h2",
            "main section .how-steps > li",
            "main section .benefit",
            "main section .menu-copy > h2",
            "main section .menu-copy > .btn",
            "main section .menu-preview",
            "main section .shopping-copy > *",
            "main section .shopping-list-card",
            "main section .audience-card",
            "main section .card",
            "main section .plan-card"
        ],
        contextual: ["[data-revelar]", "main .card", "main .cartao"]
    };

    var observadorRevelar = null;

    function revelar(elemento) {
        elemento.classList.add("is-revelado");
        if (observadorRevelar) observadorRevelar.unobserve(elemento);
    }

    function prepararRevelacao(nome) {
        var seletores = SELETORES[nome];
        if (!seletores || !("IntersectionObserver" in window)) return;
        var elementos = document.querySelectorAll(seletores.join(","));
        var limite = window.innerHeight * 0.92;
        observadorRevelar = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (entrada) {
                if (entrada.isIntersecting) revelar(entrada.target);
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
        // Irmãos que entram juntos ganham atraso escalonado (--i)
        var vizinhos = new Map();
        for (var i = 0; i < elementos.length; i += 1) {
            var el = elementos[i];
            if (el.classList.contains("revelar")) continue;
            if (el.getBoundingClientRect().top < limite) continue;
            var pai = el.parentElement;
            var ordem = vizinhos.get(pai) || 0;
            vizinhos.set(pai, ordem + 1);
            el.style.setProperty("--i", String(Math.min(ordem, 6)));
            el.classList.add("revelar", "revelar--" + nome);
            observadorRevelar.observe(el);
        }
        // Teclado: o foco revela o bloco na hora
        document.addEventListener("focusin", function (evento) {
            var bloco = evento.target.closest && evento.target.closest(".revelar:not(.is-revelado)");
            if (bloco) revelar(bloco);
        });
    }

    function desfazerRevelacao() {
        if (observadorRevelar) observadorRevelar.disconnect();
        var lista = document.querySelectorAll(".revelar");
        for (var i = 0; i < lista.length; i += 1) lista[i].classList.add("is-revelado");
    }

    // Magnético: o botão anda até 6 px na direção do cursor (propriedade translate)
    function prepararMagneticos() {
        var lista = document.querySelectorAll("[data-magnetico], .home-body .btn--primary.btn--lg, .commercial-page .btn--primary.btn--lg");
        lista.forEach(function (el) {
            el.setAttribute("data-magnetico", "");
            el.addEventListener("pointermove", function (evento) {
                if (evento.pointerType !== "mouse" || !efeitosLigados()) return;
                var c = el.getBoundingClientRect();
                var dx = (evento.clientX - (c.left + c.width / 2)) / (c.width / 2);
                var dy = (evento.clientY - (c.top + c.height / 2)) / (c.height / 2);
                el.style.setProperty("--magnetico-x", (dx * 6).toFixed(1) + "px");
                el.style.setProperty("--magnetico-y", (dy * 4).toFixed(1) + "px");
            });
            el.addEventListener("pointerleave", function () {
                el.style.removeProperty("--magnetico-x");
                el.style.removeProperty("--magnetico-y");
            });
        });
    }

    // Perspectiva e luz: o cartão inclina até 4° e uma luz quente segue o cursor
    function prepararCartoes() {
        var lista = document.querySelectorAll("[data-inclinar], [data-luz], .home-body .shopping-list-card, .home-body .menu-preview, .home-body .audience-card");
        lista.forEach(function (el) {
            var inclinar = el.hasAttribute("data-inclinar") || !el.classList.contains("audience-card");
            if (inclinar) el.setAttribute("data-inclinar", "");
            el.setAttribute("data-luz", "");
            el.addEventListener("pointermove", function (evento) {
                if (evento.pointerType !== "mouse" || !efeitosLigados()) return;
                var c = el.getBoundingClientRect();
                var x = (evento.clientX - c.left) / c.width;
                var y = (evento.clientY - c.top) / c.height;
                el.style.setProperty("--luz-x", (x * 100).toFixed(1) + "%");
                el.style.setProperty("--luz-y", (y * 100).toFixed(1) + "%");
                el.classList.add("is-iluminado");
                if (inclinar) {
                    el.style.setProperty("--inclinar-x", ((0.5 - y) * 6).toFixed(2) + "deg");
                    el.style.setProperty("--inclinar-y", ((x - 0.5) * 8).toFixed(2) + "deg");
                    el.classList.add("is-inclinado");
                }
            });
            el.addEventListener("pointerleave", function () {
                el.classList.remove("is-iluminado", "is-inclinado");
                el.style.removeProperty("--inclinar-x");
                el.style.removeProperty("--inclinar-y");
            });
        });
    }

    // Contadores: o número sobe até o valor escrito no HTML, sem mudar o texto final
    function prepararContadores() {
        var lista = document.querySelectorAll("[data-contar]");
        if (!lista.length || !("IntersectionObserver" in window)) return;
        var observador = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (entrada) {
                if (!entrada.isIntersecting) return;
                observador.unobserve(entrada.target);
                contar(entrada.target);
            });
        }, { threshold: 0.6 });
        lista.forEach(function (el) {
            observador.observe(el);
        });
    }

    function contar(el) {
        var final = el.textContent;
        var partes = final.match(/^(\D*?)(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d+))?(.*)$/);
        if (!partes || !efeitosLigados()) return;
        var inteiro = Number(partes[2].replace(/\./g, ""));
        var casas = partes[3] ? partes[3].length : 0;
        var alvo = inteiro + (casas ? Number(partes[3]) / Math.pow(10, casas) : 0);
        var inicio = null;
        var duracao = 900;
        function passo(agora) {
            if (inicio === null) inicio = agora;
            var t = Math.min(1, (agora - inicio) / duracao);
            var v = alvo * (1 - Math.pow(1 - t, 3));
            el.textContent = t >= 1 ? final : partes[1] + v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }) + partes[4];
            if (t < 1) window.requestAnimationFrame(passo);
        }
        window.requestAnimationFrame(passo);
    }

    // ------------------------------------------------------------ palco 3D
    var cena = null;
    var iniciando = false;

    function recusarPalco(motivo, semWebgl) {
        raiz.setAttribute("data-palco-recusado", "");
        raiz.setAttribute("data-palco", "nao");
        if (semWebgl && capacidade) capacidade.recusarWebgl();
        if (motivo && window.console) console.info("ChurrasPlan 3D desligado:", motivo);
    }

    function iniciarPalco() {
        var principal = document.querySelector("main[data-palco-cena]");
        if (!principal || cena || iniciando || !efeitosLigados()) return;
        if (raiz.getAttribute("data-palco") !== "sim" && !forcarLocal) return;
        var nivel = capacidade ? capacidade.nivel3d() : null;
        if (!nivel) {
            recusarPalco("aparelho sem WebGL 2 acelerado ou com economia de dados", false);
            return;
        }
        var nome = principal.getAttribute("data-palco-cena");
        if (!/^[a-z-]+$/.test(nome)) return;
        iniciando = true;
        raiz.setAttribute("data-palco", "sim");
        import(new URL("../3d/cenas/" + nome + ".js", base).href)
            .then(function (modulo) {
                return modulo.iniciar({
                    nivel: nivel,
                    aceitarSoftware: forcarLocal,
                    aoFalhar: function (erro) {
                        pararPalco();
                        recusarPalco(erro && erro.message, false);
                    }
                });
            })
            .then(function (instancia) {
                iniciando = false;
                if (!efeitosLigados()) {
                    instancia.descartar();
                    return;
                }
                cena = instancia;
                raiz.setAttribute("data-palco-nivel", nivel);
            })
            .catch(function (erro) {
                iniciando = false;
                // WebGL recusado no construtor: o aparelho não serve; rede: tenta na próxima visita
                var semWebgl = /WebGL|contexto|context/i.test(String(erro && erro.message));
                recusarPalco(erro && erro.message, semWebgl);
            });
    }

    function pararPalco() {
        if (!cena) return;
        cena.descartar();
        cena = null;
        raiz.removeAttribute("data-palco-nivel");
    }

    function quandoOcioso(fn) {
        if ("requestIdleCallback" in window) window.requestIdleCallback(fn, { timeout: 2000 });
        else window.setTimeout(fn, 400);
    }

    // ------------------------------------------------------------ início
    function iniciar() {
        var nome = perfil();
        raiz.setAttribute("data-movimento", nome);
        if (efeitosLigados() && nome !== "discreto") {
            prepararRevelacao(nome);
            if (nome === "intenso") {
                prepararMagneticos();
                prepararCartoes();
            }
            prepararContadores();
        }
        // O palco espera o "load" para não disputar banda com o texto e as
        // imagens, mas no máximo ESPERA_LOAD_MS: o "load" também espera
        // scripts de terceiros (no PC do Arthur, 17/12/2026, o de estatísticas
        // da Vercel levou 131 s e o 3D só apareceu depois de 4 minutos).
        var palcoPedido = false;
        var carregado = function () {
            if (palcoPedido) return;
            palcoPedido = true;
            quandoOcioso(iniciarPalco);
        };
        if (document.readyState === "complete") carregado();
        else {
            window.addEventListener("load", carregado, { once: true });
            window.setTimeout(carregado, ESPERA_LOAD_MS);
        }

        document.addEventListener("churrasplan:aparencia", function (evento) {
            if (evento.detail.efeitos === "reduzidos") {
                desfazerRevelacao();
                pararPalco();
            } else if (!cena) {
                quandoOcioso(iniciarPalco);
            }
        });
        // Voltando pelo histórico (bfcache), a cena continua; saindo, libera a GPU
        window.addEventListener("pagehide", function (evento) {
            if (!evento.persisted) pararPalco();
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
