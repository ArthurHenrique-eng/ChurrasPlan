from __future__ import annotations

import hashlib
import hmac
from datetime import timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy.orm import Session

from config import settings
from models import AuditoriaAdmin, EventoSeguranca, Usuario
from services.auth import agora, verificar_senha


def _ip_cliente(request: Request) -> str:
    if settings.TRUST_PROXY_HEADERS:
        forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        if forwarded:
            return forwarded
    return request.client.host if request.client else "desconhecido"


def chave_rate_limit(request: Request | None, escopo: str, adicional: str | None = None, *, por_ip: bool = True) -> str:
    # Sem IP, a chave vale para a conta (ou alvo) inteira, venha de onde vier.
    ip = _ip_cliente(request) if por_ip and request is not None else "*"
    base = f"{escopo}|{ip}|{adicional or ''}"
    return hmac.new(
        settings.SECURITY_PEPPER.encode("utf-8"),
        base.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verificar_limite(
    db: Session,
    request: Request | None,
    *,
    tipo: str,
    limite: int,
    adicional: str | None = None,
    janela_segundos: int | None = None,
    por_ip: bool = True,
    apenas_falhas: bool = False,
) -> str:
    """Valida um limite persistido. Retorna a chave hash para registrar a tentativa.

    ``por_ip=False`` conta pela conta/alvo (``adicional``) sem olhar o IP.
    ``apenas_falhas=True`` ignora tentativas registradas com sucesso.
    """
    chave = chave_rate_limit(request, tipo, adicional, por_ip=por_ip)
    if not settings.RATE_LIMIT_ENABLED:
        return chave
    janela = janela_segundos or settings.RATE_LIMIT_WINDOW_SECONDS
    desde = agora() - timedelta(seconds=janela)
    consulta = db.query(EventoSeguranca).filter(
        EventoSeguranca.tipo == tipo,
        EventoSeguranca.chave_hash == chave,
        EventoSeguranca.criado_em >= desde,
    )
    if apenas_falhas:
        consulta = consulta.filter(EventoSeguranca.sucesso.is_(False))
    total = consulta.count()
    if total >= limite:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
            headers={"Retry-After": str(janela)},
        )
    return chave


def registrar_evento(db: Session, *, tipo: str, chave_hash: str, sucesso: bool) -> None:
    db.add(EventoSeguranca(tipo=tipo, chave_hash=chave_hash, sucesso=sucesso))
    db.flush()


def confirmar_senha_atual(db: Session, usuario: Usuario, senha: str, *, status_erro: int = 401,
                          mensagem: str = "Senha inválida.") -> None:
    """Confirma a senha de quem já tem sessão, com limite de erros por conta.

    Sem esse limite, uma sessão roubada poderia testar senhas à vontade em
    rotas como excluir conta ou configurar 2FA.
    """
    chave = verificar_limite(
        db, None, tipo="reauth", limite=settings.RATE_LIMIT_REAUTH_ACCOUNT_FAILURES,
        adicional=str(usuario.id), por_ip=False, apenas_falhas=True,
    )
    if not verificar_senha(senha, usuario.senha_hash):
        registrar_evento(db, tipo="reauth", chave_hash=chave, sucesso=False)
        db.commit()
        raise HTTPException(status_code=status_erro, detail=mensagem)


def limpar_eventos_antigos(db: Session) -> int:
    limite = agora() - timedelta(days=settings.SECURITY_EVENT_RETENTION_DAYS)
    removidos = db.query(EventoSeguranca).filter(EventoSeguranca.criado_em < limite).delete(synchronize_session=False)
    db.flush()
    return int(removidos or 0)


def registrar_auditoria(
    db: Session,
    admin: Usuario,
    *,
    acao: str,
    entidade: str,
    entidade_id: str | int | None = None,
    detalhes: dict | None = None,
) -> None:
    db.add(
        AuditoriaAdmin(
            admin_usuario_id=admin.id,
            acao=acao,
            entidade=entidade,
            entidade_id=str(entidade_id) if entidade_id is not None else None,
            detalhes=detalhes or None,
        )
    )
    db.flush()
