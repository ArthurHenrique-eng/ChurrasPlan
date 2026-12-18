/**
 * cenas/home.js — a história da página inicial em 3D, com objetos reais.
 *
 * Cinco capítulos, na ordem da página, cada um com uma área livre marcada no
 * HTML por data-palco-foco:
 *   0 churrasco         a churrasqueira acesa com as carnes, a caixa térmica
 *                       com latas e gelo e o saco de carvão
 *   1 ingredientes      as carnes, o pão, as latas, o gelo e o carvão sobem
 *                       e se arrumam sobre uma tábua de ripas de madeira
 *   2 planejamento      um prato por convidado em volta da picanha fatiada
 *   3 lista             as compras no carrinho, as que faltam por cima
 *   4 estabelecimentos  o carrinho chega à loja, com os pinos do mapa
 *
 * Os modelos são escaneamentos e modelagens de objetos de verdade (licença
 * CC BY 4.0, créditos em creditos-3d.html), preparados por
 * scripts/3d/preparar-reais.mjs. A tábua, o prato e o cubo de gelo foram
 * feitos no Blender para o site (scripts/3d/blender/modelar.py); a loja e o
 * pino continuam desenhados em código.
 *
 * A posição da página vira um número contínuo h (0 a 4): o meio da tela entre
 * os centros de dois focos. Cada objeto tem uma pose por capítulo em que
 * aparece; entre capítulos ele interpola, entra ou sai, com atraso próprio.
 *
 * O texto da página conversa com a cena: um elemento com
 * data-palco-alvo="carne" (por exemplo) destaca os objetos de carne do
 * capítulo dele quando recebe o ponteiro ou um toque (e o foco do teclado,
 * nos que recebem foco: botões, links e cartões); e apontar ou tocar um
 * objeto na cena destaca as linhas do texto que falam dele (classe
 * palco-ligado). Os destacados sobem de leve e ganham um brilho quente; os
 * recipientes (churrasqueira, caixa térmica) ficam parados. O conteúdo
 * continua todo no HTML.
 *
 * Apontar ou tocar uma peça que tem linha na folha de contas (carne,
 * bebidas, carvão, gelo) abre junto dela um cartão com o que a folha diz para
 * a turma escolhida: nome, total e regra, copiados da própria linha. O cartão
 * é só visual (aria-hidden); quem usa teclado ou leitor de tela lê a folha.
 *
 * Os números vêm da folha de contas (evento churrasplan:conta de
 * js/home-unificado.js): carnes na grelha, carvão, latas, gelo e pratos
 * acompanham a turma. A cena só lê esses números; nenhuma conta é feita aqui.
 */
import {
    CanvasTexture,
    Color,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    Quaternion,
    ShadowMaterial,
    Vector3
} from "../three.js";
import { Palco, ceder } from "../motor.js";
import { escolherQualidade } from "../qualidade.js";
import { Iluminacao, corDoTema } from "../luzes.js";
import { Brasas, Fumaca } from "../particulas.js";
import { Enquadramento, amortecer } from "../camera.js";
import { Interacao } from "../interacao.js";
import { carregarKit, malhaUnica, modelo } from "../carregador.js";

const CAPITULOS = ["churrasco", "ingredientes", "planejamento", "lista", "estabelecimentos"];

// meia: meia largura e meia altura do assunto visto da câmera (m); chao: altura
// da sombra (os capítulos que flutuam têm o chão logo abaixo dos objetos)
const POSES_CAMERA = [
    { azimute: 0.42, elevacao: 0.64, meia: [0.9, 0.56], foco: [0.1, 0.44, 0.04], chao: 0 },
    { azimute: 0.08, elevacao: 1.02, meia: [0.46, 0.34], foco: [0.02, 0.68, 0.02], chao: 0.644 },
    { azimute: 0.5, elevacao: 0.82, meia: [0.62, 0.46], foco: [0, 0.06, 0], chao: 0 },
    { azimute: -0.7, elevacao: 0.34, meia: [0.48, 0.6], foco: [0, 0.62, 0], chao: 0 },
    { azimute: -0.38, elevacao: 0.2, meia: [0.95, 0.68], foco: [0.12, 0.58, 0], chao: 0 }
];

// Grelha da churrasqueira de tambor, já girada de frente para a câmera
const GRELHA = { y: 0.476, z: 0.065, meiaX: 0.25, meiaZ: 0.1, raio: 0.21 };
// Carnes na grelha: até oito peças, na ordem em que entram
const TIPOS_PECA = ["bife", "linguica", "bife", "bife", "linguica", "bife", "linguica", "bife"];
// Tom da carne selada: multiplica a textura do corte cru enquanto está na grelha
const CARNE_SELADA = new Color(0.72, 0.56, 0.46);
const CARNE_CRUA = new Color(1, 1, 1);
const MAX_LATAS = 8;
const MAX_GELO = 14;
const MAX_PRATOS = 40;
// Caixa térmica: posição, giro e escala no capítulo 0
const CAIXA = { p: [0.64, 0, 0.16], giro: -0.42, s: 0.85, tampa: 0.318 };

// Rascunhos das manchas de contato na tábua (reaproveitados a cada quadro)
const MANCHA_CENTRO = new Vector3();
const MANCHA_POSICAO = new Vector3();
const MANCHA_ESCALA = new Vector3();
const MANCHA_MATRIZ = new Matrix4();
const MANCHA_GIRO = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

// Rascunhos do cartão das peças
const CARTAO_CENTRO = new Vector3();
const CARTAO_PONTA = new Vector3();
const CARTAO_CIMA = new Vector3();
// Toque numa peça com cartão: tempo para ler antes de fechar (s)
const CARTAO_TOQUE_S = 3.2;

const suave = (t) => t * t * (3 - 2 * t);
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// Objeto da história: poses por capítulo, entrada e saída, e destaque
class Ator {
    constructor(objeto, { poses, atraso = 0, entrada = [0, -0.4, 0], saida = [0, 0.5, 0], alvos = [], parado = false }) {
        this.objeto = objeto;
        this.poses = poses; // { [capitulo]: { p:[x,y,z], r:[x,y,z], s } }
        this.atraso = atraso;
        this.entrada = entrada;
        this.saida = saida;
        this.alvos = new Set(alvos); // nomes ligados ao texto (carne, gelo…)
        this.fator = {}; // multiplicador de escala por capítulo (quantidade da turma)
        this.destaque = 0; // 0 a 1, amortecido
        // Recipiente (churrasqueira, caixa térmica, carvão no tambor): é
        // apontável, mas não sobe nem cresce, para o conteúdo não atravessá-lo
        this.parado = parado;
        this.materiais = new Set(); // materiais que ganham o brilho do destaque
        this.pronto = true; // false enquanto os shaders do objeto compilam
        this.chegada = 1; // 0 a 1: objetos carregados depois entram crescendo
        objeto.rotation.order = "YZX";
    }

    pose(capitulo) {
        const pose = this.poses[capitulo];
        if (!pose) return null;
        const fator = this.fator[capitulo] ?? 1;
        return fator > 0.001 ? { ...pose, s: (pose.s ?? 1) * fator } : null;
    }

    aplicar(h) {
        if (!this.pronto) {
            this.objeto.visible = false;
            return 0;
        }
        const a = Math.floor(limitar(h, 0, CAPITULOS.length - 1));
        const b = Math.min(a + 1, CAPITULOS.length - 1);
        const f = suave(limitar((h - a - this.atraso) / (1 - 0.35), 0, 1));
        const pa = this.pose(a);
        const pb = b !== a ? this.pose(b) : null;
        const o = this.objeto;
        let p;
        let r;
        let s;
        if (pa && pb) {
            p = pa.p.map((v, i) => v + (pb.p[i] - v) * f);
            r = (pa.r || [0, 0, 0]).map((v, i) => v + ((pb.r || [0, 0, 0])[i] - v) * f);
            s = (pa.s ?? 1) + ((pb.s ?? 1) - (pa.s ?? 1)) * f;
        } else if (pa) {
            p = pa.p.map((v, i) => v + this.saida[i] * f);
            r = pa.r || [0, 0, 0];
            s = (pa.s ?? 1) * (1 - f);
        } else if (pb) {
            p = pb.p.map((v, i) => v + this.entrada[i] * (1 - f));
            r = pb.r || [0, 0, 0];
            s = (pb.s ?? 1) * f;
        } else {
            o.visible = false;
            return 0;
        }
        s *= this.chegada;
        // Destacado: sobe um pouco e cresce de leve, sem sair do lugar
        const d = this.parado ? 0 : this.destaque;
        o.position.set(p[0], p[1] + d * 0.045 * Math.max(0.6, s), p[2]);
        o.rotation.set(r[0], r[1], r[2]);
        o.scale.setScalar(Math.max(s * (1 + d * 0.07), 0.0001));
        o.visible = s > 0.002;
        return s;
    }
}

