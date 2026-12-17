/**
 * cenas/home.js — a história da página inicial em 3D.
 *
 * Cinco capítulos, na ordem da página, cada um com uma área livre marcada no
 * HTML por data-palco-foco:
 *   0 churrasco         a churrasqueira acesa, com os espetos da turma
 *   1 ingredientes      os espetos sobem da grelha e as bebidas entram
 *   2 planejamento      um prato por convidado e o volume de cada item
 *   3 lista             as compras caem no carrinho
 *   4 estabelecimentos  o carrinho chega à loja, com os pinos do mapa
 *
 * A posição da página vira um número contínuo h (0 a 4): o meio da tela entre
 * os centros de dois focos. Cada objeto tem uma pose por capítulo em que
 * aparece; entre capítulos ele interpola, entra ou sai, com atraso próprio.
 *
 * Os números vêm da folha de contas (evento churrasplan:conta de
 * js/home-unificado.js): espetos, carvão, pratos e volumes acompanham a turma.
 * A cena só lê esses números; nenhuma conta é feita aqui.
 */
import {
    BoxGeometry,
    CanvasTexture,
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
    { azimute: 0.55, elevacao: 0.4, meia: [0.84, 0.5], foco: [0.1, 0.52, 0], chao: 0 },
    { azimute: 0.05, elevacao: 0.14, meia: [0.78, 0.44], foco: [0, 0.96, 0], chao: 0.56 },
    { azimute: 0.5, elevacao: 0.9, meia: [0.66, 0.52], foco: [0, 0.16, 0], chao: 0 },
    { azimute: -0.6, elevacao: 0.3, meia: [0.44, 0.48], foco: [-0.03, 0.44, 0], chao: 0 },
    { azimute: -0.38, elevacao: 0.2, meia: [0.95, 0.68], foco: [0.12, 0.58, 0], chao: 0 }
];

const TIPOS_ESPETO = ["espeto-picanha", "espeto-linguica", "espeto-pao-de-alho", "queijo-coalho", "espeto-coracao", "espeto-picanha", "espeto-linguica", "espeto-picanha"];
const MAX_PRATOS = 40;

const suave = (t) => t * t * (3 - 2 * t);
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// Objeto da história: poses por capítulo, entrada e saída
class Ator {
    constructor(objeto, { poses, atraso = 0, entrada = [0, -0.4, 0], saida = [0, 0.5, 0] }) {
        this.objeto = objeto;
        this.poses = poses; // { [capitulo]: { p:[x,y,z], r:[x,y,z], s } }
        this.atraso = atraso;
        this.entrada = entrada;
        this.saida = saida;
        this.fator = {}; // multiplicador de escala por capítulo (espetos ativos, por exemplo)
        this.pronto = true; // false enquanto os shaders do objeto compilam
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
        o.position.set(p[0], p[1], p[2]);
        o.rotation.set(r[0], r[1], r[2]);
        o.scale.setScalar(Math.max(s, 0.0001));
        o.visible = s > 0.002;
        return s;
    }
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
        this.espetos = [];
        this.h = 0;
        this.hAlvo = 0;
        this.area = { x: 0, y: 0, largura: 1, altura: 1 };
        this.conta = window.ChurrasPlanContaHome || null;
        this.visiveis = new Set();
        this.tema = document.documentElement.getAttribute("data-tema") || "claro";
        this.mercadoPedido = false;
        this.lote = null; // atores que esperam a compilação dos shaders

        this.montarChao();
        this.aoConta = (evento) => this.aplicarConta(evento.detail);
        document.addEventListener("churrasplan:conta", this.aoConta);
        this.aoAparencia = (evento) => this.aplicarTema(evento.detail.tema);
        document.addEventListener("churrasplan:aparencia", this.aoAparencia);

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

    // Montagem em etapas, cedendo a vez ao navegador entre elas: o modelo
    // baixa enquanto o ambiente é preparado, e os shaders compilam antes do
    // primeiro quadro, em paralelo quando o navegador permite.
    async carregar() {
        const kit = carregarKit("churrasco.glb");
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
        carregarKit("mercado.glb")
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
        if (this.lote) {
            ator.pronto = false;
            this.lote.push(ator);
        }
        this.atores.push(ator);
        return ator;
    }

