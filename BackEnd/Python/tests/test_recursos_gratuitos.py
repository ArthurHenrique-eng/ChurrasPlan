"""Todo recurso é gratuito: basta a conta comum. Titularidade e CSRF continuam valendo."""
import pytest

from database.connection import get_db
from main import app
from models import AssinaturaStripeUsuario, Usuario
from services.relatorios_usuario import exportar_csv
from tests.test_fases_3_a_6 import cadastro_login
from tests.test_integracao_churrascos import client, payload


def _evento(client, chave, headers):
    r = client.post("/api/churrascos", json=payload(chave_cliente=chave), headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_planejamentos_sem_cota_e_replay_idempotente(client):
    _, headers = cadastro_login(client, "gratis-planejamentos@example.com")
    eventos = [_evento(client, f"gratis-evento-{n:02d}", headers) for n in range(8)]
    assert len(set(eventos)) == 8
    assert _evento(client, "gratis-evento-00", headers) == eventos[0]
    repetido = client.post(f"/api/churrascos/{eventos[0]}/repetir", headers=headers, json={})
    assert repetido.status_code == 201, repetido.text
    assert len(client.get("/api/churrascos/meus").json()) == 9


def test_conta_comum_usa_analise_exportacao_comparacao_e_modelos(client):
    _, headers = cadastro_login(client, "gratis-recursos@example.com")
    evento = _evento(client, "gratis-recursos-01", headers)

    custos = client.get(f"/api/churrascos/{evento}/analise-custos")
    assert custos.status_code == 200, custos.text
    assert custos.json()["pessoas"] == 14 and custos.json()["categorias"]
    assert custos.json()["total_estimado_conhecido"] is not None

    csv_resp = client.get(f"/api/churrascos/{evento}/exportar?formato=csv")
    assert csv_resp.status_code == 200 and b"Preco unitario" in csv_resp.content
    assert csv_resp.headers["content-disposition"].endswith('.csv"')
    pdf_resp = client.get(f"/api/churrascos/{evento}/exportar?formato=pdf")
    assert pdf_resp.status_code == 200 and pdf_resp.content.startswith(b"%PDF")
    assert pdf_resp.headers["content-disposition"].endswith('.pdf"')

    comparacao = client.post(f"/api/onde-comprar/churrasco/{evento}/comparacao-avancada",
                             headers=headers, json={"modo": "preco"})
    assert comparacao.status_code == 200, comparacao.text
    assert comparacao.json()["observacao"].startswith("Comparação de ofertas cadastradas")

    corpo = {"churrasco_id": evento, "nome": "Modelo para amigos"}
    assert client.post("/api/modelos-evento", json=corpo).status_code == 403  # CSRF
    modelo = client.post("/api/modelos-evento", headers=headers, json=corpo)
    assert modelo.status_code == 201, modelo.text
    assert len(client.get("/api/modelos-evento").json()) == 1
    novo = client.post(f"/api/modelos-evento/{modelo.json()['id']}/usar", headers=headers, json={})
    assert novo.status_code == 201, novo.text
    assert novo.json()["usuario_id"] is not None


def test_recursos_abertos_nao_expoem_dados_de_outra_conta(client):
    _, headers = cadastro_login(client, "gratis-dono@example.com")
    evento = _evento(client, "gratis-dono-01", headers)
    modelo = client.post("/api/modelos-evento", headers=headers, json={
        "churrasco_id": evento, "nome": "Modelo privado",
    }).json()["id"]

    _, outro = cadastro_login(client, "gratis-outro@example.com")
    assert client.get(f"/api/churrascos/{evento}/analise-custos").status_code == 404
    assert client.get(f"/api/churrascos/{evento}/exportar?formato=pdf").status_code == 404
    assert client.post(f"/api/onde-comprar/churrasco/{evento}/comparacao-avancada",
                       headers=outro, json={"modo": "preco"}).status_code == 404
    assert client.post("/api/modelos-evento", headers=outro, json={
        "churrasco_id": evento, "nome": "Falso",
    }).status_code == 404
    assert client.get("/api/modelos-evento").json() == []
    assert client.post(f"/api/modelos-evento/{modelo}/usar", headers=outro, json={}).status_code == 404
    assert client.delete(f"/api/modelos-evento/{modelo}", headers=outro).status_code == 404


def test_recursos_exigem_login(client):
    _, headers = cadastro_login(client, "gratis-login@example.com")
    evento = _evento(client, "gratis-login-01", headers)
    client.post("/api/auth/logout", headers=headers)
    assert client.get(f"/api/churrascos/{evento}/analise-custos").status_code == 401
    assert client.get(f"/api/churrascos/{evento}/exportar").status_code == 401
    assert client.get("/api/modelos-evento").status_code == 401


@pytest.mark.parametrize("metodo,rota", [
    ("GET", "/api/planos/parceiros"),
    ("GET", "/api/planos/meus-beneficios"),
    ("GET", "/api/billing/planos-publicos"),
    ("GET", "/api/billing/usuario/catalogo"),
    ("POST", "/api/billing/checkout"),
    ("POST", "/api/billing/usuario/checkout"),
    ("POST", "/api/billing/webhook"),
    ("PUT", "/api/admin/organizacoes/1/concessao"),
])
def test_rotas_de_cobranca_nao_existem_mais(client, metodo, rota):
    assert client.request(metodo, rota, json={} if metodo != "GET" else None).status_code == 404


def test_assinatura_historica_e_exportada_e_nao_impede_excluir_a_conta(client):
    _, headers = cadastro_login(client, "gratis-lgpd@example.com")
    db = next(app.dependency_overrides[get_db]())
    try:
        uid = db.query(Usuario).filter_by(email="gratis-lgpd@example.com").one().id
        db.add(AssinaturaStripeUsuario(usuario_id=uid, plano_slug="premium", status="active",
                                       stripe_subscription_id="sub_historico_teste"))
        db.commit()
    finally:
        db.close()
    export = client.get("/api/privacidade/exportar")
    assert export.status_code == 200
    assert export.json()["assinatura_stripe_teste"]["plano_slug"] == "premium"
    excluiu = client.request("DELETE", "/api/privacidade/minha-conta", headers=headers, json={
        "senha": "SenhaForte123", "confirmacao": "EXCLUIR",
    })
    assert excluiu.status_code == 200, excluiu.text


def test_csv_protege_formulas_de_planilhas():
    x = {"nome": "=SUM(1,1)", "pessoas": 1, "estimativa_completa": False,
         "itens": [{"nome": "=HYPERLINK(x)", "categoria": "+123", "quantidade_compra": 1,
                    "unidade_compra": "kg", "preco_estimado": 3.0,
                    "subtotal_estimado": 3.0, "preco_fonte": "@fake"}],
         "total_estimado_conhecido": 3.0, "aviso": "Preço de referência"}
    data = exportar_csv(x).decode("utf-8-sig")
    assert "'=HYPERLINK(x)" in data and "'+123" in data and "'@fake" in data
