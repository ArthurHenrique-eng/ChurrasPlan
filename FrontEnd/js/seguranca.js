let mfaAtivo = false;
// Nome das páginas que mandam para cá com ?next= ("Ativar agora" no card de
// segundo fator, para administrador sem autenticador). Outras páginas aparecem
// como "a página que você abriu".
const PAGINAS_PROTEGIDAS = {
    'minha-conta.html': 'Minha conta', 'profissional.html': 'Profissional', 'admin.html': 'Administração',
    'parceiro.html': 'a área do parceiro', 'operacao.html': 'Operação',
};
function mfaMensagem(texto) { document.getElementById('saas-msg').textContent = texto; }
function mfaDestino() { return ChurrasPlanAuth.destinoSeguro(new URLSearchParams(location.search).get('next'), 'minha-conta.html'); }
function mfaVeioDeRedirecionamento() { return new URLSearchParams(location.search).has('next'); }
function textoStatusMFA(status) {
    if (status.verificacao_pendente && status.ativo) return 'Digite o código do seu aplicativo autenticador para continuar.';
    if (status.verificacao_pendente) return 'Sua conta é de administrador. Para usar a área logada, ative a verificação em duas etapas.';
    if (status.ativo) return `Proteção ativa. ${status.codigos_restantes} códigos de recuperação disponíveis.`;
    return 'Ative a proteção para sua conta.';
}
async function carregarMFA() {
    const status = await requisitar('/api/auth/mfa/status'); mfaAtivo = status.ativo;
    const pendente = status.verificacao_pendente === true;
    const elStatus = document.getElementById('mfa-status');
    elStatus.textContent = textoStatusMFA(status);
    elStatus.classList.toggle('mfa-status--pendente', pendente);
    elStatus.classList.toggle('mfa-status--ok', status.ativo && !pendente);
    // Administrador sem autenticador chega aqui pelo card de segundo fator:
    // o aviso diz qual página será reaberta depois do cadastro. Com autenticador,
    // o código é pedido no card por cima da página, e este aviso não aparece.
    const contexto = document.getElementById('mfa-contexto');
    const destino = PAGINAS_PROTEGIDAS[mfaDestino().split(/[?#]/)[0]] || 'a página que você abriu';
    contexto.textContent = `Para abrir ${destino}, cadastre o autenticador abaixo. Depois de guardar os códigos de recuperação, você volta para lá.`;
    contexto.hidden = !(pendente && !status.ativo && mfaVeioDeRedirecionamento());
    // Enquanto a verificação estiver pendente, "Minha conta" traria a pessoa de volta para cá.
    document.getElementById('seguranca-voltar').hidden = pendente;
    document.getElementById('mfa-configurar').hidden = status.ativo;
    document.getElementById('mfa-revogar').hidden = !status.ativo;
    // O código desta sessão é pedido no card por cima da página, como nas outras
    // páginas da conta. O formulário de código daqui só aparece no cadastro de
    // um autenticador, junto da chave.
    if (status.ativo && (status.verificacao_pendente ?? !status.verificado_em)) {
        ChurrasPlanSegundoFator.confirmar(status).then(carregarMFA).catch((erro) => mfaMensagem(erro.message));
    }
}
document.addEventListener('DOMContentLoaded', async () => {
    try { await carregarMFA(); } catch (erro) { if (erro.status === 401) location.assign(ChurrasPlanAuth.urlLogin('seguranca.html')); else mfaMensagem(erro.message); }
    document.getElementById('mfa-configurar').onsubmit = async e => {
        e.preventDefault(); const b=e.currentTarget.querySelector('button'); b.disabled=true;
        try { const r=await requisitar('/api/auth/mfa/configurar',{method:'POST',body:JSON.stringify({senha:document.getElementById('mfa-senha').value})}); document.getElementById('mfa-chave').textContent=r.segredo; document.getElementById('mfa-segredo').hidden=false;document.getElementById('mfa-confirmar').hidden=false; document.getElementById('mfa-senha').value=''; mfaMensagem(r.mensagem); } catch(erro){mfaMensagem(erro.message);} finally{b.disabled=false;}
    };
    document.getElementById('mfa-confirmar').onsubmit = async e => {
        e.preventDefault(); const b=e.currentTarget.querySelector('button'); b.disabled=true;
        try { const r=await requisitar(`/api/auth/mfa/${mfaAtivo?'verificar':'ativar'}`,{method:'POST',body:JSON.stringify({codigo:document.getElementById('mfa-codigo').value.trim()})}); document.getElementById('mfa-codigo').value=''; document.getElementById('mfa-segredo').hidden=true; document.getElementById('mfa-chave').textContent=''; if(r.codigos_recuperacao){document.getElementById('mfa-codigos').textContent=r.codigos_recuperacao.join('\n');document.getElementById('mfa-backup').hidden=false;document.getElementById('mfa-confirmar').hidden=true;mfaMensagem('Autenticação em duas etapas ativada.');await carregarMFA();}else location.assign(mfaDestino()); } catch(erro){mfaMensagem(erro.message);}finally{b.disabled=false;}
    };
    document.getElementById('mfa-continuar').onclick=()=>location.assign(mfaDestino());
    document.getElementById('mfa-revogar').onsubmit=async e=>{e.preventDefault();try{const r=await requisitar('/api/auth/mfa/substituir',{method:'POST',body:JSON.stringify({senha:document.getElementById('revogar-senha').value,codigo:document.getElementById('revogar-codigo').value.trim()})});mfaAtivo=false;document.getElementById('mfa-chave').textContent=r.segredo;document.getElementById('mfa-segredo').hidden=false;document.getElementById('mfa-confirmar').hidden=false;document.getElementById('mfa-revogar').hidden=true;document.getElementById('revogar-senha').value='';document.getElementById('revogar-codigo').value='';mfaMensagem(r.mensagem);}catch(erro){mfaMensagem(erro.message);}};
});
