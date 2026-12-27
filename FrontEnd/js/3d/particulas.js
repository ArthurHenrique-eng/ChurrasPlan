/**
 * particulas.js — brasas e fumaça.
 *
 * Todo o movimento acontece na placa de vídeo: cada partícula tem uma semente
 * (fase, velocidade, tamanho) e o shader calcula a posição a partir do tempo.
 * Por quadro, o processador só atualiza um número (uTempo).
 *
 * Tema escuro: brasas somam luz (mistura aditiva), como faíscas no escuro.
 * Tema claro: mistura normal e laranja mais fundo, para não sumirem no papel.
 */
import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    Color,
    NormalBlending,
    Points,
    ShaderMaterial
} from "./three.js";

const VERTICE_BRASAS = /* glsl */ `
uniform float uTempo;
uniform float uEscala;
uniform float uAltura;
uniform float uIntensidade;
attribute vec3 aSemente;
varying float vVida;
varying float vBrilho;
void main() {
    float vida = fract(uTempo * aSemente.y + aSemente.x);
    vec3 p = position;
    p.y += vida * uAltura * (0.6 + aSemente.z);
    p.x += sin(uTempo * 1.7 + aSemente.x * 12.0) * 0.05 * vida;
    p.z += cos(uTempo * 1.3 + aSemente.x * 7.0) * 0.05 * vida;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tamanho = (0.5 + aSemente.z) * (1.0 - vida * 0.7) * uIntensidade;
    gl_PointSize = max(1.0, tamanho * uEscala / -mv.z);
    vVida = vida;
    vBrilho = aSemente.z;
}`;

const FRAGMENTO_BRASAS = /* glsl */ `
uniform vec3 uQuente;
uniform vec3 uFrio;
uniform float uOpacidade;
varying float vVida;
varying float vBrilho;
void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.05, d);
    a *= smoothstep(0.0, 0.06, vVida) * (1.0 - smoothstep(0.45, 1.0, vVida));
    vec3 cor = mix(uQuente, uFrio, smoothstep(0.1, 0.9, vVida)) * (0.8 + vBrilho * 0.6);
    gl_FragColor = vec4(cor, a * uOpacidade);
    #include <colorspace_fragment>
}`;

const VERTICE_FUMACA = /* glsl */ `
uniform float uTempo;
uniform float uEscala;
uniform float uAltura;
attribute vec3 aSemente;
varying float vVida;
varying float vGiro;
void main() {
    float vida = fract(uTempo * aSemente.y + aSemente.x);
    vec3 p = position;
    p.y += vida * uAltura;
    p.x += sin(uTempo * 0.4 + aSemente.x * 6.0) * 0.12 * vida + vida * vida * 0.18;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.25 + vida * 0.55) * (0.8 + aSemente.z) * uEscala / -mv.z;
    vVida = vida;
    vGiro = aSemente.x * 6.2831 + uTempo * 0.2;
}`;

const FRAGMENTO_FUMACA = /* glsl */ `
uniform vec3 uCor;
uniform float uOpacidade;
varying float vVida;
varying float vGiro;
void main() {
    vec2 c = gl_PointCoord - 0.5;
    float s = sin(vGiro);
    float k = cos(vGiro);
    c = mat2(k, -s, s, k) * c;
    float d = length(c);
    // Bordas irregulares com algumas ondas, sem textura
    float borda = 0.42 + 0.05 * sin(atan(c.y, c.x) * 5.0 + vGiro) + 0.03 * sin(atan(c.y, c.x) * 9.0 - vGiro);
    float a = smoothstep(borda, 0.0, d);
    a *= smoothstep(0.0, 0.2, vVida) * (1.0 - smoothstep(0.5, 1.0, vVida));
    gl_FragColor = vec4(uCor, a * uOpacidade);
    #include <colorspace_fragment>
}`;

