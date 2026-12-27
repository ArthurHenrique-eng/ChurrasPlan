"""Limites técnicos por organização.

O ChurrasPlan é gratuito: não há planos, assinaturas nem direitos pagos, e
toda organização tem os mesmos limites. Eles existem só para proteger o banco
compartilhado de abuso e de importações acidentais; quem hospeda a própria
instância pode ajustá-los aqui.
"""
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database.connection import contagem_com_bloqueio
from models import Estabelecimento, Organizacao, Preco, Produto, Usuario

# Contagens incluem dados legados e registros inativos (evita contorno de cota).
# "importacoes" é por mês; os demais são totais.
LIMITES_ORGANIZACAO = {
    "estabelecimentos": 200, "produtos_comerciais": 10000, "ofertas": 100000,
    "campanhas": 500, "importacoes": 1000,
}


def agora_utc() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def contagem_atual(db: Session, org_id: int, recurso: str, *, bloqueio: bool = False) -> int:
    # Agregação no banco: nunca trafegar 100 mil IDs à aplicação.
    # Após o lock da linha organizacoes, a contagem precisa ser leitura
    # corrente; ver database.connection.contagem_com_bloqueio.
    if recurso == "estabelecimentos":
        stmt = select(func.count(Estabelecimento.id)).where(
            Estabelecimento.organizacao_id == org_id
        )
    elif recurso == "produtos_comerciais":
        stmt = select(func.count(Produto.id)).where(
            Produto.organizacao_id == org_id, Produto.tipo_produto == "comercial"
        )
    elif recurso == "ofertas":
        stmt = select(func.count(Preco.id)).select_from(Preco).join(Estabelecimento).where(
            Estabelecimento.organizacao_id == org_id
        )
    elif recurso == "campanhas":
        from models import CampanhaComercial
        stmt = select(func.count(CampanhaComercial.id)).where(CampanhaComercial.organizacao_id == org_id)
    elif recurso == "importacoes":
        from models import ImportacaoOfertas, ImportacaoCatalogo
        mes = agora_utc().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        total = 0
        for modelo in (ImportacaoOfertas, ImportacaoCatalogo):
            consulta = select(func.count(modelo.id)).where(modelo.organizacao_id == org_id, modelo.criado_em >= mes)
            if bloqueio:
                consulta = contagem_com_bloqueio(db, consulta)
            total += int(db.execute(consulta).scalar_one())
        return total
    else:
        raise ValueError("Recurso B2B desconhecido")
    if bloqueio:
        stmt = contagem_com_bloqueio(db, stmt)
    return int(db.execute(stmt).scalar_one())


def vagas_restantes(db: Session, org_id: int, recurso: str) -> int:
    """Chamar com a organização bloqueada, na mesma transação da inserção."""
    return max(0, LIMITES_ORGANIZACAO[recurso] - contagem_atual(db, org_id, recurso, bloqueio=True))


def resumo_limites(db: Session, org: Organizacao) -> dict:
    from services.equipe_organizacao import resumo_equipe
    return {
        "organizacao_id": org.id,
        "equipe": resumo_equipe(db, org),
        "limites": LIMITES_ORGANIZACAO.copy(),
        "uso": {recurso: contagem_atual(db, org.id, recurso) for recurso in LIMITES_ORGANIZACAO},
    }


def exigir_cota_criacao(
    db: Session, org: Organizacao | None, usuario: Usuario, recurso: str,
) -> None:
    if org is None or usuario.papel == "admin":
        # Operação administrativa global antiga não perde acesso operacional.
        return
    # A transação deve envolver o lock, a contagem, a inserção e um commit.
    atual = db.query(Organizacao).filter_by(id=org.id, ativo=True).with_for_update().first()
    if not atual:
        raise HTTPException(status_code=404, detail="Organização desativada.")
    limite = LIMITES_ORGANIZACAO[recurso]
    uso = contagem_atual(db, org.id, recurso, bloqueio=True)
    if uso >= limite:
        raise HTTPException(
            status_code=409,
            detail={
                "codigo": "LIMITE_ORGANIZACAO_ATINGIDO",
                "recurso": recurso,
                "uso": uso,
                "limite": limite,
                "mensagem": "Limite técnico da organização atingido para novas inclusões.",
            },
        )
