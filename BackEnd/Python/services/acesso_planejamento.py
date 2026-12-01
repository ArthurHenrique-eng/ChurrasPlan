"""Quem pode ler ou alterar um planejamento (churrasco) e sua lista de compras.

- Planejamento com dono: só o dono ou um admin.
- Planejamento sem dono (criado sem login): quem apresentar a chave aleatória
  que o navegador gerou ao criá-lo (``chave_cliente``, um UUID), no cabeçalho
  ``X-Chave-Planejamento``. O id é sequencial e não serve como segredo.
"""
import hmac

from fastapi import Header, HTTPException

from models import Churrasco, Usuario

CABECALHO_CHAVE = "X-Chave-Planejamento"


def chave_planejamento(
    chave: str | None = Header(default=None, alias=CABECALHO_CHAVE, max_length=64),
) -> str | None:
    return chave.strip() if chave else None


def chave_confere(churrasco: Churrasco, chave: str | None) -> bool:
    if not chave or not churrasco.chave_cliente:
        return False
    return hmac.compare_digest(chave.encode("utf-8"), churrasco.chave_cliente.encode("utf-8"))


def verificar_acesso_planejamento(
    churrasco: Churrasco, usuario: Usuario | None, chave: str | None, *,
    nao_encontrado: str = "Churrasco não encontrado",
    outra_conta: str = "Este churrasco pertence a outra conta.",
) -> None:
    if churrasco.usuario_id is not None:
        if not usuario or (usuario.id != churrasco.usuario_id and usuario.papel != "admin"):
            raise HTTPException(status_code=403, detail=outra_conta)
        return
    if usuario and usuario.papel == "admin":
        return
    if not chave_confere(churrasco, chave):
        # 404, e não 403: sem a chave, nem a existência do planejamento é revelada.
        raise HTTPException(status_code=404, detail=nao_encontrado)