    // ------------------------------------------------------------ capítulo 0
    async montarChurrasco() {
        const grelha = await modelo("churrasco.glb", "churrasqueira");
        this.grelha = this.adicionar(grelha, {
            poses: { 0: { p: [0, 0, 0], r: [0, 0, 0], s: 1 } },
            saida: [0, -0.5, -0.4]
        });

        // Carvão: pedaços apagados e acesos, multiplicados na placa de vídeo
        const aleatorio = sorteio(42);
        const escuro = await malhaUnica("churrasco.glb", "carvao-1");
        const aceso = await malhaUnica("churrasco.glb", "carvao-3");
        this.materialBrasa = new MeshStandardMaterial({ name: "brasa", color: 0x2a120a, roughness: 0.9, emissive: 0xff5a1a, emissiveIntensity: 2 });
        this.carvaoEscuro = new InstancedMesh(escuro.geometria, escuro.material, 70);
        this.carvaoAceso = new InstancedMesh(aceso.geometria, this.materialBrasa, 40);
        const m = new Matrix4();
        const q = new Quaternion();
        const v = new Vector3();
        const e = new Vector3();
        for (const [malha, base, n, nivel] of [[this.carvaoEscuro, escuro.matriz, 70, 0], [this.carvaoAceso, aceso.matriz, 40, 1]]) {
            for (let i = 0; i < n; i += 1) {
                v.set((aleatorio() - 0.5) * 0.9, 0.632 + aleatorio() * 0.035 + nivel * 0.018, (aleatorio() - 0.5) * 0.38);
                q.setFromAxisAngle(e.set(aleatorio(), aleatorio(), aleatorio()).normalize(), aleatorio() * Math.PI * 2);
                m.compose(v, q, new Vector3(1, 1, 1).multiplyScalar(0.8 + aleatorio() * 0.6)).multiply(base);
                malha.setMatrixAt(i, m);
            }
            malha.instanceMatrix.needsUpdate = true;
            malha.computeBoundingSphere();
            malha.castShadow = false;
            grelha.add(malha);
        }

        this.brasas = new Brasas(this.qualidade.brasas);
        this.brasas.position.set(0, 0.66, 0);
        this.fumaca = new Fumaca(this.qualidade.fumaca);
        this.fumaca.position.set(0, 0.8, 0);
        grelha.add(this.brasas, this.fumaca);
        this.luzes.brasa.position.set(0, 0.8, 0);

        // Espetos: na grelha (capítulo 0) e em leque no cardápio (capítulo 1)
        const leque = [
            { p: [-0.5, 1.02, 0.02], r: [0, 0.2, 1.05] },
            { p: [-0.34, 1.02, -0.06], r: [0, 0.1, 1.2] },
            { p: [-0.18, 1.02, 0.04], r: [0, -0.05, 1.32] },
            { p: [-0.62, 0.82, 0.12], r: [0, 0.35, 0.95] },
            { p: [-0.04, 0.98, -0.02], r: [0, -0.15, 1.45] }
        ];
        for (let i = 0; i < TIPOS_ESPETO.length; i += 1) {
            const obj = await modelo("churrasco.glb", TIPOS_ESPETO[i]);
            const poses = { 0: { p: [0, 0.885, 0], r: [0, Math.PI / 2, 0], s: 1 } };
            if (i < 5) poses[1] = { ...leque[i], s: 1.0 };
            const ator = this.adicionar(obj, { poses, atraso: i * 0.03, entrada: [0, -0.3, 0], saida: [0, 0.9, -0.2] });
            ator.fator[0] = 0;
            ator.vivo = { fase: i * 1.7, ativo: 0 };
            this.espetos.push(ator);
        }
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
        const itens = [
            // nome, pose no cardápio (1), pose no carrinho (3)
            ["saco-carvao", { p: [0.16, 0.86, -0.08], r: [0, -0.4, 0] }, { p: [-0.16, 0.43, 0.04], r: [0, 0.3, 0.05] }],
            ["garrafa-refrigerante", { p: [0.36, 0.84, 0.04], r: [0, 0.3, 0] }, { p: [0.02, 0.43, -0.08], r: [0.1, 0, -0.18] }],
            ["garrafa-agua", { p: [0.5, 0.82, -0.06], r: [0, -0.2, 0] }, { p: [0.12, 0.43, 0.09], r: [-0.12, 0, -0.1] }],
            ["long-neck", { p: [0.62, 0.84, 0.08], r: [0, 0.6, 0] }, { p: [0.18, 0.44, -0.08], r: [0.1, 0, -0.28] }],
            ["lata", { p: [0.28, 0.76, 0.18], r: [0, 0.9, 0] }, { p: [-0.02, 0.45, 0.12], r: [0, 0.4, 0.4] }]
        ];
        for (const [i, [nome, cardapio, carrinho]] of itens.entries()) {
            const obj = await modelo("mercado.glb", nome);
            this.adicionar(obj, {
                poses: { 1: { ...cardapio, s: 1 }, 3: { ...carrinho, s: 1 } },
                atraso: 0.05 + i * 0.05,
                entrada: [0, 1.0, 0],
                saida: [0, 0.8, 0]
            }).vivo = { fase: i * 2.1, gira: true };
        }
        // Gelo: punhado de cubos
        const cubo = await malhaUnica("mercado.glb", "gelo");
        const gelo = new InstancedMesh(cubo.geometria, cubo.material, 7);
        const aleatorio = sorteio(9);
        const m = new Matrix4();
        const q = new Quaternion();
        for (let i = 0; i < 7; i += 1) {
            q.setFromAxisAngle(new Vector3(aleatorio(), aleatorio(), aleatorio()).normalize(), aleatorio() * 6);
            m.compose(new Vector3((aleatorio() - 0.5) * 0.09, (i % 3) * 0.03, (aleatorio() - 0.5) * 0.09), q, new Vector3(1, 1, 1)).multiply(cubo.matriz);
            gelo.setMatrixAt(i, m);
        }
        gelo.instanceMatrix.needsUpdate = true;
        gelo.computeBoundingSphere();
        const grupoGelo = new Group();
        grupoGelo.add(gelo);
        this.adicionar(grupoGelo, {
            poses: { 1: { p: [0.42, 0.62, 0.24], r: [0, 0, 0], s: 1.1 }, 3: { p: [-0.08, 0.46, -0.1], r: [0, 0, 0], s: 1 } },
            atraso: 0.25,
            entrada: [0, 1.0, 0]
        }).vivo = { fase: 4, gira: true };

        // Planejamento: um prato por convidado, em anel, e os volumes no meio
        const prato = await malhaUnica("churrasco.glb", "prato");
        this.pratos = new InstancedMesh(prato.geometria, prato.material, MAX_PRATOS);
        this.pratos.count = 0;
        this.pratoBase = prato.matriz;
        this.pratos.castShadow = this.qualidade.sombras;
        const grupoPratos = new Group();
        grupoPratos.add(this.pratos);
        this.atorPratos = this.adicionar(grupoPratos, { poses: { 2: { p: [0, 0, 0], s: 1 } }, entrada: [0, -0.2, 0], saida: [0, -0.3, 0] });
        this.montarVolumes();

        // Lista e estabelecimentos
        const carrinho = await modelo("mercado.glb", "carrinho");
        this.adicionar(carrinho, {
            poses: { 3: { p: [0, 0, 0], r: [0, 0, 0], s: 1 }, 4: { p: [-0.78, 0, 0.32], r: [0, 1.05, 0], s: 0.85 } },
            entrada: [-1.2, 0, 0],
            saida: [-1.5, 0, 0]
        });
        const loja = await modelo("mercado.glb", "loja");
        this.adicionar(loja, { poses: { 4: { p: [0.28, 0, -0.05], r: [0, -0.3, 0], s: 1 } }, entrada: [0, -0.6, 0], atraso: 0.08 });
        const pinos = [[0.3, 1.12, 0.12, 1.3], [-0.42, 0.78, -0.55, 0.9], [1.05, 0.64, -0.45, 0.8]];
        for (const [i, [x, y, z, s]] of pinos.entries()) {
            const pino = await modelo("mercado.glb", "pino");
            this.adicionar(pino, { poses: { 4: { p: [x, y, z], r: [0, 0, 0], s } }, entrada: [0, 0.8, 0], atraso: 0.18 + i * 0.07 }).vivo = { fase: i * 1.3, pino: true };
        }
        this.aplicarTema(this.tema, { animar: false });
        if (this.conta) this.aplicarConta(this.conta, { imediato: true });
        await ceder();
        await this.palco.compilar(this.mundo);
        for (const ator of lote) ator.pronto = true;
    }

