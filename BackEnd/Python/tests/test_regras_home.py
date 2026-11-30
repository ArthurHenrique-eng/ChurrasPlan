"""A página inicial escreve as regras do cálculo na tela ("12 adultos × 0,40 kg").

Os números ficam em FrontEnd/js/home-unificado.js, no objeto REGRAS. Estes
testes conferem que eles continuam iguais às regras do servidor para um almoço
de 4 horas com perfil normal, o cenário que a página inicial descreve. Se as
quantidades por pessoa mudarem no backend, a conta da home precisa mudar junto.
"""
import re
from pathlib import Path

import pytest

from services import calculo_bebidas, calculo_carne

HOME_JS = Path(__file__).resolve().parents[3] / "FrontEnd" / "js" / "home-unificado.js"
TURMAS = [(12, 2), (1, 0), (0, 3), (13, 0), (497, 3)]


@pytest.fixture(scope="module")
def regras_home() -> dict[str, float]:
    fonte = HOME_JS.read_text(encoding="utf-8")
    bloco = re.search(r"const REGRAS = Object\.freeze\(\{(.*?)\}\);", fonte, re.S)
    assert bloco, "objeto REGRAS não encontrado em home-unificado.js"
    regras = {chave: float(valor) for chave, valor in re.findall(r"(\w+):\s*([0-9.]+)", bloco.group(1))}
    assert set(regras) == {
        "carneAdultoG", "carneCriancaG", "aguaMlPessoa", "refrigeranteMlPessoa", "carvaoPorKgCarne", "geloGPessoa",
    }
    return regras


@pytest.mark.parametrize("adultos,criancas", TURMAS)
def test_carne_e_carvao_da_home_seguem_o_servidor(regras_home, adultos, criancas):
    carne = calculo_carne.calcular_quantidade_total_carne(
        adultos, 0, criancas, 4, "normal", tipo_evento="almoco"
    )["total_kg"]
    assert carne == pytest.approx((adultos * regras_home["carneAdultoG"] + criancas * regras_home["carneCriancaG"]) / 1000)

    carvao = calculo_carne.calcular_carvao(carne, 4)["necessario_kg"]
    assert carvao == pytest.approx(carne * regras_home["carvaoPorKgCarne"])


@pytest.mark.parametrize("adultos,criancas", TURMAS)
def test_bebidas_e_gelo_da_home_seguem_o_servidor(regras_home, adultos, criancas):
    pessoas = adultos + criancas
    bebidas = calculo_bebidas.calcular_bebidas_nao_alcoolicas(
        pessoas, "normal", ["agua", "refrigerante"], tipo_evento="almoco"
    )
    assert bebidas["agua"] == pytest.approx(pessoas * regras_home["aguaMlPessoa"] / 1000)
    assert bebidas["refrigerante"] == pytest.approx(pessoas * regras_home["refrigeranteMlPessoa"] / 1000)

    gelo = calculo_bebidas.calcular_gelo(pessoas, 4, "normal", gelo_ativo=True)
    assert gelo == pytest.approx(pessoas * regras_home["geloGPessoa"] / 1000)
