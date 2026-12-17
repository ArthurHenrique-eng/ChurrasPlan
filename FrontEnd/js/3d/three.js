/**
 * three.js — único ponto de importação do Three.js no site.
 *
 * O arquivo em FrontEnd/vendor/three-0.187.0/three.min.js é um recorte do
 * Three.js r187 (MIT) com exatamente os nomes listados abaixo, gerado por
 * scripts/3d/construir-vendor.mjs a partir desta lista. Para usar um nome
 * novo: acrescente-o aqui, rode `npm run vendor` em scripts/3d e grave o
 * arquivo gerado. O teste scripts/test_palco_3d.mjs confere que a lista e o
 * arquivo hospedado batem.
 */
export {
    AdditiveBlending,
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    CanvasTexture,
    Color,
    DirectionalLight,
    GLTFLoader,
    Group,
    HemisphereLight,
    InstancedMesh,
    MathUtils,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    NeutralToneMapping,
    NormalBlending,
    PCFShadowMap,
    PMREMGenerator,
    PerspectiveCamera,
    PlaneGeometry,
    PointLight,
    Points,
    Quaternion,
    RoomEnvironment,
    SRGBColorSpace,
    Scene,
    ShaderMaterial,
    ShadowMaterial,
    Timer,
    Vector3,
    WebGLRenderer
} from "../../vendor/three-0.187.0/three.min.js";
