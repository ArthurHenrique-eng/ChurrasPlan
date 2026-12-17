/**
 * motor.js — o palco: renderizador, cena, câmera e laço de quadros.
 *
 * Um Palco por página (no máximo dois contextos WebGL vivos, porque o
 * navegador derruba os mais antigos quando há muitos). Ele:
 *   - desenha só quando há algo visível (definirAtivo) e a aba está aberta;
 *   - mede o tempo de cada quadro e reduz a qualidade quando o aparelho não
 *     acompanha (densidade de pixels, depois sombras, depois partículas);
 *   - libera toda a memória de vídeo em descartar();
 *   - avisa quem o criou se o contexto for perdido, para a página voltar ao
 *     layout sem 3D em vez de mostrar um quadro vazio.
 */
import {
    NeutralToneMapping,
    PCFShadowMap,
    PerspectiveCamera,
    PMREMGenerator,
    RoomEnvironment,
    Scene,
    SRGBColorSpace,
    Timer,
    WebGLRenderer
} from "./three.js";
import { descartar } from "./descarte.js";
import { reduzirQualidade } from "./qualidade.js";

const LIMITE_CONTEXTOS = 2;
let contextosVivos = 0;

// Devolve a vez ao navegador entre etapas pesadas da montagem, para um toque
// ou uma tecla não esperar a cena inteira ficar pronta.
export function ceder() {
    if (globalThis.scheduler && typeof globalThis.scheduler.yield === "function") return globalThis.scheduler.yield();
    return new Promise((resolve) => setTimeout(resolve, 0));
}

export class Palco {
    constructor({ conteiner, qualidade, aoPerderContexto, aoReduzir }) {
        if (contextosVivos >= LIMITE_CONTEXTOS) throw new Error("Limite de contextos WebGL desta página atingido");
        this.conteiner = conteiner;
        this.qualidade = qualidade;
        this.aoPerderContexto = aoPerderContexto;
        this.aoReduzir = aoReduzir;
        this.canvas = document.createElement("canvas");
        this.canvas.setAttribute("aria-hidden", "true");
        this.canvas.setAttribute("role", "presentation");
        this.renderizador = new WebGLRenderer({
            canvas: this.canvas,
            alpha: true,
            antialias: qualidade.antialias,
            powerPreference: "high-performance",
            failIfMajorPerformanceCaveat: !qualidade.aceitarSoftware
        });
        contextosVivos += 1;
        this.vivo = true;
        const r = this.renderizador;
        r.setClearColor(0x000000, 0);
        r.outputColorSpace = SRGBColorSpace;
        r.toneMapping = NeutralToneMapping;
        r.shadowMap.enabled = qualidade.sombras;
        r.shadowMap.type = PCFShadowMap;
        r.setPixelRatio(qualidade.dpr);

        this.cena = new Scene();
        this.camera = new PerspectiveCamera(28, 1, 0.05, 40);
        this.ambiente = null;

        this.tela = { largura: 1, altura: 1 };
        this.quadros = new Set();
        this.ativo = false;
        this.rodando = false;
        this.timer = new Timer();
        this.timer.connect(document);
        this.medicao = { soma: 0, n: 0, lentos: 0, ultimo: 0, carencia: 1.5 };

        this.aoPerder = (evento) => {
            evento.preventDefault();
            this.parar();
            if (this.aoPerderContexto) this.aoPerderContexto();
        };
        this.canvas.addEventListener("webglcontextlost", this.aoPerder);

        this.observador = new ResizeObserver(() => this.redimensionar());
        this.observador.observe(conteiner);
        conteiner.appendChild(this.canvas);
        this.redimensionar();
        this.quadro = this.quadro.bind(this);
    }

    redimensionar() {
        const largura = Math.max(1, this.conteiner.clientWidth);
        const altura = Math.max(1, this.conteiner.clientHeight);
        if (largura === this.tela.largura && altura === this.tela.altura) return;
        this.tela = { largura, altura };
        this.renderizador.setSize(largura, altura, false);
        this.camera.aspect = largura / altura;
        this.camera.updateProjectionMatrix();
    }