// Esfera que envolve o objeto (no espaço dele), para apontar com o ponteiro
function esferaDe(objeto) {
    objeto.updateMatrixWorld(true);
    const inversa = new Matrix4().copy(objeto.matrixWorld).invert();
    const esferas = [];
    objeto.traverse((o) => {
        if (!o.isMesh) return;
        if (o.isInstancedMesh) {
            if (!o.count) return;
            o.computeBoundingSphere();
        } else if (!o.geometry.boundingSphere) {
            o.geometry.computeBoundingSphere();
        }
        const base = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere;
        const relativa = new Matrix4().multiplyMatrices(inversa, o.matrixWorld);
        const centro = base.center.clone().applyMatrix4(relativa);
        const escala = new Vector3().setFromMatrixScale(relativa);
        esferas.push({ centro, raio: base.radius * Math.max(escala.x, escala.y, escala.z) });
    });
    if (!esferas.length) return { centro: new Vector3(), raio: 0.05 };
    const centro = esferas.reduce((soma, e) => soma.add(e.centro), new Vector3()).multiplyScalar(1 / esferas.length);
    const raio = Math.max(...esferas.map((e) => e.centro.distanceTo(centro) + e.raio));
    return { centro, raio };
}

// A mesma esfera, medida com o objeto na origem e em escala 1: fora do
// capítulo dele a escala é 0 e a matriz não teria inversa
function esferaNaOrigem(o) {
    const guardado = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() };
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, 1, 1);
    const esfera = esferaDe(o);
    o.position.copy(guardado.p);
    o.rotation.copy(guardado.r);
    o.scale.copy(guardado.s);
    o.updateMatrixWorld(true);
    return esfera;
}

// Mancha de sombra macia (sem mapa de sombras, no nível médio)
function texturaMancha() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.55, "rgba(0,0,0,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new CanvasTexture(canvas);
}