    montarVolumes() {
        this.volumes = [];
        const caixa = new BoxGeometry(0.15, 1, 0.15);
        caixa.translate(0, 0.5, 0);
        const grupo = new Group();
        ["carne", "bebidas", "carvao", "gelo"].forEach((chave, i) => {
            const material = new MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
            const bloco = new Mesh(caixa, material);
            bloco.position.set(-0.27 + i * 0.18, 0, 0);
            bloco.castShadow = this.qualidade.sombras;
            bloco.scale.y = 0.001;
            bloco.userData = { chave, altura: 0.001 };
            grupo.add(bloco);
            this.volumes.push(bloco);
        });
        this.atorVolumes = this.adicionar(grupo, { poses: { 2: { p: [0, 0, 0], s: 1 } }, entrada: [0, 0, 0], saida: [0, 0, 0] });
    }

    // ------------------------------------------------------------ dados da folha
    aplicarConta(conta, { imediato = false } = {}) {
        this.conta = conta;
        if (!conta || !conta.itens) return;
        const valor = (chave) => (conta.itens.find((i) => i.chave === chave) || { valor: 0 }).valor;
        const carne = valor("carne");
        const carvao = valor("carvao");
        // Um espeto para cada ~0,75 kg de carne, entre 2 e 8 na grelha
        this.espetosAtivos = Math.round(limitar(carne / 0.75, 2, TIPOS_ESPETO.length));
        this.calor = limitar(0.55 + carvao / 8, 0.6, 1.4);
        if (this.carvaoEscuro) {
            this.carvaoEscuro.count = Math.round(limitar(18 + carvao * 10, 18, 70));
            this.carvaoAceso.count = Math.round(limitar(8 + carvao * 6, 8, 40));
        }
        if (this.pratos) {
            const n = Math.min(MAX_PRATOS, Math.max(1, conta.pessoas || 0));
            this.anelPratos(n);
        }
        if (this.volumes) {
            const maior = Math.max(20, ...this.volumes.map((b) => valor(b.userData.chave)));
            for (const bloco of this.volumes) bloco.userData.altura = Math.max(0.02, (valor(bloco.userData.chave) / maior) * 0.62);
        }
        if (imediato) {
            for (const [i, ator] of this.espetos.entries()) ator.fator[0] = i < this.espetosAtivos ? 1 : 0;
            if (this.volumes) for (const bloco of this.volumes) bloco.scale.y = bloco.userData.altura;
        }
        this.posicionarEspetos();
    }