    // Reflexos do ambiente (sala neutra pré-filtrada). Fica fora do construtor
    // para a cena poder ceder a vez ao navegador antes deste passo, que
    // compila e desenha na GPU de uma vez.
    prepararAmbiente() {
        if (!this.vivo || this.ambiente) return;
        const pmrem = new PMREMGenerator(this.renderizador);
        this.ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        this.cena.environment = this.ambiente;
    }

    // Compila os shaders de `raiz` antes de ela aparecer. Com a extensão
    // KHR_parallel_shader_compile a compilação corre fora da thread principal;
    // sem ela, acontece aqui e não no meio de um quadro de rolagem.
    async compilar(raiz = this.cena) {
        if (!this.vivo) return;
        const r = this.renderizador;
        if (r.extensions.has("KHR_parallel_shader_compile")) await r.compileAsync(raiz, this.camera, this.cena);
        else r.compile(raiz, this.camera, this.cena);
    }

    // callback(dt, tempo) roda antes de cada desenho
    aoQuadro(callback) {
        this.quadros.add(callback);
        return () => this.quadros.delete(callback);
    }

    definirAtivo(ativo) {
        this.ativo = ativo;
        if (ativo) this.iniciar();
        else this.parar();
    }

    iniciar() {
        if (this.rodando || !this.vivo) return;
        this.rodando = true;
        this.medicao.ultimo = 0;
        this.renderizador.setAnimationLoop(this.quadro);
    }

    parar() {
        if (!this.rodando) return;
        this.rodando = false;
        this.renderizador.setAnimationLoop(null);
    }

    // Desenha um quadro fora do laço (ex.: quadro inicial com o laço parado)
    desenhar() {
        if (!this.vivo) return;
        this.timer.update();
        for (const callback of this.quadros) callback(0, this.timer.getElapsed());
        this.renderizador.render(this.cena, this.camera);
    }

    quadro(instante) {
        this.timer.update(instante);
        const dt = Math.min(this.timer.getDelta(), 1 / 20);
        const tempo = this.timer.getElapsed();
        for (const callback of this.quadros) callback(dt, tempo);
        this.renderizador.render(this.cena, this.camera);
        this.medir(instante);
    }

    // Média móvel do intervalo entre quadros; três janelas lentas seguidas reduzem
    medir(instante) {
        const m = this.medicao;
        if (m.ultimo) {
            const intervalo = instante - m.ultimo;
            if (intervalo < 250) {
                m.soma += intervalo;
                m.n += 1;
            }
        }
        m.ultimo = instante;
        if (m.n < 60) return;
        const media = m.soma / m.n;
        m.soma = 0;
        m.n = 0;
        if (m.carencia > 0) {
            m.carencia -= 1; // a primeira janela inclui compilação de shaders
            return;
        }
        m.lentos = media > this.qualidade.quadroLimite ? m.lentos + 1 : 0;
        if (m.lentos >= 2) {
            m.lentos = 0;
            if (reduzirQualidade(this.qualidade)) {
                this.renderizador.setPixelRatio(this.qualidade.dpr);
                if (!this.qualidade.sombras && this.renderizador.shadowMap.enabled) {
                    this.renderizador.shadowMap.enabled = false;
                    this.cena.traverse((o) => {
                        if (o.material) o.material.needsUpdate = true;
                    });
                }
                if (this.aoReduzir) this.aoReduzir(this.qualidade);
                // Sem sombras, todo material precisa de outro shader. Com a
                // compilação paralela, eles saem agora, fora da thread principal,
                // e não um a um quando cada capítulo aparece no meio da rolagem.
                if (this.renderizador.extensions.has("KHR_parallel_shader_compile")) {
                    this.compilar().catch(() => {});
                }
            }
        }
    }

    descartar() {
        if (!this.vivo) return;
        this.vivo = false;
        this.parar();
        this.quadros.clear();
        this.observador.disconnect();
        this.canvas.removeEventListener("webglcontextlost", this.aoPerder);
        this.timer.dispose();
        descartar(this.cena);
        if (this.ambiente) this.ambiente.dispose();
        this.renderizador.dispose();
        this.renderizador.forceContextLoss();
        this.canvas.remove();
        contextosVivos -= 1;
    }
}
