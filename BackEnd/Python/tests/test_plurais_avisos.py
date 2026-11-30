"""Os avisos do resultado concordam com o número ("1 convidado", "2 convidados").

Antes eles traziam o plural entre parênteses ("convidado(s) vegetariano(s)",
"item(ns)"), que a interface mostrava como veio do servidor.
"""
from types import SimpleNamespace

from routers.churrascos import _avisos_restricoes, _contar


def _churrasco(**restricoes):
    base = dict(vegetarianos=0, veganos=0, sem_carne_bovina=0, sem_carne_suina=0, intolerantes_lactose=0, alergias=None)
    return SimpleNamespace(**{**base, **restricoes})


def test_contar_concorda_com_o_numero():
    assert _contar(1, "item", "itens") == "1 item"
    assert _contar(0, "item", "itens") == "0 itens"
    assert _contar(12, "item", "itens") == "12 itens"


def test_avisos_no_singular_quando_ha_um_convidado():
    avisos = _avisos_restricoes(_churrasco(vegetarianos=1, veganos=1, sem_carne_bovina=1, sem_carne_suina=1, intolerantes_lactose=1))
    assert avisos == [
        "1 convidado vegetariano: revise opções sem carne na lista.",
        "1 convidado vegano: revise opções sem ingredientes de origem animal.",
        "1 convidado não consome carne bovina.",
        "1 convidado não consome carne suína.",
        "1 convidado tem intolerância à lactose.",
    ]


def test_avisos_no_plural_sem_parenteses():
    avisos = _avisos_restricoes(_churrasco(vegetarianos=2, veganos=3, sem_carne_bovina=4, sem_carne_suina=5, intolerantes_lactose=6))
    assert avisos == [
        "2 convidados vegetarianos: revise opções sem carne na lista.",
        "3 convidados veganos: revise opções sem ingredientes de origem animal.",
        "4 convidados não consomem carne bovina.",
        "5 convidados não consomem carne suína.",
        "6 convidados têm intolerância à lactose.",
    ]
    assert not any("(" in aviso for aviso in avisos)