    posicionarEspetos() {
        const n = this.espetosAtivos || 4;
        const passo = Math.min(0.12, 0.86 / n);
        for (const [i, ator] of this.espetos.entries()) {
            const indice = Math.min(i, n - 1);
            ator.poses[0].p = [(indice - (n - 1) / 2) * passo, 0.885, 0];
        }
    }

    anelPratos(n) {
        const m = new Matrix4();
        const q = new Quaternion();
        const p = new Vector3();
        const um = new Vector3(1, 1, 1);
        // Até 16 pratos num anel; acima, dois anéis
        const aneis = n > 16 ? [[Math.ceil(n * 0.42), 0.48], [n - Math.ceil(n * 0.42), 0.72]] : [[n, 0.42 + n * 0.012]];
        let k = 0;
        for (const [quantos, raio] of aneis) {
            for (let i = 0; i < quantos; i += 1) {
                const a = (i / quantos) * Math.PI * 2 + (raio > 0.6 ? Math.PI / quantos : 0);
                p.set(Math.cos(a) * raio, 0.002, Math.sin(a) * raio);
                q.setFromAxisAngle(new Vector3(0, 1, 0), -a);
                m.compose(p, q, um).multiply(this.pratoBase);
                this.pratos.setMatrixAt(k, m);
                k += 1;
            }
        }
        this.pratos.count = k;
        this.pratos.instanceMatrix.needsUpdate = true;
        this.pratos.computeBoundingSphere();
        this.raioPratos = aneis[aneis.length - 1][1] + 0.14;
    }

