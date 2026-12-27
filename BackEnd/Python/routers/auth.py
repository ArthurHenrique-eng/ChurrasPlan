import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from config import settings
from database.connection import get_db
from models import ConsentimentoUsuario, Usuario
from schemas.auth import (
    AuthOut, EsqueciSenhaIn, LoginIn, MensagemOut, RedefinirSenhaIn,
    RegistroUsuarioIn, UsuarioOut, VerificarEmailIn,
)
from services.auth import (
    consumir_token_usuario, criar_sessao, criar_token_usuario, enviar_email,
    hash_senha, limpar_cookies, normalizar_email, revogar_sessao_atual,
    usuario_atual, usuario_atual_com_csrf, validar_email_simples, verificar_senha,
)
from services.seguranca import registrar_evento, verificar_limite

router = APIRouter(prefix="/api/auth", tags=["autenticacao"])

MENSAGEM_CADASTRO_VERIFICACAO = "Conta criada. Verifique seu e-mail antes de entrar."
# Hash Argon2id válido de uma senha aleatória descartada; só equaliza o tempo
# do login quando o e-mail não existe.
HASH_FICTICIO = hash_senha("descartavel-" + secrets.token_urlsafe(24) + "-9")


@router.post("/register", response_model=AuthOut, status_code=201)
def registrar(payload: RegistroUsuarioIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = normalizar_email(payload.email)
    chave_rate = verificar_limite(
        db, request, tipo="register", limite=settings.RATE_LIMIT_REGISTER_ATTEMPTS, adicional=email
    )
    if not payload.aceite_termos or not payload.aceite_privacidade:
        registrar_evento(db, tipo="register", chave_hash=chave_rate, sucesso=False)
        db.commit()
        raise HTTPException(status_code=422, detail="É necessário aceitar os Termos de Uso e a Política de Privacidade.")
    if not validar_email_simples(email):
        registrar_evento(db, tipo="register", chave_hash=chave_rate, sucesso=False)
        db.commit()
        raise HTTPException(status_code=422, detail="Informe um e-mail válido.")
    existente = db.query(Usuario).filter(Usuario.email == email).first()
    if existente and settings.REQUIRE_EMAIL_VERIFICATION:
        # Mesma resposta de um cadastro novo: a tela não revela quais e-mails
        # já têm conta. O dono do e-mail é avisado por mensagem.
        try:
            hash_senha(payload.senha)  # mesmo custo de Argon2 do cadastro real
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
        registrar_evento(db, tipo="register", chave_hash=chave_rate, sucesso=False)
        enviar_email(
            email, "Tentativa de cadastro no ChurrasPlan",
            f"Olá, {existente.nome}!\n\nAlguém tentou criar uma conta com este e-mail, que já está cadastrado.\n"
            f"Se foi você, entre em {settings.PUBLIC_APP_URL}/login.html ou recupere a senha em "
            f"{settings.PUBLIC_APP_URL}/recuperar-senha.html.\nSe não foi você, ignore esta mensagem.\n",
            db=db,
        )
        db.commit()
        response.status_code = 201
        return AuthOut(usuario=None, mensagem=MENSAGEM_CADASTRO_VERIFICACAO)
    if existente:
        registrar_evento(db, tipo="register", chave_hash=chave_rate, sucesso=False)
        db.commit()
        raise HTTPException(status_code=409, detail="Já existe uma conta com este e-mail.")
    try:
        usuario = Usuario(nome=payload.nome.strip(), email=email, senha_hash=hash_senha(payload.senha), papel="usuario")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    db.add(usuario)
    db.flush()
    from services.analytics import registrar_produto, atribuir_cadastro
    registrar_produto(db, "cadastro_criado", str(usuario.id), {"segmento": "b2c"})
    if payload.aceite_analytics:
        atribuir_cadastro(db, usuario, payload.referral_codigo)
    db.add_all([
        ConsentimentoUsuario(usuario_id=usuario.id, tipo="termos", versao=settings.TERMS_VERSION, concedido=True, origem="cadastro"),
        ConsentimentoUsuario(usuario_id=usuario.id, tipo="privacidade", versao=settings.PRIVACY_VERSION, concedido=True, origem="cadastro"),
        ConsentimentoUsuario(usuario_id=usuario.id, tipo="marketing", versao="v1", concedido=bool(payload.aceite_marketing), origem="cadastro"),
    ])
    registrar_evento(db, tipo="register", chave_hash=chave_rate, sucesso=True)
    token = criar_token_usuario(db, usuario, "verificar_email", 24 * 60)
    link = f"{settings.PUBLIC_APP_URL}/verificar-email.html?token={token}"
    enviar_email(email, "Verifique seu e-mail no ChurrasPlan", f"Olá, {usuario.nome}!\n\nVerifique seu e-mail: {link}\n", db=db)
    # Em produção, quando a verificação é obrigatória, não entregamos uma
    # sessão autenticada antes da confirmação do e-mail. Em desenvolvimento
    # isso pode ficar relaxado por configuração para facilitar testes locais.
    if not settings.REQUIRE_EMAIL_VERIFICATION:
        criar_sessao(db, usuario, request, response)
    db.commit()
    if settings.REQUIRE_EMAIL_VERIFICATION:
        # Sem dados da conta na resposta, para ficar igual à do e-mail já usado.
        return AuthOut(
            usuario=None, mensagem=MENSAGEM_CADASTRO_VERIFICACAO,
            dev_verification_token=token if settings.APP_ENV != "production" else None,
        )
    return AuthOut(
        usuario=UsuarioOut.model_validate(usuario),
        mensagem="Conta criada. Você já pode usar sua conta; verifique o e-mail quando possível.",
        dev_verification_token=token if settings.APP_ENV != "production" else None,
    )


@router.post("/login", response_model=AuthOut)
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = normalizar_email(payload.email)
    chave_rate = verificar_limite(
        db, request, tipo="login", limite=settings.RATE_LIMIT_LOGIN_ATTEMPTS, adicional=email
    )
    # Limite pela conta, sem IP: trocar de IP (ou forjar X-Forwarded-For) não
    # dá novas tentativas contra o mesmo e-mail.
    chave_conta = verificar_limite(
        db, request, tipo="login_conta", limite=settings.RATE_LIMIT_LOGIN_ACCOUNT_FAILURES,
        adicional=email, por_ip=False, apenas_falhas=True,
    )
    usuario = db.query(Usuario).filter(Usuario.email == email).first()
    if usuario:
        senha_ok = verificar_senha(payload.senha, usuario.senha_hash)
    else:
        # Mesmo custo de Argon2 para e-mail inexistente: o tempo de resposta
        # não revela se a conta existe.
        verificar_senha(payload.senha, HASH_FICTICIO)
        senha_ok = False
    if not usuario or not usuario.ativo or not senha_ok:
        registrar_evento(db, tipo="login", chave_hash=chave_rate, sucesso=False)
        registrar_evento(db, tipo="login_conta", chave_hash=chave_conta, sucesso=False)
        db.commit()
        raise HTTPException(status_code=401, detail="E-mail ou senha inválidos.")
    if settings.REQUIRE_EMAIL_VERIFICATION and usuario.email_verificado_em is None:
        registrar_evento(db, tipo="login", chave_hash=chave_rate, sucesso=False)
        db.commit()
        raise HTTPException(status_code=403, detail="Verifique seu e-mail antes de entrar.")
    registrar_evento(db, tipo="login", chave_hash=chave_rate, sucesso=True)
    from services.auth import PASSWORD_HASHER
    if not usuario.senha_hash.startswith("$argon2id$") or PASSWORD_HASHER.check_needs_rehash(usuario.senha_hash):
        usuario.senha_hash = hash_senha(payload.senha)
    criar_sessao(db, usuario, request, response)
    db.commit()
    return AuthOut(usuario=UsuarioOut.model_validate(usuario), mensagem="Login realizado com sucesso.")


@router.post("/logout", response_model=MensagemOut)
def logout(
    response: Response,
    usuario: Usuario = Depends(usuario_atual_com_csrf),
    db: Session = Depends(get_db),
    session_cookie: str | None = Cookie(default=None, alias=settings.SESSION_COOKIE_NAME),
):
    revogar_sessao_atual(db, session_cookie)
    limpar_cookies(response)
    db.commit()
    return MensagemOut(mensagem="Sessão encerrada.")


@router.get("/me", response_model=UsuarioOut)
def me(usuario: Usuario = Depends(usuario_atual)):
    return usuario


@router.post("/verify-email", response_model=MensagemOut)
def verificar_email(payload: VerificarEmailIn, db: Session = Depends(get_db)):
    usuario = consumir_token_usuario(db, payload.token, "verificar_email")
    if not usuario:
        raise HTTPException(status_code=400, detail="Token inválido ou expirado.")
    usuario.email_verificado_em = datetime.now(UTC).replace(tzinfo=None)
    db.commit()
    return MensagemOut(mensagem="E-mail verificado com sucesso.")


@router.post("/forgot-password", response_model=MensagemOut)
def esqueci_senha(payload: EsqueciSenhaIn, request: Request, db: Session = Depends(get_db)):
    email = normalizar_email(payload.email)
    chave_rate = verificar_limite(
        db, request, tipo="forgot_password", limite=settings.RATE_LIMIT_PUBLIC_ATTEMPTS, adicional=email
    )
    # Teto por e-mail, venha de qualquer IP: evita encher a caixa de alguém.
    chave_conta = verificar_limite(
        db, request, tipo="forgot_password_conta", limite=settings.RATE_LIMIT_FORGOT_PASSWORD_PER_ACCOUNT,
        adicional=email, por_ip=False,
    )
    usuario = db.query(Usuario).filter(Usuario.email == email).first()
    dev_token = None
    if usuario and usuario.ativo:
        token = criar_token_usuario(db, usuario, "redefinir_senha", 60)
        link = f"{settings.PUBLIC_APP_URL}/redefinir-senha.html?token={token}"
        enviar_email(usuario.email, "Redefinição de senha — ChurrasPlan", f"Use este link para redefinir sua senha: {link}\n", db=db)
        dev_token = token if settings.APP_ENV != "production" else None
        db.commit()
    registrar_evento(db, tipo="forgot_password", chave_hash=chave_rate, sucesso=True)
    registrar_evento(db, tipo="forgot_password_conta", chave_hash=chave_conta, sucesso=True)
    db.commit()
    return MensagemOut(mensagem="Se o e-mail existir, enviaremos as instruções de recuperação.", dev_token=dev_token)


@router.post("/reset-password", response_model=MensagemOut)
def redefinir_senha(payload: RedefinirSenhaIn, db: Session = Depends(get_db)):
    usuario = consumir_token_usuario(db, payload.token, "redefinir_senha")
    if not usuario:
        raise HTTPException(status_code=400, detail="Token inválido ou expirado.")
    try:
        usuario.senha_hash = hash_senha(payload.nova_senha)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    for sessao in usuario.sessoes:
        sessao.revogada = True
    db.commit()
    return MensagemOut(mensagem="Senha redefinida. Faça login novamente.")
