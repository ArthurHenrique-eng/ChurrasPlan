from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database.connection import get_db
from models import Estabelecimento
from schemas.estabelecimento import EstabelecimentoPublicoOut

router = APIRouter(prefix="/api/estabelecimentos", tags=["estabelecimentos"])


# Rota pública: só lojas ativas, paginada e sem ids internos. Inativas e a
# gestão ficam nas rotas autenticadas de parceiro e admin.
@router.get("", response_model=list[EstabelecimentoPublicoOut])
def listar_estabelecimentos(
    pagina: int = Query(default=1, ge=1, le=1000),
    por_pagina: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return (
        db.query(Estabelecimento)
        .filter(Estabelecimento.ativo.is_(True))
        .order_by(Estabelecimento.nome.asc(), Estabelecimento.id.asc())
        .offset((pagina - 1) * por_pagina)
        .limit(por_pagina)
        .all()
    )


@router.get("/{estabelecimento_id}", response_model=EstabelecimentoPublicoOut)
def obter_estabelecimento(estabelecimento_id: int, db: Session = Depends(get_db)):
    estabelecimento = db.get(Estabelecimento, estabelecimento_id)
    if not estabelecimento or not estabelecimento.ativo:
        raise HTTPException(status_code=404, detail="Estabelecimento não encontrado")
    return estabelecimento