    // ------------------------------------------------------------ tema
    aplicarTema(tema, { animar = true } = {}) {
        this.tema = tema === "escuro" ? "escuro" : "claro";
        this.luzes.aplicarTema(this.tema, { animar });
        if (this.brasas) this.brasas.aplicarTema(this.tema);
        if (this.fumaca) this.fumaca.aplicarTema(this.tema);
        const acento = corDoTema("--marca-acento");
        const cores = {
            carne: corDoTema("--marca-acento"),
            bebidas: corDoTema("--informacao", "#376b86"),
            carvao: corDoTema("--volume-carvao", "#4a443e"),
            gelo: corDoTema("--volume-gelo", "#e3f3fb")
        };
        this.mundo.traverse((o) => {
            if (!o.isMesh || !o.material || !o.material.name) return;
            if (["lata", "rotulo", "alca", "toldo-a", "pino"].includes(o.material.name)) o.material.color.copy(acento);
        });
        if (this.volumes) for (const bloco of this.volumes) bloco.material.color.copy(cores[bloco.userData.chave]);
        if (this.materialBrasa) this.materialBrasa.userData.forca = this.tema === "escuro" ? 2.8 : 1.6;
        if (this.mancha) this.mancha.material.opacity = this.tema === "escuro" ? 0.85 : 0.5;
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
            pose.meia[1] += (meia * 0.78 - POSES_CAMERA[2].meia[1]) * pesoPratos * (meia * 0.78 > POSES_CAMERA[2].meia[1] ? 1 : 0);
        }
        return pose;
    }

    // ------------------------------------------------------------ quadro
    quadro(dt, tempo) {
        const tela = this.palco.tela;
        this.lerPagina();
        this.h = amortecer(this.h, this.hAlvo, 5, dt || 1);
        const h = this.h;

        // Espetos entram e saem da grelha conforme a turma
        for (const [i, ator] of this.espetos.entries()) {
            const alvo = i < (this.espetosAtivos || 4) ? 1 : 0;
            ator.fator[0] = amortecer(ator.fator[0], alvo, 6, dt || 1);
        }
        if (this.volumes) {
            for (const bloco of this.volumes) bloco.scale.y = amortecer(bloco.scale.y, bloco.userData.altura, 5, dt || 1);
        }

        // Peso de cada capítulo (para a vida própria dos objetos)
        const peso = (k) => Math.max(0, 1 - Math.abs(h - k));
        for (const ator of this.atores) {
            const s = ator.aplicar(h);
            if (!s || !ator.vivo) continue;
            const o = ator.objeto;
            const v = ator.vivo;
            if (this.espetos.includes(ator)) {
                // Girando no fogo; no cardápio, giro lento e flutuação
                o.rotation.x += tempo * (0.5 * peso(0) + 0.25 * peso(1)) + v.fase;
                o.position.y += Math.sin(tempo * 1.1 + v.fase) * 0.012 * peso(1) + Math.sin(tempo * 2 + v.fase) * 0.002 * peso(0);
            } else if (v.gira) {
                o.rotation.y += Math.sin(tempo * 0.5 + v.fase) * 0.35 * peso(1);
                o.position.y += Math.sin(tempo * 1.2 + v.fase) * 0.014 * peso(1);
            } else if (v.pino) {
                o.position.y += Math.sin(tempo * 1.6 + v.fase) * 0.02 * peso(4);
                o.rotation.y += tempo * 0.6 * peso(4);
            }
        }

        // Fogo: brasas, fumaça, luz e carvão aceso acompanham a churrasqueira
        const presencaFogo = this.grelha && this.grelha.objeto.visible ? this.grelha.objeto.scale.x : 0;
        if (this.brasas) this.brasas.atualizar(tempo, this.palco.renderizador.domElement.height, presencaFogo * (this.calor || 1));
        if (this.fumaca) this.fumaca.atualizar(tempo, this.palco.renderizador.domElement.height, presencaFogo);
        this.luzes.atualizar(dt, tempo, presencaFogo * (this.calor || 1));
        this.luzes.brasa.visible = presencaFogo > 0.01;
        if (this.materialBrasa) this.materialBrasa.emissiveIntensity = (this.materialBrasa.userData.forca || 1.6) * this.luzes.tremor * (this.calor || 1);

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
    }

    descartar() {
        document.removeEventListener("churrasplan:conta", this.aoConta);
        document.removeEventListener("churrasplan:aparencia", this.aoAparencia);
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
