"""
modelar.py: modelos da home feitos no Blender (obra própria, sem licença de
terceiros) para os pontos em que não há escaneamento bom:

  tabua.glb  tábua de madeira em que os ingredientes descansam no capítulo
             "Seu cardápio" (antes os objetos flutuavam sobre o nada)
  prato.glb  prato raso de cerâmica com filete terracota na aba, um por
             convidado no capítulo "Como funciona" (substitui o escaneamento
             de prato de salada)
  gelo.glb   cubo de gelo com quinas gastas (antes era uma caixa de arestas
             vivas, que parecia papel)

Os arquivos gerados ficam versionados ao lado deste script e entram nos kits
por scripts/3d/preparar-reais.mjs (seção "blender" de modelos-reais.json, com
SHA-256), como os modelos baixados. Só é preciso rodar este script para mudar
um modelo.

Uso (Python 3.13 com o pacote bpy oficial, que é o Blender sem janela):
    python -m venv /tmp/blendvenv && /tmp/blendvenv/bin/pip install bpy==5.3.1
    /tmp/blendvenv/bin/python scripts/3d/blender/modelar.py

Medidas em metros, como no site. O Blender usa Z para cima; o exportador do
glTF converte para Y para cima.
"""
import math
import os
import sys

import bpy  # noqa: I001 (bpy primeiro: o pacote bpy só expõe bmesh depois de carregado)
import bmesh

AQUI = os.path.dirname(os.path.abspath(__file__))
SEMENTE = 17


def limpar_cena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for colecao in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.textures):
        for item in list(colecao):
            colecao.remove(item)


def objeto_da_malha(nome, bm):
    malha = bpy.data.meshes.new(nome)
    bm.to_mesh(malha)
    bm.free()
    obj = bpy.data.objects.new(nome, malha)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


def aplicar_modificadores(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def suavizar(obj, angulo_graus):
    """Sombra suave com quinas acima do ângulo marcadas como vivas."""
    malha = obj.data
    for poligono in malha.polygons:
        poligono.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(malha)
    limite = math.radians(angulo_graus)
    for aresta in bm.edges:
        aresta.smooth = not (len(aresta.link_faces) == 2 and aresta.calc_face_angle(0) > limite)
    bm.to_mesh(malha)
    bm.free()


def material_principled(nome, cor, aspereza, metal=0.0):
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*cor, 1.0)
    bsdf.inputs["Roughness"].default_value = aspereza
    bsdf.inputs["Metallic"].default_value = metal
    return mat


