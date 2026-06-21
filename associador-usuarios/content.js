if (window.__ASSOCIADOR_USUARIOS_CARREGADO__) {
    console.log("Associador já carregado nesta aba.");
} else {
    window.__ASSOCIADOR_USUARIOS_CARREGADO__ = true;
    window.__ASSOCIADOR_LOOP_RODANDO__ = false;
    window.__ASSOCIADOR_MODO_SIMULACAO__ = false;
    window.__ASSOCIADOR_ALIAS_BANCOS__ = {};
    window.__ASSOCIADOR_DELAY_CONFIG__ = {};

    console.log("Associador content carregado");

    chrome.runtime.onMessage.addListener((msg) => {
        if (msg.tipo === "INICIAR_ASSOCIADOR") {
            iniciarLoop();
        }
    });

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function getEstado() {
        return await chrome.storage.local.get([
            "associadorAtivo",
            "associadorPausado",
            "associadorDelay",
            "associadorGrupos",
            "associadorCodigos",
            "associadorIndiceCodigo",
            "associadorIndiceItem",
            "associadorLog",
            "logsCSV",
            "associadorModoSimulacao",
            "associadorBancoAliases",
            "associadorDelayConfig",
            "associadorCodigoUnico"
        ]);
    }

    async function setEstado(obj) {
        await chrome.storage.local.set(obj);
    }

    function delayEtapa(nome, fallback = 1000) {
        const cfg = window.__ASSOCIADOR_DELAY_CONFIG__ || {};
        const valor = Number(cfg[nome]);

        if (Number.isFinite(valor) && valor >= 0) {
            return valor * 1000;
        }

        return fallback;
    }

    function modoSimulacaoAtivo() {
        return false;
    }

    function texto(el) {
        return (el?.innerText || el?.textContent || "").trim();
    }

    function textoLimpo(valor) {
        return String(valor || "")
            .trim()
            .toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ");
    }

    function codigoLimpo(valor) {
        return String(valor || "").trim();
    }

    function normalizarStatusCodigo(valor) {
        const t = textoLimpo(valor);

        if (!t) return "";
        if (t.includes("INATIVO") || t.includes("INATIVA")) return "INATIVO";
        if (t.includes("ATIVO") || t.includes("ATIVA")) return "ATIVO";

        return t;
    }

    function escapeHtml(valor) {
        return String(valor ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function dispararEventos(el) {
        if (!el) return;

        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
    }

    function setReactValue(element, value) {
        const inputSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value"
        )?.set;

        const selectSetter = Object.getOwnPropertyDescriptor(
            window.HTMLSelectElement.prototype,
            "value"
        )?.set;

        if (element.tagName === "INPUT" && inputSetter) {
            inputSetter.call(element, value);
        } else if (element.tagName === "SELECT" && selectSetter) {
            selectSetter.call(element, value);
        } else {
            element.value = value;
        }

        dispararEventos(element);
    }

    async function aguardarElemento(selector, timeout = 20000) {
        const inicio = Date.now();

        while (Date.now() - inicio < timeout) {
            const el = document.querySelector(selector);

            if (el) {
                return el;
            }

            await sleep(300);
        }

        throw new Error(`Elemento não encontrado: ${selector}`);
    }

    async function aguardarTexto(valor, timeout = 20000) {
        const inicio = Date.now();
        const alvo = textoLimpo(valor);

        while (Date.now() - inicio < timeout) {
            const body = textoLimpo(document.body.innerText || "");

            if (body.includes(alvo)) {
                return true;
            }

            await sleep(300);
        }

        throw new Error(`Texto não encontrado: ${valor}`);
    }

    function tornarPainelArrastavelCustom(painel, header, chaveStorage) {
        if (!header || painel.dataset.dragAtivo === "1") return;

        painel.dataset.dragAtivo = "1";
        header.style.cursor = "move";

        let arrastando = false;
        let offsetX = 0;
        let offsetY = 0;

        const posicaoSalva = localStorage.getItem(chaveStorage);

        if (posicaoSalva) {
            try {
                const pos = JSON.parse(posicaoSalva);

                painel.style.left = pos.left;
                painel.style.top = pos.top;
                painel.style.right = "auto";
                painel.style.bottom = "auto";
            } catch (e) {
                console.warn("Não conseguiu restaurar posição do painel:", e);
            }
        }

        header.addEventListener("mousedown", e => {
            if (e.target.tagName === "BUTTON") return;

            arrastando = true;

            const rect = painel.getBoundingClientRect();

            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;

            painel.style.right = "auto";
            painel.style.bottom = "auto";

            document.body.style.userSelect = "none";
        });

        document.addEventListener("mousemove", e => {
            if (!arrastando) return;

            let left = e.clientX - offsetX;
            let top = e.clientY - offsetY;

            const maxLeft = window.innerWidth - painel.offsetWidth;
            const maxTop = window.innerHeight - painel.offsetHeight;

            left = Math.max(0, Math.min(left, maxLeft));
            top = Math.max(0, Math.min(top, maxTop));

            painel.style.left = `${left}px`;
            painel.style.top = `${top}px`;
        });

        document.addEventListener("mouseup", () => {
            if (!arrastando) return;

            arrastando = false;
            document.body.style.userSelect = "";

            localStorage.setItem(chaveStorage, JSON.stringify({
                left: painel.style.left,
                top: painel.style.top
            }));
        });
    }

    function criarPainel() {
        let painel = document.getElementById("associadorPainel");

        if (painel) return painel;

        painel = document.createElement("div");
        painel.id = "associadorPainel";

        painel.innerHTML = `
            <div id="associadorHeader">
                <div>
                    <strong>Associador</strong>
                    <small id="associadorSub">Aguardando...</small>
                </div>
                <button id="associadorMini">_</button>
            </div>

            <div id="associadorBody">
                <div class="assLinha">
                    <span>Status</span>
                    <strong id="assStatus">Pronto</strong>
                </div>

                <div class="assLinha">
                    <span>Código</span>
                    <strong id="assCodigo">-</strong>
                </div>

                <div class="assLinha">
                    <span>Item</span>
                    <strong id="assItem">-</strong>
                </div>

                <div class="assLinha">
                    <span>Progresso</span>
                    <strong id="assProg">0 / 0</strong>
                </div>

                <div class="assBarra">
                    <div id="assBarraInner"></div>
                </div>

                <div id="assLog"></div>
            </div>
        `;

        const style = document.createElement("style");
        style.id = "associadorPainelStyle";
        style.textContent = `
            #associadorPainel {
                position: fixed;
                right: 18px;
                bottom: 18px;
                width: 360px;
                z-index: 999999999;
                background: #020617;
                color: #e5e7eb;
                border: 1px solid rgba(96, 165, 250, .45);
                border-radius: 16px;
                box-shadow: 0 20px 45px rgba(0, 0, 0, .45);
                font-family: Arial, sans-serif;
                overflow: hidden;
            }

            #associadorHeader {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 12px 14px;
                background: linear-gradient(135deg, #1d4ed8, #0f172a);
            }

            #associadorHeader strong {
                display: block;
                font-size: 15px;
                color: white;
            }

            #associadorHeader small {
                display: block;
                font-size: 11px;
                color: #bfdbfe;
                margin-top: 2px;
            }

            #associadorMini {
                width: 28px;
                height: 28px;
                border: 0;
                border-radius: 8px;
                background: rgba(255, 255, 255, .12);
                color: white;
                cursor: pointer;
                font-weight: bold;
            }

            #associadorBody {
                padding: 12px;
            }

            .assLinha {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 7px 0;
                border-bottom: 1px solid #1e293b;
                font-size: 12px;
            }

            .assLinha span {
                color: #94a3b8;
            }

            .assLinha strong {
                color: #e5e7eb;
                max-width: 220px;
                text-align: right;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .assBarra {
                height: 8px;
                margin: 12px 0;
                background: #0f172a;
                border-radius: 99px;
                overflow: hidden;
            }

            #assBarraInner {
                height: 100%;
                width: 0%;
                background: #2563eb;
                transition: width .2s ease;
            }

            #assLog {
                max-height: 150px;
                overflow: auto;
                font-size: 11px;
            }

            .assLogItem {
                padding: 7px;
                margin-bottom: 6px;
                background: #0f172a;
                border: 1px solid #1e293b;
                border-radius: 8px;
                line-height: 1.35;
            }

            .assLogItem b.SUCESSO { color: #22c55e; }
            .assLogItem b.JA_EXISTE { color: #facc15; }
            .assLogItem b.ERRO { color: #f87171; }
            .assLogItem b.AVISO { color: #38bdf8; }

            #associadorPainel.min #associadorBody {
                display: none;
            }
        `;

        document.documentElement.appendChild(style);
        document.body.appendChild(painel);

        document.getElementById("associadorMini").addEventListener("click", () => {
            painel.classList.toggle("min");
        });

        tornarPainelArrastavelCustom(
            painel,
            painel.querySelector("#associadorHeader"),
            "associadorPainelPosicao"
        );

        return painel;
    }

    function criarMonitorRobo() {
        let monitor = document.getElementById("associadorMonitorRobo");

        if (monitor) return monitor;

        monitor = document.createElement("div");
        monitor.id = "associadorMonitorRobo";
        monitor.classList.add("min");

        monitor.innerHTML = `
            <div id="monitorHeader">
                <div>
                    <strong>Monitor do Robô</strong>
                    <small id="monitorSub">Passo a passo</small>
                </div>
                <button id="monitorMini">_</button>
            </div>

            <div id="monitorBody">
                <div class="monitorLinha">
                    <span>Última ação</span>
                    <strong id="monitorUltimaAcao">Aguardando...</strong>
                </div>

                <div class="monitorLinha">
                    <span>Alvo</span>
                    <strong id="monitorAlvo">-</strong>
                </div>

                <div class="monitorLinha">
                    <span>Resultado</span>
                    <strong id="monitorResultado">-</strong>
                </div>

                <div id="monitorLog"></div>
            </div>
        `;

        const style = document.createElement("style");
        style.id = "associadorMonitorRoboStyle";
        style.textContent = `
            #associadorMonitorRobo {
                position: fixed;
                left: 18px;
                bottom: 18px;
                width: 440px;
                z-index: 999999998;
                background: #030712;
                color: #e5e7eb;
                border: 1px solid rgba(34, 197, 94, .45);
                border-radius: 16px;
                box-shadow: 0 20px 45px rgba(0, 0, 0, .45);
                font-family: Arial, sans-serif;
                overflow: hidden;
            }

            #monitorHeader {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 12px 14px;
                background: linear-gradient(135deg, #15803d, #052e16);
            }

            #monitorHeader strong {
                display: block;
                color: white;
                font-size: 15px;
            }

            #monitorHeader small {
                display: block;
                color: #bbf7d0;
                font-size: 11px;
                margin-top: 2px;
            }

            #monitorMini {
                width: 28px;
                height: 28px;
                border: 0;
                border-radius: 8px;
                background: rgba(255, 255, 255, .12);
                color: white;
                cursor: pointer;
                font-weight: bold;
            }

            #monitorBody {
                padding: 12px;
            }

            .monitorLinha {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 7px 0;
                border-bottom: 1px solid #1e293b;
                font-size: 12px;
            }

            .monitorLinha span {
                color: #94a3b8;
            }

            .monitorLinha strong {
                color: #e5e7eb;
                max-width: 270px;
                text-align: right;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            #monitorLog {
                margin-top: 10px;
                max-height: 230px;
                overflow: auto;
                font-size: 11px;
            }

            .monitorItem {
                padding: 8px;
                margin-bottom: 6px;
                background: #0f172a;
                border: 1px solid #1e293b;
                border-radius: 8px;
                line-height: 1.4;
            }

            .monitorItem b {
                display: inline-block;
                margin-right: 5px;
            }

            .monitorItem .ACAO { color: #38bdf8; }
            .monitorItem .CLIQUE { color: #a78bfa; }
            .monitorItem .CAMPO { color: #facc15; }
            .monitorItem .SELECT { color: #22c55e; }
            .monitorItem .ERRO { color: #f87171; }
            .monitorItem .OK { color: #4ade80; }
            .monitorItem .INFO { color: #93c5fd; }
            .monitorItem .AVISO { color: #fb923c; }

            #associadorMonitorRobo.min #monitorBody {
                display: none;
            }
        `;

        document.documentElement.appendChild(style);
        document.body.appendChild(monitor);

        document.getElementById("monitorMini").addEventListener("click", () => {
            monitor.classList.toggle("min");
        });

        tornarPainelArrastavelCustom(
            monitor,
            monitor.querySelector("#monitorHeader"),
            "associadorMonitorRoboPosicao"
        );

        return monitor;
    }

    function monitorAcao(tipo, acao, alvo = "", resultado = "") {
        criarMonitorRobo();

        const ultimaAcao = document.getElementById("monitorUltimaAcao");
        const monitorAlvo = document.getElementById("monitorAlvo");
        const monitorResultado = document.getElementById("monitorResultado");
        const monitorSub = document.getElementById("monitorSub");
        const log = document.getElementById("monitorLog");

        if (ultimaAcao) ultimaAcao.innerText = acao || "-";
        if (monitorAlvo) monitorAlvo.innerText = alvo || "-";
        if (monitorResultado) monitorResultado.innerText = resultado || "-";
        if (monitorSub) monitorSub.innerText = acao || "Monitorando...";

        if (log) {
            const item = document.createElement("div");
            item.className = "monitorItem";

            item.innerHTML = `
                <b class="${escapeHtml(tipo)}">${escapeHtml(tipo)}</b>
                <span>${escapeHtml(acao)}</span>
                <br>
                <small>
                    Alvo: ${escapeHtml(alvo || "-")}
                    <br>
                    Resultado: ${escapeHtml(resultado || "-")}
                </small>
            `;

            log.prepend(item);

            while (log.children.length > 80) {
                log.removeChild(log.lastChild);
            }
        }

        const registroMonitor = {
            data: new Date().toLocaleString(),
            tipo,
            acao,
            alvo,
            resultado
        };

        try {
            chrome.storage.local.get(["associadorMonitorLog"], dados => {
                const lista = dados.associadorMonitorLog || [];
                lista.push(registroMonitor);

                while (lista.length > 1000) {
                    lista.shift();
                }

                chrome.storage.local.set({
                    associadorMonitorLog: lista
                });
            });
        } catch (e) {
            console.warn("Não conseguiu salvar log técnico do monitor:", e);
        }

        console.log("[MONITOR ROBO]", registroMonitor);
    }

    function atualizarPainel(info = {}) {
        criarPainel();

        if (info.status !== undefined) {
            document.getElementById("assStatus").innerText = info.status;
            document.getElementById("associadorSub").innerText = info.status;
        }

        if (info.codigo !== undefined) {
            document.getElementById("assCodigo").innerText = info.codigo || "-";
        }

        if (info.item !== undefined) {
            document.getElementById("assItem").innerText = info.item || "-";
        }

        if (info.progresso !== undefined) {
            document.getElementById("assProg").innerText = info.progresso;
        }

        if (info.percentual !== undefined) {
            document.getElementById("assBarraInner").style.width = `${info.percentual}%`;
        }
    }

    function adicionarLogPainel(status, codigo, banco, usuario, mensagem) {
        criarPainel();

        const box = document.getElementById("assLog");
        const div = document.createElement("div");

        div.className = "assLogItem";
        div.innerHTML = `
            <b class="${status}">${status}</b>
            <span>${escapeHtml(codigo || "")} | ${escapeHtml(banco || "")} | ${escapeHtml(usuario || "")}</span>
            <br>
            <small>${escapeHtml(mensagem || "")}</small>
        `;

        box.prepend(div);

        while (box.children.length > 20) {
            box.removeChild(box.lastChild);
        }
    }

    async function atualizarStatusGlobal(textoStatus, codigo = "", item = "") {
        await setEstado({
            associadorStatusTexto: textoStatus,
            associadorCodigoAtual: codigo,
            associadorItemAtual: item
        });

        atualizarPainel({
            status: textoStatus,
            codigo,
            item
        });
    }

    async function clicarInicio() {
        await sleep(800);

        monitorAcao("CLIQUE", "Procurando botão Início", "Início", "Buscando na tela");

        const inicio = [...document.querySelectorAll("a, button, span, div")]
            .find(el => texto(el).trim() === "Início");

        if (!inicio) {
            monitorAcao("ERRO", "Botão Início não encontrado", "Início", "Não achou elemento");
            throw new Error("Botão Início não encontrado");
        }

        monitorAcao("CLIQUE", "Clicando em Início", texto(inicio), "Clique enviado");

        inicio.click();

        await sleep(2500);
    }

    async function abrirAdministracaoUsuarios() {
        await atualizarStatusGlobal("Abrindo Administração > Usuários");

        monitorAcao("ACAO", "Abrindo Administração > Usuários", "Menu Administração", "Procurando menu");

        await sleep(900);

        const admin = [...document.querySelectorAll("button, a, div, span")]
            .find(el => texto(el).trim() === "Administração");

        if (!admin) {
            monitorAcao("ERRO", "Menu Administração não encontrado", "Administração", "Não achou elemento");
            throw new Error("Menu Administração não encontrado");
        }

        monitorAcao("CLIQUE", "Clicando em Administração", texto(admin), "Clique enviado");

        admin.click();

        await sleep(800);

        const usuarios = [...document.querySelectorAll("button, a, div, span")]
            .find(el => texto(el).trim() === "Usuários");

        if (!usuarios) {
            monitorAcao("ERRO", "Menu Usuários não encontrado", "Usuários", "Não achou elemento");
            throw new Error("Menu Usuários não encontrado");
        }

        monitorAcao("CLIQUE", "Clicando em Usuários", texto(usuarios), "Clique enviado");

        usuarios.click();

        await sleep(2200);
    }

    async function limparCampoPesquisa(campo) {
        monitorAcao("CAMPO", "Limpando campo de pesquisa", "Pesquisa...", "Selecionando e apagando valor antigo");

        campo.focus();
        campo.click();

        await sleep(200);

        campo.dispatchEvent(new KeyboardEvent("keydown", {
            key: "a",
            code: "KeyA",
            ctrlKey: true,
            bubbles: true
        }));

        await sleep(100);

        setReactValue(campo, "");

        await sleep(300);

        campo.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Backspace",
            code: "Backspace",
            bubbles: true
        }));

        await sleep(500);
    }

    function codigoExisteNaTabela(codigo) {
        const codigoAlvo = codigoLimpo(codigo);
        const linhas = [...document.querySelectorAll("tbody tr")];

        return linhas.some(linha => {
            const colunas = [...linha.querySelectorAll("td")].map(td => texto(td));
            const codigoSistema = codigoLimpo(colunas[1] || "");

            return codigoSistema === codigoAlvo;
        });
    }

    async function pesquisarCodigo(codigo) {
        await atualizarStatusGlobal("Pesquisando código", codigo);

        monitorAcao("CAMPO", "Pesquisando código", codigo, "Aguardando campo Pesquisa...");

        const campo = await aguardarElemento('input[placeholder="Pesquisa..."]');

        await limparCampoPesquisa(campo);

        await sleep(500);

        setReactValue(campo, codigo);

        monitorAcao("CAMPO", "Código digitado no campo Pesquisa", codigo, `Valor atual: ${campo.value}`);

        campo.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            bubbles: true
        }));

        campo.dispatchEvent(new KeyboardEvent("keyup", {
            key: "Enter",
            code: "Enter",
            bubbles: true
        }));

        await sleep(3500);

        const inicio = Date.now();
        const codigoAlvo = codigoLimpo(codigo);

        while (Date.now() - inicio < 15000) {
            if (codigoExisteNaTabela(codigoAlvo)) {
                monitorAcao("OK", "Código apareceu na tabela", codigoAlvo, "Tabela confirmou o código");
                console.log("Código encontrado após pesquisa:", codigoAlvo);
                return true;
            }

            await sleep(500);
        }

        monitorAcao("AVISO", "Código não apareceu na tabela após busca", codigoAlvo, "Busca terminou sem resultado");
        console.warn("Código ainda não apareceu depois da pesquisa:", codigoAlvo);

        return false;
    }

    function elementoVisivel(el) {
        if (!el) return false;

        const rect = el.getBoundingClientRect();

        return rect.width > 0 &&
            rect.height > 0 &&
            rect.bottom >= 0 &&
            rect.right >= 0 &&
            rect.top <= window.innerHeight &&
            rect.left <= window.innerWidth;
    }

    function dispararCliqueReal(el) {
        if (!el) return false;

        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;

        const eventos = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];

        for (const tipo of eventos) {
            el.dispatchEvent(new MouseEvent(tipo, {
                bubbles: true,
                cancelable: true,
                view: window,
                clientX: x,
                clientY: y
            }));
        }

        if (typeof el.click === "function") {
            el.click();
        }

        return true;
    }

    function acharBotaoStatus() {
        const botoes = [...document.querySelectorAll("button")];

        return botoes.find(btn => {
            const t = textoLimpo(texto(btn));
            const rect = btn.getBoundingClientRect();

            return rect.width > 0 &&
                rect.height > 0 &&
                t.includes("STATUS");
        });
    }

    async function abrirFiltroStatus() {
        monitorAcao("CLIQUE", "Abrindo filtro STATUS", "STATUS", "Procurando botão");

        const botaoStatus = acharBotaoStatus();

        if (!botaoStatus) {
            throw new Error("Botão STATUS não encontrado");
        }

        botaoStatus.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(300);

        dispararCliqueReal(botaoStatus);

        await sleep(900);
    }

    function acharOpcaoStatus(statusDesejado) {
        const alvo = normalizarStatusCodigo(statusDesejado);

        const elementos = [...document.querySelectorAll("label, span, p, div, button, li")]
            .filter(el => {
                if (!elementoVisivel(el)) return false;

                const t = textoLimpo(texto(el));

                if (!t) return false;
                if (t === "STATUS") return false;
                if (t.length > 40) return false;

                return t === alvo || t.replace(/[^A-Z]/g, "") === alvo;
            })
            .sort((a, b) => {
                const ra = a.getBoundingClientRect();
                const rb = b.getBoundingClientRect();
                return (ra.width * ra.height) - (rb.width * rb.height);
            });

        return elementos[0] || null;
    }

    function acharElementoClicavelStatus(opcaoTexto) {
        if (!opcaoTexto) return null;

        const candidatos = [
            opcaoTexto.closest("label"),
            opcaoTexto.closest("button"),
            opcaoTexto.closest('[role="menuitem"]'),
            opcaoTexto.closest('[data-headlessui-state]'),
            opcaoTexto.parentElement,
            opcaoTexto
        ].filter(Boolean);

        const clicavel = candidatos.find(el => elementoVisivel(el));

        if (clicavel) return clicavel;

        return opcaoTexto;
    }

    function clicarQuadradoCheckboxDaOpcao(opcaoTexto) {
        if (!opcaoTexto) return false;

        const rect = opcaoTexto.getBoundingClientRect();

        // No sistema, o quadradinho fica logo à esquerda do texto "Ativo/Inativo".
        const pontos = [
            { x: rect.left - 18, y: rect.top + rect.height / 2 },
            { x: rect.left - 24, y: rect.top + rect.height / 2 },
            { x: rect.left - 12, y: rect.top + rect.height / 2 },
            { x: rect.left + 4, y: rect.top + rect.height / 2 }
        ];

        for (const ponto of pontos) {
            const el = document.elementFromPoint(ponto.x, ponto.y);

            if (el && elementoVisivel(el)) {
                monitorAcao("CLIQUE", "Clicando no checkbox do status", texto(opcaoTexto), texto(el) || el.tagName);
                return dispararCliqueReal(el);
            }
        }

        return false;
    }

    async function selecionarStatusFiltro(statusDesejado) {
        const status = normalizarStatusCodigo(statusDesejado);

        if (!status) return false;

        try {
            await abrirFiltroStatus();

            let opcao = acharOpcaoStatus(status);

            if (!opcao) {
                await sleep(600);
                opcao = acharOpcaoStatus(status);
            }

            if (!opcao) {
                monitorAcao("ERRO", "Opção de status não encontrada", status, "Dropdown aberto, mas opção não apareceu");
                return false;
            }

            monitorAcao("CLIQUE", "Selecionando status no filtro", status, texto(opcao));

            // Primeiro tenta clicar no quadradinho, porque o sistema usa checkbox visual.
            const clicouQuadrado = clicarQuadradoCheckboxDaOpcao(opcao);

            await sleep(500);

            // Se não achou o quadradinho, clica na linha/texto como fallback.
            if (!clicouQuadrado) {
                const clicavel = acharElementoClicavelStatus(opcao);
                dispararCliqueReal(clicavel);
            }

            await sleep(1600);

            document.dispatchEvent(new KeyboardEvent("keydown", {
                key: "Escape",
                code: "Escape",
                bubbles: true
            }));

            await sleep(500);

            monitorAcao(
                "OK",
                "Status enviado para o filtro",
                status,
                clicouQuadrado ? "Clicou no checkbox e na opção" : "Clicou na opção"
            );

            return true;
        } catch (erro) {
            monitorAcao("ERRO", "Falha ao alterar filtro STATUS", status, erro.message);
            return false;
        }
    }

    async function pesquisarCodigoComStatus(codigo, statusPlanilha = "") {
        const status = normalizarStatusCodigo(statusPlanilha);

        if (status === "INATIVO") {
            monitorAcao("ACAO", "Código marcado como INATIVO na planilha", codigo, "Ativando filtro Inativo antes da busca");
            await selecionarStatusFiltro("INATIVO");
            await sleep(delayEtapa("busca", 1000));

            const achouInativo = await pesquisarCodigo(codigo);

            if (achouInativo) {
                return "INATIVO";
            }

            return "";
        }

        if (status === "ATIVO") {
            monitorAcao("ACAO", "Código marcado como ATIVO na planilha", codigo, "Buscando na listagem atual/ativa");
            const achouAtivo = await pesquisarCodigo(codigo);

            if (achouAtivo) {
                return "ATIVO";
            }

            return "";
        }

        monitorAcao("ACAO", "Código sem status na planilha", codigo, "Busca normal primeiro, depois tenta Inativo");

        const achouInicial = await pesquisarCodigo(codigo);

        if (achouInicial) {
            return "ATIVO";
        }

        monitorAcao("AVISO", "Código não encontrado na busca inicial", codigo, "Tentando filtro Inativo");

        await selecionarStatusFiltro("INATIVO");
        await sleep(delayEtapa("busca", 1000));

        const achouInativo = await pesquisarCodigo(codigo);

        if (achouInativo) {
            monitorAcao("OK", "Código encontrado após ativar Inativo", codigo, "Status de busca: INATIVO");
            return "INATIVO";
        }

        monitorAcao("ERRO", "Código não encontrado em ativo nem inativo", codigo, "Busca dupla falhou");

        return "";
    }

    async function abrirEdicaoDoCodigo(codigo, nomeEsperado = "") {
        await atualizarStatusGlobal("Abrindo edição do código", codigo);

        const codigoPlanilha = codigoLimpo(codigo);
        const tamanhoCodigo = codigoPlanilha.length;

        monitorAcao("ACAO", "Abrindo edição do código", codigoPlanilha, `Nome esperado: ${nomeEsperado || "-"}`);

        async function procurarLinha() {
            const linhas = [...document.querySelectorAll("tbody tr")];

            for (const linha of linhas) {
                const colunas = [...linha.querySelectorAll("td")].map(td => texto(td));

                const nomeSistema = colunas[0] || "";
                const codigoSistema = codigoLimpo(colunas[1] || "");

                const codigoBate =
                    codigoSistema === codigoPlanilha &&
                    codigoSistema.length === tamanhoCodigo;

                const nomeBate =
                    !nomeEsperado ||
                    textoLimpo(nomeSistema).includes(textoLimpo(nomeEsperado)) ||
                    textoLimpo(nomeEsperado).includes(textoLimpo(nomeSistema));

                console.log("Comparando usuário:", {
                    nomeSistema,
                    codigoSistema,
                    codigoPlanilha,
                    codigoBate,
                    nomeEsperado,
                    nomeBate
                });

                if (codigoBate && nomeBate) {
                    return linha;
                }
            }

            return null;
        }

        let linhaCorreta = null;

        for (let tentativa = 1; tentativa <= 3; tentativa++) {
            linhaCorreta = await procurarLinha();

            if (linhaCorreta) break;

            monitorAcao("AVISO", `Tentativa ${tentativa}: código não apareceu`, codigoPlanilha, "Pesquisando novamente");

            await pesquisarCodigo(codigoPlanilha);
            await sleep(2500);
        }

        if (!linhaCorreta) {
            monitorAcao("ERRO", "Código não encontrado para edição", codigoPlanilha, "Não achou linha na tabela");
            throw new Error(`Código exato ${codigoPlanilha} não encontrado na tabela`);
        }

        const editar =
            linhaCorreta.querySelector('a[data-cy="edit-user"]') ||
            linhaCorreta.querySelector("a[href*='edit']") ||
            linhaCorreta.querySelector("button") ||
            linhaCorreta.querySelector("a");

        if (!editar) {
            monitorAcao("ERRO", "Botão editar não encontrado", codigoPlanilha, "Linha existe, mas sem botão");
            throw new Error(`Botão editar não encontrado para ${codigoPlanilha}`);
        }

        editar.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(500);

        monitorAcao("CLIQUE", "Clicando no botão editar", codigoPlanilha, "Abrindo tela de edição");

        editar.click();

        await sleep(4000);
    }

    async function abrirAbaUsuariosBanco() {
        await atualizarStatusGlobal("Abrindo aba Usuários Banco");

        monitorAcao("ACAO", "Abrindo aba Usuários Banco", "Usuários Banco", "Procurando aba");

        await sleep(1500);

        const botoes = [...document.querySelectorAll("button")];

        const aba = botoes.find(btn =>
            textoLimpo(btn.innerText) === textoLimpo("Usuários Banco")
        );

        if (!aba) {
            monitorAcao("ERRO", "Aba Usuários Banco não encontrada", "Usuários Banco", "Não achou botão");
            throw new Error("Aba Usuários Banco não encontrada");
        }

        aba.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(500);

        monitorAcao("CLIQUE", "Clicando na aba Usuários Banco", texto(aba), "Abrindo tela de associação");

        aba.click();

        await sleep(2500);

        await aguardarElemento("#bank", 20000);
        await aguardarElemento("#user", 20000);

        monitorAcao("OK", "Tela Usuários Banco carregada", "#bank e #user", "Campos encontrados");

        await atualizarStatusGlobal("Tela Usuários Banco carregada");
    }

    function pegarFormularioAssociacao() {
        const bank = document.querySelector("#bank");
        const user = document.querySelector("#user");

        if (bank) {
            const form = bank.closest("form");
            if (form) return form;
        }

        if (user) {
            const form = user.closest("form");
            if (form) return form;
        }

        return document.querySelector("form");
    }

    function pegarAreaListaAssociados() {
        const form = pegarFormularioAssociacao();

        if (!form) {
            monitorAcao("AVISO", "Formulário de associação não encontrado", "pegarAreaListaAssociados", "Usando body como fallback");
            return document.body;
        }

        const container = form.parentElement;

        if (!container) {
            monitorAcao("AVISO", "Container da associação não encontrado", "form.parentElement", "Usando body como fallback");
            return document.body;
        }

        const filhos = [...container.children];

        const lista = filhos.find(el => {
            if (el === form) return false;

            const cls = String(el.className || "");

            return cls.includes("overflow-auto") ||
                cls.includes("scrollbar") ||
                cls.includes("h-[300px]");
        });

        if (lista) {
            return lista;
        }

        const possiveis = filhos.filter(el => {
            if (el === form) return false;

            const linhas = [...el.querySelectorAll("div")];

            return linhas.some(linha =>
                linha.querySelectorAll("p").length >= 2
            );
        });

        return possiveis[0] || document.body;
    }

    function normalizarNomeBanco(valor) {
        return textoLimpo(valor)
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

    function nomesPossiveisBanco(banco) {
        const bancoBase = normalizarNomeBanco(banco);

        const aliases = {
            "SAFRA": ["SAFRA", "BANCO SAFRA"],
            "PAN": ["PAN", "BANCO PAN"],
            "FACTA": ["FACTA", "FACTABANK", "FACTA FINANCEIRA"],
            "FACTABANK": ["FACTABANK", "FACTA", "FACTA FINANCEIRA"],
            "MERCANTIL": ["MERCANTIL", "BANCO MERCANTIL"],
            "BMG": ["BMG", "BANCO BMG"],
            "C6": ["C6", "BANCO C6", "C6 BANK"],
            "C6 BANK": ["C6", "BANCO C6", "C6 BANK"],
            "DAYCOVAL": ["DAYCOVAL", "BANCO DAYCOVAL"],
            "BRADESCO": ["BRADESCO", "BANCO BRADESCO"],
            "OLE": ["OLE", "OLÉ", "OLE CONSIGNADO", "OLÉ CONSIGNADO"],
            "ITAU": ["ITAU", "ITAÚ", "BANCO ITAU", "BANCO ITAÚ", "ITAU CONSIGNADO", "ITAÚ CONSIGNADO"],
            "ITAU CONSIGNADO": ["ITAU CONSIGNADO", "ITAÚ CONSIGNADO", "ITAU", "ITAÚ"],
            "SANTANDER": ["SANTANDER", "BANCO SANTANDER"],
            "CREFAZ": ["CREFAZ"],
            "AGIBANK": ["AGIBANK", "AGI", "BANCO AGIBANK"],
            "AGI": ["AGI", "AGIBANK", "BANCO AGIBANK"],
            "BANRISUL": ["BANRISUL"],
            "CETELEM": ["CETELEM", "CETELEM BGN", "CETELEM (BGN)"],
            "CETELEM BGN": ["CETELEM", "CETELEM BGN", "CETELEM (BGN)"],
            "MASTER": ["MASTER"],
            "AMIGOZ": ["AMIGOZ"],
            "AKI CAPITAL": ["AKI CAPITAL", "AKI"]
        };

        const extras = window.__ASSOCIADOR_ALIAS_BANCOS__ || {};
        const extrasEncontrados = [];

        Object.entries(extras).forEach(([nomePlanilha, nomeSistema]) => {
            const origem = normalizarNomeBanco(nomePlanilha);
            const destino = normalizarNomeBanco(nomeSistema);

            if (
                origem === bancoBase ||
                destino === bancoBase ||
                bancoBase.includes(origem) ||
                origem.includes(bancoBase)
            ) {
                extrasEncontrados.push(nomePlanilha, nomeSistema);
            }
        });

        return [
            banco,
            bancoBase,
            ...(aliases[bancoBase] || []),
            ...extrasEncontrados
        ]
            .map(normalizarNomeBanco)
            .filter(Boolean);
    }

    function usuarioJaExisteNaLista(banco, usuario) {
        const alvoBanco = normalizarNomeBanco(banco);
        const alvoUsuario = textoLimpo(usuario);

        const area = pegarAreaListaAssociados();

        const linhas = [...area.querySelectorAll(":scope > div")]
            .filter(linha => {
                const rect = linha.getBoundingClientRect();
                const ps = linha.querySelectorAll("p");

                return rect.width > 0 &&
                    rect.height > 0 &&
                    ps.length >= 2;
            });

        const achou = linhas.some(linha => {
            const ps = [...linha.querySelectorAll("p")];

            const bancoLinhaOriginal = texto(ps[0]);
            const usuarioLinhaOriginal = texto(ps[1]);

            const bancoLinha = normalizarNomeBanco(bancoLinhaOriginal);
            const usuarioLinha = textoLimpo(usuarioLinhaOriginal);

            // Banco pode aceitar aproximação/alias, porque no sistema pode vir FACTA e na planilha FACTABANK.
            const bancoBate =
                bancoLinha === alvoBanco ||
                bancoLinha.includes(alvoBanco) ||
                alvoBanco.includes(bancoLinha);

            // Usuário precisa ser EXATO.
            // Antes usava includes nos dois lados e isso fazia 92741 bater com 92741_KEREN,
            // 92741_ANAFLAVIA, 92741_LORENA etc. Esse era o falso JA_EXISTE.
            const usuarioBate = usuarioLinha === alvoUsuario;

            console.log("Verificando usuário associado:", {
                bancoPlanilha: banco,
                usuarioPlanilha: usuario,
                bancoLinhaOriginal,
                usuarioLinhaOriginal,
                bancoBate,
                usuarioBate,
                regraUsuario: "EXATO"
            });

            return bancoBate && usuarioBate;
        });

        if (achou) {
            monitorAcao(
                "OK",
                "Usuário já localizado na lista",
                `${banco} | ${usuario}`,
                "Banco encontrado e usuário EXATO na mesma linha"
            );
        } else {
            monitorAcao(
                "INFO",
                "Usuário não encontrado na lista",
                `${banco} | ${usuario}`,
                `Linhas verificadas: ${linhas.length} | regra usuário: EXATO`
            );
        }

        return achou;
    }

    async function aguardarOpcaoBanco(select, banco, timeout = 25000) {
        const inicio = Date.now();
        const nomesBanco = nomesPossiveisBanco(banco);

        while (Date.now() - inicio < timeout) {
            const options = [...select.querySelectorAll("option")]
                .filter(o => textoLimpo(o.textContent) && o.value);

            let opcao = null;

            opcao = options.find(o => {
                const nomeOpcao = normalizarNomeBanco(o.textContent);

                return nomesBanco.some(nome =>
                    nomeOpcao === nome
                );
            });

            if (!opcao) {
                opcao = options.find(o => {
                    const nomeOpcao = normalizarNomeBanco(o.textContent);

                    return nomesBanco.some(nome =>
                        nomeOpcao.includes(nome) ||
                        nome.includes(nomeOpcao)
                    );
                });
            }

            if (opcao) {
                monitorAcao("OK", "Banco encontrado no select", banco, `Sistema: ${opcao.textContent.trim()}`);

                console.log("Banco encontrado no select:", {
                    bancoPlanilha: banco,
                    bancoSistema: opcao.textContent.trim(),
                    value: opcao.value
                });

                return opcao;
            }

            monitorAcao("SELECT", "Aguardando banco aparecer no select", banco, `Tentando: ${nomesBanco.join(", ")}`);

            console.log("Aguardando banco aparecer no select...", {
                bancoPlanilha: banco,
                nomesTentados: nomesBanco,
                opcoesEncontradas: options.map(o => o.textContent.trim())
            });

            await sleep(500);
        }

        return null;
    }

    async function selecionarBanco(banco) {
        await atualizarStatusGlobal("Selecionando banco", "", banco);

        monitorAcao("SELECT", "Selecionando banco", banco, "Aguardando campo #bank");

        const select = await aguardarElemento("#bank", 20000);

        select.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(1000);

        monitorAcao("SELECT", "Aguardando opções do banco", banco, "Esperando select carregar");

        const opcao = await aguardarOpcaoBanco(select, banco, 25000);

        if (!opcao) {
            const opcoes = [...select.querySelectorAll("option")]
                .map(o => o.textContent.trim())
                .filter(Boolean)
                .join(", ");

            monitorAcao("ERRO", "Banco não encontrado no select", banco, `Opções: ${opcoes}`);

            throw new Error(`Banco não encontrado no select: ${banco}. Opções carregadas: ${opcoes}`);
        }

        select.focus();
        select.click();

        await sleep(400);

        setReactValue(select, opcao.value);

        await sleep(1000);

        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        select.dispatchEvent(new Event("blur", { bubbles: true }));

        await sleep(1000);

        monitorAcao("SELECT", "Banco selecionado", banco, `Valor selecionado: ${select.value}`);

        console.log("Banco selecionado:", {
            bancoPlanilha: banco,
            bancoSistema: opcao.textContent.trim(),
            uuid: opcao.value,
            valueAtual: select.value
        });

        if (select.value !== opcao.value) {
            monitorAcao("ERRO", "Falha ao selecionar banco", banco, `Tentou selecionar: ${opcao.textContent.trim()}`);

            throw new Error(`Falha ao selecionar banco: ${banco}. Tentou selecionar ${opcao.textContent.trim()}`);
        }
    }

    function buscarSugestaoUsuario(usuario) {
        const alvoUsuario = textoLimpo(usuario);

        const seletores = [
            '[role="option"]',
            '.dropdown-item',
            '.list-group-item',
            '.select2-results__option',
            '.autocomplete-item',
            '.suggestion',
            'li',
            'div'
        ];

        const elementos = [...document.querySelectorAll(seletores.join(","))];

        return elementos.find(el => {
            const rect = el.getBoundingClientRect();
            const t = textoLimpo(texto(el));

            if (rect.width <= 0 || rect.height <= 0) return false;
            if (!t) return false;

            return t.includes(alvoUsuario) ||
                alvoUsuario.includes(t) ||
                t.replace(/\D/g, "").includes(alvoUsuario.replace(/\D/g, ""));
        });
    }

    async function tentarSelecionarSugestaoUsuario(input, usuario) {
        await sleep(delayEtapa("autocomplete", 1500));

        let sugestao = buscarSugestaoUsuario(usuario);

        if (sugestao) {
            monitorAcao("CLIQUE", "Selecionando sugestão do usuário", usuario, texto(sugestao));

            sugestao.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

            await sleep(300);

            sugestao.click();

            await sleep(1200);

            return true;
        }

        monitorAcao("AVISO", "Sugestão visual não encontrada", usuario, "Tentando ArrowDown + Enter");

        input.dispatchEvent(new KeyboardEvent("keydown", {
            key: "ArrowDown",
            code: "ArrowDown",
            bubbles: true
        }));

        await sleep(300);

        input.dispatchEvent(new KeyboardEvent("keyup", {
            key: "ArrowDown",
            code: "ArrowDown",
            bubbles: true
        }));

        await sleep(300);

        input.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            bubbles: true
        }));

        await sleep(300);

        input.dispatchEvent(new KeyboardEvent("keyup", {
            key: "Enter",
            code: "Enter",
            bubbles: true
        }));

        await sleep(1200);

        return true;
    }

    async function preencherUsuario(usuario) {
        await atualizarStatusGlobal("Preenchendo usuário", "", usuario);

        monitorAcao("CAMPO", "Preenchendo usuário", usuario, "Aguardando campo #user");

        const input = await aguardarElemento("#user", 20000);

        input.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(500);

        input.focus();
        input.click();

        setReactValue(input, "");

        await sleep(500);

        let textoDigitado = "";

        for (const letra of String(usuario)) {
            textoDigitado += letra;
            setReactValue(input, textoDigitado);
            await sleep(80);
        }

        monitorAcao("CAMPO", "Usuário digitado", usuario, `Valor atual: ${input.value}`);

        await sleep(1500);

        await tentarSelecionarSugestaoUsuario(input, usuario);

        dispararEventos(input);

        await sleep(1000);

        monitorAcao("CAMPO", "Campo usuário finalizado", usuario, `Valor final: ${input.value}`);

        console.log("Usuário preenchido/selecionado:", {
            usuario,
            valueAtual: input.value
        });
    }

    async function aguardarBotaoAdicionarLiberar(timeout = 20000) {
        const inicio = Date.now();

        while (Date.now() - inicio < timeout) {
            const form = pegarFormularioAssociacao();
            const inputUser = document.querySelector("#user");
            const selectBank = document.querySelector("#bank");

            let botao = null;

            if (form) {
                botao = form.querySelector('button[type="submit"]');
            }

            if (!botao && form) {
                const botoes = [...form.querySelectorAll("button")];

                botao = botoes.find(btn => {
                    const rect = btn.getBoundingClientRect();

                    return rect.width > 20 &&
                        rect.height > 20 &&
                        btn.offsetParent !== null;
                });
            }

            const botaoVisivel =
                botao &&
                botao.offsetParent !== null &&
                botao.getBoundingClientRect().width > 20 &&
                botao.getBoundingClientRect().height > 20;

            const botaoLiberado =
                botaoVisivel &&
                !botao.disabled &&
                !botao.getAttribute("disabled");

            if (botaoLiberado) {
                monitorAcao(
                    "OK",
                    "Botão + liberado",
                    "button[type='submit']",
                    `Banco: ${selectBank?.value || "-"} | Usuário: ${inputUser?.value || "-"}`
                );

                console.log("Botão adicionar encontrado no form:", botao);

                return botao;
            }

            monitorAcao(
                "SELECT",
                "Aguardando botão + liberar",
                `Banco: ${selectBank?.value || "-"} | Usuário: ${inputUser?.value || "-"}`,
                `Botão encontrado: ${!!botao} | Disabled: ${botao?.disabled || false}`
            );

            console.log("Aguardando botão + liberar...", {
                bancoValue: selectBank?.value,
                usuarioValue: inputUser?.value,
                botaoEncontrado: !!botao,
                disabled: botao?.disabled,
                disabledAttr: botao?.getAttribute("disabled")
            });

            await sleep(500);
        }

        monitorAcao(
            "ERRO",
            "Botão + não liberou",
            "button[type='submit']",
            "Banco ou usuário não foi aceito pelo formulário"
        );

        throw new Error("Botão + não liberou. Banco ou usuário não foi aceito.");
    }

    async function clicarAdicionar() {
        const botao = await aguardarBotaoAdicionarLiberar();

        await atualizarStatusGlobal("Clicando no botão +");

        botao.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        await sleep(500);

        monitorAcao("CLIQUE", "Clicando no botão +", "button[type='submit']", "Clique enviado");

        botao.click();

        await sleep(3000);
    }

    function existeMensagemSucessoNaTela() {
        const textoTela = textoLimpo(document.body.innerText || "");

        const mensagensSucesso = [
            "CODIGO DIGITADOR ADICIONADO COM SUCESSO",
            "CÓDIGO DIGITADOR ADICIONADO COM SUCESSO",
            "ADICIONADO COM SUCESSO",
            "CADASTRADO COM SUCESSO",
            "ASSOCIADO COM SUCESSO",
            "SALVO COM SUCESSO",
            "SUCESSO"
        ];

        return mensagensSucesso.some(msg =>
            textoTela.includes(textoLimpo(msg))
        );
    }

    function capturarMensagemSistema() {
        const seletores = [
            "[role='alert']",
            ".toast",
            ".Toastify__toast",
            ".swal2-popup",
            ".alert",
            ".notification",
            ".notyf__toast",
            "[class*='toast']",
            "[class*='alert']",
            "[class*='error']",
            "[class*='danger']",
            "[class*='success']"
        ];

        const elementos = [...document.querySelectorAll(seletores.join(","))]
            .filter(el => {
                const rect = el.getBoundingClientRect();
                const t = texto(el);

                return rect.width > 0 &&
                    rect.height > 0 &&
                    t &&
                    t.length <= 300;
            });

        const mensagens = elementos.map(el => texto(el)).filter(Boolean);

        if (!mensagens.length) {
            return "";
        }

        const unica = [...new Set(mensagens)].join(" | ");

        monitorAcao("INFO", "Mensagem do sistema capturada", "Toast/Alerta", unica);

        return unica;
    }

    function existeMensagemErroNaTela() {
        const msg = textoLimpo(capturarMensagemSistema());

        const termosErro = [
            "ERRO",
            "ERROR",
            "FALHA",
            "NAO FOI POSSIVEL",
            "NÃO FOI POSSÍVEL",
            "NAO ENCONTRADO",
            "NÃO ENCONTRADO",
            "INVALIDO",
            "INVÁLIDO",
            "OBRIGATORIO",
            "OBRIGATÓRIO",
            "JA EXISTE",
            "JÁ EXISTE"
        ];

        return termosErro.some(t => msg.includes(textoLimpo(t)));
    }

    async function aguardarMensagemSucesso(timeout = 8000) {
        const inicio = Date.now();
        const tempoLimite = delayEtapa("confirmacao", timeout);

        while (Date.now() - inicio < tempoLimite) {
            if (existeMensagemSucessoNaTela()) {
                monitorAcao("OK", "Toast de sucesso detectado", "Mensagem do sistema", "Sistema confirmou cadastro");
                return true;
            }

            await sleep(300);
        }

        monitorAcao("AVISO", "Toast de sucesso não apareceu", "Mensagem do sistema", "Vai verificar pela lista");

        return false;
    }

    async function adicionarBancoUsuario(item) {
        const banco = item.banco;
        const usuario = item.usuario;
        const codigo = item.codigo || "";

        await atualizarStatusGlobal("Verificando associação", codigo, `${banco} -> ${usuario}`);

        monitorAcao("ACAO", "Iniciando associação", `${codigo} | ${banco} | ${usuario}`, "Verificando se já existe");

        if (usuarioJaExisteNaLista(banco, usuario)) {
            monitorAcao("OK", "Usuário já estava associado", `${banco} | ${usuario}`, "Pulando item");
            await registrarLog("JA_EXISTE", { ...item, acao: "PULADO_JA_EXISTE" }, "Usuário já estava associado");
            return;
        }

        await selecionarBanco(banco);
        await sleep(1000);

        await preencherUsuario(usuario);
        await sleep(1500);

        if (usuarioJaExisteNaLista(banco, usuario)) {
            monitorAcao("OK", "Usuário apareceu na lista antes do clique", `${banco} | ${usuario}`, "Pulando item");
            await registrarLog("JA_EXISTE", { ...item, acao: "PULADO_JA_EXISTE" }, "Usuário já estava associado");
            return;
        }

        try {
            await clicarAdicionar();
        } catch (erro) {
            monitorAcao("ERRO", "Erro ao clicar no botão +", `${banco} | ${usuario}`, erro.message);
            await registrarLog("ERRO", { ...item, acao: "ERRO_BOTAO_NAO_LIBEROU" }, erro.message);
            return;
        }

        let confirmou = false;

        const sucessoToast = await aguardarMensagemSucesso(8000);

        if (sucessoToast) {
            confirmou = true;
        }

        if (!confirmou) {
            for (let tentativas = 0; tentativas < 12; tentativas++) {
                if (usuarioJaExisteNaLista(banco, usuario)) {
                    confirmou = true;
                    monitorAcao("OK", "Associação confirmada pela lista", `${banco} | ${usuario}`, `Tentativa ${tentativas + 1}`);
                    break;
                }

                await sleep(700);
            }
        }

        if (confirmou) {
            await registrarLog("SUCESSO", { ...item, acao: "ADICIONADO" }, "Código digitador adicionado com sucesso");
        } else {
            monitorAcao("ERRO", "Não confirmou associação", `${banco} | ${usuario}`, "Toast/lista não confirmou");
            await registrarLog("AVISO", { ...item, acao: "AVISO_NAO_CONFIRMADO" }, "Clicou em adicionar, mas não conseguiu confirmar pelo toast nem pela lista");
        }
    }

    async function registrarLog(status, item, mensagem) {
        const dados = await chrome.storage.local.get(["associadorLog", "logsCSV"]);

        const log = dados.associadorLog || [];
        const logsCSV = dados.logsCSV || [];

        const registro = {
            data: new Date().toLocaleString(),
            status,
            acao: item.acao || status,
            statusCodigo: item.status || item.statusCodigo || "",
            statusBusca: item.statusBusca || "",
            codigo: item.codigo || "",
            nome: item.nome || "",
            banco: item.banco || "",
            usuario: item.usuario || "",
            mensagem,
            mensagemSistema: capturarMensagemSistema()
        };

        log.push(registro);
        logsCSV.push(registro);

        await chrome.storage.local.set({
            associadorLog: log,
            logsCSV
        });

        adicionarLogPainel(
            status,
            registro.codigo,
            registro.banco,
            registro.usuario,
            mensagem
        );

        monitorAcao(
            status === "ERRO" ? "ERRO" : "INFO",
            "Registro salvo no log",
            `${registro.codigo} | ${registro.banco} | ${registro.usuario}`,
            `${status}: ${mensagem}`
        );

        console.log("LOG:", registro);
    }

    async function finalizarCodigo() {
        await atualizarStatusGlobal("Código finalizado. Voltando para Início...");

        monitorAcao("ACAO", "Código finalizado", "Voltar para Início", "Indo para próximo código");

        await clicarInicio();

        await sleep(900);
    }

    async function iniciarLoop() {
        if (window.__ASSOCIADOR_LOOP_RODANDO__) {
            console.log("Loop já está rodando. Ignorando nova chamada.");
            return;
        }

        window.__ASSOCIADOR_LOOP_RODANDO__ = true;

        criarPainel();
        criarMonitorRobo();

        monitorAcao("INFO", "Robô iniciado", "iniciarLoop", "Monitor ativo");

        try {
            while (true) {
                const estado = await getEstado();

                window.__ASSOCIADOR_MODO_SIMULACAO__ = false;
                window.__ASSOCIADOR_ALIAS_BANCOS__ = estado.associadorBancoAliases || {};
                window.__ASSOCIADOR_DELAY_CONFIG__ = estado.associadorDelayConfig || {};

                if (!estado.associadorAtivo) {
                    await atualizarStatusGlobal("Robô inativo");
                    monitorAcao("INFO", "Robô inativo", "associadorAtivo", "Parando loop");
                    break;
                }

                if (estado.associadorPausado) {
                    await atualizarStatusGlobal("Robô pausado");
                    monitorAcao("INFO", "Robô pausado", "associadorPausado", "Loop pausado");
                    break;
                }

                const delay = Number(estado.associadorDelay || 1) * 1000;
                const grupos = estado.associadorGrupos || {};
                const codigos = estado.associadorCodigos || Object.keys(grupos);

                let indiceCodigo = Number(estado.associadorIndiceCodigo || 0);
                let indiceItem = Number(estado.associadorIndiceItem || 0);

                if (indiceCodigo >= codigos.length) {
                    await setEstado({
                        associadorAtivo: false,
                        associadorPausado: false,
                        associadorStatusTexto: "Associação concluída!",
                        associadorCodigoAtual: "",
                        associadorItemAtual: ""
                    });

                    atualizarPainel({
                        status: "Concluído",
                        codigo: "-",
                        item: "Planilha finalizada",
                        progresso: `${codigos.length} / ${codigos.length}`,
                        percentual: 100
                    });

                    adicionarLogPainel("SUCESSO", "-", "-", "-", "Associação concluída!");

                    monitorAcao("OK", "Planilha finalizada", `${codigos.length} / ${codigos.length}`, "Robô parado automaticamente");

                    break;
                }

                const codigo = codigos[indiceCodigo];
                const itens = grupos[codigo] || [];
                const nomeDoCodigo = itens[0]?.nome || "";

                const percentualCodigo = codigos.length
                    ? Math.round((indiceCodigo / codigos.length) * 100)
                    : 0;

                atualizarPainel({
                    status: "Processando código",
                    codigo,
                    item: `${indiceItem} / ${itens.length}`,
                    progresso: `${indiceCodigo} / ${codigos.length}`,
                    percentual: percentualCodigo
                });

                await setEstado({
                    associadorCodigoAtual: codigo,
                    associadorItemAtual: `${indiceItem} / ${itens.length}`,
                    associadorStatusTexto: "Processando código"
                });

                try {
                    monitorAcao("ACAO", "Processando código", codigo, `${indiceItem} / ${itens.length} itens`);

                    console.log("Processando código:", {
                        codigo,
                        nomeDoCodigo,
                        itens
                    });

                    await abrirAdministracaoUsuarios();
                    await sleep(delay);

                    const statusDoCodigo = itens[0]?.status || "";
                    const statusBusca = await pesquisarCodigoComStatus(codigo, statusDoCodigo);
                    await sleep(delayEtapa("busca", delay));

                    if (!statusBusca) {
                        throw new Error(`Código ${codigo} não encontrado na busca inicial nem em Inativo`);
                    }

                    await setEstado({
                        associadorItemAtual: `Encontrado em ${statusBusca}`
                    });

                    await abrirEdicaoDoCodigo(codigo, nomeDoCodigo);
                    await sleep(delayEtapa("edicao", delay));

                    await abrirAbaUsuariosBanco();
                    await sleep(delayEtapa("aba", delay));

                    for (let i = indiceItem; i < itens.length; i++) {
                        const atualizado = await getEstado();

                        if (atualizado.associadorPausado) {
                            await setEstado({
                                associadorIndiceCodigo: indiceCodigo,
                                associadorIndiceItem: i,
                                associadorStatusTexto: "Robô pausado",
                                associadorCodigoAtual: codigo,
                                associadorItemAtual: `${i} / ${itens.length}`
                            });

                            atualizarPainel({
                                status: "Pausado",
                                codigo,
                                item: `${i} / ${itens.length}`
                            });

                            monitorAcao("INFO", "Robô pausado durante código", codigo, `${i} / ${itens.length}`);

                            return;
                        }

                        const item = {
                            ...itens[i],
                            codigo,
                            statusBusca: typeof statusBusca !== "undefined" ? statusBusca : ""
                        };

                        atualizarPainel({
                            status: "Processando usuário",
                            codigo,
                            item: `${i + 1}/${itens.length} - ${item.banco} -> ${item.usuario}`,
                            progresso: `${indiceCodigo} / ${codigos.length}`,
                            percentual: percentualCodigo
                        });

                        await setEstado({
                            associadorCodigoAtual: codigo,
                            associadorItemAtual: `${i + 1}/${itens.length} - ${item.banco} -> ${item.usuario}`,
                            associadorStatusTexto: "Processando usuário"
                        });

                        monitorAcao("ACAO", "Processando usuário/banco", `${item.banco} | ${item.usuario}`, `${i + 1}/${itens.length}`);

                        try {
                            await adicionarBancoUsuario(item);
                        } catch (erroItem) {
                            monitorAcao("ERRO", "Erro no item", `${item.banco} | ${item.usuario}`, erroItem.message);
                            await registrarLog("ERRO", item, erroItem.message);
                        }

                        await setEstado({
                            associadorIndiceCodigo: indiceCodigo,
                            associadorIndiceItem: i + 1
                        });

                        await sleep(delay);
                    }

                    await setEstado({
                        associadorIndiceCodigo: indiceCodigo + 1,
                        associadorIndiceItem: 0,
                        associadorCodigoAtual: codigo,
                        associadorItemAtual: "Código concluído",
                        associadorStatusTexto: "Finalizando código"
                    });

                    await finalizarCodigo();

                    await sleep(delay);

                } catch (erroCodigo) {
                    console.error(erroCodigo);

                    monitorAcao("ERRO", "Erro no código", codigo, erroCodigo.message);

                    await registrarLog(
                        "ERRO",
                        {
                            codigo,
                            nome: nomeDoCodigo,
                            banco: "",
                            usuario: ""
                        },
                        erroCodigo.message
                    );

                    await setEstado({
                        associadorIndiceCodigo: indiceCodigo + 1,
                        associadorIndiceItem: 0,
                        associadorStatusTexto: "Erro no código. Indo para o próximo.",
                        associadorCodigoAtual: codigo,
                        associadorItemAtual: erroCodigo.message
                    });

                    try {
                        await clicarInicio();
                    } catch (e) {
                        monitorAcao("ERRO", "Não conseguiu voltar para Início", codigo, e.message);
                        console.warn("Não conseguiu voltar para início após erro:", e);
                    }

                    await sleep(delay);
                }
            }
        } finally {
            window.__ASSOCIADOR_LOOP_RODANDO__ = false;
        }
    }
}