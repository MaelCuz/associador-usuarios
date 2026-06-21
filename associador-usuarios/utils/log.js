export async function salvarLogCSV(registro) {

    const dados = await chrome.storage.local.get(["logsCSV"]);

    const logs = dados.logsCSV || [];

    logs.push({
        data: new Date().toLocaleString(),
        codigo: registro.codigo || "",
        nome: registro.nome || "",
        banco: registro.banco || "",
        usuario: registro.usuario || "",
        status: registro.status || "",
        mensagem: registro.mensagem || ""
    });

    await chrome.storage.local.set({
        logsCSV: logs
    });
}