def exportar(obj, nome):
    for outro in bpy.context.scene.objects:
        outro.select_set(outro == obj)
    bpy.context.view_layer.objects.active = obj
    caminho = os.path.join(AQUI, f"{nome}.glb")
    bpy.ops.export_scene.gltf(
        filepath=caminho,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=92,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    print(f"gravado {caminho}")


# ------------------------------------------------------------------ madeira
def assar_madeira(tamanho=1024, ripas=7):
    """Desenha a madeira da tábua (ripas coladas, como as tábuas de açougue)
    numa imagem quadrada.

    O veio corre no eixo U. Cada ripa tem um tom próprio (ruído branco pelo
    número da ripa), veio ondulado e poros finos; uma linha escura marca a
    cola entre ripas. A imagem é calculada pelo Cycles a partir dessas
    texturas procedurais, assada como emissão sobre um plano com UV de 0 a 1.
    """
    cena = bpy.context.scene
    cena.render.engine = "CYCLES"
    cena.cycles.device = "CPU"
    cena.cycles.samples = 4
    cena.cycles.seed = SEMENTE

    bpy.ops.mesh.primitive_plane_add(size=1)
    plano = bpy.context.active_object
    imagem = bpy.data.images.new("madeira", tamanho, tamanho, alpha=False)

    mat = bpy.data.materials.new("assar-madeira")
    mat.use_nodes = True
    arvore = mat.node_tree
    nos = arvore.nodes
    ligar = arvore.links.new
    nos.clear()

    def conta(operacao, a, b=None):
        no = nos.new("ShaderNodeMath")
        no.operation = operacao
        for i, valor in enumerate((a, b)):
            if valor is None:
                continue
            if isinstance(valor, (int, float)):
                no.inputs[i].default_value = valor
            else:
                ligar(valor, no.inputs[i])
        return no.outputs[0]

    def misturar(modo, fator, a, b):
        no = nos.new("ShaderNodeMix")
        no.data_type = "RGBA"
        no.blend_type = modo
        no.inputs["Factor"].default_value = fator
        ligar(a, no.inputs["A"])
        ligar(b, no.inputs["B"])
        return no.outputs["Result"]

    coord = nos.new("ShaderNodeTexCoord")
    separar = nos.new("ShaderNodeSeparateXYZ")
    ligar(coord.outputs["UV"], separar.inputs["Vector"])
    v_ripa = conta("MULTIPLY", separar.outputs["Y"], float(ripas))
    numero = conta("FLOOR", v_ripa)
    dentro = conta("FRACT", v_ripa)

    # Tom da ripa: ruído branco pelo número da ripa
    sorteio = nos.new("ShaderNodeTexWhiteNoise")
    sorteio.noise_dimensions = "1D"
    ligar(conta("ADD", numero, 3.7), sorteio.inputs["W"])
    tons = nos.new("ShaderNodeValToRGB")
    e = tons.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.30, 0.16, 0.07, 1)
    e[1].position, e[1].color = 1.0, (0.78, 0.56, 0.33, 1)
    meio = e.new(0.5)
    meio.color = (0.56, 0.35, 0.18, 1)
    ligar(sorteio.outputs["Value"], tons.inputs["Fac"])

    # Veio: ondas compridas em U, com deslocamento por ripa para não repetir
    mapa = nos.new("ShaderNodeMapping")
    mapa.inputs["Scale"].default_value = (1.0, float(ripas) * 2.5, 1.0)
    ligar(coord.outputs["UV"], mapa.inputs["Vector"])
    deslocar = nos.new("ShaderNodeCombineXYZ")
    ligar(conta("MULTIPLY", numero, 0.37), deslocar.inputs["X"])
    soma = nos.new("ShaderNodeVectorMath")
    soma.operation = "ADD"
    ligar(mapa.outputs["Vector"], soma.inputs[0])
    ligar(deslocar.outputs["Vector"], soma.inputs[1])
    ondas = nos.new("ShaderNodeTexWave")
    ondas.wave_type = "BANDS"
    ondas.bands_direction = "Y"
    ondas.wave_profile = "SAW"
    ondas.inputs["Scale"].default_value = 1.4
    ondas.inputs["Distortion"].default_value = 9.0
    ondas.inputs["Detail"].default_value = 5.0
    ondas.inputs["Detail Scale"].default_value = 0.9
    ondas.inputs["Detail Roughness"].default_value = 0.6
    ligar(soma.outputs["Vector"], ondas.inputs["Vector"])
    veio = nos.new("ShaderNodeValToRGB")
    e = veio.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.62, 0.62, 0.62, 1)
    e[1].position, e[1].color = 0.75, (1.0, 1.0, 1.0, 1)
    ligar(ondas.outputs["Fac"], veio.inputs["Fac"])

    # Poros: ruído fino esticado em U
    poros_mapa = nos.new("ShaderNodeMapping")
    poros_mapa.inputs["Scale"].default_value = (1.0, 14.0, 1.0)
    ligar(coord.outputs["UV"], poros_mapa.inputs["Vector"])
    poros = nos.new("ShaderNodeTexNoise")
    poros.inputs["Scale"].default_value = 60.0
    poros.inputs["Detail"].default_value = 8.0
    poros.inputs["Roughness"].default_value = 0.7
    ligar(poros_mapa.outputs["Vector"], poros.inputs["Vector"])

    # Linha de cola: escurece a borda de cada ripa
    borda = conta("MINIMUM", dentro, conta("SUBTRACT", 1.0, dentro))
    cola = nos.new("ShaderNodeMapRange")
    cola.inputs["From Min"].default_value = 0.0
    cola.inputs["From Max"].default_value = 0.012
    cola.inputs["To Min"].default_value = 0.55
    cola.inputs["To Max"].default_value = 1.0
    ligar(borda, cola.inputs["Value"])
    cola_cor = nos.new("ShaderNodeCombineColor")
    for canal in ("Red", "Green", "Blue"):
        ligar(cola.outputs["Result"], cola_cor.inputs[canal])

    cor = misturar("MULTIPLY", 1.0, tons.outputs["Color"], veio.outputs["Color"])
    cor = misturar("MULTIPLY", 0.28, cor, poros.outputs["Color"])
    cor = misturar("MULTIPLY", 1.0, cor, cola_cor.outputs["Color"])

    emissao = nos.new("ShaderNodeEmission")
    ligar(cor, emissao.inputs["Color"])
    saida = nos.new("ShaderNodeOutputMaterial")
    ligar(emissao.outputs["Emission"], saida.inputs["Surface"])

    alvo = nos.new("ShaderNodeTexImage")
    alvo.image = imagem
    nos.active = alvo
    plano.data.materials.append(mat)

    bpy.ops.object.select_all(action="DESELECT")
    plano.select_set(True)
    bpy.context.view_layer.objects.active = plano
    cena.render.bake.margin = 4
    bpy.ops.object.bake(type="EMIT")
    imagem.pack()
    bpy.data.objects.remove(plano)
    return imagem


