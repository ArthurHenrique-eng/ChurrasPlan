/* Ferramentas da conta: análise de custos, comparação, exportação e modelos.
   Todas gratuitas; o backend só confere de quem é o planejamento. */
document.addEventListener("DOMContentLoaded", async () => {
    const resumo = document.getElementById("conta-ferramentas");
    const areaModelos = document.getElementById("conta-modelos");
    const resultado = document.getElementById("conta-resultado");
    if (!resumo || !areaModelos || !resultado) return;

    const bloco = (tag, texto, classe) => {
        const e = document.createElement(tag);
        if (texto !== undefined) e.textContent = String(texto);
        if (classe) e.className = classe;
        return e;
    };
    const mostrarErro = (e) => {
        resultado.replaceChildren(bloco("p", e.message || "Não foi possível concluir a operação.", "mensagem"));
    };
    const acao = (titulo, fn) => {
        const b = bloco("button", titulo, "botao botao--secundario");
        b.type = "button";
        b.addEventListener("click", async () => {
            b.disabled = true;
            try { await fn(); } catch (e) { mostrarErro(e); }
            finally { b.disabled = false; }
        });
        return b;
    };
    const exibirLinhas = (titulo, linhas) => {
        resultado.replaceChildren(bloco("h3", titulo));
        const lista = bloco("ul");
        for (const texto of linhas) lista.appendChild(bloco("li", texto));
        resultado.appendChild(lista);
        resultado.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    try {
        const churrascos = await ChurrasPlanAPI.meusChurrascos();
        resumo.textContent = churrascos.length
            ? "Escolha um planejamento para analisar custos, comparar ofertas, exportar ou salvar como modelo."
            : "Salve um planejamento para analisar custos, comparar ofertas, exportar em PDF ou CSV e criar modelos.";
        if (churrascos.length) {
            const controles = bloco("div", undefined, "history-actions");
            const seletor = document.createElement("select");
            seletor.id = "seletor-evento-ferramentas";
            seletor.setAttribute("aria-label", "Escolher planejamento");
            for (const evento of churrascos) {
                const opt = document.createElement("option");
                opt.value = String(evento.id);
                opt.textContent = evento.nome || "Churrasco #" + evento.id;
                seletor.appendChild(opt);
            }
            const selecionado = () => Number(seletor.value);
            controles.appendChild(seletor);
            controles.appendChild(acao("Análise de custos", async () => {
                const r = await ChurrasPlanAPI.analiseCustos(selecionado());
                const linhas = [
                    "Subtotal conhecido: " + (r.total_estimado_conhecido == null ? "Indisponível" : formatarMoeda(r.total_estimado_conhecido)),
                    r.estimativa_completa ? "Estimativa completa" : "Estimativa parcial; itens sem preço não integram o total.",
                    "Por pessoa: " + (r.custo_conhecido_por_pessoa == null ? "Indisponível" : formatarMoeda(r.custo_conhecido_por_pessoa)),
                    ...r.categorias.map(c => c.categoria + ": " + formatarMoeda(c.total_conhecido) +
                        (c.percentual_do_conhecido == null ? "" : " (" + c.percentual_do_conhecido + "% do conhecido)")),
                    r.aviso,
                ];
                exibirLinhas("Análise detalhada de custos", linhas);
            }));
            controles.appendChild(acao("Comparar ofertas", async () => {
                const r = await ChurrasPlanAPI.comparacaoAvancada(selecionado());
                exibirLinhas("Comparação avançada", [
                    "Lojas com ofertas: " + r.lojas_com_ofertas,
                    "Lojas com cesta completa: " + r.lojas_com_cesta_completa,
                    r.melhor_cesta_completa ? "Melhor loja completa: " + r.melhor_cesta_completa.estabelecimento_nome +
                        " — " + formatarMoeda(r.melhor_cesta_completa.total) : "Nenhuma loja oferece a lista completa.",
                    r.economia_potencial == null ? "Economia potencial indisponível." :
                        "Economia potencial: " + formatarMoeda(r.economia_potencial),
                    ...r.alternativas_completas.map(c => c.estabelecimento_nome + ": " + formatarMoeda(c.total)),
                    r.observacao,
                ]);
            }));
            // Baixa pela API configurada (API_BASE_URL) e mostra o erro na página,
            // em vez de navegar para a rota da API e exibir JSON cru.
            const exportar = async (formato) => {
                const id = selecionado();
                baixarArquivo(await ChurrasPlanAPI.exportarPlanejamento(id, formato), "churrasplan-" + id + "." + formato);
            };
            controles.appendChild(acao("Exportar PDF", () => exportar("pdf")));
            controles.appendChild(acao("Exportar CSV", () => exportar("csv")));
            controles.appendChild(acao("Salvar como modelo", async () => {
                const nomeOriginal = seletor.selectedOptions[0].textContent;
                const nome = window.prompt("Nome para o modelo reutilizável:", nomeOriginal);
                if (!nome) return;
                await ChurrasPlanAPI.criarModeloEvento(selecionado(), nome);
                await atualizarModelos();
                exibirLinhas("Modelo salvo", ["Modelo criado com as escolhas do planejamento."]);
            }));
            resumo.parentNode.insertBefore(controles, resultado);
        }
        async function atualizarModelos() {
            const modelos = await ChurrasPlanAPI.listarModelosEvento();
            areaModelos.replaceChildren();
            if (!modelos.length) {
                areaModelos.appendChild(bloco("p", "Nenhum modelo salvo."));
                return;
            }
            for (const modelo of modelos) {
                const cartao = bloco("article", undefined, "history-card");
                cartao.appendChild(bloco("strong", modelo.nome));
                const botoes = bloco("div", undefined, "history-actions");
                botoes.appendChild(acao("Usar modelo", async () => {
                    const evento = await ChurrasPlanAPI.usarModeloEvento(modelo.id);
                    EstadoChurrasco.carregarResultadoSalvo(evento);
                    irPara("resultado.html");
                }));
                botoes.appendChild(acao("Excluir", async () => {
                    if (!window.confirm("Excluir o modelo? O churrasco original será preservado.")) return;
                    await ChurrasPlanAPI.excluirModeloEvento(modelo.id);
                    await atualizarModelos();
                }));
                cartao.appendChild(botoes);
                areaModelos.appendChild(cartao);
            }
        }
        await atualizarModelos();
    } catch (e) {
        resumo.textContent = "Não foi possível carregar seus planejamentos.";
        areaModelos.textContent = "Não foi possível carregar os modelos.";
        mostrarErro(e);
    }
});
