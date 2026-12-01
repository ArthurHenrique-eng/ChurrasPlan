"""Limite por IP e classe de operação, compartilhado entre processos pelo banco.

O IP vem de X-Forwarded-For e pode ser forjado por quem chama direto o host
do Render. Por isso, além do limite por IP:
- as escritas públicas (sem login) têm um teto somado de todos os IPs;
- os contadores antigos são apagados aqui mesmo, sem depender do worker, para
  que IPs inventados não encham o banco.
Os limites de senha e de 2FA são por conta (services.seguranca), não por IP.
"""
import time
from collections import OrderedDict
from threading import Lock
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from config import settings
from database.connection import get_db
from models import ContadorRequisicao
from services.seguranca import chave_rate_limit, limpar_eventos_antigos
_health_lock = Lock()
_health_contadores = OrderedDict()
_limpeza_lock = Lock()
_ultima_limpeza = 0.0
INTERVALO_LIMPEZA_SEGUNDOS = 300

# Rotas que aceitam escrita sem login. /api/auth/mfa e /logout exigem sessão.
PREFIXOS_ESCRITA_PUBLICA = (
    "/api/auth/", "/api/growth/eventos", "/api/growth/leads", "/api/growth/marketing/descadastrar",
    "/api/telemetria/", "/api/convites/publico/",
)
EXCECOES_ESCRITA_PUBLICA = ("/api/auth/mfa", "/api/auth/logout")


def escrita_publica(request: Request) -> bool:
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return False
    caminho = request.url.path
    if caminho.startswith(EXCECOES_ESCRITA_PUBLICA):
        return False
    # Criar planejamento também funciona sem login.
    return caminho.startswith(PREFIXOS_ESCRITA_PUBLICA) or caminho.rstrip("/") == "/api/churrascos"


def _incrementar(db: Session, chave: str, janela: int) -> int:
    valores = dict(chave=chave, janela=janela, quantidade=1)
    if db.bind.dialect.name == "mysql":
        stmt = mysql_insert(ContadorRequisicao).values(**valores)
        stmt = stmt.on_duplicate_key_update(quantidade=ContadorRequisicao.quantidade + 1)
    else:
        insert = postgresql_insert if db.bind.dialect.name == "postgresql" else sqlite_insert
        stmt = insert(ContadorRequisicao).values(**valores)
        stmt = stmt.on_conflict_do_update(index_elements=["chave", "janela"], set_={"quantidade": ContadorRequisicao.quantidade + 1})
    db.execute(stmt)
    return db.query(ContadorRequisicao.quantidade).filter_by(chave=chave, janela=janela).scalar()


def _limpar_se_preciso(db: Session, janela_atual: int) -> None:
    """Apaga contadores de minutos passados e eventos de segurança vencidos.

    Roda no máximo a cada INTERVALO_LIMPEZA_SEGUNDOS por processo. O limite
    HTTP só lê a janela do minuto atual, então janelas anteriores não servem
    mais para nada.
    """
    global _ultima_limpeza
    agora_s = time.monotonic()
    with _limpeza_lock:
        if _ultima_limpeza and agora_s - _ultima_limpeza < INTERVALO_LIMPEZA_SEGUNDOS:
            return
        _ultima_limpeza = agora_s
    db.query(ContadorRequisicao).filter(ContadorRequisicao.janela < janela_atual - 1).delete(synchronize_session=False)
    limpar_eventos_antigos(db)


def limitar_http(request: Request, db: Session = Depends(get_db)) -> None:
    if not settings.RATE_LIMIT_ENABLED or request.method == "OPTIONS":
        return
    if request.url.path.startswith("/api/health"):
        escopo, limite = "health", settings.RATE_LIMIT_READ_PER_MINUTE
        chave = (chave_rate_limit(request, "http:health"), int(time.time()) // 60)
        with _health_lock:
            total = _health_contadores.get(chave, 0) + 1
            _health_contadores[chave] = total
            while len(_health_contadores) > 1024:
                _health_contadores.popitem(last=False)
        if total > limite:
            raise HTTPException(429, detail="Limite de verificação de saúde atingido.", headers={"Retry-After": "60"})
        # Liveness funciona sem banco; readiness fará o SELECT 1 e retorna 503.
        return
    elif request.url.path.startswith("/api/auth") and request.method != "GET":
        escopo, limite = "auth", settings.RATE_LIMIT_AUTH_PER_MINUTE
    elif request.method not in {"GET", "HEAD"} and any(part in request.url.path for part in (
        "transferir-propriedade", "organizacao/encerrar", "/privacidade/minha-conta", "/reprocessar", "/concessao")):
        escopo, limite = "sensivel", settings.RATE_LIMIT_SENSITIVE_PER_MINUTE
    elif request.method in {"GET", "HEAD"}:
        escopo, limite = "leitura", settings.RATE_LIMIT_READ_PER_MINUTE
    else:
        escopo, limite = "escrita", settings.RATE_LIMIT_WRITE_PER_MINUTE
    janela = int(time.time()) // 60
    _limpar_se_preciso(db, janela)
    total = _incrementar(db, chave_rate_limit(request, "http:" + escopo), janela)
    total_global = None
    if total <= limite and escrita_publica(request):
        total_global = _incrementar(db, chave_rate_limit(None, "http:escrita_publica", por_ip=False), janela)
    db.commit()
    retry_after = {"Retry-After": str(60 - int(time.time()) % 60)}
    if total > limite:
        raise HTTPException(429, detail="Limite de requisições atingido. Tente novamente em um minuto.", headers=retry_after)
    if total_global is not None and total_global > settings.RATE_LIMIT_GLOBAL_PUBLIC_WRITES_PER_MINUTE:
        raise HTTPException(429, detail="Muitas requisições ao ChurrasPlan agora. Tente novamente em um minuto.", headers=retry_after)
