"""Regressões da auditoria de segurança da API (dezembro de 2026)."""
import json
import os
import subprocess
import sys
from datetime import timedelta
from pathlib import Path

import pyotp
from cryptography.fernet import Fernet

from config import settings
from database.connection import get_db
from main import app
from models import ContadorRequisicao, Estabelecimento, Preco, SessaoUsuario, TarefaOutbox, Usuario
from services import limites_http
from services.auth import agora
from services.criptografia import decifrar
from tests.test_fases_3_a_6 import cadastro_login, payload_novo
from tests.test_integracao_churrascos import client  # noqa: F401  (fixture)

CHAVE = "chave-secreta-planejamento-0001"
OUTRA = "chave-de-outra-pessoa-0001"


def db_atual():
    return next(app.dependency_overrides[get_db]())


def csrf(c):
    return {"X-CSRF-Token": c.cookies.get("churrasplan_csrf")}


def ip(n):
    return {"X-Forwarded-For": f"203.0.113.{n}"}


# --- Planejamento sem login só abre com a chave de quem o criou ---------------

def test_planejamento_anonimo_exige_a_chave_de_quem_criou(client):
    criado = client.post("/api/churrascos", json=payload_novo(chave_cliente=CHAVE, alergias="amendoim"))
    assert criado.status_code == 201, criado.text
    cid = criado.json()["id"]
    item_id = client.get(f"/api/lista-compras/{cid}", headers={"X-Chave-Planejamento": CHAVE}).json()["itens"][0]["id"]

    for cabecalho in ({}, {"X-Chave-Planejamento": OUTRA}):
        assert client.get(f"/api/churrascos/{cid}", headers=cabecalho).status_code == 404
        assert client.get(f"/api/lista-compras/{cid}", headers=cabecalho).status_code == 404
        assert client.put(f"/api/churrascos/{cid}", json=payload_novo(chave_cliente=OUTRA, nome="Alterado"),
                          headers=cabecalho).status_code == 404
        assert client.patch(f"/api/churrascos/{cid}/divisao", json={"dividir_entre": 2},
                            headers=cabecalho).status_code == 404
        assert client.put(f"/api/lista-compras/item/{item_id}", json={"comprado": True},
                          headers=cabecalho).status_code == 404
        assert client.delete(f"/api/churrascos/{cid}", headers=cabecalho).status_code == 404

    dono = {"X-Chave-Planejamento": CHAVE}
    lido = client.get(f"/api/churrascos/{cid}", headers=dono)
    assert lido.status_code == 200 and lido.json()["alergias"] == "amendoim"
    assert client.patch(f"/api/churrascos/{cid}/divisao", json={"dividir_entre": 2}, headers=dono).status_code == 200
    assert client.put(f"/api/lista-compras/item/{item_id}", json={"comprado": True}, headers=dono).status_code == 200
    # Reenviar o mesmo planejamento (mesma chave no corpo) continua atualizando.
    reenviado = client.post("/api/churrascos", json=payload_novo(chave_cliente=CHAVE, nome="Reenviado"))
    assert reenviado.status_code == 201 and reenviado.json()["id"] == cid
    assert client.delete(f"/api/churrascos/{cid}", headers=dono).status_code == 204


def test_planejamento_com_dono_continua_restrito_a_conta(client):
    cadastro_login(client, "dono-plano@example.com")
    h = csrf(client)
    criado = client.post("/api/churrascos", json=payload_novo(chave_cliente=CHAVE), headers=h).json()
    client.post("/api/auth/logout", headers=h)
    # A chave sozinha não abre planejamento que já tem dono.
    assert client.get(f"/api/churrascos/{criado['id']}", headers={"X-Chave-Planejamento": CHAVE}).status_code == 403
    cadastro_login(client, "outra-conta@example.com")
    assert client.get(f"/api/churrascos/{criado['id']}").status_code == 403