# ------------------------------------------------------------------- tábua
def retangulo_arredondado(largura, profundidade, raio, passos=10):
    pontos = []
    meia_l = largura / 2 - raio
    meia_p = profundidade / 2 - raio
    cantos = [(meia_l, meia_p, 0.0), (-meia_l, meia_p, 90.0), (-meia_l, -meia_p, 180.0), (meia_l, -meia_p, 270.0)]
    for cx, cy, inicio in cantos:
        for i in range(passos + 1):
            a = math.radians(inicio + 90.0 * i / passos)
            pontos.append((cx + raio * math.cos(a), cy + raio * math.sin(a)))
    return pontos


def modelar_tabua(imagem):
    largura, profundidade, espessura = 0.94, 0.68, 0.034
    bm = bmesh.new()
    base = [bm.verts.new((x, y, 0.0)) for x, y in retangulo_arredondado(largura, profundidade, 0.045)]
    face = bm.faces.new(base)
    extrudado = bmesh.ops.extrude_face_region(bm, geom=[face])
    novos = [g for g in extrudado["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=novos, vec=(0, 0, espessura))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = objeto_da_malha("tabua", bm)

    quina = obj.modifiers.new("quina", "BEVEL")
    quina.width = 0.005
    quina.segments = 3
    quina.limit_method = "ANGLE"
    quina.angle_limit = math.radians(50)
    aplicar_modificadores(obj)
    suavizar(obj, 50)

    # UV planar na mesma escala em todas as faces: o veio corre em X no
    # tampo e continua pelas laterais
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.verify()
    xmin = -largura / 2
    ymin = -profundidade / 2
    for f in bm.faces:
        n = f.normal
        for laco in f.loops:
            x, y, z = laco.vert.co
            if abs(n.z) >= 0.5:
                laco[uv].uv = ((x - xmin) / largura, (y - ymin) / largura)
            elif abs(n.y) >= abs(n.x):
                laco[uv].uv = ((x - xmin) / largura, 0.7 + z / largura)
            else:
                laco[uv].uv = (0.1 + (y - ymin) / largura, 0.8 + z / largura)
    bm.to_mesh(obj.data)
    bm.free()

    mat = material_principled("tabua", (1, 1, 1), 0.62)
    nos = mat.node_tree.nodes
    textura = nos.new("ShaderNodeTexImage")
    textura.image = imagem
    mat.node_tree.links.new(textura.outputs["Color"], nos["Principled BSDF"].inputs["Base Color"])
    obj.data.materials.append(mat)
    return obj


# ------------------------------------------------------------------- prato
# Perfil do prato raso (raio, altura) em metros, de dentro para fora pela face
# de cima e de volta pela face de baixo, com o anel de apoio
PERFIL_PRATO = [
    (0.0, 0.0072), (0.040, 0.0072), (0.070, 0.0075), (0.080, 0.0088), (0.088, 0.0118),
    (0.100, 0.0160), (0.114, 0.0194), (0.124, 0.0212), (0.1285, 0.0216),
    (0.1300, 0.0207), (0.1296, 0.0192), (0.1270, 0.0184),
    (0.112, 0.0162), (0.096, 0.0118), (0.084, 0.0058), (0.077, 0.0016),
    (0.074, 0.0), (0.069, 0.0), (0.066, 0.0018), (0.040, 0.0030), (0.0, 0.0030),
]


def modelar_prato():
    bm = bmesh.new()
    passos = 32
    aneis = []
    for r, z in PERFIL_PRATO:
        if r == 0.0:
            aneis.append([bm.verts.new((0.0, 0.0, z))])
            continue
        aneis.append([bm.verts.new((r * math.cos(2 * math.pi * i / passos), r * math.sin(2 * math.pi * i / passos), z)) for i in range(passos)])
    for a, b in zip(aneis, aneis[1:]):
        for i in range(passos):
            j = (i + 1) % passos
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], b[0], a[j]))
            else:
                bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # UV radial: U é a distância ao centro (0 no meio, 1 na borda)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for laco in f.loops:
            x, y, _ = laco.vert.co
            laco[uv].uv = (min(1.0, math.hypot(x, y) / 0.13), 0.5)
    obj = objeto_da_malha("prato", bm)
    suavizar(obj, 70)
    # Louça branca com esmalte e um filete terracota (a cor de acento do
    # site) na aba: sem ele, no tema claro o prato some no fundo creme
    mat = material_principled("prato", (1, 1, 1), 0.2)
    textura = mat.node_tree.nodes.new("ShaderNodeTexImage")
    textura.image = faixa_do_prato()
    mat.node_tree.links.new(textura.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    obj.data.materials.append(mat)
    return obj


def faixa_do_prato(largura=128):
    """Cor do prato pela distância ao centro (imagem de uma linha, em U).

    Imagem de 8 bits em sRGB: os valores abaixo já são sRGB."""
    esmalte = (0.92, 0.90, 0.87)  # branco quente
    fundo = (0.84, 0.82, 0.78)  # o fundo do prato, um tom abaixo: mostra a cova
    filete = (0.651, 0.294, 0.196)  # #a64b32, terracota do site
    imagem = bpy.data.images.new("prato", largura, 4, alpha=False)
    pixels = []
    for _ in range(4):
        for i in range(largura):
            u = (i + 0.5) / largura
            if 0.87 <= u <= 0.93:
                cor = filete
            elif u < 0.52:
                cor = fundo
            elif u < 0.62:
                t = (u - 0.52) / 0.10
                cor = tuple(a + (b - a) * t for a, b in zip(fundo, esmalte))
            else:
                cor = esmalte
            pixels.extend((*cor, 1.0))
    imagem.pixels = pixels
    imagem.pack()
    return imagem


# -------------------------------------------------------------------- gelo
def modelar_gelo():
    # Cubo e quinas pelo bmesh (o modificador Bevel não lista os vértices
    # sempre na mesma ordem, e o arquivo mudava a cada execução)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=0.16, offset_type="OFFSET", segments=3, profile=0.5, affect="EDGES")
    obj = objeto_da_malha("gelo", bm)
    # Derretido: cada vértice anda um pouco para dentro, de forma irregular.
    # O sorteio vem da posição do vértice (não da ordem em que o Blender os
    # lista), para o mesmo cubo sair igual a cada execução.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for v in bm.verts:
        x, y, z = (round(c, 4) for c in v.co)
        sorteio = math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + SEMENTE) * 43758.5453
        sorteio -= math.floor(sorteio)
        fator = 1.0 - 0.035 * sorteio - 0.03 * (abs(z) > 0.45)
        v.co = v.co * fator
    bm.to_mesh(obj.data)
    bm.free()
    suavizar(obj, 40)
    obj.data.materials.append(material_principled("gelo", (0.9, 0.96, 1.0), 0.08))
    return obj


def principal():
    limpar_cena()
    madeira = assar_madeira()
    exportar(modelar_tabua(madeira), "tabua")
    limpar_cena()
    exportar(modelar_prato(), "prato")
    limpar_cena()
    exportar(modelar_gelo(), "gelo")


if __name__ == "__main__":
    principal()
    sys.exit(0)
