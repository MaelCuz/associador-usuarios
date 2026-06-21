let registros = [];
let grupos = {};
let duplicadosPlanilha = 0;
let resultadoValidacao = null;

const $ = id => document.getElementById(id);

const inputArquivo = $("excelFile");

const BANCOS_SISTEMA = [
    "AGIBANK", "AGIL", "AKI CAPITAL", "AMIGOZ", "BANCO ZEMA", "BANRISUL", "BARI",
    "BIC", "BLUE ASSIST", "BMG", "BRADESCO", "BRB", "BTW", "BV FINANCEIRA",
    "C6 BANK", "CASHCARD", "CASHME", "CDC BANK", "CETELEM (BGN)", "CLICK 7",
    "CONTRATO", "CONVERT PAY", "CREDITAS", "CREDITU", "CREFAZ", "DAYCOVAL",
    "DIGIO", "DRYVE", "FACTA", "GALLERIA BANK", "GOOROO", "INTER",
    "ITAU CONSIGNADO", "LOTUS", "MASTER", "MERCANTIL", "NIO DIGITAL",
    "NOVO SAQUE", "OLE", "OLE FVE", "PAN", "PARANA BANCO", "PEGCARD",
    "PIC PAY", "PONTTE", "PRESENCA BANK", "QUALI", "QUERO MAIS",
    "QUERO MAIS CREDITO", "SABEMI", "SAFRA", "SANTANDER", "SIMPLIX",
    "UY3", "VCTEX", "VEM CARD", "VISÃO TECH"
];

const ALIASES_PADRAO = {
    "FACTABANK": "FACTA",
    "FACTA BANK": "FACTA",
    "ITAU": "ITAU CONSIGNADO",
    "ITAÚ": "ITAU CONSIGNADO",
    "C6": "C6 BANK",
    "CETELEM": "CETELEM (BGN)",
    "CETELEM BGN": "CETELEM (BGN)",
    "BANCO SAFRA": "SAFRA",
    "BANCO PAN": "PAN",
    "BANCO BMG": "BMG",
    "BANCO SANTANDER": "SANTANDER",
    "BANCO BRADESCO": "BRADESCO",
    "BANCO MERCANTIL": "MERCANTIL",
    "BANCO DAYCOVAL": "DAYCOVAL",
    "AGI": "AGIBANK"
};

$("btnLer").addEventListener("click", () => {
    if (!inputArquivo.files || !inputArquivo.files[0]) {
        inputArquivo.click();
        return;
    }

    lerPlanilha();
});

inputArquivo.addEventListener("change", () => {
    const arquivo = inputArquivo.files[0];

    if (!arquivo) return;

    atualizarStatus(`Arquivo selecionado: ${arquivo.name}`, "Lendo");
    lerPlanilha();
});

$("btnIniciar").addEventListener("click", iniciarRobo);
$("btnPausar").addEventListener("click", () => alterarPausa(true));
$("btnContinuar").addEventListener("click", () => alterarPausa(false));
$("btnResetar").addEventListener("click", resetarRobo);
$("btnExportar").addEventListener("click", exportarLogExcel);
$("btnExportarTecnico").addEventListener("click", exportarLogTecnico);
$("btnExportarErros").addEventListener("click", exportarErros);
$("btnValidar").addEventListener("click", () => {
    resultadoValidacao = validarPlanilha(true);
});
$("btnSalvarAliases").addEventListener("click", salvarAliases);

function normalizarTexto(valor) {
    return String(valor ?? "").trim();
}

