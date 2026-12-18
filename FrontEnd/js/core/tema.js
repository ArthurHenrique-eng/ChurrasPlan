/**
 * tema.js — motor de tema do ChurrasPlan (identidade Hybrid).
 *
 * Carregado no <head>, sem defer, antes das folhas de estilo terminarem: grava
 * o tema resolvido em <html data-tema="claro|escuro"> antes da primeira
 * pintura, para a página nunca piscar no tema errado. A CSP não permite script
 * inline, por isso o arquivo é externo e pequeno.
 *
 * Preferências guardadas no navegador (localStorage):
 *   churrasplan.tema    "auto" (padrão, segue o aparelho) | "claro" | "escuro"
 *   churrasplan.efeitos "completos" (padrão) | "reduzidos"
 * Movimento reduzido no sistema sempre vale como "reduzidos".
 *
 * Também troca o logotipo e a cor da barra do navegador quando a escolha
 * difere do aparelho, desenha o botão "Aparência" no cabeçalho e avisa as
 * cenas 3D pelo evento "churrasplan:aparencia" no document.
 *
 * <html data-palco="sim|nao"> reserva, antes da primeira pintura, o espaço
 * das áreas 3D das páginas que têm palco, para a página não pular quando a
 * cena chega. A página com palco marca a própria tag deste script com
 * data-palco; nela, na primeira visita, um contexto WebGL 2 de teste é aberto
 * e fechado (sem renderização por software) e o resultado fica guardado em
 * churrasplan.webgl ("1:<quando>" ou "0:<quando>"; a recusa é testada de
 * novo depois de 30 dias). Assim a decisão sai antes da primeira pintura e o
 * espaço reservado não some depois. window.ChurrasPlanCapacidade expõe o
 * nível de 3D do aparelho para js/core/movimento.js.
 *
 * <html data-escala="90|100">: no computador, o site é desenhado a 90%, como
 * o zoom de 90% do navegador (regra em css/ds.css). Isso usa a propriedade
 * CSS zoom e só vale onde ela segue o padrão (getBoundingClientRect devolve a
 * posição que se vê na tela, a mesma de clientX); o palco 3D e o cartão das
 * peças dependem disso para casar ponteiro e cena. Sem o padrão, fica 100%.
 * Não altera dados, regras de negócio nem chamadas de API.
 */