// Sementes determinísticas: mesmas posições a cada visita
function sorteio(semente) {
    let s = semente >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function nuvem(quantidade, area, semente) {
    const aleatorio = sorteio(semente);
    const posicoes = new Float32Array(quantidade * 3);
    const sementes = new Float32Array(quantidade * 3);
    for (let i = 0; i < quantidade; i += 1) {
        posicoes[i * 3] = (aleatorio() - 0.5) * area.x;
        posicoes[i * 3 + 1] = aleatorio() * area.y;
        posicoes[i * 3 + 2] = (aleatorio() - 0.5) * area.z;
        sementes[i * 3] = aleatorio();
        sementes[i * 3 + 1] = 0.18 + aleatorio() * 0.35;
        sementes[i * 3 + 2] = aleatorio();
    }
    const geometria = new BufferGeometry();
    geometria.setAttribute("position", new BufferAttribute(posicoes, 3));
    geometria.setAttribute("aSemente", new BufferAttribute(sementes, 3));
    return geometria;
}

export class Brasas extends Points {
    constructor(quantidade, area = { x: 0.9, y: 0.05, z: 0.36 }) {
        const material = new ShaderMaterial({
            vertexShader: VERTICE_BRASAS,
            fragmentShader: FRAGMENTO_BRASAS,
            uniforms: {
                uTempo: { value: 0 },
                uEscala: { value: 30 },
                uAltura: { value: 0.9 },
                uIntensidade: { value: 1 },
                uQuente: { value: new Color("#ffcf7a") },
                uFrio: { value: new Color("#ff4a12") },
                uOpacidade: { value: 1 }
            },
            transparent: true,
            depthWrite: false
        });
        super(nuvem(quantidade, area, 7), material);
        this.name = "brasas";
        this.frustumCulled = false;
        this.renderOrder = 3;
    }

    aplicarTema(tema) {
        const u = this.material.uniforms;
        if (tema === "escuro") {
            this.material.blending = AdditiveBlending;
            u.uQuente.value.set("#ffd58a");
            u.uFrio.value.set("#ff5a1a");
            u.uOpacidade.value = 1;
        } else {
            this.material.blending = NormalBlending;
            u.uQuente.value.set("#f08a2c");
            u.uFrio.value.set("#b8401a");
            u.uOpacidade.value = 0.9;
        }
        this.material.needsUpdate = true;
    }

    // escala: altura do canvas em pixels de tela, para o tamanho acompanhar o zoom
    atualizar(tempo, alturaPx, presenca = 1) {
        const u = this.material.uniforms;
        u.uTempo.value = tempo;
        u.uEscala.value = alturaPx * 0.026;
        u.uIntensidade.value = presenca;
        this.visible = presenca > 0.01;
    }
}

export class Fumaca extends Points {
    constructor(quantidade, area = { x: 0.7, y: 0.05, z: 0.3 }) {
        const material = new ShaderMaterial({
            vertexShader: VERTICE_FUMACA,
            fragmentShader: FRAGMENTO_FUMACA,
            uniforms: {
                uTempo: { value: 0 },
                uEscala: { value: 200 },
                uAltura: { value: 1.4 },
                uCor: { value: new Color("#8f857b") },
                uOpacidade: { value: 0.14 }
            },
            transparent: true,
            depthWrite: false
        });
        super(nuvem(quantidade, area, 19), material);
        this.name = "fumaca";
        this.frustumCulled = false;
        this.renderOrder = 2;
        this.opacidadeBase = 0.14;
    }

    aplicarTema(tema) {
        const u = this.material.uniforms;
        u.uCor.value.set(tema === "escuro" ? "#c9bfb4" : "#b3a89c");
        this.opacidadeBase = tema === "escuro" ? 0.07 : 0.08;
    }

    atualizar(tempo, alturaPx, presenca = 1) {
        const u = this.material.uniforms;
        u.uTempo.value = tempo * 0.55;
        u.uEscala.value = alturaPx * 0.9;
        u.uOpacidade.value = this.opacidadeBase * presenca;
        this.visible = presenca > 0.01;
    }
}