# --- Limites por conta, independentes do IP -----------------------------------

def test_login_trava_por_conta_mesmo_trocando_de_ip(client, monkeypatch):
    monkeypatch.setattr(settings, "TRUST_PROXY_HEADERS", True)  # IP vem do X-Forwarded-For
    monkeypatch.setattr(settings, "RATE_LIMIT_LOGIN_ACCOUNT_FAILURES", 3)
    cadastro_login(client, "alvo@example.com")
    client.post("/api/auth/logout", headers=csrf(client))
    for n in range(3):
        r = client.post("/api/auth/login", json={"email": "alvo@example.com", "senha": f"errada{n}"}, headers=ip(n))
        assert r.status_code == 401
    bloqueado = client.post("/api/auth/login", json={"email": "alvo@example.com", "senha": "SenhaForte123"},
                            headers=ip(99))
    assert bloqueado.status_code == 429
    # Outra conta não é afetada.
    cadastro_login(client, "vizinho@example.com")
    client.post("/api/auth/logout", headers=csrf(client))
    assert client.post("/api/auth/login", json={"email": "vizinho@example.com", "senha": "SenhaForte123"},
                       headers=ip(50)).status_code == 200


def test_login_bem_sucedido_nao_conta_como_falha(client, monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_LOGIN_ACCOUNT_FAILURES", 2)
    monkeypatch.setattr(settings, "RATE_LIMIT_LOGIN_ATTEMPTS", 50)
    cadastro_login(client, "frequente@example.com")
    for _ in range(4):
        assert client.post("/api/auth/login", json={"email": "frequente@example.com",
                                                    "senha": "SenhaForte123"}).status_code == 200


def test_codigo_2fa_trava_por_conta_mesmo_trocando_de_ip(client, monkeypatch):
    monkeypatch.setattr(settings, "TRUST_PROXY_HEADERS", True)
    monkeypatch.setattr(settings, "RATE_LIMIT_MFA_ACCOUNT_FAILURES", 3)
    cadastro_login(client, "mfa-conta@example.com")
    segredo = client.post("/api/auth/mfa/configurar", json={"senha": "SenhaForte123"}, headers=csrf(client)).json()["segredo"]
    assert client.post("/api/auth/mfa/ativar", json={"codigo": pyotp.TOTP(segredo).now()},
                       headers=csrf(client)).status_code == 200
    client.post("/api/auth/logout", headers=csrf(client))
    assert client.post("/api/auth/login", json={"email": "mfa-conta@example.com", "senha": "SenhaForte123"}).status_code == 200
    for n in range(3):
        r = client.post("/api/auth/mfa/verificar", json={"codigo": "000000"}, headers={**csrf(client), **ip(n)})
        assert r.status_code == 401
    r = client.post("/api/auth/mfa/verificar", json={"codigo": pyotp.TOTP(segredo).now()},
                    headers={**csrf(client), **ip(99)})
    assert r.status_code == 429


def test_recuperacao_de_senha_tem_teto_por_email(client, monkeypatch):
    monkeypatch.setattr(settings, "TRUST_PROXY_HEADERS", True)
    monkeypatch.setattr(settings, "RATE_LIMIT_FORGOT_PASSWORD_PER_ACCOUNT", 2)
    for n in range(2):
        assert client.post("/api/auth/forgot-password", json={"email": "caixa@example.com"}, headers=ip(n)).status_code == 200
    assert client.post("/api/auth/forgot-password", json={"email": "caixa@example.com"}, headers=ip(9)).status_code == 429
    assert client.post("/api/auth/forgot-password", json={"email": "outra@example.com"}, headers=ip(9)).status_code == 200


def test_senha_de_confirmacao_tem_limite_de_erros(client, monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_REAUTH_ACCOUNT_FAILURES", 2)
    cadastro_login(client, "reauth@example.com")
    errada = {"senha": "SenhaErrada123", "confirmacao": "EXCLUIR"}
    for _ in range(2):
        r = client.request("DELETE", "/api/privacidade/minha-conta", json=errada, headers=csrf(client))
        assert r.status_code == 403
    # Até a senha certa fica bloqueada durante a janela, em qualquer rota de confirmação.
    assert client.post("/api/auth/mfa/configurar", json={"senha": "SenhaForte123"}, headers=csrf(client)).status_code == 429
    r = client.request("DELETE", "/api/privacidade/minha-conta",
                       json={"senha": "SenhaForte123", "confirmacao": "EXCLUIR"}, headers=csrf(client))
    assert r.status_code == 429


# --- Escritas públicas e contadores --------------------------------------------

def test_escritas_publicas_tem_teto_global_mesmo_com_ips_diferentes(client, monkeypatch):
    monkeypatch.setattr(settings, "TRUST_PROXY_HEADERS", True)
    monkeypatch.setattr(settings, "RATE_LIMIT_GLOBAL_PUBLIC_WRITES_PER_MINUTE", 3)
    corpo = {"codigo": "erro_js", "pagina": "home"}
    for n in range(3):
        assert client.post("/api/telemetria/frontend", json=corpo, headers=ip(n)).status_code == 204
    assert client.post("/api/telemetria/frontend", json=corpo, headers=ip(77)).status_code == 429
    # Leitura pública não entra no teto de escrita.
    assert client.get("/api/produtos", headers=ip(78)).status_code == 200


def test_contadores_de_minutos_passados_sao_apagados(client, monkeypatch):
    monkeypatch.setattr(limites_http, "_ultima_limpeza", 0.0)
    with db_atual() as db:
        db.add_all([ContadorRequisicao(chave="a" * 64, janela=1, quantidade=5),
                    ContadorRequisicao(chave="b" * 64, janela=2, quantidade=5)])
        db.commit()
    assert client.get("/api/produtos").status_code == 200
    with db_atual() as db:
        assert db.query(ContadorRequisicao).filter(ContadorRequisicao.janela < 10).count() == 0
        assert db.query(ContadorRequisicao).count() >= 1  # o da requisição atual


# --- Sessão e cookies ------------------------------------------------------------

def test_cookies_de_sessao_usam_samesite_lax(client):
    cadastro_login(client, "cookie@example.com")
    r = client.post("/api/auth/login", json={"email": "cookie@example.com", "senha": "SenhaForte123"})
    cookies = [v.lower() for k, v in r.headers.multi_items() if k.lower() == "set-cookie"]
    assert len(cookies) == 2 and all("samesite=lax" in c for c in cookies)
    assert any("httponly" in c and "churrasplan_session" in c for c in cookies)


def test_sessao_ociosa_expira_e_uso_recente_renova(client, monkeypatch):
    monkeypatch.setattr(settings, "SESSION_IDLE_DAYS", 7)
    cadastro_login(client, "ociosa@example.com")
    with db_atual() as db:
        sessao = db.query(SessaoUsuario).one()
        sessao.ultimo_uso_em = agora() - timedelta(days=2)
        db.commit()
    assert client.get("/api/auth/me").status_code == 200
    with db_atual() as db:
        assert db.query(SessaoUsuario).one().ultimo_uso_em > agora() - timedelta(minutes=5)
        db.query(SessaoUsuario).one().ultimo_uso_em = agora() - timedelta(days=8)
        db.commit()
    assert client.get("/api/auth/me").status_code == 401


def test_documentacao_interativa_fica_fechada_em_producao():
    raiz = Path(__file__).resolve().parents[1]
    codigo = "import config; print(config.settings.API_DOCS_ENABLED)"
    env = {**os.environ, "APP_ENV": "production"}
    env.pop("API_DOCS_ENABLED", None)
    saida = subprocess.run([sys.executable, "-c", codigo], cwd=raiz, env=env, capture_output=True, text=True, check=True)
    assert saida.stdout.strip() == "False"
    env["API_DOCS_ENABLED"] = "true"
    saida = subprocess.run([sys.executable, "-c", codigo], cwd=raiz, env=env, capture_output=True, text=True, check=True)
    assert saida.stdout.strip() == "True"


# --- Enumeração de contas ---------------------------------------------------------

def test_cadastro_nao_revela_email_existente_quando_verificacao_e_obrigatoria(client, monkeypatch):
    monkeypatch.setattr(settings, "REQUIRE_EMAIL_VERIFICATION", True)
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "DATA_ENCRYPTION_KEY", Fernet.generate_key().decode())
    corpo = {"nome": "Ana", "email": "ana@example.com", "senha": "SenhaForte123",
             "aceite_termos": True, "aceite_privacidade": True}
    novo = client.post("/api/auth/register", json=corpo)
    repetido = client.post("/api/auth/register", json={**corpo, "nome": "Outra pessoa"})
    assert novo.status_code == repetido.status_code == 201
    assert novo.json() == repetido.json()
    assert novo.json()["usuario"] is None
    with db_atual() as db:
        assert db.query(Usuario).filter_by(email="ana@example.com").count() == 1
        assunto = [json.loads(decifrar(t.payload_cifrado))["assunto"] for t in db.query(TarefaOutbox).filter_by(tipo="email")]
        assert "Tentativa de cadastro no ChurrasPlan" in assunto
    # Senha fraca continua recusada nos dois casos.
    assert client.post("/api/auth/register", json={**corpo, "senha": "curta"}).status_code == 422


# --- Dados públicos de estabelecimentos e preços ---------------------------------

def test_estabelecimentos_publicos_sem_inativos_nem_ids_internos(client):
    with db_atual() as db:
        ativo = db.query(Estabelecimento).filter_by(ativo=True).first()
        inativo = Estabelecimento(nome="Loja fechada", slug="loja-fechada", tipo="mercado", ativo=False)
        db.add(inativo)
        db.commit()
        ativo_id, inativo_id = ativo.id, inativo.id
    lista = client.get("/api/estabelecimentos?apenas_ativos=false").json()
    ids = {e["id"] for e in lista}
    assert ativo_id in ids and inativo_id not in ids
    assert all("usuario_responsavel_id" not in e and "organizacao_id" not in e for e in lista)
    assert client.get(f"/api/estabelecimentos/{inativo_id}").status_code == 404
    assert len(client.get("/api/estabelecimentos?por_pagina=1").json()) == 1


def test_preco_publico_nao_expoe_id_de_quem_cadastrou(client):
    with db_atual() as db:
        preco = db.query(Preco).first()
        preco.fonte = "painel-parceiro:42"
        db.commit()
        produto_id = preco.produto_id
    fontes = {p["fonte"] for p in client.get(f"/api/precos?produto_id={produto_id}").json()}
    assert "painel-parceiro:42" not in fontes and "painel-parceiro" in fontes


def test_limite_do_historico_conta_so_precos_publicos(client):
    # Registros mais novos que não são públicos não podem esconder o histórico público.
    with db_atual() as db:
        publico = db.query(Preco).first()
        produto_id, estabelecimento_id = publico.produto_id, publico.estabelecimento_id
        mais_novo = max(p.coletado_em for p in db.query(Preco).filter_by(produto_id=produto_id)) + timedelta(days=1)
        db.add_all([
            Preco(produto_id=produto_id, estabelecimento_id=estabelecimento_id, preco=10 + n,
                  origem="referencia_planejamento", coletado_em=mais_novo, data_atualizacao=mais_novo)
            for n in range(3)
        ])
        db.commit()
    resposta = client.get(f"/api/precos?produto_id={produto_id}&limite=2").json()
    assert len(resposta) == 2
    assert all(p["origem"] != "referencia_planejamento" for p in resposta)
