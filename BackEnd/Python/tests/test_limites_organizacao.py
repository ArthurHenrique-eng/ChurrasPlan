"""Limites técnicos B2B: iguais para toda organização e aplicados só no backend."""
from datetime import timedelta

from fastapi.testclient import TestClient

from database.connection import get_db
from main import app
from models import AssinaturaOrganizacao, ConcessaoOrganizacao, Usuario
from services.auth import agora, hash_senha
from services.limites_organizacao import LIMITES_ORGANIZACAO
from tests.test_fases_3_a_6 import cadastro_login
from tests.test_integracao_churrascos import client
from tests.test_tenants_saas import _ativar, _mercado, _sku


def _admin_logado():
    db = next(app.dependency_overrides[get_db]())
    try:
        db.add(Usuario(
            nome="Admin Limites", email="admin-limites@example.com",
            senha_hash=hash_senha("SenhaAdminLimites123"), papel="admin", ativo=True,
        ))
        db.commit()
    finally:
        db.close()
    admin_client = TestClient(app)
    r = admin_client.post("/api/auth/login", json={
        "email": "admin-limites@example.com", "senha": "SenhaAdminLimites123",
    })
    assert r.status_code == 200, r.text
    return admin_client, {"X-CSRF-Token": admin_client.cookies.get("churrasplan_csrf")}


def test_resumo_informa_uso_e_limites_sem_plano_ou_cobranca(client):
    _, h = cadastro_login(client, "limites-resumo@example.com")
    org = _ativar(client, h)
    out = client.get("/api/parceiro/entitlements").json()
    assert set(out) == {"organizacao_id", "equipe", "limites", "uso"}
    assert out["organizacao_id"] == org
    assert out["limites"] == LIMITES_ORGANIZACAO
    assert out["uso"] == dict.fromkeys(LIMITES_ORGANIZACAO, 0)
    assert out["equipe"] == {"ativos": 1, "convites_pendentes": 0, "limite": 100}


def test_registros_antigos_de_cobranca_nao_mudam_os_limites(client):
    _, h = cadastro_login(client, "limites-historico@example.com")
    org = _ativar(client, h)
    antes = client.get("/api/parceiro/entitlements").json()
    db = next(app.dependency_overrides[get_db]())
    try:
        db.add(ConcessaoOrganizacao(organizacao_id=org, plano_slug="free",
                                    expira_em=agora() - timedelta(days=1)))
        db.add(AssinaturaOrganizacao(organizacao_id=org, plano_slug="pro", status="past_due"))
        db.commit()
    finally:
        db.close()
    assert client.get("/api/parceiro/entitlements").json() == antes
    assert _mercado(client, h, "Loja depois da cobrança")["organizacao_id"] == org


def test_limite_estabelecimento_bloqueia_criacao_mas_nao_edicao(client, monkeypatch):
    monkeypatch.setitem(LIMITES_ORGANIZACAO, "estabelecimentos", 1)
    _, h = cadastro_login(client, "cota-lojas@example.com")
    _ativar(client, h)
    loja = _mercado(client, h, "Loja A")
    bloqueio = client.post("/api/parceiro/estabelecimentos", headers=h, json={
        "nome": "Loja B", "tipo": "mercado",
    })
    assert bloqueio.status_code == 409, bloqueio.text
    assert bloqueio.json()["detail"]["codigo"] == "LIMITE_ORGANIZACAO_ATINGIDO"
    assert bloqueio.json()["detail"]["recurso"] == "estabelecimentos"
    assert client.get("/api/parceiro/entitlements").json()["uso"]["estabelecimentos"] == 1
    edit = client.put(f"/api/parceiro/estabelecimentos/{loja['id']}",
                      headers=h, json={"nome": "Loja A Editada", "tipo": "mercado"})
    assert edit.status_code == 200, edit.text
    assert len(client.get("/api/parceiro/estabelecimentos").json()) == 1


def test_limites_sku_e_ofertas_aplicados_na_mutacao(client, monkeypatch):
    monkeypatch.setitem(LIMITES_ORGANIZACAO, "produtos_comerciais", 1)
    monkeypatch.setitem(LIMITES_ORGANIZACAO, "ofertas", 1)
    _, h = cadastro_login(client, "cota-sku-ofertas@example.com")
    _ativar(client, h)
    loja = _mercado(client, h, "Loja Cotas")
    sku = _sku(client, h, "Água 1L", "Marca Cotas")
    segunda = client.post("/api/parceiro/produtos", headers=h, json={
        "produto_pai_id": sku["produto_pai_id"], "nome": "Água 2L",
        "marca": "Marca Diferente", "unidade_venda": "garrafa",
        "quantidade_embalagem": 2, "unidade_embalagem": "litro",
    })
    assert segunda.status_code == 409, segunda.text
    assert segunda.json()["detail"]["recurso"] == "produtos_comerciais"
    preco = {"estabelecimento_id": loja["id"], "produto_id": sku["id"], "preco": 3.5}
    assert client.post("/api/parceiro/precos", headers=h, json=preco).status_code == 201
    segundo_preco = client.post("/api/parceiro/precos", headers=h, json={
        **preco, "preco": 2.99,
    })
    assert segundo_preco.status_code == 409, segundo_preco.text
    assert segundo_preco.json()["detail"]["recurso"] == "ofertas"
    uso = client.get("/api/parceiro/entitlements").json()["uso"]
    assert uso["produtos_comerciais"] == 1 and uso["ofertas"] == 1


def test_quota_nao_vaza_entre_organizacoes(client, monkeypatch):
    monkeypatch.setitem(LIMITES_ORGANIZACAO, "estabelecimentos", 1)
    _, ha = cadastro_login(client, "cota-org-a@example.com")
    org_a = _ativar(client, ha)
    _mercado(client, ha, "Loja da Organização A")
    with TestClient(app) as b:
        _, hb = cadastro_login(b, "cota-org-b@example.com")
        org_b = _ativar(b, hb)
        assert org_a != org_b
        assert b.get("/api/parceiro/entitlements",
                     headers={"X-Organizacao-ID": str(org_a)}).status_code == 404
        assert b.get("/api/parceiro/entitlements").json()["uso"]["estabelecimentos"] == 0
        x = _mercado(b, hb, "Loja da Organização B")
        assert x["organizacao_id"] == org_b
        assert b.get("/api/parceiro/entitlements").json()["uso"]["estabelecimentos"] == 1