(function () {
    "use strict";

    var CHAVE_TEMA = "churrasplan.tema";
    var CHAVE_EFEITOS = "churrasplan.efeitos";
    var CHAVE_WEBGL = "churrasplan.webgl";
    var NOVA_TENTATIVA_MS = 30 * 24 * 60 * 60 * 1000;
    var raiz = document.documentElement;
    var scriptTema = document.currentScript;
    var paginaComPalco = Boolean(scriptTema && scriptTema.hasAttribute("data-palco"));
    var mmEscuro = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    var mmReduzir = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    // Só para teste local (?efeitos3d=forcar em localhost): aceita WebGL por
    // software e ignora memória e núcleos. Em produção não tem efeito.
    var forcar3d = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname) &&
        /[?&]efeitos3d=forcar\b/.test(window.location.search);
    var webglNestaCarga = null;

    function ler(chave) {
        try {
            return window.localStorage.getItem(chave);
        } catch (erro) {
            return null; // armazenamento bloqueado: segue o padrão
        }
    }

    function gravar(chave, valor) {
        try {
            window.localStorage.setItem(chave, valor);
        } catch (erro) {
            // Modo privado ou cota cheia: a escolha vale só nesta página.
        }
    }

    function preferenciaTema() {
        var valor = ler(CHAVE_TEMA);
        return valor === "claro" || valor === "escuro" ? valor : "auto";
    }

    function preferenciaEfeitos() {
        return ler(CHAVE_EFEITOS) === "reduzidos" ? "reduzidos" : "completos";
    }

    function resolverTema(preferencia) {
        if (preferencia !== "auto") return preferencia;
        return mmEscuro && mmEscuro.matches ? "escuro" : "claro";
    }

    function resolverEfeitos(preferencia) {
        if (mmReduzir && mmReduzir.matches) return "reduzidos";
        return preferencia;
    }

    // <source media="(prefers-color-scheme: dark)"> do logotipo e as duas
    // <meta name="theme-color" media=…>: quando a escolha difere do aparelho,
    // a media de cada um passa a refletir a escolha; no automático, volta.
    function sincronizarMidias(tema, preferencia) {
        var seletor = 'source[media*="prefers-color-scheme"], meta[name="theme-color"][media*="prefers-color-scheme"]';
        var lista = document.querySelectorAll(seletor);
        for (var i = 0; i < lista.length; i += 1) {
            var el = lista[i];
            var original = el.getAttribute("data-media-original");
            if (original === null) {
                original = el.getAttribute("media");
                el.setAttribute("data-media-original", original);
            }
            if (preferencia === "auto") {
                el.setAttribute("media", original);
                continue;
            }
            var paraEscuro = original.indexOf("dark") !== -1;
            el.setAttribute("media", (paraEscuro === (tema === "escuro")) ? "all" : "not all");
        }
    }

    // ------------------------------------------------------------ capacidade 3D
    // Verificações baratas, sem abrir contexto WebGL.
    function aparelhoServe(efeitos) {
        if (efeitos === "reduzidos") return false;
        if (raiz.hasAttribute("data-palco-recusado")) return false; // falhou nesta página
        if (typeof window.WebGL2RenderingContext === "undefined") return false;
        var conexao = navigator.connection;
        if (conexao && (conexao.saveData || /2g/.test(conexao.effectiveType || ""))) return false;
        if (forcar3d) return true;
        if (navigator.deviceMemory && navigator.deviceMemory < 2) return false;
        if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 2) return false;
        return true;
    }

    // true/false de uma visita anterior, ou null quando ainda não se sabe.
    function webglGuardado() {
        if (forcar3d) return null;
        var valor = ler(CHAVE_WEBGL);
        if (!valor) return null;
        var partes = valor.split(":");
        if (partes[0] === "1") return true;
        var quando = Number(partes[1]) || 0;
        return Date.now() - quando < NOVA_TENTATIVA_MS ? false : null;
    }

    function lembrarWebgl(funciona) {
        webglNestaCarga = funciona;
        if (!forcar3d) gravar(CHAVE_WEBGL, (funciona ? "1" : "0") + ":" + Date.now());
    }

    // Abre e fecha um contexto WebGL 2 de teste. failIfMajorPerformanceCaveat
    // recusa renderização por software, que não aguenta a cena.
    function sondarWebgl() {
        if (webglNestaCarga !== null) return webglNestaCarga;
        var guardado = webglGuardado();
        if (guardado !== null) {
            webglNestaCarga = guardado;
            return guardado;
        }
        var funciona = false;
        try {
            var gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !forcar3d });
            if (gl) {
                funciona = true;
                var perda = gl.getExtension("WEBGL_lose_context");
                if (perda) perda.loseContext();
            }
        } catch (erro) {
            funciona = false; // navegador recusou o contexto: sem 3D
        }
        lembrarWebgl(funciona);
        return funciona;
    }

    function palcoProvavel(efeitos) {
        if (!aparelhoServe(efeitos)) return "nao";
        if (paginaComPalco) return sondarWebgl() ? "sim" : "nao";
        return webglGuardado() === false ? "nao" : "sim";
    }

    // "alto" (mouse, 4 GB e 4 núcleos ou mais), "medio" ou null (sem 3D).
    function nivel3d() {
        if (!aparelhoServe(estado().efeitos) || !sondarWebgl()) return null;
        var memoria = navigator.deviceMemory || 8;
        var nucleos = navigator.hardwareConcurrency || 4;
        var toque = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : true;
        return !toque && memoria >= 4 && nucleos >= 4 ? "alto" : "medio";
    }

    function estado() {
        var preferencia = preferenciaTema();
        var efeitosPreferidos = preferenciaEfeitos();
        return {
            preferencia: preferencia,
            tema: resolverTema(preferencia),
            efeitosPreferidos: efeitosPreferidos,
            efeitos: resolverEfeitos(efeitosPreferidos)
        };
    }

    function aplicar() {
        var atual = estado();
        raiz.setAttribute("data-tema", atual.tema);
        raiz.setAttribute("data-tema-preferencia", atual.preferencia);
        raiz.setAttribute("data-efeitos", atual.efeitos);
        raiz.setAttribute("data-palco", palcoProvavel(atual.efeitos));
        sincronizarMidias(atual.tema, atual.preferencia);
        return atual;
    }

    function avisar(atual) {
        var evento;
        try {
            evento = new CustomEvent("churrasplan:aparencia", { detail: atual });
        } catch (erro) {
            return;
        }
        document.dispatchEvent(evento);
    }

    // Troca de tema com uma revelação circular a partir do botão, quando o
    // navegador tem View Transitions e os efeitos estão ligados.
    function trocar(mudanca, origem) {
        var antes = estado();
        mudanca();
        var depois = estado();
        if (antes.tema === depois.tema || depois.efeitos === "reduzidos" || !document.startViewTransition) {
            avisar(aplicar());
            return;
        }
        // Volta ao tema anterior por um instante para a transição fotografar o antes.
        raiz.setAttribute("data-tema", antes.tema);
        var caixa = origem && origem.getBoundingClientRect ? origem.getBoundingClientRect() : null;
        var x = caixa ? caixa.left + caixa.width / 2 : window.innerWidth - 40;
        var y = caixa ? caixa.top + caixa.height / 2 : 40;
        var raio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        raiz.style.setProperty("--tema-x", x + "px");
        raiz.style.setProperty("--tema-y", y + "px");
        raiz.style.setProperty("--tema-raio", raio + "px");
        raiz.classList.add("tema-revelando");
        var transicao = document.startViewTransition(function () {
            avisar(aplicar());
        });
        transicao.finished.then(limpar, limpar);
        function limpar() {
            raiz.classList.remove("tema-revelando");
        }
    }

    // ---------------------------------------------------------------- botão
    var ICONES = {
        claro: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
        escuro: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
        auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor" stroke="none"/>'
    };
    var NOMES = { auto: "automático", claro: "claro", escuro: "escuro" };
    var contador = 0;

    function svg(nome) {
        return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONES[nome] + "</svg>";
    }

    function suportaPopover() {
        return typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
    }

    function montarControle() {
        contador += 1;
        var id = "aparencia-menu-" + contador;
        var raizControle = document.createElement("div");
        raizControle.className = "aparencia";
        raizControle.innerHTML =
            '<button class="aparencia__botao" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="' + id + '">' +
                '<span class="aparencia__icone" data-aparencia-icone></span>' +
                '<span class="sr-only" data-aparencia-rotulo></span>' +
            "</button>" +
            '<div class="aparencia__menu" id="' + id + '" role="group" aria-label="Aparência">' +
                '<fieldset class="aparencia__grupo">' +
                    "<legend>Tema</legend>" +
                    opcao(id, "auto", "Automático", "Segue o aparelho") +
                    opcao(id, "claro", "Claro", "") +
                    opcao(id, "escuro", "Escuro", "") +
                "</fieldset>" +
                '<label class="aparencia__efeitos">' +
                    '<input type="checkbox" data-aparencia-efeitos>' +
                    "<span><strong>Efeitos 3D e animações</strong>" +
                    '<small data-aparencia-efeitos-nota>Desligue para economizar bateria.</small></span>' +
                "</label>" +
            "</div>";

        var botao = raizControle.querySelector("button");
        var menu = raizControle.querySelector(".aparencia__menu");

        if (suportaPopover()) {
            menu.setAttribute("popover", "");
            botao.setAttribute("popovertarget", id);
            menu.addEventListener("toggle", function (evento) {
                botao.setAttribute("aria-expanded", String(evento.newState === "open"));
            });
        } else {
            menu.hidden = true;
            botao.addEventListener("click", function () {
                menu.hidden = !menu.hidden;
                botao.setAttribute("aria-expanded", String(!menu.hidden));
            });
            document.addEventListener("click", function (evento) {
                if (!raizControle.contains(evento.target)) {
                    menu.hidden = true;
                    botao.setAttribute("aria-expanded", "false");
                }
            });
        }
        document.addEventListener("keydown", function (evento) {
            if (evento.key !== "Escape" || botao.getAttribute("aria-expanded") !== "true") return;
            if (menu.hidePopover) menu.hidePopover(); else menu.hidden = true;
            botao.setAttribute("aria-expanded", "false");
            botao.focus();
        });

        raizControle.addEventListener("change", function (evento) {
            var alvo = evento.target;
            if (alvo.name === id + "-tema") {
                trocar(function () { gravar(CHAVE_TEMA, alvo.value); }, botao);
            } else if (alvo.hasAttribute("data-aparencia-efeitos")) {
                gravar(CHAVE_EFEITOS, alvo.checked ? "completos" : "reduzidos");
                avisar(aplicar());
            }
            atualizarControles();
        });
        return raizControle;
    }

    function opcao(id, valor, titulo, nota) {
        return '<label class="aparencia__opcao">' +
            '<input type="radio" name="' + id + '-tema" value="' + valor + '">' +
            '<span class="aparencia__opcao-icone">' + svg(valor) + "</span>" +
            "<span>" + titulo + (nota ? "<small>" + nota + "</small>" : "") + "</span>" +
            "</label>";
    }

    function atualizarControles() {
        var atual = estado();
        var sistemaReduz = Boolean(mmReduzir && mmReduzir.matches);
        var controles = document.querySelectorAll(".aparencia");
        for (var i = 0; i < controles.length; i += 1) {
            var c = controles[i];
            c.querySelector("[data-aparencia-icone]").innerHTML = svg(atual.preferencia === "auto" ? "auto" : atual.tema);
            c.querySelector("[data-aparencia-rotulo]").textContent = "Aparência: tema " + NOMES[atual.preferencia];
            var radios = c.querySelectorAll('input[type="radio"]');
            for (var j = 0; j < radios.length; j += 1) radios[j].checked = radios[j].value === atual.preferencia;
            var efeitos = c.querySelector("[data-aparencia-efeitos]");
            efeitos.checked = atual.efeitos === "completos";
            efeitos.disabled = sistemaReduz;
            c.querySelector("[data-aparencia-efeitos-nota]").textContent = sistemaReduz
                ? "O aparelho pede movimento reduzido."
                : "Desligue para economizar bateria.";
        }
    }

    // Cabeçalhos conhecidos: site público, barra do app e páginas de conta.
    function inserirControles() {
        var alvos = [
            [".site-header__inner", "fim"],
            [".app-bar__end", "inicio"],
            [".auth-topbar__inner", "antes-ultimo"]
        ];
        for (var i = 0; i < alvos.length; i += 1) {
            var lugares = document.querySelectorAll(alvos[i][0]);
            for (var j = 0; j < lugares.length; j += 1) {
                var lugar = lugares[j];
                if (lugar.querySelector(".aparencia")) continue;
                var controle = montarControle();
                if (alvos[i][1] === "inicio") lugar.insertBefore(controle, lugar.firstChild);
                else if (alvos[i][1] === "antes-ultimo" && lugar.lastElementChild) lugar.insertBefore(controle, lugar.lastElementChild);
                else lugar.appendChild(controle);
            }
        }
        atualizarControles();
    }

    // ------------------------------------------------------------ escala 90%
    // Um bloco com zoom 0,5 e um filho 100 px adiante: no zoom padronizado,
    // o filho aparece 50 px adiante e com 50 px de largura.
    function zoomPadronizado() {
        if (!window.CSS || !window.CSS.supports || !window.CSS.supports("zoom", "0.5")) return false;
        var caixa = document.createElement("div");
        var filho = document.createElement("div");
        caixa.style.cssText = "position:absolute;left:0;top:0;width:200px;height:2px;zoom:0.5;visibility:hidden;pointer-events:none";
        filho.style.cssText = "margin-left:100px;width:100px;height:2px";
        caixa.appendChild(filho);
        raiz.appendChild(caixa);
        var c = caixa.getBoundingClientRect();
        var f = filho.getBoundingClientRect();
        raiz.removeChild(caixa);
        return Math.abs(f.left - c.left - 50) < 1 && Math.abs(f.width - 50) < 1;
    }

    // ---------------------------------------------------------------- início
    raiz.setAttribute("data-escala", zoomPadronizado() ? "90" : "100");
    aplicar();

    function aoMudarSistema() {
        avisar(aplicar());
        atualizarControles();
    }
    if (mmEscuro && mmEscuro.addEventListener) mmEscuro.addEventListener("change", aoMudarSistema);
    if (mmReduzir && mmReduzir.addEventListener) mmReduzir.addEventListener("change", aoMudarSistema);
    // Com efeitos reduzidos, a navegação entre páginas não anima.
    function pularTransicao(evento) {
        if (evento.viewTransition && estado().efeitos === "reduzidos") evento.viewTransition.skipTransition();
    }
    window.addEventListener("pageswap", pularTransicao);
    window.addEventListener("pagereveal", pularTransicao);
    window.addEventListener("storage", function (evento) {
        if (evento.key === CHAVE_TEMA || evento.key === CHAVE_EFEITOS) aoMudarSistema();
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            aplicar();
            inserirControles();
        });
    } else {
        inserirControles();
    }

    window.ChurrasPlanCapacidade = {
        nivel3d: nivel3d,
        forcar3d: forcar3d,
        efeitos: function () {
            return raiz.getAttribute("data-efeitos") !== "reduzidos";
        },
        // O renderizador não abriu: lembra para não reservar o palco de novo.
        recusarWebgl: function () {
            lembrarWebgl(false);
        }
    };

    window.ChurrasPlanTema = {
        estado: estado,
        definirTema: function (preferencia) {
            if (preferencia !== "auto" && preferencia !== "claro" && preferencia !== "escuro") return;
            trocar(function () { gravar(CHAVE_TEMA, preferencia); }, null);
            atualizarControles();
        },
        definirEfeitos: function (valor) {
            gravar(CHAVE_EFEITOS, valor === "reduzidos" ? "reduzidos" : "completos");
            avisar(aplicar());
            atualizarControles();
        }
    };
})();