function normalizarChave(valor) {
    return String(valor ?? "")
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function normalizarColuna(nome) {
    return String(nome ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, "")
        .replace(/_/g, "");
}

function normalizarBanco(valor) {
    return normalizarChave(valor)
        .replace(/^BANCO /, "")
        .replace(/\bS\.A\.?\b/g, "")
        .replace(/\bSA\b/g, "")
        .replace(/\bFINANCEIRA\b/g, "")
        .replace(/\bCREDITO\b/g, "")
        .replace(/\bCRÉDITO\b/g, "")
        .replace(/\bSCD\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizarStatusCodigo(valor) {
    const t = normalizarChave(valor);

    if (!t) return "";
    if (t.includes("INATIVO") || t.includes("INATIVA")) return "INATIVO";
    if (t.includes("ATIVO") || t.includes("ATIVA")) return "ATIVO";

    return t;
}

function pegarValor(linha, nomesPossiveis) {
    const chaves = Object.keys(linha);

    for (const nome of nomesPossiveis) {
        const alvo = normalizarColuna(nome);

        const chaveEncontrada = chaves.find(chave =>
            normalizarColuna(chave) === alvo
        );

        if (chaveEncontrada) {
            return linha[chaveEncontrada];
        }
    }

    return "";
}

function parseAliases() {
    const texto = $("aliasesBanco").value || "";
    const aliases = { ...ALIASES_PADRAO };

    texto.split(/\r?\n/).forEach(linha => {
        const limpa = linha.trim();

        if (!limpa || limpa.startsWith("#")) return;

        const partes = limpa
            .split(/=>|=/)
            .map(p => p.trim())
            .filter(Boolean);

        if (partes.length >= 2) {
            aliases[normalizarBanco(partes[0])] = partes[1];
        }
    });

    return aliases;
}

function aliasesParaTexto(aliases) {
    return Object.entries(aliases || {})
        .map(([origem, destino]) => `${origem} = ${destino}`)
        .join("\n");
}

async function carregarAliases() {
    const dados = await chrome.storage.local.get(["associadorBancoAliases"]);

    const aliases = dados.associadorBancoAliases || ALIASES_PADRAO;

    $("aliasesBanco").value = aliasesParaTexto(aliases);
}

async function salvarAliases() {
    const aliases = parseAliases();

    await chrome.storage.local.set({
        associadorBancoAliases: aliases
    });

    atualizarStatus("Aliases de bancos salvos.", "Pronto");
    resultadoValidacao = validarPlanilha(false);
}

function aplicarAliasBanco(banco) {
    const aliases = parseAliases();
    const chave = normalizarBanco(banco);

    return aliases[chave] || banco;
}

function bancoConhecido(banco) {
    const bancoResolvido = aplicarAliasBanco(banco);
    const alvo = normalizarBanco(bancoResolvido);

    return BANCOS_SISTEMA.some(b =>
        normalizarBanco(b) === alvo
    );
}

function lerPlanilha() {
    const arquivo = inputArquivo.files[0];

    if (!arquivo) {
        inputArquivo.click();
        return;
    }

    if (typeof XLSX === "undefined") {
        alert("Erro: biblioteca XLSX não carregou. Verifique se o arquivo xlsx.full.min.js está na pasta correta.");
        atualizarStatus("Erro: XLSX não carregou.", "Erro");
        return;
    }

    atualizarStatus(`Lendo ${arquivo.name}...`, "Lendo");

    const reader = new FileReader();

    reader.onload = async function(e) {
        try {
            const data = new Uint8Array(e.target.result);

            const workbook = XLSX.read(data, {
                type: "array"
            });

            const sheet = workbook.Sheets[workbook.SheetNames[0]];

            const json = XLSX.utils.sheet_to_json(sheet, {
                defval: ""
            });

            const brutos = json.map((linha, indice) => {
                return {
                    linhaOriginal: indice + 2,
                    usuario: normalizarTexto(
                        pegarValor(linha, [
                            "Usuário",
                            "Usuario",
                            "USER",
                            "Digitador",
                            "Código Digitador",
                            "Codigo Digitador"
                        ])
                    ),
                    codigo: normalizarTexto(
                        pegarValor(linha, [
                            "CODIGO",
                            "Código",
                            "Codigo",
                            "Cod"
                        ])
                    ),
                    nome: normalizarTexto(
                        pegarValor(linha, [
                            "Nome",
                            "Nome do Vendedor",
                            "Vendedor",
                            "Cliente"
                        ])
                    ),
                    banco: normalizarTexto(
                        pegarValor(linha, [
                            "Banco",
                            "BANCO",
                            "Instituição",
                            "Instituicao"
                        ])
                    ),
                    status: normalizarStatusCodigo(
                        pegarValor(linha, [
                            "Status",
                            "STATUS",
                            "Situação",
                            "Situacao",
                            "Status do Código",
                            "Status Codigo",
                            "Ativo/Inativo"
                        ])
                    )
                };
            });

            const invalidos = brutos.filter(item =>
                !item.usuario ||
                !item.codigo ||
                !item.banco
            );

            const validos = brutos.filter(item =>
                item.usuario &&
                item.codigo &&
                item.banco
            );

            const vistos = new Set();
            const limpos = [];
            duplicadosPlanilha = 0;

            for (const item of validos) {
                const chave = [
                    normalizarChave(item.codigo),
                    normalizarChave(item.banco),
                    normalizarChave(item.usuario)
                ].join("||");

                if (vistos.has(chave)) {
                    duplicadosPlanilha++;
                    continue;
                }

                vistos.add(chave);
                limpos.push(item);
            }

            registros = limpos;
            grupos = agruparPorCodigo(registros);

            await chrome.storage.local.set({
                associadorRegistros: registros,
                associadorGrupos: grupos,
                associadorInvalidosPlanilha: invalidos,
                associadorDuplicadosPlanilha: duplicadosPlanilha
            });

            atualizarPreview();

            resultadoValidacao = validarPlanilha(false);

            atualizarStatus("Planilha carregada com sucesso.", "Pronto");

            if (registros.length === 0) {
                alert("Nenhuma linha válida encontrada. Verifique se a planilha tem as colunas Usuário, CODIGO e Banco.");
                atualizarStatus("Nenhuma linha válida encontrada.", "Erro");
            }

        } catch (erro) {
            console.error("Erro ao ler planilha:", erro);
            alert("Erro ao ler planilha: " + erro.message);
            atualizarStatus("Erro ao ler planilha.", "Erro");
        }
    };

    reader.onerror = function() {
        alert("Erro ao abrir o arquivo.");
        atualizarStatus("Erro ao abrir arquivo.", "Erro");
    };

    reader.readAsArrayBuffer(arquivo);
}

function agruparPorCodigo(lista) {
    const resultado = {};

    lista.forEach(item => {
        if (!resultado[item.codigo]) {
            resultado[item.codigo] = [];
        }

        resultado[item.codigo].push({
            banco: item.banco,
            usuario: item.usuario,
            nome: item.nome,
            status: item.status || "",
            linhaOriginal: item.linhaOriginal
        });
    });

    return resultado;
}

function validarPlanilha(mostrarAlert = false) {
    const box = $("validacaoBox");
    const bancosDesconhecidos = new Map();
    const codigosVazios = [];
    const usuariosVazios = [];
    const bancosVazios = [];
    const statusInvalidos = [];
    const aliasesUsados = [];

    registros.forEach(item => {
        if (!item.codigo) codigosVazios.push(item);
        if (!item.usuario) usuariosVazios.push(item);
        if (!item.banco) bancosVazios.push(item);

        if (item.status && !["ATIVO", "INATIVO"].includes(normalizarStatusCodigo(item.status))) {
            statusInvalidos.push(item);
        }

        const resolvido = aplicarAliasBanco(item.banco);

        if (normalizarBanco(resolvido) !== normalizarBanco(item.banco)) {
            aliasesUsados.push({
                linha: item.linhaOriginal,
                banco: item.banco,
                resolvido
            });
        }

        if (!bancoConhecido(item.banco)) {
            const chave = item.banco || "(vazio)";

            if (!bancosDesconhecidos.has(chave)) {
                bancosDesconhecidos.set(chave, 0);
            }

            bancosDesconhecidos.set(chave, bancosDesconhecidos.get(chave) + 1);
        }
    });

    const codigos = Object.keys(grupos);

    const resultado = {
        total: registros.length,
        codigos: codigos.length,
        duplicados: duplicadosPlanilha,
        bancosDesconhecidos: [...bancosDesconhecidos.entries()],
        aliasesUsados,
        codigosVazios,
        usuariosVazios,
        bancosVazios,
        statusInvalidos
    };

    let texto = "";

    texto += `Linhas válidas: ${resultado.total}\n`;
    texto += `Códigos: ${resultado.codigos}\n`;
    texto += `Duplicados ignorados: ${resultado.duplicados}\n`;

    const qtdAtivos = registros.filter(i => normalizarStatusCodigo(i.status) === "ATIVO").length;
    const qtdInativos = registros.filter(i => normalizarStatusCodigo(i.status) === "INATIVO").length;
    const qtdStatusVazio = registros.filter(i => !normalizarStatusCodigo(i.status)).length;

    texto += `Status ATIVO na planilha: ${qtdAtivos}\n`;
    texto += `Status INATIVO na planilha: ${qtdInativos}\n`;
    texto += `Status vazio, tenta ativo depois inativo: ${qtdStatusVazio}\n`;

    if (aliasesUsados.length) {
        texto += `\nAliases aplicados: ${aliasesUsados.length}\n`;
        aliasesUsados.slice(0, 8).forEach(a => {
            texto += `Linha ${a.linha}: ${a.banco} -> ${a.resolvido}\n`;
        });
    }

    if (resultado.bancosDesconhecidos.length) {
        texto += `\nBancos não reconhecidos:\n`;
        resultado.bancosDesconhecidos.slice(0, 12).forEach(([banco, qtd]) => {
            texto += `- ${banco}: ${qtd} linha(s)\n`;
        });
    }

    if (statusInvalidos.length) {
        texto += `\nStatus inválido, use ATIVO ou INATIVO:\n`;
        statusInvalidos.slice(0, 10).forEach(item => {
            texto += `Linha ${item.linhaOriginal}: ${item.status}\n`;
        });
    }

    if (!resultado.total) {
        texto += "\nNenhuma linha válida encontrada.";
    }

    box.className = "validacaoBox";

    if (!resultado.total || resultado.bancosDesconhecidos.length || resultado.statusInvalidos.length) {
        box.classList.add("aviso");
    } else {
        box.classList.add("ok");
        texto += "\nPlanilha pronta para execução.";
    }

    box.textContent = texto;

    if (mostrarAlert && resultado.bancosDesconhecidos.length) {
        alert("Atenção: existem bancos não reconhecidos. Confira a validação antes de rodar no modo real.");
    }

    return resultado;
}

function atualizarPreview() {
    const codigos = Object.keys(grupos);

    $("totalLinhas").innerText = String(registros.length);
    $("totalCodigos").innerText = String(codigos.length);
    $("totalDuplicados").innerText = String(duplicadosPlanilha || 0);

    let texto = "";

    codigos.slice(0, 20).forEach(codigo => {
        const nome = grupos[codigo][0]?.nome || "";

        const statusCodigo = grupos[codigo][0]?.status || "";

        texto += `CÓDIGO ${codigo}`;

        if (nome) texto += ` - ${nome}`;
        if (statusCodigo) texto += ` [${statusCodigo}]`;

        texto += "\n";

        grupos[codigo].forEach(item => {
            const resolvido = aplicarAliasBanco(item.banco);
            const alias = normalizarBanco(resolvido) !== normalizarBanco(item.banco)
                ? ` [alias: ${resolvido}]`
                : "";

            texto += `  ${item.banco}${alias} -> ${item.usuario}\n`;
        });

        texto += "\n";
    });

    $("preview").value = texto;
}

function prepararGruposParaExecucao() {
    const codigoUnico = normalizarTexto($("codigoUnico").value);

    let gruposExecucao = grupos;

    if (codigoUnico) {
        if (!grupos[codigoUnico]) {
            alert(`Código ${codigoUnico} não encontrado na planilha carregada.`);
            return null;
        }

        gruposExecucao = {
            [codigoUnico]: grupos[codigoUnico]
        };
    }

    return gruposExecucao;
}

async function iniciarRobo() {
    const delay = Number($("delay").value || 1);
    const modoSimulacao = false;

    if (!Object.keys(grupos).length) {
        const dados = await chrome.storage.local.get([
            "associadorGrupos",
            "associadorRegistros",
            "associadorDuplicadosPlanilha"
        ]);

        if (!dados.associadorGrupos || !Object.keys(dados.associadorGrupos).length) {
            alert("Leia uma planilha primeiro.");
            return;
        }

        grupos = dados.associadorGrupos;
        registros = dados.associadorRegistros || [];
        duplicadosPlanilha = dados.associadorDuplicadosPlanilha || 0;
    }

    const validacao = validarPlanilha(false);

    if (validacao.bancosDesconhecidos.length) {
        const confirma = confirm("Existem bancos não reconhecidos. Deseja rodar no modo REAL mesmo assim?");

        if (!confirma) return;
    }

    const gruposExecucao = prepararGruposParaExecucao();

    if (!gruposExecucao) return;

    const codigos = Object.keys(gruposExecucao);
    const aliases = parseAliases();

    await chrome.storage.local.set({
        associadorAtivo: true,
        associadorPausado: false,
        associadorModoSimulacao: false,
        associadorDelay: delay,
        associadorDelayConfig: {
            busca: Number($("delayBusca").value || 1),
            edicao: Number($("delayEdicao").value || 1),
            aba: Number($("delayAba").value || 1),
            autocomplete: Number($("delayAutocomplete").value || 1),
            confirmacao: Number($("delayConfirmacao").value || 8)
        },
        associadorBancoAliases: aliases,
        associadorGrupos: gruposExecucao,
        associadorCodigos: codigos,
        associadorIndiceCodigo: 0,
        associadorIndiceItem: 0,
        associadorCodigoAtual: "",
        associadorItemAtual: "",
        associadorStatusTexto: "Iniciando robô...",
        associadorLog: [],
        logsCSV: [],
        associadorMonitorLog: []
    });

    enviarMensagemAba({
        tipo: "INICIAR_ASSOCIADOR"
    });

    atualizarStatus("Robô iniciado.", "Rodando");
}

async function alterarPausa(valor) {
    await chrome.storage.local.set({
        associadorPausado: valor,
        associadorStatusTexto: valor ? "Robô pausado." : "Continuando..."
    });

    atualizarStatus(valor ? "Pausado." : "Continuando...", valor ? "Pausado" : "Rodando");

    if (!valor) {
        enviarMensagemAba({
            tipo: "INICIAR_ASSOCIADOR"
        });
    }
}

async function resetarRobo() {
    await chrome.storage.local.remove([
        "associadorAtivo",
        "associadorPausado",
        "associadorModoSimulacao",
        "associadorDelay",
        "associadorDelayConfig",
        "associadorCodigos",
        "associadorIndiceCodigo",
        "associadorIndiceItem",
        "associadorCodigoAtual",
        "associadorItemAtual",
        "associadorStatusTexto",
        "associadorLog",
        "logsCSV",
        "associadorMonitorLog"
    ]);

    $("status").innerText = "Resetado.";
    $("pillStatus").innerText = "Resetado";
    $("progresso").innerText = "0 / 0";
    $("barra").value = 0;
    $("qtdSucesso").innerText = "0";
    $("qtdExiste").innerText = "0";
    $("qtdErro").innerText = "0";
    $("logBox").innerHTML = "";
}

function enviarMensagemAba(msg) {
    chrome.tabs.query({
        active: true,
        currentWindow: true
    }, tabs => {
        if (!tabs[0]) {
            alert("Nenhuma aba ativa encontrada.");
            return;
        }

        chrome.scripting.executeScript({
            target: {
                tabId: tabs[0].id
            },
            files: ["content.js"]
        }, () => {
            if (chrome.runtime.lastError) {
                alert("Erro ao injetar content.js: " + chrome.runtime.lastError.message);
                return;
            }

            chrome.tabs.sendMessage(tabs[0].id, msg, () => {
                if (chrome.runtime.lastError) {
                    console.warn("Mensagem não entregue:", chrome.runtime.lastError.message);
                }
            });
        });
    });
}

function prepararLogsParaExcel(logs) {
    return logs.map(l => {
        let data = "";
        let hora = "";

        const dataCompleta = String(l.data || "").trim();

        if (dataCompleta.includes(",")) {
            const partes = dataCompleta.split(",");
            data = partes[0].trim();
            hora = partes.slice(1).join(",").trim();
        } else {
            data = dataCompleta;
            hora = "";
        }

        return {
            DATA: data,
            HORA: hora,
            CODIGO: String(l.codigo || ""),
            NOME: String(l.nome || ""),
            BANCO: String(l.banco || ""),
            USUARIO: String(l.usuario || ""),
            STATUS_CODIGO: String(l.statusCodigo || ""),
            STATUS_BUSCA: String(l.statusBusca || ""),
            STATUS: String(l.status || ""),
            ACAO: String(l.acao || ""),
            MENSAGEM: String(l.mensagem || ""),
            MENSAGEM_SISTEMA: String(l.mensagemSistema || "")
        };
    });
}

function baixarXlsx(nomeArquivo, nomeAba, linhas) {
    if (typeof XLSX === "undefined") {
        alert("Biblioteca XLSX não carregou. Verifique o caminho do xlsx.full.min.js no popup.html.");
        return;
    }

    const worksheet = XLSX.utils.json_to_sheet(linhas);

    worksheet["!cols"] = Object.keys(linhas[0] || { A: "" }).map(chave => ({
        wch: Math.max(14, Math.min(60, chave.length + 8))
    }));

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, nomeAba);

    XLSX.writeFile(workbook, nomeArquivo);
}

async function exportarLogExcel() {
    const dados = await chrome.storage.local.get(["logsCSV"]);
    const logs = dados.logsCSV || [];

    if (!logs.length) {
        alert("Nenhum log encontrado.");
        return;
    }

    baixarXlsx(`log_associador_${Date.now()}.xlsx`, "Log Associador", prepararLogsParaExcel(logs));
}

async function exportarLogTecnico() {
    const dados = await chrome.storage.local.get(["associadorMonitorLog"]);
    const logs = dados.associadorMonitorLog || [];

    if (!logs.length) {
        alert("Nenhum log técnico encontrado.");
        return;
    }

    const linhas = logs.map(l => ({
        DATA: String(l.data || ""),
        TIPO: String(l.tipo || ""),
        ACAO: String(l.acao || ""),
        ALVO: String(l.alvo || ""),
        RESULTADO: String(l.resultado || "")
    }));

    baixarXlsx(`log_tecnico_monitor_${Date.now()}.xlsx`, "Monitor", linhas);
}

async function exportarErros() {
    const dados = await chrome.storage.local.get(["logsCSV"]);
    const logs = dados.logsCSV || [];

    const erros = logs.filter(l =>
        ["ERRO", "AVISO"].includes(l.status)
    );

    if (!erros.length) {
        alert("Nenhum erro ou aviso encontrado.");
        return;
    }

    const linhas = erros.map(l => ({
        CODIGO: String(l.codigo || ""),
        NOME: String(l.nome || ""),
        BANCO: String(l.banco || ""),
        USUARIO: String(l.usuario || ""),
        STATUS_CODIGO: String(l.statusCodigo || ""),
        STATUS_BUSCA: String(l.statusBusca || ""),
        STATUS: String(l.status || ""),
        ACAO: String(l.acao || ""),
        ERRO: String(l.mensagem || ""),
        MENSAGEM_SISTEMA: String(l.mensagemSistema || "")
    }));

    baixarXlsx(`erros_para_reprocessar_${Date.now()}.xlsx`, "Erros", linhas);
}

function atualizarStatus(texto, pill) {
    $("status").innerText = texto;
    $("pillStatus").innerText = pill;
}

function renderizarLogs(logs) {
    const ultimos = [...logs].slice(-20).reverse();

    $("logBox").innerHTML = ultimos.map(l => {
        const status = l.status || "";

        return `
            <div class="logItem">
                <strong class="${escapeHtml(status)}">${escapeHtml(status)}</strong>
                <span>${escapeHtml(l.codigo)} | ${escapeHtml(l.banco)} | ${escapeHtml(l.usuario)}</span>
                <br>
                <small>${escapeHtml(l.acao || "")} ${escapeHtml(l.mensagem || "")}</small>
            </div>
        `;
    }).join("");
}

function escapeHtml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function calcularResumo(logs) {
    const sucesso = logs.filter(l => l.status === "SUCESSO").length;
    const existe = logs.filter(l => l.status === "JA_EXISTE").length;
    const erro = logs.filter(l => l.status === "ERRO" || l.status === "AVISO").length;

    $("qtdSucesso").innerText = String(sucesso);
    $("qtdExiste").innerText = String(existe);
    $("qtdErro").innerText = String(erro);
}

function atualizarProgresso(dados) {
    const codigos = dados.associadorCodigos || [];
    const indiceCodigo = Number(dados.associadorIndiceCodigo || 0);
    const codigoAtual = dados.associadorCodigoAtual || "";
    const itemAtual = dados.associadorItemAtual || "";

    const totalCodigos = codigos.length;
    const progresso = totalCodigos ? Math.min((indiceCodigo / totalCodigos) * 100, 100) : 0;

    $("progresso").innerText = `${indiceCodigo} / ${totalCodigos}`;
    $("barra").value = progresso;

    if (dados.associadorStatusTexto) {
        $("status").innerText = dados.associadorStatusTexto;
    }

    if (codigoAtual || itemAtual) {
        $("status").innerText = `${dados.associadorStatusTexto || "Processando"} ${codigoAtual} ${itemAtual ? "- " + itemAtual : ""}`;
    }

    if (dados.associadorAtivo) {
        $("pillStatus").innerText = dados.associadorPausado ? "Pausado" : "Rodando";
    }
}

chrome.storage.local.get([
    "associadorRegistros",
    "associadorGrupos",
    "associadorCodigos",
    "associadorIndiceCodigo",
    "associadorIndiceItem",
    "associadorLog",
    "associadorAtivo",
    "associadorPausado",
    "associadorModoSimulacao",
    "associadorStatusTexto",
    "associadorCodigoAtual",
    "associadorItemAtual",
    "associadorDuplicadosPlanilha",
    "associadorBancoAliases"
], async dados => {
    await carregarAliases();

    if (dados.associadorRegistros) registros = dados.associadorRegistros;
    if (dados.associadorGrupos) grupos = dados.associadorGrupos;
    if (dados.associadorDuplicadosPlanilha) duplicadosPlanilha = dados.associadorDuplicadosPlanilha;

    if (registros.length) {
        atualizarPreview();
        resultadoValidacao = validarPlanilha(false);
    }

    atualizarProgresso(dados);

    const logs = dados.associadorLog || [];
    calcularResumo(logs);
    renderizarLogs(logs);
});

chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

    chrome.storage.local.get([
        "associadorCodigos",
        "associadorIndiceCodigo",
        "associadorIndiceItem",
        "associadorLog",
        "associadorAtivo",
        "associadorPausado",
        "associadorModoSimulacao",
        "associadorStatusTexto",
        "associadorCodigoAtual",
        "associadorItemAtual"
    ], dados => {
        atualizarProgresso(dados);

        const logs = dados.associadorLog || [];
        calcularResumo(logs);
        renderizarLogs(logs);
    });
});
