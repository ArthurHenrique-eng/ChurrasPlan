from database.connection import get_db
from main import app
from models import Produto, ImportacaoCatalogo
from tests.test_integracao_churrascos import client
from tests.test_fases_3_a_6 import cadastro_login
from tests.test_tenants_saas import _ativar


def test_catalogo_previa_nao_persiste_nem_consume_quota(client):
    _,h=cadastro_login(client,'preview@example.com');_ativar(client,h)
    pai=next(p for p in client.get('/api/produtos/genericos').json() if p['slug']=='agua')
    p={'chave_idempotencia':'preview-catalogo-001','csv_texto':f'sku;produto_pai_id;nome;marca;unidade_venda;quantidade_embalagem;unidade_embalagem\nTESTE;{pai["id"]};Água teste;Marca;garrafa;1.5;litro\n'}
    r=client.post('/api/parceiro/importacoes/catalogo?previa=true',json=p,headers=h)
    assert r.status_code==201 and r.json()['previa'] and r.json()['criados']==1,r.text
    with next(app.dependency_overrides[get_db]()) as db:
        assert db.query(Produto).filter_by(sku='TESTE').count()==0
        assert db.query(ImportacaoCatalogo).count()==0
    assert client.post('/api/parceiro/importacoes/catalogo',json=p,headers=h).json()['criados']==1
