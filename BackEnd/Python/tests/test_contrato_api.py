"""
Contrato da API: o esquema OpenAPI precisa ser gerado sem erro, cada operação
precisa de um operationId único e toda rota /api/... que o frontend chama
precisa existir no backend. Uma rota renomeada ou removida no backend quebra
este teste antes de quebrar uma página em produção.
"""
import re
from pathlib import Path

from main import app

RAIZ_FRONTEND = Path(__file__).resolve().parents[3] / "FrontEnd"
LITERAL_API = re.compile(r"""["'`](/api/[A-Za-z0-9_/.-]*)(\$\{)?""")
METODOS = {"get", "post", "put", "patch", "delete"}


def _esquema():
    return app.openapi()


def _operacoes(esquema):
    for caminho, item in esquema["paths"].items():
        for metodo, operacao in item.items():
            if metodo in METODOS:
                yield caminho, metodo, operacao


def test_openapi_gera_e_tem_operation_ids_unicos():
    ids = [op["operationId"] for _, _, op in _operacoes(_esquema())]
    assert ids, "nenhuma operação publicada"
    repetidos = sorted({i for i in ids if ids.count(i) > 1})
    assert not repetidos, f"operationId repetido: {repetidos}"


def test_toda_operacao_documenta_uma_resposta_de_sucesso():
    sem_sucesso = [
        f"{metodo.upper()} {caminho}"
        for caminho, metodo, op in _operacoes(_esquema())
        if not any(str(codigo).startswith(("2", "3")) for codigo in op.get("responses", {}))
    ]
    assert not sem_sucesso, sem_sucesso


def test_endpoints_essenciais_existem_com_o_metodo_esperado():
    caminhos = _esquema()["paths"]
    esperados = {
        "/api/health": "get",
        "/api/health/ready": "get",
        "/api/auth/login": "post",
        "/api/auth/logout": "post",
        "/api/auth/me": "get",
        "/api/auth/register": "post",
        "/api/auth/mfa/verificar": "post",
        "/api/calculadora/carnes": "post",
        "/api/churrascos": "post",
    }
    faltando = [f"{m.upper()} {c}" for c, m in esperados.items() if m not in caminhos.get(c, {})]
    assert not faltando, faltando


def _rota_existe(literal, caminhos, interpolado=False):
    """Aceita só a rota exata ou um prefixo seguido de parâmetro.

    "/api/x/" + id precisa de "/api/x/{id}"; uma rota irmã fixa como
    "/api/x/meus" não conta como prova de que a rota de detalhe existe.
    Em template string (`/api/x/${nome}`) o trecho dinâmico pode escolher
    entre rotas fixas, então basta existir alguma rota filha.
    """
    if interpolado and literal.endswith("/"):
        return any(c.startswith(literal) for c in caminhos)
    com_barra = literal.endswith("/")
    literal = literal.rstrip("/")
    for caminho in caminhos:
        if not com_barra and caminho == literal:
            return True
        if com_barra and re.fullmatch(re.escape(literal) + r"/\{[^}]+\}.*", caminho):
            return True
    return False


def test_rotas_chamadas_pelo_frontend_existem_no_backend():
    caminhos = list(_esquema()["paths"])
    literais = set()
    for arquivo in list(RAIZ_FRONTEND.glob("js/**/*.js")) + list(RAIZ_FRONTEND.glob("*.html")):
        literais.update(LITERAL_API.findall(arquivo.read_text(encoding="utf-8")))
    assert literais, "nenhuma chamada /api/ encontrada no frontend"
    ausentes = sorted(l for l, interp in literais if not _rota_existe(l, caminhos, bool(interp)))
    assert not ausentes, f"o frontend chama rotas inexistentes: {ausentes}"