function sorteio(semente) {
    let s = semente >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

// Ponto da tampa da caixa térmica (dx, dz no espaço da caixa) em coordenadas do mundo
function naTampa(dx, dz, altura = 0) {
    const c = Math.cos(CAIXA.giro);
    const s = Math.sin(CAIXA.giro);
    const x = dx * CAIXA.s;
    const z = dz * CAIXA.s;
    return [CAIXA.p[0] + x * c + z * s, CAIXA.tampa * CAIXA.s + altura, CAIXA.p[2] - x * s + z * c];
}

export class CenaHome {
    constructor({ nivel, aceitarSoftware = false, aoFalhar }) {
        this.focos = Array.from(document.querySelectorAll("[data-palco-foco]"))
            .sort((a, b) => CAPITULOS.indexOf(a.dataset.palcoFoco) - CAPITULOS.indexOf(b.dataset.palcoFoco));
        if (this.focos.length !== CAPITULOS.length) throw new Error("A página não marca os cinco capítulos do palco");
        this.aoFalhar = aoFalhar;
        this.qualidade = { ...escolherQualidade(nivel), aceitarSoftware };

        this.conteiner = document.createElement("div");
        this.conteiner.className = "palco-3d";
        this.conteiner.setAttribute("aria-hidden", "true");
        document.body.prepend(this.conteiner);
        this.palco = new Palco({
            conteiner: this.conteiner,
            qualidade: this.qualidade,
            aoPerderContexto: () => this.falhar(new Error("Contexto WebGL perdido")),
            aoReduzir: (q) => this.aoReduzir(q)
        });

        const cena = this.palco.cena;
        this.mundo = new Group();
        cena.add(this.mundo);
        this.luzes = new Iluminacao(cena, this.palco.renderizador, { sombras: this.qualidade.sombras });
        this.enquadramento = new Enquadramento(this.palco.camera);
        this.interacao = new Interacao({ areaArrastar: document.querySelector("[data-palco-arrastar]") });
        this.atores = [];
        this.materiaisBrilho = new Set();
        this.corBrilho = new Color(0xa64b32);
        this.pecas = [];
        this.latas = [];
        this.h = 0;
        this.hAlvo = 0;
        this.area = { x: 0, y: 0, largura: 1, altura: 1 };
        this.conta = window.ChurrasPlanContaHome || null;
        this.visiveis = new Set();
        this.tema = document.documentElement.getAttribute("data-tema") || "claro";
        this.mercadoPedido = false;
        this.lote = null; // atores que esperam a compilação dos shaders
        this.chama = 0; // fogo atiçado (título e botão do herói)
        this.destaque = null; // { alvos:Set, capitulo, ate }
        this.tempo = 0;

        this.montarChao();
        this.aoConta = (evento) => this.aplicarConta(evento.detail);
        document.addEventListener("churrasplan:conta", this.aoConta);
        this.aoAparencia = (evento) => this.aplicarTema(evento.detail.tema);
        document.addEventListener("churrasplan:aparencia", this.aoAparencia);
        this.ligarTexto();
        this.montarCartao();

        // Desenha só com algum foco na tela
        this.observador = new IntersectionObserver((entradas) => {
            for (const e of entradas) {
                if (e.isIntersecting) this.visiveis.add(e.target);
                else this.visiveis.delete(e.target);
                if (e.isIntersecting && e.target.dataset.palcoFoco !== "churrasco") this.pedirMercado();
            }
            this.palco.definirAtivo(this.visiveis.size > 0 && this.pronta);
        }, { rootMargin: "25% 0px 25% 0px" });
        this.focos.forEach((f) => this.observador.observe(f));
        this.palco.aoQuadro((dt, tempo) => this.quadro(dt, tempo));
    }

    falhar(erro) {
        if (this.falhou) return;
        this.falhou = true;
        if (this.aoFalhar) this.aoFalhar(erro);
    }

    montarChao() {
        if (this.qualidade.sombras) {
            this.chaoSombra = new Mesh(new PlaneGeometry(12, 12), new ShadowMaterial({ opacity: 0.2, transparent: true, depthWrite: false }));
            this.chaoSombra.rotation.x = -Math.PI / 2;
            this.chaoSombra.receiveShadow = true;
            this.chaoSombra.renderOrder = -1;
            this.palco.cena.add(this.chaoSombra);
        }
        this.mancha = new Mesh(
            new PlaneGeometry(1, 1),
            new MeshBasicMaterial({ map: texturaMancha(), transparent: true, depthWrite: false, opacity: 0.6, color: 0x1a1410 })
        );
        this.mancha.rotation.x = -Math.PI / 2;
        this.mancha.position.y = 0.002;
        this.mancha.renderOrder = -1;
        this.mancha.visible = !this.qualidade.sombras;
        this.palco.cena.add(this.mancha);
    }

    // ------------------------------------------------------------ texto <-> cena
    // Cada elemento com data-palco-alvo fala de objetos do capítulo da seção
    // em que está. Ponteiro, foco e toque destacam; sair solta.
    ligarTexto() {
        const secoes = this.focos.map((f) => f.closest("section"));
        this.ligacoes = [];
        for (const elemento of document.querySelectorAll("[data-palco-alvo]")) {
            const capitulo = secoes.findIndex((s) => s && s.contains(elemento));
            if (capitulo < 0) continue;
            const alvos = elemento.getAttribute("data-palco-alvo").split(/\s+/).filter(Boolean);
            const entrar = (evento) => {
                if (evento.type === "pointerenter" && evento.pointerType !== "mouse") return;
                // Foco vindo de clique ou toque não prende o destaque até o blur
                if (evento.type === "focusin" && !elemento.matches(":focus-visible, :has(:focus-visible)")) return;
                this.destacar(alvos, capitulo, evento.type === "pointerdown" ? 1.8 : Infinity, elemento);
            };
            const sair = (evento) => {
                if (evento.type === "pointerleave" && evento.pointerType !== "mouse") return;
                if (this.destaque && this.destaque.fonte === elemento) this.soltar();
            };
            const ouvintes = [["pointerenter", entrar], ["focusin", entrar], ["pointerdown", entrar], ["pointerleave", sair], ["focusout", sair]];
            for (const [tipo, funcao] of ouvintes) elemento.addEventListener(tipo, funcao);
            this.ligacoes.push({ elemento, alvos, capitulo, ouvintes });
        }

        // Da cena para o texto: apontar ou tocar um objeto nas janelas do palco
        this.ponteiro = null;
        this.janelas = this.focos.map((janela, capitulo) => {
            const mover = (evento) => {
                if (evento.pointerType !== "mouse") return;
                this.ponteiro = { x: evento.clientX, y: evento.clientY, capitulo, janela, toque: false };
            };
            const sair = (evento) => {
                // No toque, o navegador manda pointerleave logo depois do
                // pointerup: o toque tem prazo próprio e não fecha aqui
                if (evento.pointerType && evento.pointerType !== "mouse") return;
                this.ponteiro = null;
                janela.style.cursor = "";
                if (this.destaque && this.destaque.fonte === janela) this.soltar();
            };
            let inicio = null;
            const apertar = (evento) => {
                inicio = { x: evento.clientX, y: evento.clientY };
            };
            const soltarToque = (evento) => {
                // Toque ou clique sem arrastar: aponta o objeto por 1,8 s
                if (!inicio || Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > 8) return;
                inicio = null;
                this.ponteiro = { x: evento.clientX, y: evento.clientY, capitulo, janela, toque: true };
            };
            const ouvintes = [["pointermove", mover], ["pointerleave", sair], ["pointerdown", apertar], ["pointerup", soltarToque]];
            for (const [tipo, funcao] of ouvintes) janela.addEventListener(tipo, funcao);
            return { janela, ouvintes };
        });
    }

    destacar(alvos, capitulo, duracao, fonte) {
        // "tudo" é uma onda curta pelo capítulo, mesmo com o foco parado no link
        if (alvos.includes("tudo")) duracao = Math.min(duracao, 1.6);
        const atual = this.destaque;
        if (atual && atual.fonte === fonte && atual.alvos.size === alvos.length && alvos.every((a) => atual.alvos.has(a))) {
            atual.ate = this.tempo + duracao;
            return;
        }
        this.destaque = { alvos: new Set(alvos), capitulo, ate: this.tempo + duracao, fonte };
        if (alvos.includes("fogo")) this.chamaAlvo = 1;
        // O cartão é da cena: destaque vindo do texto não abre nem mantém
        if (!this.focos.includes(fonte)) this.esconderCartao();
        this.marcarTexto();
    }

    soltar() {
        this.destaque = null;
        this.chamaAlvo = 0;
        this.esconderCartao();
        this.marcarTexto();
    }

    // O texto ligado ao destaque ganha a classe palco-ligado (veja home.css)
    marcarTexto() {
        const d = this.destaque;
        for (const { elemento, alvos, capitulo } of this.ligacoes) {
            const ligado = Boolean(d && d.capitulo === capitulo && (alvos.some((a) => d.alvos.has(a)) || d.alvos.has("tudo")));
            elemento.classList.toggle("palco-ligado", ligado);
        }
    }

    // Objeto sob o ponteiro: entre as esferas que, projetadas na tela, contêm
    // o ponto, vence a menor (a carne sobre a grelha ganha da churrasqueira).
    // Sem raio por triângulo: os objetos são poucos.
    apontar() {
        const p = this.ponteiro;
        if (!p) return;
        const tela = this.palco.tela;
        const camera = this.palco.camera;
        camera.updateMatrixWorld();
        const centro = new Vector3();
        const borda = new Vector3();
        const direita = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        let achado = null;
        let menor = Infinity;
        for (const ator of this.atores) {
            if (!ator.esfera || !ator.alvos.size || !ator.objeto.visible || !ator.poses[p.capitulo]) continue;
            if (Math.abs(this.h - p.capitulo) > 0.5) continue;
            const o = ator.objeto;
            centro.copy(ator.esfera.centro).applyMatrix4(o.matrixWorld);
            const raio = ator.esfera.raio * o.scale.x;
            borda.copy(direita).multiplyScalar(raio).add(centro).project(camera);
            centro.project(camera);
            const x = (centro.x * 0.5 + 0.5) * tela.largura;
            const y = (-centro.y * 0.5 + 0.5) * tela.altura;
            const raioPx = Math.abs((borda.x - centro.x) * 0.5 * tela.largura);
            if (Math.hypot(p.x - x, p.y - y) <= raioPx * 0.9 && raioPx < menor) {
                menor = raioPx;
                achado = ator;
            }
        }
        p.janela.style.cursor = achado && !p.toque ? "pointer" : "";
        if (achado) {
            const linha = this.linhaDaConta(achado);
            this.destacar([...achado.alvos], p.capitulo, p.toque ? (linha ? CARTAO_TOQUE_S : 1.8) : Infinity, p.janela);
            if (linha) this.mostrarCartao(achado, linha);
            else this.esconderCartao();
        } else if (this.destaque && this.destaque.fonte === p.janela && !p.toque) {
            this.soltar();
        }
        if (p.toque) this.ponteiro = null;
    }

    // ------------------------------------------------------------ cartão das peças
    // Um cartão só, fora do <main>: fica de fora da escala de 90% do
    // computador (css/ds.css), porque é posicionado em pixels da tela, e
    // aplica a escala no próprio texto (--escala-site).
    montarCartao() {
        this.linhasConta = new Map();
        for (const linha of document.querySelectorAll(".conta-linhas [data-palco-alvo]")) {
            for (const alvo of linha.getAttribute("data-palco-alvo").split(/\s+/).filter(Boolean)) this.linhasConta.set(alvo, linha);
        }
        if (!this.linhasConta.size) return;
        const parte = (tag, classe) => {
            const no = document.createElement(tag);
            no.className = classe;
            return no;
        };
        const elemento = parte("div", "palco-cartao");
        elemento.setAttribute("aria-hidden", "true");
        const miniatura = parte("span", "palco-cartao__miniatura volume");
        const nome = parte("span", "palco-cartao__nome");
        const total = parte("strong", "palco-cartao__total");
        const regra = parte("span", "palco-cartao__regra");
        elemento.append(miniatura, nome, total, regra);
        document.body.append(elemento);
        this.cartao = { elemento, miniatura, nome, total, regra, ator: null, linha: null, largura: 0, altura: 0, x: null, y: null, abaixo: null };
    }

    linhaDaConta(ator) {
        if (!this.linhasConta) return null;
        for (const alvo of ator.alvos) {
            const linha = this.linhasConta.get(alvo);
            if (linha) return linha;
        }
        return null;
    }

    // Copia a linha da folha: o texto já está escrito com os números da turma
    preencherCartao() {
        const c = this.cartao;
        const linha = c.linha;
        const ler = (seletor) => linha.querySelector(seletor);
        c.nome.textContent = ler(".conta-linha__nome")?.textContent.trim() || "";
        c.total.textContent = ler(".conta-linha__total")?.textContent.trim() || "";
        const regra = ler(".conta-linha__regra");
        c.regra.replaceChildren(...(regra ? [...regra.cloneNode(true).childNodes] : []));
        const desenho = ler(".conta-linha__volume svg");
        c.miniatura.replaceChildren(...(desenho ? [desenho.cloneNode(true)] : []));
        c.largura = c.elemento.offsetWidth;
        c.altura = c.elemento.offsetHeight;
    }

    mostrarCartao(ator, linha) {
        const c = this.cartao;
        if (!c || (c.ator === ator && c.linha === linha)) return;
        const novo = !c.ator;
        c.ator = ator;
        c.linha = linha;
        this.preencherCartao();
        if (novo) c.x = null; // abre no lugar, sem deslizar de onde estava
        c.elemento.classList.add("is-visivel");
    }

    esconderCartao() {
        const c = this.cartao;
        if (!c || !c.ator) return;
        c.ator = null;
        c.linha = null;
        c.elemento.classList.remove("is-visivel");
    }

    // A folha mudou (outra turma): o cartão aberto relê a linha depois que a
    // miniatura termina de crescer (200 ms em js/volume.js)
    atualizarCartao() {
        const c = this.cartao;
        if (!c || !c.ator) return;
        window.clearTimeout(this.cartaoReler);
        this.cartaoReler = window.setTimeout(() => {
            if (c.ator) this.preencherCartao();
        }, 240);
    }

    // Acima da peça, centrado nela; sem espaço sob o cabeçalho, vai para baixo
    posicionarCartao() {
        const c = this.cartao;
        if (!c || !c.ator) return;
        const ator = c.ator;
        if (!ator.objeto.visible || !ator.esfera) {
            this.esconderCartao();
            return;
        }
        const tela = this.palco.tela;
        const camera = this.palco.camera;
        const o = ator.objeto;
        // Câmera e peça já com a pose deste quadro (o render atualiza depois)
        camera.updateMatrixWorld();
        o.updateWorldMatrix(true, false);
        const raio = ator.esfera.raio * o.scale.x;
        CARTAO_CENTRO.copy(ator.esfera.centro).applyMatrix4(o.matrixWorld);
        CARTAO_CIMA.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(raio * 0.85);
        const paraTela = (v) => [(v.x * 0.5 + 0.5) * tela.largura, (-v.y * 0.5 + 0.5) * tela.altura];
        const [xPeca, yTopo] = paraTela(CARTAO_PONTA.copy(CARTAO_CENTRO).add(CARTAO_CIMA).project(camera));
        const [, yBase] = paraTela(CARTAO_PONTA.copy(CARTAO_CENTRO).sub(CARTAO_CIMA).project(camera));
        const margem = 8;
        const vao = 10;
        const cabecalho = document.querySelector(".site-header");
        const teto = (cabecalho ? Math.max(0, cabecalho.getBoundingClientRect().bottom) : 0) + margem;
        const x = Math.round(limitar(xPeca - c.largura / 2, margem, Math.max(margem, tela.largura - c.largura - margem)));
        let y = yTopo - vao - c.altura;
        const abaixo = y < teto;
        if (abaixo) y = yBase + vao;
        y = Math.round(limitar(y, teto, Math.max(teto, tela.altura - c.altura - margem)));
        if (x === c.x && y === c.y && abaixo === c.abaixo) return;
        c.x = x;
        c.y = y;
        c.abaixo = abaixo;
        c.elemento.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        c.elemento.style.setProperty("--seta-x", `${Math.round(limitar(xPeca - x, 14, c.largura - 14))}px`);
        c.elemento.classList.toggle("is-abaixo", abaixo);
    }

    // Montagem em etapas, cedendo a vez ao navegador entre elas: o modelo
    // baixa enquanto o ambiente é preparado, e os shaders compilam antes do
    // primeiro quadro, em paralelo quando o navegador permite.
    async carregar() {
        const kit = carregarKit("v3/churrasco.glb");
        kit.catch(() => {}); // o erro é tratado no await abaixo
        await ceder();
        this.palco.prepararAmbiente();
        await kit;
        await ceder();
        await this.montarChurrasco();
        this.aplicarTema(this.tema, { animar: false });
        if (this.conta) this.aplicarConta(this.conta, { imediato: true });
        this.lerPagina(true);
        await this.palco.compilar();
        if (this.falhou || !this.palco.vivo) return;
        this.calcularEsferas();
        this.pronta = true;
        this.palco.desenhar();
        this.conteiner.classList.add("is-pronto");
        document.documentElement.classList.add("palco-pronto");
        this.palco.definirAtivo(this.focos.some((f) => {
            const c = f.getBoundingClientRect();
            return c.bottom > 0 && c.top < window.innerHeight;
        }) || this.visiveis.size > 0);
    }

    pedirMercado() {
        if (this.mercadoPedido || this.falhou) return;
        this.mercadoPedido = true;
        carregarKit("v3/mercado.glb")
            .then(() => this.montarMercado())
            .catch((erro) => {
                // Sem o segundo kit, os capítulos seguintes ficam só com o que já existe
                this.mercadoPedido = false;
                console.warn("ChurrasPlan 3D: kit mercado indisponível", erro);
            });
    }

    adicionar(objeto, opcoes) {
        objeto.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = this.qualidade.sombras;
                o.receiveShadow = false;
            }
        });
        this.mundo.add(objeto);
        const ator = new Ator(objeto, opcoes);
        objeto.traverse((o) => {
            if (!o.isMesh) return;
            for (const material of [].concat(o.material)) {
                if (material.emissive && material.name !== "brasa") {
                    ator.materiais.add(material);
                    this.materiaisBrilho.add(material);
                }
            }
        });
        if (this.lote) {
            ator.pronto = false;
            ator.chegada = 0;
            this.lote.push(ator);
        }
        this.atores.push(ator);
        return ator;
    }

    // Esferas de apontar, medidas com cada objeto na própria origem
    calcularEsferas() {
        for (const ator of this.atores) {
            if (!ator.esfera && ator.alvos.size) ator.esfera = esferaNaOrigem(ator.objeto);
        }
    }

    // ------------------------------------------------------------ capítulo 0
    async montarChurrasco() {
        const kit = "v3/churrasco.glb";
        // Churrasqueira de tambor, tampa aberta para trás
        const churrasqueira = await modelo(kit, "churrasqueira");
        this.churrasqueira = this.adicionar(churrasqueira, {
            poses: { 0: { p: [0, 0, 0], r: [0, Math.PI, 0], s: 1 } },
            saida: [0, -0.5, -0.4],
            alvos: ["fogo"],
            parado: true
        });

        // Carvão: pedaços apagados e acesos sob a grelha, dentro do tambor
        const aleatorio = sorteio(42);
        const pedra = await malhaUnica(kit, "carvao");
        this.materialBrasa = new MeshStandardMaterial({ name: "brasa", color: 0x2a120a, roughness: 0.9, emissive: 0xff5a1a, emissiveIntensity: 2 });
        this.carvaoEscuro = new InstancedMesh(pedra.geometria, pedra.material, 70);
        this.carvaoAceso = new InstancedMesh(pedra.geometria, this.materialBrasa, 40);
        const m = new Matrix4();
        const q = new Quaternion();
        const v = new Vector3();
        const e = new Vector3();
        for (const [malha, n, nivel] of [[this.carvaoEscuro, 70, 0], [this.carvaoAceso, 40, 1]]) {
            for (let i = 0; i < n; i += 1) {
                const y = GRELHA.y - 0.13 + aleatorio() * 0.07 + nivel * 0.02;
                const corda = Math.sqrt(Math.max(0, GRELHA.raio ** 2 - (GRELHA.y - y) ** 2)) - 0.035;
                v.set((aleatorio() - 0.5) * 0.56, y, GRELHA.z + (aleatorio() * 2 - 1) * Math.max(0.02, corda));
                q.setFromAxisAngle(e.set(aleatorio(), aleatorio(), aleatorio()).normalize(), aleatorio() * Math.PI * 2);
                m.compose(v, q, new Vector3(1, 1, 1).multiplyScalar(0.7 + aleatorio() * 0.5)).multiply(pedra.matriz);
                malha.setMatrixAt(i, m);
            }
            malha.instanceMatrix.needsUpdate = true;
            malha.computeBoundingSphere();
            malha.castShadow = false;
        }
        const brasas = new Group();
        brasas.add(this.carvaoEscuro, this.carvaoAceso);
        this.atorBrasas = this.adicionar(brasas, { poses: { 0: { p: [0, 0, 0], s: 1 } }, saida: [0, -0.5, -0.4], alvos: ["carvao"], parado: true });

        this.brasas = new Brasas(this.qualidade.brasas, { x: 0.52, y: 0.04, z: 0.3 });
        this.brasas.position.set(0, GRELHA.y - 0.01, GRELHA.z);
        this.fumaca = new Fumaca(this.qualidade.fumaca, { x: 0.46, y: 0.04, z: 0.26 });
        this.fumaca.position.set(0, GRELHA.y + 0.06, GRELHA.z);
        this.mundo.add(this.brasas, this.fumaca);
        // A luz da brasa fica entre os carvões, sob a grelha: ilumina a carne
        // por baixo e o interior do tambor, sem tingir a caixa térmica
        this.luzes.brasa.position.set(0, GRELHA.y - 0.05, GRELHA.z);
        this.luzes.brasa.distance = 1.1;

        // Carnes: na grelha (capítulo 0); as duas primeiras sobem para a
        // tábua (1) e uma linguiça vai ao carrinho (3)
        const bancada = [
            { p: [-0.3, 0.68, 0.02], r: [0, 0.5, 0], s: 1.05 },
            { p: [0.06, 0.68, 0.16], r: [0, -0.4, 0], s: 1.05 }
        ];
        for (let i = 0; i < TIPOS_PECA.length; i += 1) {
            const tipo = TIPOS_PECA[i];
            const obj = await modelo(kit, tipo);
            const poses = { 0: { p: [0, GRELHA.y, GRELHA.z], r: [0, 0, 0], s: 0.72 } };
            if (i < bancada.length) poses[1] = bancada[i];
            if (i === 1) poses[3] = { p: [0.02, 0.6, -0.08], r: [0.15, 0.9, 0.05], s: 0.9 };
            const ator = this.adicionar(obj, {
                poses,
                atraso: i * 0.03,
                entrada: [0, -0.3, 0],
                saida: [0, 0.8, -0.2],
                alvos: tipo === "bife" ? ["carne"] : ["carne", "linguica"]
            });
            ator.fator[0] = 0;
            ator.vivo = { fase: i * 1.7 };
            this.pecas.push(ator);
        }
        // Os bifes dividem um material: doura na grelha e volta cru na bancada
        this.pecas[0].objeto.traverse((o) => {
            if (o.isMesh && o.material.name === "bife") this.materialCarne = o.material;
        });

        // Caixa térmica com latas e gelo na tampa
        const caixa = await modelo(kit, "caixa-termica");
        const poseCaixa = { p: CAIXA.p, r: [0, CAIXA.giro, 0], s: CAIXA.s };
        this.adicionar(caixa, { poses: { 0: poseCaixa }, saida: [0.4, -0.3, 0], atraso: 0.04, alvos: ["bebidas"] });

        const lugaresLata = [[-0.17, -0.06], [-0.06, 0.05], [-0.18, 0.07], [0.04, -0.07], [-0.07, -0.08], [0.1, 0.06], [0.14, -0.05], [0.01, 0.08]];
        const bancadaLatas = [{ p: [0.3, 0.68, -0.18], r: [0, 0.6, 0], s: 1 }, { p: [0.4, 0.68, -0.08], r: [0, 2.1, 0], s: 1 }];
        const carrinhoLatas = [
            { p: [0.1, 0.6, 0.1], r: [0.5, 0.2, 1.3], s: 1 },
            { p: [-0.02, 0.5, 0.02], r: [0.2, 0.4, 0.3], s: 1 },
            { p: [0.12, 0.54, -0.06], r: [-0.3, 1.1, -0.2], s: 1 }
        ];
        for (let i = 0; i < MAX_LATAS; i += 1) {
            const lata = await modelo(kit, "lata");
            const [dx, dz] = lugaresLata[i];
            const poses = { 0: { p: naTampa(dx, dz), r: [0, CAIXA.giro + i * 0.9, 0], s: 1 } };
            if (i < bancadaLatas.length) poses[1] = bancadaLatas[i];
            if (i < carrinhoLatas.length) poses[3] = carrinhoLatas[i];
            const ator = this.adicionar(lata, { poses, atraso: 0.05 + i * 0.03, entrada: [0, 0.6, 0], saida: [0, 0.7, 0], alvos: ["bebidas"] });
            ator.fator[0] = 0;
            ator.vivo = { fase: i * 2.1, gira: true };
            this.latas.push(ator);
        }

        // Gelo: cubos na tampa (0), num montinho na tábua (1) e no carrinho (3).
        // O cubo do kit tem quinas gastas, que pegam o reflexo do ambiente; o
        // material é translúcido e azulado, sem gravar profundidade, para os
        // cubos de trás aparecerem através dos da frente.
        this.materialGelo = new MeshStandardMaterial({ name: "gelo", color: 0xbfe2f3, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 2.6 });
        const cubo = await malhaUnica(kit, "gelo");
        // O modelo vem com a base em y = 0; cada cubo gira em torno do centro
        cubo.geometria.computeBoundingBox();
        const centroGelo = cubo.geometria.boundingBox.getCenter(new Vector3()).applyMatrix4(cubo.matriz);
        this.geloBase = new Matrix4().makeTranslation(-centroGelo.x, -centroGelo.y, -centroGelo.z).multiply(cubo.matriz);
        this.gelo = new InstancedMesh(cubo.geometria, this.materialGelo, MAX_GELO);
        this.gelo.count = 0;
        this.gelo.castShadow = false;
        const grupoGelo = new Group();
        grupoGelo.add(this.gelo);
        this.atorGelo = this.adicionar(grupoGelo, {
            poses: {
                0: { p: naTampa(0, 0, 0.017), r: [0, CAIXA.giro, 0], s: 1 },
                1: { p: [0.24, 0.69, 0.14], r: [0, 0.3, 0], s: 1.1 },
                3: { p: [-0.1, 0.5, 0.12], r: [0, 0.4, 0], s: 1.2 }
            },
            atraso: 0.12,
            entrada: [0, 0.8, 0],
            alvos: ["gelo"]
        });
        this.atorGelo.vivo = { fase: 4, gira: true };

        // Saco de papel do carvão ao lado da churrasqueira; no carrinho (3)
        const saco = await modelo(kit, "saco-carvao");
        this.adicionar(saco, {
            poses: {
                0: { p: [-0.56, 0, -0.1], r: [0, 0.55, 0], s: 0.9 },
                3: { p: [-0.06, 0.5, -0.16], r: [0.08, 0.7, -0.1], s: 0.62 }
            },
            atraso: 0.08,
            entrada: [0, 0.9, 0],
            saida: [-0.4, -0.2, 0],
            alvos: ["carvao"]
        });

        // Carvão na bancada: alguns pedaços soltos
        const soltos = new InstancedMesh(pedra.geometria, pedra.material, 5);
        const s2 = sorteio(7);
        for (let i = 0; i < 5; i += 1) {
            q.setFromAxisAngle(e.set(s2(), s2(), s2()).normalize(), s2() * 6);
            m.compose(v.set((s2() - 0.5) * 0.12, 0.012, (s2() - 0.5) * 0.1), q, new Vector3(1, 1, 1)).multiply(pedra.matriz);
            soltos.setMatrixAt(i, m);
        }
        soltos.instanceMatrix.needsUpdate = true;
        soltos.computeBoundingSphere();
        const grupoSoltos = new Group();
        grupoSoltos.add(soltos);
        this.adicionar(grupoSoltos, { poses: { 1: { p: [-0.34, 0.68, 0.2], r: [0, 0, 0], s: 1.1 } }, atraso: 0.18, entrada: [0, -0.5, 0], alvos: ["carvao"] });
    }

    // ------------------------------------------------------------ capítulos 1 a 4
    async montarMercado() {
        if (this.falhou) return;
        // Os objetos deste kit só aparecem depois de os shaders compilarem
        this.lote = [];
        try {
            await this.montarItensMercado();
        } finally {
            this.lote = null;
        }
    }

    async montarItensMercado() {
        const lote = this.lote;
        const kit = "v3/mercado.glb";
        // Tábua de ripas sob os ingredientes do cardápio (1): o tampo fica na
        // altura em que eles pousam (y = 0,68) e recebe a sombra deles
        const tabua = await modelo(kit, "tabua");
        this.atorTabua = this.adicionar(tabua, {
            poses: { 1: { p: [0.03, 0.646, -0.03], r: [0, 0, 0], s: 1 } },
            entrada: [0, -0.35, 0],
            saida: [0, -0.35, 0]
        });
        tabua.traverse((o) => {
            if (o.isMesh) o.receiveShadow = this.qualidade.sombras;
        });
        // Bifes no papel do açougue: tábua (1) e carrinho (3)
        const bifes = await modelo(kit, "bifes-papel");
        this.adicionar(bifes, {
            poses: { 1: { p: [-0.03, 0.68, -0.14], r: [0, 0.15, 0], s: 0.9 }, 3: { p: [-0.04, 0.56, 0.08], r: [0.05, 0.2, 0], s: 0.82 } },
            atraso: 0.06,
            entrada: [0, 1.0, 0],
            saida: [0, 0.8, 0],
            alvos: ["carne"]
        }).vivo = { fase: 1.2, gira: true };
        const pao = await modelo(kit, "pao");
        this.adicionar(pao, {
            // De boca para baixo: a fenda da digitalização original fica escondida
            poses: { 1: { p: [0.24, 0.68 + 0.069, 0.02], r: [Math.PI, 1.25, 0], s: 1 } },
            atraso: 0.1,
            entrada: [0, 1.0, 0],
            saida: [0, 0.8, 0],
            alvos: ["pao"]
        }).vivo = { fase: 2.6, gira: true };

        // Planejamento: um prato por convidado, em anel, e a picanha no meio
        const prato = await malhaUnica(kit, "prato");
        this.pratos = new InstancedMesh(prato.geometria, prato.material, MAX_PRATOS);
        this.pratos.count = 0;
        this.pratoBase = prato.matriz;
        this.pratos.castShadow = this.qualidade.sombras;
        const grupoPratos = new Group();
        grupoPratos.add(this.pratos);
        this.atorPratos = this.adicionar(grupoPratos, { poses: { 2: { p: [0, 0, 0], s: 1 } }, entrada: [0, -0.2, 0], saida: [0, -0.3, 0], alvos: ["pratos"] });
        const picanha = await modelo(kit, "picanha");
        this.adicionar(picanha, { poses: { 2: { p: [0, 0, 0], r: [0, 0.4, 0], s: 1 } }, entrada: [0, 0.6, 0], saida: [0, 0.4, 0], atraso: 0.1, alvos: ["picanha", "carne"] });

        // Lista e estabelecimentos
        const carrinho = await modelo(kit, "carrinho");
        this.adicionar(carrinho, {
            poses: { 3: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, 4: { p: [-0.92, 0, 0.42], r: [0, 1.05, 0], s: 0.85 } },
            entrada: [-1.2, 0, 0],
            saida: [-1.5, 0, 0],
            alvos: ["carrinho"]
        });
        const loja = await modelo(kit, "loja");
        this.adicionar(loja, { poses: { 4: { p: [0.28, 0, -0.05], r: [0, -0.3, 0], s: 1 } }, entrada: [0, -0.6, 0], atraso: 0.08, alvos: ["loja"] });
        const pinos = [[0.3, 1.12, 0.12, 1.3], [-0.42, 0.78, -0.55, 0.9], [1.05, 0.64, -0.45, 0.8]];
        for (const [i, [x, y, z, s]] of pinos.entries()) {
            const pino = await modelo(kit, "pino");
            this.adicionar(pino, { poses: { 4: { p: [x, y, z], r: [0, 0, 0], s } }, entrada: [0, 0.8, 0], atraso: 0.18 + i * 0.07, alvos: ["loja"] }).vivo = { fase: i * 1.3, pino: true };
        }
        this.montarManchasTabua();
        this.aplicarTema(this.tema, { animar: false });
        if (this.conta) this.aplicarConta(this.conta, { imediato: true });
        await ceder();
        await this.palco.compilar(this.mundo);
        this.calcularEsferas();
        for (const ator of lote) ator.pronto = true;
    }

    // Sem mapa de sombras (nível médio: celulares e PCs de 2 núcleos, ou
    // depois de o palco reduzir a qualidade), cada objeto pousado na tábua
    // ganha uma mancha de contato no tampo, numa única chamada de desenho.
    montarManchasTabua() {
        this.apoiados = this.atores.filter((a) => a.poses[1] && a !== this.atorTabua);
        this.manchasTabua = new InstancedMesh(
            new PlaneGeometry(1, 1),
            new MeshBasicMaterial({ map: this.mancha.material.map, transparent: true, depthWrite: false, opacity: 0, color: 0x1a1410 }),
            this.apoiados.length
        );
        this.manchasTabua.count = 0;
        // Antes dos outros transparentes: o gelo, que não grava profundidade, fica por cima
        this.manchasTabua.renderOrder = -1;
        this.manchasTabua.frustumCulled = false;
        this.manchasTabua.castShadow = false;
        this.mundo.add(this.manchasTabua);
    }

    atualizarManchasTabua(pesoTabua) {
        const manchas = this.manchasTabua;
        if (!manchas) return;
        if (this.qualidade.sombras || pesoTabua < 0.01 || !this.atorTabua.objeto.visible) {
            manchas.count = 0;
            return;
        }
        const tampo = this.atorTabua.objeto.position.y + 0.0355;
        let k = 0;
        for (const ator of this.apoiados) {
            const o = ator.objeto;
            if (!o.visible || !ator.esfera || o.scale.x < 0.01) continue;
            o.updateMatrix();
            MANCHA_CENTRO.copy(ator.esfera.centro).applyMatrix4(o.matrix);
            const lado = ator.esfera.raio * o.scale.x * 2.3;
            MANCHA_MATRIZ.compose(MANCHA_POSICAO.set(MANCHA_CENTRO.x, tampo, MANCHA_CENTRO.z), MANCHA_GIRO, MANCHA_ESCALA.set(lado, lado, 1));
            manchas.setMatrixAt(k, MANCHA_MATRIZ);
            k += 1;
        }
        manchas.count = k;
        manchas.instanceMatrix.needsUpdate = true;
        manchas.material.opacity = (this.tema === "escuro" ? 0.75 : 0.5) * pesoTabua;
    }

    // ------------------------------------------------------------ dados da folha
    // Quantos objetos cada número da folha põe na cena. É só a ilustração da
    // conta: os valores exibidos e o cálculo ficam em js/home-unificado.js.
    aplicarConta(conta, { imediato = false } = {}) {
        this.conta = conta;
        this.atualizarCartao();
        if (!conta || !conta.itens) return;
        const valor = (chave) => (conta.itens.find((i) => i.chave === chave) || { valor: 0 }).valor;
        const carne = valor("carne");
        const carvao = valor("carvao");
        this.pecasAtivas = Math.round(limitar(carne / 0.75, 2, TIPOS_PECA.length));
        this.latasAtivas = Math.round(limitar(valor("bebidas") / 2.5, 2, MAX_LATAS));
        this.calor = limitar(0.55 + carvao / 8, 0.6, 1.4);
        if (this.carvaoEscuro) {
            this.carvaoEscuro.count = Math.round(limitar(18 + carvao * 10, 18, 70));
            this.carvaoAceso.count = Math.round(limitar(8 + carvao * 6, 8, 40));
        }
        if (this.gelo) this.montarGelo(Math.round(limitar(valor("gelo") * 1.2, 3, MAX_GELO)));
        if (this.pratos) this.anelPratos(Math.min(MAX_PRATOS, Math.max(1, conta.pessoas || 0)));
        if (imediato) {
            for (const [i, ator] of this.pecas.entries()) ator.fator[0] = i < this.pecasAtivas ? 1 : 0;
            for (const [i, ator] of this.latas.entries()) ator.fator[0] = i < this.latasAtivas ? 1 : 0;
        }
        this.posicionarPecas();
    }

    // Carnes em duas fileiras sobre a grelha, do centro para as pontas
    posicionarPecas() {
        const n = this.pecasAtivas || 4;
        const colunas = Math.ceil(n / 2);
        const passo = Math.min(0.15, (GRELHA.meiaX * 2) / colunas);
        for (const [i, ator] of this.pecas.entries()) {
            const k = Math.min(i, n - 1);
            const coluna = Math.floor(k / 2);
            const fileira = k % 2;
            const x = (coluna - (colunas - 1) / 2) * passo;
            const z = GRELHA.z + (fileira ? GRELHA.meiaZ : -GRELHA.meiaZ) * 0.8;
            ator.poses[0].p = [x, GRELHA.y, z];
            // Bifes na diagonal, como se viram na grelha; linguiças atravessadas
            ator.poses[0].r = [0, TIPOS_PECA[i] === "linguica" ? Math.PI / 2 + (fileira ? 0.12 : -0.1) : (fileira ? 0.55 : -0.5), 0];
        }
    }

    montarGelo(n) {
        const aleatorio = sorteio(9);
        const m = new Matrix4();
        const q = new Quaternion();
        const eixo = new Vector3();
        for (let i = 0; i < MAX_GELO; i += 1) {
            q.setFromAxisAngle(eixo.set(aleatorio(), aleatorio(), aleatorio()).normalize(), aleatorio() * 6);
            const x = 0.1 + aleatorio() * 0.15;
            const z = (aleatorio() - 0.5) * 0.24;
            m.compose(new Vector3(x - 0.12, Math.floor(i / 7) * 0.026, z), q, new Vector3(1, 1, 1)).multiply(this.geloBase);
            this.gelo.setMatrixAt(i, m);
        }
        this.gelo.count = n;
        this.gelo.instanceMatrix.needsUpdate = true;
        this.gelo.computeBoundingSphere();
    }

    anelPratos(n) {
        const m = new Matrix4();
        const q = new Quaternion();
        const p = new Vector3();
        const escala = new Vector3(0.72, 0.72, 0.72);
        const prato = 0.2; // largura de um prato, com folga
        // Até 16 pratos num anel; acima, dois anéis
        const aneis = n > 16
            ? [[Math.ceil(n * 0.42), Math.max(0.42, (Math.ceil(n * 0.42) * prato) / (2 * Math.PI))], [n - Math.ceil(n * 0.42), 0]]
            : [[n, Math.max(0.36, (n * prato) / (2 * Math.PI))]];
        if (aneis.length > 1) aneis[1][1] = Math.max(aneis[0][1] + 0.22, (aneis[1][0] * prato) / (2 * Math.PI));
        let k = 0;
        for (const [quantos, raio] of aneis) {
            for (let i = 0; i < quantos; i += 1) {
                const a = (i / quantos) * Math.PI * 2 + (aneis.length > 1 && raio === aneis[1][1] ? Math.PI / quantos : 0);
                p.set(Math.cos(a) * raio, 0.002, Math.sin(a) * raio);
                q.setFromAxisAngle(new Vector3(0, 1, 0), -a);
                m.compose(p, q, escala).multiply(this.pratoBase);
                this.pratos.setMatrixAt(k, m);
                k += 1;
            }
        }
        this.pratos.count = k;
        this.pratos.instanceMatrix.needsUpdate = true;
        this.pratos.computeBoundingSphere();
        this.raioPratos = aneis[aneis.length - 1][1] + 0.12;
        // O anel mudou de tamanho: a esfera de apontar acompanha
        if (this.atorPratos) this.atorPratos.esfera = esferaNaOrigem(this.atorPratos.objeto);
    }

    // ------------------------------------------------------------ tema
    aplicarTema(tema, { animar = true } = {}) {
        this.tema = tema === "escuro" ? "escuro" : "claro";
        this.luzes.aplicarTema(this.tema, { animar });
        if (this.brasas) this.brasas.aplicarTema(this.tema);
        if (this.fumaca) this.fumaca.aplicarTema(this.tema);
        // Só o desenhado segue o acento do tema; os objetos reais têm a cor deles
        const acento = corDoTema("--marca-acento");
        this.corBrilho.copy(acento);
        this.mundo.traverse((o) => {
            if (!o.isMesh || !o.material || !o.material.name) return;
            if (["toldo-a", "pino"].includes(o.material.name)) o.material.color.copy(acento);
        });
        if (this.materialBrasa) this.materialBrasa.userData.forca = this.tema === "escuro" ? 2.8 : 1.6;
        if (this.mancha) this.mancha.material.opacity = this.tema === "escuro" ? 0.85 : 0.5;
        // No claro, a luz de tarde estoura a louça branca e o prato vira um disco
        // chapado; um esmalte um pouco mais escuro devolve a cova e a aba
        if (this.pratos) this.pratos.material.color.setScalar(this.tema === "escuro" ? 1 : 0.78);
    }

    aoReduzir(qualidade) {
        if (!qualidade.sombras) {
            if (this.chaoSombra) this.chaoSombra.visible = false;
            this.mancha.visible = true;
            this.mundo.traverse((o) => {
                if (o.isMesh) o.castShadow = false;
            });
        }
        // Menos partículas: as nuvens já existem, então só as primeiras são
        // desenhadas. As posições foram sorteadas, e o recorte continua espalhado.
        if (this.brasas) this.brasas.geometry.setDrawRange(0, qualidade.brasas);
        if (this.fumaca) this.fumaca.geometry.setDrawRange(0, qualidade.fumaca);
    }

    // ------------------------------------------------------------ página -> h
    lerPagina(imediato = false) {
        const altura = window.innerHeight;
        const meio = altura * 0.5;
        const caixas = this.focos.map((f) => f.getBoundingClientRect());
        const centros = caixas.map((c) => c.top + c.height / 2);
        let i = 0;
        let f = 0;
        if (meio <= centros[0]) {
            i = 0;
        } else if (meio >= centros[centros.length - 1]) {
            i = centros.length - 1;
        } else {
            while (i < centros.length - 2 && meio >= centros[i + 1]) i += 1;
            f = suave(limitar(((meio - centros[i]) / Math.max(1, centros[i + 1] - centros[i]) - 0.22) / 0.56));
        }
        this.hAlvo = i + f;
        if (imediato) this.h = this.hAlvo;
        // Área: o foco do capítulo (parte visível), interpolada na troca
        const area = (c) => {
            const topo = Math.max(c.top, 0);
            const base = Math.min(c.bottom, altura);
            const visivel = base - topo;
            if (visivel >= Math.min(c.height, 180)) return { x: c.left, y: topo, largura: c.width, altura: visivel };
            return { x: c.left, y: c.top, largura: c.width, altura: c.height };
        };
        const a = area(caixas[i]);
        const b = area(caixas[Math.min(i + 1, caixas.length - 1)]);
        this.area = {
            x: a.x + (b.x - a.x) * f,
            y: a.y + (b.y - a.y) * f,
            largura: a.largura + (b.largura - a.largura) * f,
            altura: a.altura + (b.altura - a.altura) * f
        };
    }

    poseCamera(h) {
        const a = Math.floor(limitar(h, 0, 4));
        const b = Math.min(a + 1, 4);
        const t = h - a;
        const pa = POSES_CAMERA[a];
        const pb = POSES_CAMERA[b];
        const mistura = (x, y) => x + (y - x) * t;
        const pose = {
            azimute: mistura(pa.azimute, pb.azimute),
            elevacao: mistura(pa.elevacao, pb.elevacao),
            meia: [mistura(pa.meia[0], pb.meia[0]), mistura(pa.meia[1], pb.meia[1])],
            foco: pa.foco.map((v, i) => mistura(v, pb.foco[i])),
            chao: mistura(pa.chao, pb.chao)
        };
        // Turma grande: a câmera recua para caber o anel de pratos
        const pesoPratos = Math.max(0, 1 - Math.abs(h - 2));
        if (this.raioPratos) {
            const meia = Math.max(POSES_CAMERA[2].meia[0], this.raioPratos);
            pose.meia[0] += (meia - POSES_CAMERA[2].meia[0]) * pesoPratos;
            pose.meia[1] += (meia * 0.74 - POSES_CAMERA[2].meia[1]) * pesoPratos * (meia * 0.74 > POSES_CAMERA[2].meia[1] ? 1 : 0);
        }
        // Destaque: a câmera chega um pouco mais perto do que foi apontado
        if (this.focoDestaque && this.intensidadeDestaque > 0.001) {
            const k = this.intensidadeDestaque;
            pose.foco = pose.foco.map((v, i) => v + (this.focoDestaque[i] - v) * 0.1 * k);
            pose.meia = pose.meia.map((v) => v * (1 - 0.04 * k));
        }
        return pose;
    }

    // ------------------------------------------------------------ quadro
    quadro(dt, tempo) {
        const tela = this.palco.tela;
        this.tempo = tempo;
        this.lerPagina();
        this.h = amortecer(this.h, this.hAlvo, 5, dt || 1);
        const h = this.h;
        this.apontar();
        if (this.destaque && tempo > this.destaque.ate) this.soltar();

        // Quantidades da turma entram e saem
        for (const [i, ator] of this.pecas.entries()) ator.fator[0] = amortecer(ator.fator[0], i < (this.pecasAtivas || 4) ? 1 : 0, 6, dt || 1);
        for (const [i, ator] of this.latas.entries()) ator.fator[0] = amortecer(ator.fator[0], i < (this.latasAtivas || 3) ? 1 : 0, 6, dt || 1);

        // Destaque: quem tem o alvo, no capítulo do texto apontado; "tudo"
        // faz o capítulo inteiro responder, em onda
        const d = this.destaque;
        const peso = (k) => Math.max(0, 1 - Math.abs(h - k));
        const foco = [0, 0, 0];
        let focados = 0;
        for (const [indice, ator] of this.atores.entries()) {
            let alvo = 0;
            if (d && ator.poses[d.capitulo] && peso(d.capitulo) > 0.4) {
                if (d.alvos.has("tudo")) alvo = 0.55 + 0.45 * Math.sin(tempo * 5 - indice * 0.7);
                else if ([...ator.alvos].some((a) => d.alvos.has(a))) alvo = 1;
            }
            ator.destaque = amortecer(ator.destaque, alvo, 9, dt || 1);
            if (alvo > 0 && ator.objeto.visible && !d.alvos.has("tudo")) {
                foco[0] += ator.objeto.position.x;
                foco[1] += ator.objeto.position.y + 0.06;
                foco[2] += ator.objeto.position.z;
                focados += 1;
            }
        }
        if (focados) this.focoDestaque = foco.map((v) => v / focados);
        this.intensidadeDestaque = amortecer(this.intensidadeDestaque || 0, focados ? 1 : 0, 10, dt || 1);

        // Brilho quente nos objetos destacados (menos nos recipientes): o
        // material compartilhado brilha com o maior destaque de quem o usa
        for (const material of this.materiaisBrilho) material.userData.brilho = 0;
        for (const ator of this.atores) {
            if (ator.parado || ator.destaque < 0.002 || !ator.objeto.visible) continue;
            for (const material of ator.materiais) material.userData.brilho = Math.max(material.userData.brilho, ator.destaque);
        }
        for (const material of this.materiaisBrilho) material.emissive.copy(this.corBrilho).multiplyScalar(0.24 * material.userData.brilho);
        if (this.atorBrasas) this.atorBrasas.realce = this.atorBrasas.destaque;

        // Objetos carregados depois entram crescendo, em vez de surgir prontos
        for (const ator of this.atores) {
            if (ator.pronto && ator.chegada < 1) ator.chegada = Math.min(1, amortecer(ator.chegada, 1.02, 10, dt || 1));
        }
        this.chama = amortecer(this.chama, this.chamaAlvo || 0, 4, dt || 1);

        for (const ator of this.atores) {
            const s = ator.aplicar(h);
            if (!s || !ator.vivo) continue;
            const o = ator.objeto;
            const v = ator.vivo;
            if (this.pecas.includes(ator)) {
                // Chiado na grelha; na tábua, só um giro lento (assentadas, sem flutuar)
                o.position.y += Math.sin(tempo * 2 + v.fase) * 0.0015 * peso(0) * (1 + this.chama * 2);
                o.rotation.y += Math.sin(tempo * 0.5 + v.fase) * 0.12 * peso(1);
            } else if (v.gira) {
                o.rotation.y += Math.sin(tempo * 0.5 + v.fase) * 0.14 * peso(1);
                o.position.y += Math.sin(tempo * 1.4 + v.fase) * 0.01 * peso(3) * (o.position.y > 0.9 ? 1 : 0);
            } else if (v.pino) {
                o.position.y += Math.sin(tempo * 1.6 + v.fase) * 0.02 * peso(4);
                o.rotation.y += tempo * 0.6 * peso(4);
            }
        }

        this.atualizarManchasTabua(peso(1));
        if (this.materialCarne) this.materialCarne.color.copy(CARNE_CRUA).lerp(CARNE_SELADA, peso(0));

        // Fogo: brasas, fumaça, luz e carvão aceso acompanham a churrasqueira;
        // o título e o botão do herói atiçam a chama
        const presencaFogo = this.churrasqueira && this.churrasqueira.objeto.visible ? this.churrasqueira.objeto.scale.x : 0;
        const calor = (this.calor || 1) * (1 + this.chama * 0.7);
        if (this.brasas) this.brasas.atualizar(tempo, this.palco.renderizador.domElement.height, presencaFogo * calor);
        if (this.fumaca) this.fumaca.atualizar(tempo, this.palco.renderizador.domElement.height, presencaFogo);
        // Sem fogo, a luz da brasa fica com intensidade 0, mas continua visível:
        // ligar e desligar `visible` muda o número de luzes da cena, e o three.js
        // recompila os shaders de todo material na tela (travadas de 200 a
        // 600 ms no meio da rolagem, medidas em 17/12/2026).
        this.luzes.atualizar(dt, tempo, presencaFogo * calor);
        // Apontar o carvão no tambor aviva a brasa (o tambor não se mexe)
        const avivar = 1 + 0.6 * ((this.atorBrasas && this.atorBrasas.realce) || 0);
        if (this.materialBrasa) this.materialBrasa.emissiveIntensity = (this.materialBrasa.userData.forca || 1.6) * this.luzes.tremor * calor * avivar;

        // Sombra: mapa (alto) ou mancha (médio) sob o assunto do capítulo
        const pose = this.poseCamera(h);
        if (this.chaoSombra) {
            this.chaoSombra.material.opacity = this.luzes.sombraForca;
            this.chaoSombra.position.y = pose.chao;
        }
        if (this.mancha.visible) {
            this.mancha.position.set(pose.foco[0], pose.chao + 0.002, pose.foco[2]);
            this.mancha.scale.setScalar(Math.max(pose.meia[0], pose.meia[1]) * 2.2);
        }
        if (this.qualidade.sombras) {
            this.luzes.chave.target.position.set(pose.foco[0], 0, pose.foco[2]);
            this.luzes.chave.position.set(pose.foco[0] - 2.2, 4.2, pose.foco[2] + 3.2);
        }

        // Câmera: pose do capítulo + ponteiro, enquadrada no foco
        const extra = this.interacao.atualizar(dt, tempo);
        this.enquadramento.extra.azimute = extra.azimute;
        this.enquadramento.extra.elevacao = extra.elevacao;
        this.enquadramento.definir(pose, this.area, tela);
        this.enquadramento.atualizar(dt || 1, tela);
        this.posicionarCartao();
    }

    descartar() {
        document.removeEventListener("churrasplan:conta", this.aoConta);
        document.removeEventListener("churrasplan:aparencia", this.aoAparencia);
        for (const { elemento, ouvintes } of this.ligacoes || []) {
            for (const [tipo, funcao] of ouvintes) elemento.removeEventListener(tipo, funcao);
            elemento.classList.remove("palco-ligado");
        }
        for (const { janela, ouvintes } of this.janelas || []) {
            for (const [tipo, funcao] of ouvintes) janela.removeEventListener(tipo, funcao);
            janela.style.cursor = "";
        }
        window.clearTimeout(this.cartaoReler);
        if (this.cartao) this.cartao.elemento.remove();
        this.observador.disconnect();
        this.interacao.descartar();
        this.palco.descartar();
        this.conteiner.remove();
        document.documentElement.classList.remove("palco-pronto");
    }
}

// Ponto de entrada usado por js/core/movimento.js
export async function iniciar(opcoes) {
    const cena = new CenaHome(opcoes);
    try {
        await cena.carregar();
    } catch (erro) {
        cena.descartar();
        throw erro;
    }
    return cena;
}

export const capitulos = CAPITULOS;
