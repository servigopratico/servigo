console.log("TESTE DIRETO DO ARQUIVO APP.JS");
console.log("APP.JS ATUALIZADO FOI CARREGADO");
const SUPABASE_URL = "https://gotjhovwzkbxdkrpbfcw.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_gC_SCy0teZKtW6TBbmxDCA_NdG5J1Uc";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

// Regras oficiais para documentos enviados ao bucket privado.
const TAMANHO_MAXIMO_DOCUMENTO = 5 * 1024 * 1024; // 5 MB
const TIPOS_DOCUMENTO_PERMITIDOS = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png"
};
const ACCEPT_DOCUMENTOS = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

function configurarCamposDeDocumento() {
    ["cadDocumento", "cadComprovante"].forEach(function(id) {
        const campo = document.getElementById(id);
        if (!campo) return;

        campo.setAttribute("accept", ACCEPT_DOCUMENTOS);

        // Valida imediatamente quando o usuário seleciona um arquivo.
        // Se for inválido, limpa o campo para impedir o envio acidental.
        campo.onchange = function() {
            const arquivo = campo.files && campo.files[0];
            const descricao = id === "cadDocumento"
                ? "Documento de identificação"
                : "Comprovante de residência";

            if (!validarArquivoDocumento(arquivo, descricao)) {
                campo.value = "";
            }
        };
    });
}

function validarArquivoDocumento(arquivo, descricao) {
    if (!arquivo) return true;

    const extensao = (arquivo.name.split(".").pop() || "").toLowerCase();
    const mimeEsperado = TIPOS_DOCUMENTO_PERMITIDOS[extensao];

    if (!mimeEsperado) {
        alert(descricao + ": formato não permitido. Envie JPG, JPEG, PNG ou PDF.");
        return false;
    }

    // Alguns navegadores podem deixar file.type vazio; nesse caso a extensão é validada.
    if (arquivo.type && arquivo.type !== mimeEsperado) {
        alert(descricao + ": o tipo do arquivo não corresponde à extensão. Selecione outro arquivo.");
        return false;
    }

    if (arquivo.size > TAMANHO_MAXIMO_DOCUMENTO) {
        alert(descricao + ": o arquivo ultrapassa o limite de 5 MB.");
        return false;
    }

    return true;
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", configurarCamposDeDocumento);
} else {
    configurarCamposDeDocumento();
}

var servicoAtual = null;

window.atualizarBotoesServico = function(status) {
    console.log("Atualizando botões. Status:", status);

    var btnAceitar = document.getElementById("btnAceitar");
    var btnIniciar = document.getElementById("btnIniciar");
    var btnFinalizar = document.getElementById("btnFinalizar");

    if (btnAceitar) {
        btnAceitar.style.display =
            status === "Aguardando aceite" ? "block" : "none";
    }

    if (btnIniciar) {
        btnIniciar.style.display =
            status === "Aceito" ? "block" : "none";
    }

    if (btnFinalizar) {
        btnFinalizar.style.display =
            status === "Em andamento" ? "block" : "none";
    }
};

supabaseClient.auth.getSession().then(function(resultado) {
    console.log("Sessão atual:", resultado.data.session);
});

console.log("CHEGUEI ANTES DA FUNÇÃO ABRIR");



// ===== FUNÇÕES RECUPERADAS DA VERSÃO ANTERIOR =====
var mapa = null;

async function obterEmpresaLogada() {

    const {
        data: { user },
        error: erroUsuario
    } = await supabaseClient.auth.getUser();

    if (erroUsuario || !user) {
        console.error("Usuário não autenticado:", erroUsuario);
        return null;
    }

    const { data: empresa, error: erroEmpresa } =
        await supabaseClient
            .from("empresas")
            .select("id")
            .eq("usuario_id", user.id)
            .maybeSingle();

    if (erroEmpresa) {
      console.error("ERRO COMPLETO EMPRESA:", JSON.stringify(erroEmpresa, null, 2));
    }

    console.log("✅ Empresa logada:", empresa);

    return empresa;
}

function inicializarMapa() {
    var elemento = document.getElementById("map");

    if (!elemento || typeof L === "undefined") {
        console.error("Mapa ou Leaflet não disponível.");
        return;
    }

    if (mapa) {
        mapa.invalidateSize();
        return;
    }

    mapa = L.map(elemento).setView(
        [-23.5505, -46.6333],
        11
    );

    L.tileLayer(
        "https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=ifOIDxQkpaUlCvEXiSa4",
        {
            attribution:
                '&copy; <a href="https://www.maptiler.com/">MapTiler</a> &copy; OpenStreetMap contributors',
            maxZoom: 19
        }
    ).addTo(mapa);
}


async function carregarServicosNoMapa() {
    console.log("Carregando serviços no mapa...");

    const { data: servicos, error } = await supabaseClient
        .from("servicos")
        .select(`
            id,
            numero,
            endereco_coleta,
            endereco_entrega,
            latitude_coleta,
            longitude_coleta,
            status_id
        `)
        .not("status_id", "in", "(4,5)");

    if (error) {
        console.error("Erro ao carregar serviços para o mapa:", error);
        return;
    }

    console.log("Serviços encontrados para o mapa:", servicos);

    for (const servico of servicos) {
        if (!servico.endereco_coleta) continue;

        if (
            servico.latitude_coleta != null &&
            servico.longitude_coleta != null
        ) {
           L.marker([
    Number(servico.latitude_coleta),
    Number(servico.longitude_coleta)
])
.addTo(mapa)
.bindPopup("Serviço #" + servico.numero)
.bindTooltip("#" + servico.numero, {
    permanent: true,
    direction: "top"
});

            continue;
        }

        try {
            const endereco = servico.endereco_coleta.trim();
            const cepEncontrado = endereco.match(/\b\d{5}-?\d{3}\b/);

            const enderecoLimpo = endereco
                .replace(/\bCEP\b/gi, "")
                .replace(/\d{5}-?\d{3}/g, "")
                .replace(/\s+/g, " ")
                .trim();

            const consultas = [
                {
                    q: endereco + ", Brasil",
                    countrycodes: "br"
                }
            ];

            if (cepEncontrado) {
                consultas.push({
                    street: enderecoLimpo,
                    postalcode: cepEncontrado[0],
                    country: "Brasil"
                });
            }

            let resultados = [];

            for (let i = 0; i < consultas.length; i++) {
                if (i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 1100));
                }

                const parametros = new URLSearchParams({
                    ...consultas[i],
                    format: "jsonv2",
                    limit: "1"
                });

                const url =
                    "https://nominatim.openstreetmap.org/search?" +
                    parametros.toString();

                const resposta = await fetch(url);

                if (!resposta.ok) {
                    console.error("Erro na consulta ao mapa:", resposta.status);
                    continue;
                }

                resultados = await resposta.json();

                if (resultados.length > 0) break;
            }

            if (!resultados.length) {
                console.warn(
                    "Endereço não localizado:",
                    servico.endereco_coleta
                );
                continue;
            }

            const latitude = Number(resultados[0].lat);
            const longitude = Number(resultados[0].lon);

            L.marker([latitude, longitude])
                .addTo(mapa)
                .bindPopup(
                    "<strong>Serviço #" + servico.numero + "</strong>" +
                    "<br><br><strong>Coleta:</strong> " +
                    (servico.endereco_coleta || "Não informado") +
                    "<br><br><strong>Entrega:</strong> " +
                    (servico.endereco_entrega || "Não informado")
                )
                .bindTooltip("#" + servico.numero, {
                    permanent: true,
                    direction: "top"
                });    

            const { data: usuarioSessao } = await supabaseClient.auth.getUser();

console.log(
    "ID da conta conectada:",
    usuarioSessao.user?.id
);

            const { error: erroAtualizacao } = await supabaseClient
                .from("servicos")
                .update({
                    latitude_coleta: latitude,
                    longitude_coleta: longitude
                })
                .eq("id", servico.id);

            if (erroAtualizacao) {
                console.error("Erro ao salvar coordenadas:", erroAtualizacao);
            } else {
                console.log(
                    "Coordenadas salvas para o serviço:",
                    servico.numero
                );
            }

        } catch (erro) {
            console.error(
                "Erro ao localizar endereço:",
                servico.endereco_coleta,
                erro
            );
        }
    }
}

function abrir(tela) {
    document.querySelectorAll(".tela").forEach(function(item) {
        item.classList.remove("ativa");
    });

    const destino = document.getElementById(tela);
    if (destino) {
        destino.classList.add("ativa");
    }

    if (tela === "empresa") {
        atualizarEmpresa();
       onclick="carregarListaEntregadoresAprovadosAdmin()"
    }

    if (tela === "painelEntregador") {
        verificarAcessoEntregador();
    }

    if (tela === "cadastroEntregador") {
    carregarDadosCadastroEntregador();
}
    
    if (tela === "admin") {
        carregarCadastrosPendentes();
        carregarPagamentosPendentes();
    }

    if (tela === "mapa") {
        console.log("Mapa aberto");

        if (typeof L === "undefined") {
            console.error("Leaflet não foi carregado.");
            alert("O mapa não foi carregado. Confira a conexão com a internet.");
            return;
        }

        inicializarMapa();

        if (!mapa) {
            console.error("Não foi possível inicializar o mapa.");
            return;
        }

        setTimeout(async function() {
            mapa.invalidateSize();
            await carregarServicosNoMapa();
        }, 300);
    }
}

window.abrir = abrir;

async function criarServico(event) {
    event.preventDefault();

    try {
        // 1. Identificar a empresa logada
        const empresa = await obterEmpresaLogada();

        if (!empresa || !empresa.id) {
            alert("Faça login na empresa antes de criar um serviço.");
            return;
        }

        // 2. Ler o entregador aprovado selecionado (ou deixar sem atribuição)
        const entregadorSelecionado =
            document.getElementById("entregadorSelecionado").value;
        let entregadorId = null;
        let nomeEntregador = "Aguardando entregador";

        if (entregadorSelecionado) {
            const { data: entregador, error: erroEntregador } = await supabaseClient
                .from("entregadores")
                .select("id,nome")
                .eq("id", entregadorSelecionado)
                .eq("status_aprovacao", "aprovado")
                .maybeSingle();

            if (erroEntregador || !entregador) {
                console.error("Erro ao buscar entregador aprovado:", erroEntregador);
                alert("O entregador selecionado não está disponível ou não foi aprovado.");
                return;
            }
            entregadorId = entregador.id;
            nomeEntregador = entregador.nome;
        }

        // 3. Garantir um número de serviço único para esta empresa.
        const campoNumero = document.getElementById("numero");
        let numeroServico = campoNumero ? campoNumero.value.trim() : "";

        // Consultar os números já usados por esta empresa.
        const { data: servicosExistentes, error: erroNumeros } = await supabaseClient
            .from("servicos")
            .select("numero")
            .eq("empresa_id", empresa.id);

        if (erroNumeros) {
            console.error("Erro ao verificar números existentes:", erroNumeros);
            alert("Não foi possível verificar os números dos serviços. Tente novamente.");
            return;
        }

        const numerosUsados = (servicosExistentes || [])
            .map(item => String(item.numero || "").trim())
            .filter(Boolean);

        if (!numeroServico) {
            // Se o campo estiver vazio, gerar o próximo número após o maior número inteiro existente.
            const numerosNumericos = numerosUsados
                .map(valor => Number(valor))
                .filter(valor => Number.isSafeInteger(valor) && valor > 0);
            numeroServico = String(Math.max(1000, ...numerosNumericos) + 1);
            if (campoNumero) campoNumero.value = numeroServico;
        } else if (numerosUsados.includes(numeroServico)) {
            alert("O número " + numeroServico + " já existe para esta empresa. Escolha outro número para evitar duplicidade.");
            if (campoNumero) {
                campoNumero.focus();
                                campoNumero.select();
            }
            return;
        }

        // 4. Preparar os dados do serviço
        const novoServico = {
            empresa_id: empresa.id,
            valor: Number(document.getElementById("valor").value),
            entregador_id: entregadorId,
            status_id: 1,
            descricao: "Serviço nº " + numeroServico,
            numero: numeroServico,
            endereco_coleta:
                document.getElementById("coleta").value.trim(),
            endereco_entrega:
                document.getElementById("destino").value.trim(),
            destinatario:
                document.getElementById("destinatario").value.trim(),
            observacoes:
                document.getElementById("observacoes").value.trim()
        };

        // 4. Gravar no Supabase
const { data, error } = await supabaseClient
    .from("servicos")
    .insert(novoServico)
    .select("id")
    .single();
        if (error) {
            console.error("Erro ao salvar serviço:", error);
            alert("Não foi possível salvar o serviço: " + error.message);
            return;
        }

        // 5. Atualizar a visualização local
        servicoAtual = {
            id: data.id,
            numero: novoServico.numero,
            valor: novoServico.valor,
            coleta: novoServico.endereco_coleta,
            destino: novoServico.endereco_entrega,
            destinatario: novoServico.destinatario,
            entregador: nomeEntregador,
            observacoes: novoServico.observacoes,
            status: "Aguardando aceite"
        };

        atualizarServico();
        atualizarEmpresa();

        // 6. Confirmar o cadastro
        alert("Serviço criado e salvo no Supabase com sucesso!");

        abrir("empresa");

    } catch (erro) {
        console.error("Erro inesperado:", erro);
        alert("Ocorreu um erro ao criar o serviço.");
    }
}

function atualizarServico() {

    if (!servicoAtual) {
        return;
    }

    var servico =
        document.getElementById("servico");

    if (!servico) {
        return;
    }

    servico.innerHTML =

        "<strong>📦 Serviço #" +
        servicoAtual.numero +
        "</strong><br><br>" +

        "📍 <strong>Coleta:</strong> " +
        servicoAtual.coleta +
        "<br>" +

        "📍 <strong>Destino:</strong> " +
        servicoAtual.destino +
        "<br>" +
        
        "💰 <strong>Valor do serviço:</strong> R$ " +
Number(servicoAtual.valor || 0).toFixed(2).replace(".", ",") +
"<br>" +

        "👤 <strong>Destinatário:</strong> " +
        servicoAtual.destinatario +
        "<br>" +

        "🛵 <strong>Entregador:</strong> " +
        servicoAtual.entregador +
        "<br><br>" +

        "📌 <strong>Status:</strong> " +
        servicoAtual.status;
    if (servicoAtual.observacoes) {

        servico.innerHTML +=
            "<br><br>📝 <strong>Observações:</strong> " +
            servicoAtual.observacoes;
    }

    atualizarBotoesServico(servicoAtual.status);
}

function atualizarBotoesServico(status) {
    console.log("Atualizando botões. Status:", status);

    var btnAceitar = document.getElementById("btnAceitar");
    var btnIniciar = document.getElementById("btnIniciar");
    var btnFinalizar = document.getElementById("btnFinalizar");

    if (btnAceitar) {
        btnAceitar.style.display =
            status === "Aguardando aceite" ? "block" : "none";
    }

    if (btnIniciar) {
        btnIniciar.style.display =
            status === "Aceito" ? "block" : "none";
    }

    if (btnFinalizar) {
        btnFinalizar.style.display =
            status === "Em andamento" ? "block" : "none";
    }
}
async function atualizarStatusServico(novoStatusId, textoStatus) {
    if (!servicoAtual || !servicoAtual.id) {
        alert("Serviço sem ID do Supabase. Crie ou carregue o serviço novamente.");
        return false;
    }

    const { error } = await supabaseClient
        .from("servicos")
        .update({ status_id: novoStatusId })
        .eq("id", servicoAtual.id);

    if (error) {
        console.error("Erro ao atualizar status:", error);
        alert("Não foi possível atualizar o serviço: " + error.message);
        return false;
    }

    servicoAtual.status = textoStatus;
salvarServico();

atualizarServico();
atualizarBotoesServico(servicoAtual.status);

await atualizarEmpresa();

return true;
}

async function aceitar() {
    carregarServico();

    if (!servicoAtual) {
        alert("Nenhum serviço disponível.");
        return;
    }

    if (servicoAtual.status !== "Aguardando aceite") {
        alert("Este serviço já está como: " + servicoAtual.status);
        return;
    }

    const sucesso = await atualizarStatusServico(2, "Aceito");

    if (sucesso) {
        alert("✅ Serviço aceito e atualizado no Supabase!");
    }
}

async function iniciar() {
    carregarServico();

    if (!servicoAtual) {
        alert("Nenhum serviço disponível.");
        return;
    }

    if (servicoAtual.status !== "Aceito") {
        alert("Primeiro é necessário aceitar o serviço.");
        return;
    }

    const sucesso = await atualizarStatusServico(3, "Em andamento");

    if (sucesso) {
        alert("▶️ Serviço iniciado e atualizado no Supabase!");
    }
}

async function finalizar() {
    carregarServico();

    if (!servicoAtual) {
        alert("Nenhum serviço disponível.");
        return;
    }

    if (servicoAtual.status !== "Em andamento") {
        alert("O serviço precisa estar em andamento para ser finalizado.");
        return;
    }

    const sucesso = await atualizarStatusServico(4, "Concluído");

    if (sucesso) {
        alert("🏁 Serviço concluído e atualizado no Supabase!");
    }
}


async function atualizarEmpresa() {
    const ativos = document.getElementById("ativos");
    const concluidos = document.getElementById("concluidos");
    const listaServicos = document.getElementById("listaServicos");

    if (ativos) ativos.textContent = "...";
    if (concluidos) concluidos.textContent = "...";

    if (listaServicos) {
        listaServicos.textContent = "Carregando serviços...";
    }

    try {
        const empresa = await obterEmpresaLogada();

        if (!empresa || !empresa.id) {
            throw new Error("Empresa não encontrada.");
        }

        // Buscar os serviços da empresa no Supabase
        const { data: lista, error } = await supabaseClient
            .from("servicos")
            .select(`
                id,
                numero,
                descricao,
                endereco_coleta,
                endereco_entrega,
                destinatario,
                observacoes,
                status_id,
                entregador_id,
                created_at
            `)
            .eq("empresa_id", empresa.id)
            .order("created_at", { ascending: false });

        if (error) {
            throw error;
        }

        const servicos = lista || [];

        // Contar serviços ativos e concluídos
        const totalConcluidos = servicos.filter(
            servico => Number(servico.status_id) === 4
        ).length;

        const totalAtivos = servicos.filter(
            servico =>
                Number(servico.status_id) !== 4 &&
                Number(servico.status_id) !== 5
        ).length;

        if (ativos) ativos.textContent = totalAtivos;
        if (concluidos) concluidos.textContent = totalConcluidos;

        // Buscar nomes dos entregadores
        const { data: entregadores, error: erroEntregadores } =
            await supabaseClient
                .from("entregadores")
                .select("id, nome");

const totalEntregadores = (entregadores || []).length;

const elementoEntregadores =
    document.getElementById("totalEntregadores");

if (elementoEntregadores) {
    elementoEntregadores.textContent = totalEntregadores;
}

        if (erroEntregadores) {
            console.error("Erro ao buscar entregadores:", erroEntregadores);
        }

        const nomesEntregadores = {};

        (entregadores || []).forEach(entregador => {
            nomesEntregadores[entregador.id] = entregador.nome;
        });

        // Mostrar a lista de serviços no painel
        if (listaServicos) {
            listaServicos.innerHTML = "";

            if (servicos.length === 0) {
                listaServicos.textContent = "Nenhum serviço cadastrado.";
            }

            servicos.forEach(servico => {
                const cartao = document.createElement("div");
                cartao.className = "servico-item";

                const titulo = document.createElement("h4");
                titulo.textContent =
                    "📦 Serviço #" + (servico.numero || "Sem número");

                const coleta = document.createElement("p");
                coleta.textContent =
                    "📍 Coleta: " + (servico.endereco_coleta || "-");

                const destino = document.createElement("p");
                destino.textContent =
                    "📍 Destino: " + (servico.endereco_entrega || "-");

                const destinatario = document.createElement("p");
                destinatario.textContent =
                    "👤 Destinatário: " + (servico.destinatario || "-");

                const entregador = document.createElement("p");
                entregador.textContent =
                                        "🛵 Entregador: " +
                    (nomesEntregadores[servico.entregador_id] ||
                     "Não identificado");

                const statusNomes = {
                    1: "Aguardando aceite",
                    2: "Aceito",
                    3: "Em andamento",
                    4: "Concluído",
                    5: "Cancelado"
                };

                const status = document.createElement("p");
                status.textContent =
                    "📌 Status: " +
                    (statusNomes[Number(servico.status_id)] ||
                     "Desconhecido");

                cartao.appendChild(titulo);
                cartao.appendChild(coleta);
                cartao.appendChild(destino);
                cartao.appendChild(destinatario);
                cartao.appendChild(entregador);
                cartao.appendChild(status);

                if (servico.observacoes) {
                    const observacoes = document.createElement("p");
                    observacoes.textContent =
                        "📝 Observações: " + servico.observacoes;
                    cartao.appendChild(observacoes);
                }

                listaServicos.appendChild(cartao);
            });
        }

        console.log("Serviços carregados:", servicos);

    } catch (erro) {
        console.error("Erro ao atualizar painel da empresa:", erro);

        if (ativos) ativos.textContent = "Erro";
        if (concluidos) concluidos.textContent = "Erro";

        if (listaServicos) {
            listaServicos.textContent =
                "Não foi possível carregar os serviços.";
        }
    }
}
async function testarSupabase() {
    const { data, error } = await supabaseClient
        .from("status_servicos")
        .select("id, nome")
        .order("id");

    if (error) {
        console.error("Erro ao conectar ao Supabase:", error);
        alert("❌ Erro na conexão com o Supabase. Veja o Console.");
        return;
    }

    console.log("✅ Supabase conectado!");
    console.log("Status encontrados:", data);

    alert(
        "✅ Supabase conectado com sucesso!\n\n" +
        "Status encontrados: " + data.length
    );
}


async function loginEmpresa(event) {

    event.preventDefault();

    var email = document.getElementById("emailEmpresa").value;
    var senha = document.getElementById("senhaEmpresa").value;

    var resultado = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: senha
    });

    if (resultado.error) {
        console.error(resultado.error);
        alert("Erro ao entrar: " + resultado.error.message);
        return;
    }

    alert("✅ Login realizado com sucesso!");

    // Sempre abre o painel da empresa.
    abrir("empresa");
}

async function loginAdministrador(event) {

    event.preventDefault();

    const email = document.getElementById("emailAdmin").value;
    const senha = document.getElementById("senhaAdmin").value;

    const resultado = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: senha
    });

    if (resultado.error) {
        console.error("Erro no login administrativo:", resultado.error);
        alert("Erro ao entrar: " + resultado.error.message);
        return;
    }

    const { data: admin, error: erroAdmin } = await supabaseClient
        .from("administradores")
        .select("usuario_id")
        .eq("usuario_id", resultado.data.user.id)
        .maybeSingle();

    if (erroAdmin) {
        console.error("Erro ao verificar administrador:", erroAdmin);
        alert("Não foi possível verificar a autorização administrativa.");
        return;
    }

    if (!admin) {
        alert("Esta conta não tem permissão de administrador.");
        await supabaseClient.auth.signOut();
        abrir("inicio");
        return;
    }

    alert("✅ Acesso administrativo autorizado!");
    abrir("admin");
}

/* ===== MÓDULO DE CADASTRO, LOGIN E APROVAÇÃO DE ENTREGADORES ===== */

function valorCampo(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
}

function mostrarMensagem(texto) {
    console.log("DADOS PRIVADOS RECEBIDOS PELO ADMIN:", data);
    alert(texto);
}

    // ===== CARREGAR DADOS DO ENTREGADOR JÁ CADASTRADO =====
async function carregarDadosCadastroEntregador() {
    try {
        const { data: sessao, error: erroSessao } =
            await supabaseClient.auth.getSession();

        if (erroSessao) throw erroSessao;

        if (!sessao.session) {
            return;
        }

        const usuario = sessao.session.user;

        const { data: cadastro, error: erroCadastro } =
            await supabaseClient
                .from("entregadores")
                .select("id,nome,email,telefone,veiculo,placa,cpf")
                .eq("usuario_id", usuario.id)
                .maybeSingle();

        if (erroCadastro) throw erroCadastro;

        // Preenche o e-mail da conta conectada.
        const campoEmail = document.getElementById("cadEmail");
        if (campoEmail) {
            campoEmail.value = usuario.email || "";
        }

        if (!cadastro) {
            return;
        }

        // Preenche os dados básicos do entregador.
        const campos = {
            cadNome: cadastro.nome,
            cadEmail: cadastro.email || usuario.email,
            cadTelefone: cadastro.telefone,
            cadVeiculo: cadastro.veiculo,
            cadPlaca: cadastro.placa,
            cadCpf: cadastro.cpf
        };

        Object.keys(campos).forEach(function(id) {
            const campo = document.getElementById(id);

            if (campo && campos[id] != null) {
                campo.value = campos[id];
            }
        });

        // Busca os dados privados já salvos.
        const { data: privado, error: erroPrivado } =
            await supabaseClient
                .from("dados_privados_entregadores")
                .select("cpf,cep,logradouro,numero_endereco,complemento,bairro,cidade,uf,banco,agencia,conta,tipo_conta,chave_pix")
                .eq("entregador_id", cadastro.id)
                .maybeSingle();

        if (erroPrivado) throw erroPrivado;

        if (privado) {
            const camposPrivados = {
                cadCpf: privado.cpf,
                cadCep: privado.cep,
                cadLogradouro: privado.logradouro,
                cadNumero: privado.numero_endereco,
                cadComplemento: privado.complemento,
                cadBairro: privado.bairro,
                cadCidade: privado.cidade,
                cadUf: privado.uf,
                cadBanco: privado.banco,
                cadAgencia: privado.agencia,
                cadConta: privado.conta,
                cadTipoConta: privado.tipo_conta,
                cadPix: privado.chave_pix
            };

            Object.keys(camposPrivados).forEach(function(id) {
                const campo = document.getElementById(id);

                if (campo && camposPrivados[id] != null) {
                    campo.value = camposPrivados[id];
                }
            });
        }

        console.log("Dados existentes do entregador carregados.");

    } catch (erro) {
        console.error("Erro ao carregar cadastro do entregador:", erro);
        alert("Não foi possível carregar os dados existentes: " + erro.message);
    }
}
    async function cadastrarEntregador(event) {
    event.preventDefault();

    const email = valorCampo("cadEmail");
    const senha = valorCampo("cadSenha");
    const nome = valorCampo("cadNome");
    const telefone = valorCampo("cadTelefone");
    const veiculo = valorCampo("cadVeiculo");
    const placa = valorCampo("cadPlaca");

    const campoDocumento = document.getElementById("cadDocumento");
    const campoComprovante = document.getElementById("cadComprovante");
    const arquivoDocumento = campoDocumento && campoDocumento.files[0];
    const arquivoResidencia = campoComprovante && campoComprovante.files[0];

    // Valida os arquivos antes de criar conta, perfil ou enviar qualquer documento.
    configurarCamposDeDocumento();
    if (!validarArquivoDocumento(arquivoDocumento, "Documento de identificação")) {
        return;
    }
    if (!validarArquivoDocumento(arquivoResidencia, "Comprovante de residência")) {
        return;
    }

        try {
const { data: sessaoDocumento } =
    await supabaseClient.auth.getSession();

const usuarioDocumento = sessaoDocumento.session
    ? sessaoDocumento.session.user
    : null;

let documentosJaCadastrados = false;

if (usuarioDocumento) {
    const { data: perfilDocumento } = await supabaseClient
        .from("entregadores")
        .select("id")
        .eq("usuario_id", usuarioDocumento.id)
        .maybeSingle();

    if (perfilDocumento) {
        const { data: dadosDocumento } = await supabaseClient
            .from("dados_privados_entregadores")
            .select("documento_path,comprovante_residencia_path")
            .eq("entregador_id", perfilDocumento.id)
            .maybeSingle();

        documentosJaCadastrados = !!(
            dadosDocumento &&
            dadosDocumento.documento_path &&
            dadosDocumento.comprovante_residencia_path
        );
    }
}

if ((!arquivoDocumento || !arquivoResidencia) &&
    !documentosJaCadastrados) {
    alert("Envie o documento de identificação e o comprovante de residência.");
    return;
}

        const { data: sessaoAtual, error: erroSessao } =
            await supabaseClient.auth.getSession();
        if (erroSessao) throw erroSessao;

        let usuarioCriado = sessaoAtual.session ? sessaoAtual.session.user : null;

        if (!usuarioCriado) {
            if (senha.length < 6) {
                alert("A senha deve ter pelo menos 6 caracteres.");
                return;
            }

            if (!email) {
                alert("Informe o e-mail para criar sua conta.");
                return;
            }

            const { data, error } = await supabaseClient.auth.signUp({
                email: email,
                password: senha,
                options: {
                    emailRedirectTo: "https://servigopratico.github.io/servigo/"
                }
            });
            if (error) throw error;

            usuarioCriado = data.user;
            if (!usuarioCriado) {
                throw new Error("O Supabase não retornou o usuário.");
            }

            if (!data.session) {
                alert(
                    "Sua conta foi criada. Confirme o e-mail e entre no ServiGo. " +
                    "Depois, abra novamente o cadastro para enviar seus dados e documentos."
                );
                abrir("loginEntregador");
                return;
            }
        } else if (email && (usuarioCriado.email || "").toLowerCase() !== email.toLowerCase()) {
            alert("O e-mail informado não corresponde à conta conectada. Use o e-mail da conta que está conectada.");
            return;
        }

        // Reutiliza o perfil existente; cria um novo somente quando ainda não existe.
        const { data: cadastroExistente, error: erroBuscaCadastro } = await supabaseClient
            .from("entregadores")
            .select("id")
            .eq("usuario_id", usuarioCriado.id)
            .maybeSingle();
        if (erroBuscaCadastro) throw erroBuscaCadastro;

        let entregadorId;
        if (cadastroExistente) {
            entregadorId = cadastroExistente.id;
        } else {
            const { data: novoCadastro, error: erroCadastro } = await supabaseClient
                .from("entregadores")
                .insert({
                    usuario_id: usuarioCriado.id,
                    nome: nome,
                    email: email || usuarioCriado.email,
                    telefone: telefone,
                    veiculo: veiculo,
                    placa: placa,
                    disponivel: false
                })
                .select("id")
                .single();
            if (erroCadastro) throw erroCadastro;
            entregadorId = novoCadastro.id;
        }

        // Reaproveita documentos existentes e envia somente os novos.
const { data: privadoAnterior, error: erroPrivadoAnterior } =
    await supabaseClient
        .from("dados_privados_entregadores")
        .select("documento_path,comprovante_residencia_path")
        .eq("entregador_id", entregadorId)
        .maybeSingle();

if (erroPrivadoAnterior) throw erroPrivadoAnterior;

let caminhoDoc = privadoAnterior
    ? privadoAnterior.documento_path
    : null;

let caminhoComp = privadoAnterior
    ? privadoAnterior.comprovante_residencia_path
    : null;

const pasta = usuarioCriado.id;
const identificador = Date.now();

if (arquivoDocumento) {
    const nomeDoc = identificador + "_" +
        arquivoDocumento.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    caminhoDoc = pasta + "/" + nomeDoc;

    const { error } = await supabaseClient.storage
        .from("documentos-entregadores")
        .upload(caminhoDoc, arquivoDocumento, { upsert: false });

    if (error) throw error;
}

if (arquivoResidencia) {
    const nomeComp = identificador + "_residencia_" +
        arquivoResidencia.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    caminhoComp = pasta + "/" + nomeComp;

    const { error } = await supabaseClient.storage
        .from("documentos-entregadores")
        .upload(caminhoComp, arquivoResidencia, { upsert: false });

    if (error) throw error;
}

if (!caminhoDoc || !caminhoComp) {
    alert("Envie os documentos que ainda não estão cadastrados.");
    return;
}
 
        const dadosPrivados = {
            entregador_id: entregadorId,
            cpf: valorCampo("cadCpf"),
            cep: valorCampo("cadCep"),
            logradouro: valorCampo("cadLogradouro"),
            numero_endereco: valorCampo("cadNumero"),
            complemento: valorCampo("cadComplemento"),
            bairro: valorCampo("cadBairro"),
            cidade: valorCampo("cadCidade"),
            uf: valorCampo("cadUf").toUpperCase(),
            banco: valorCampo("cadBanco"),
            agencia: valorCampo("cadAgencia"),
            conta: valorCampo("cadConta"),
            tipo_conta: valorCampo("cadTipoConta"),
            chave_pix: valorCampo("cadPix"),
            documento_path: caminhoDoc,
            comprovante_residencia_path: caminhoComp
        };

        const { data: privadoExistente, error: erroBuscaPrivado } = await supabaseClient
            .from("dados_privados_entregadores")
            .select("entregador_id")
            .eq("entregador_id", entregadorId)
            .maybeSingle();
        if (erroBuscaPrivado) throw erroBuscaPrivado;

        if (privadoExistente) {
            const { error: erroAtualizacao } = await supabaseClient
                .from("dados_privados_entregadores")
                .update(dadosPrivados)
                .eq("entregador_id", entregadorId);
            if (erroAtualizacao) throw erroAtualizacao;
        } else {
            const { error: erroPrivado } = await supabaseClient
                .from("dados_privados_entregadores")
                .insert(dadosPrivados);
            if (erroPrivado) throw erroPrivado;
        }

        const formulario = document.getElementById("formCadastroEntregador");
        if (formulario) formulario.reset();
        alert("Dados e documentos enviados com sucesso! O cadastro existente foi preservado.");
        abrir("painelEntregador");

    } catch (erro) {
        console.error("Erro no cadastro do entregador:", erro);
        alert("Não foi possível concluir o envio: " + (erro.message || "erro desconhecido") +
            "\n\nConfira o Console se o problema continuar.");
    }
}

async function loginEntregador(event) {
    event.preventDefault();
    const email = valorCampo("loginEntEmail");
    const senha = valorCampo("loginEntSenha");
    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: senha
    });
    if (error) {
        alert("Não foi possível entrar: " + error.message);
        return;
    }

    const { data: admin, error: erroAdmin } = await supabaseClient
        .from("administradores")
        .select("usuario_id")
        .eq("usuario_id", data.user.id)
        .maybeSingle();

    if (!erroAdmin && admin) {
        abrir("admin");
        return;
    }
    abrir("painelEntregador");
}


async function verificarAcessoEntregador() {
    const { data: sessao } = await supabaseClient.auth.getSession();

    if (!sessao.session) {
        alert("Entre com seu e-mail e senha para acessar o painel do entregador.");
        abrir("loginEntregador");
        return;
    }

    const { data: perfil, error } = await supabaseClient
        .from("entregadores")
        .select("id,nome,status_aprovacao,motivo_rejeicao")
        .eq("usuario_id", sessao.session.user.id)
            .maybeSingle();

    if (error) {
        console.error("Erro ao consultar cadastro do entregador:", error);
        alert("Não foi possível consultar seu cadastro. Tente novamente.");
        return;
    }

    if (!perfil) {
        alert("Sua conta foi confirmada, mas falta concluir o cadastro de entregador. Preencha o formulário de cadastro usando esta mesma conta.");
        abrir("cadastroEntregador");
        return;
    }

    if (perfil.status_aprovacao !== "aprovado") {
        const detalhe = perfil.status_aprovacao === "rejeitado"
            ? "\nMotivo: " + (perfil.motivo_rejeicao || "Não informado.")
            : "";

        alert("Seu cadastro ainda não foi aprovado. Você não pode acessar serviços." + detalhe);
        await supabaseClient.auth.signOut();
        abrir("loginEntregador");
        return;
    }

    // Permite ao entregador aprovado abrir o formulário para completar/atualizar documentos.
    const painel = document.getElementById("painelEntregador");
    if (painel && !document.getElementById("btnAtualizarCadastroEntregador")) {
        const botaoCadastro = document.createElement("button");
        botaoCadastro.type = "button";
        botaoCadastro.id = "btnAtualizarCadastroEntregador";
        botaoCadastro.textContent = "Completar/atualizar cadastro e documentos";
        botaoCadastro.onclick = function() { abrir("cadastroEntregador"); };
        painel.appendChild(botaoCadastro);
    }

    await carregarServicoDoEntregador(perfil.id);
}

async function carregarServicoDoEntregador(entregadorId) {
    const { data, error } = await supabaseClient
        .from("servicos")
        .select("id,numero,descricao,endereco_coleta,endereco_entrega,destinatario,observacoes,status_id,entregador_id,valor")
        .or("entregador_id.eq." + entregadorId + ",and(entregador_id.is.null,status_id.eq.1)")
        .in("status_id", [1,2,3])
        .order("created_at", { ascending: true })
        .limit(1);

    if (error) {
        console.error("Erro ao carregar serviço do entregador:", error);
        document.getElementById("servico").textContent = "Não foi possível carregar os serviços. Confira a conexão e as permissões do Supabase.";
        return;
    }

    if (!data || !data.length) {
        servicoAtual = null;
        document.getElementById("servico").textContent = "Nenhum serviço disponível para você no momento.";
        atualizarBotoesServico(null);
        return;
    }

    const item = data[0];
    const statusNomes = {1:"Aguardando aceite", 2:"Aceito", 3:"Em andamento", 4:"Concluído", 5:"Cancelado"};
    servicoAtual = {
        id: item.id,
        numero: item.numero || item.descricao || "Sem número",
        valor: item.valor,
        coleta: item.endereco_coleta,
        destino: item.endereco_entrega,
        destinatario: item.destinatario,
        observacoes: item.observacoes,
        status: statusNomes[Number(item.status_id)] || "Desconhecido",
        entregador_id: item.entregador_id
    };
    salvarServico();
    atualizarServico();
}

async function aceitar() {
    await mudarStatusServicoEntregador(2, "Aceito");
}
async function iniciar() {
    await mudarStatusServicoEntregador(3, "Em andamento");
}
async function finalizar() {
    await mudarStatusServicoEntregador(4, "Concluído");
}


async function mudarStatusServicoEntregador(novoStatus, texto) {
    const { data: sessao } = await supabaseClient.auth.getSession();

    if (!sessao.session) {
        alert("Faça login como entregador.");
        abrir("loginEntregador");
        return;
    }

    const { data: perfil, error: erroPerfil } = await supabaseClient
        .from("entregadores")
        .select("id,status_aprovacao")
        .eq("usuario_id", sessao.session.user.id)
        .maybeSingle();

    if (erroPerfil || !perfil || perfil.status_aprovacao !== "aprovado") {
        alert("Somente entregadores aprovados podem atualizar serviços.");
        return;
    }

    if (!servicoAtual || !servicoAtual.id) {
        await carregarServicoDoEntregador(perfil.id);

        if (!servicoAtual || !servicoAtual.id) {
            alert("Nenhum serviço disponível.");
            return;
        }
    }

    const atual = servicoAtual.status;
    const servicoId = servicoAtual.id;

    if (novoStatus === 2 && atual !== "Aguardando aceite") {
        alert("Este serviço não está aguardando aceite.");
        return;
    }

    if (novoStatus === 3 && atual !== "Aceito") {
        alert("Aceite o serviço antes de iniciá-lo.");
        return;
    }

    if (novoStatus === 4 && atual !== "Em andamento") {
        alert("O serviço precisa estar em andamento para ser finalizado.");
        return;
    }

    // A mudança de status é executada pelas funções SQL protegidas.
    // Cada função valida o usuário, o vínculo com o entregador e o status atual.
    const funcaoStatus = {
        2: "aceitar_servico",
        3: "iniciar_servico",
        4: "finalizar_servico"
    }[novoStatus];

    if (!funcaoStatus) {
        alert("Status de serviço inválido.");
        return;
    }

    const { error } = await supabaseClient.rpc(funcaoStatus, {
        p_servico_id: servicoId
    });

    if (error) {
        console.error("Erro ao atualizar serviço pela função SQL:", error);
        alert("Não foi possível atualizar o serviço: " + error.message);
        return;
    }

    // Ao aceitar ou iniciar, o entregador fica indisponível.
    if (novoStatus === 2 || novoStatus === 3) {
        const { data: atualizado, error: erroDisponibilidade } =
            await supabaseClient
                .from("entregadores")
                .update({ disponivel: false })
                .eq("id", perfil.id)
                .select("id")
                .maybeSingle();

        if (erroDisponibilidade || !atualizado) {
            console.error("Erro ao atualizar disponibilidade:", erroDisponibilidade);
            alert("O serviço foi atualizado, mas não foi possível alterar a disponibilidade do entregador.");
        }
    }

    // Ao concluir, verifica se existe outro serviço ativo.
    if (novoStatus === 4) {
        const { data: outrosServicos, error: erroBusca } =
            await supabaseClient
                .from("servicos")
                .select("id")
                .eq("entregador_id", perfil.id)
                .in("status_id", [1, 2, 3])
                .neq("id", servicoId);

        if (erroBusca) {
            console.error("Erro ao verificar outros serviços:", erroBusca);
            alert("Serviço concluído, mas não foi possível verificar a disponibilidade.");
        } else if (!outrosServicos || outrosServicos.length === 0) {
            const { data: atualizado, error: erroDisponibilidade } =
                await supabaseClient
                    .from("entregadores")
                    .update({ disponivel: true })
                    .eq("id", perfil.id)
                    .select("id")
                    .maybeSingle();

            if (erroDisponibilidade || !atualizado) {
                console.error("Erro ao liberar entregador:", erroDisponibilidade);
                alert("Serviço concluído, mas não foi possível liberar o entregador.");
            }
        }
    }

    servicoAtual.status = texto;
    servicoAtual.entregador_id = perfil.id;

    salvarServico();
    atualizarServico();
    atualizarBotoesServico(texto);

    alert("Status atualizado: " + texto);

    await carregarServicoDoEntregador(perfil.id);
}

async function carregarListaEntregadoresAprovadosAdmin() {
    console.log("BOTÃO ATUALIZAR APROVADOS FOI CLICADO");
    const select = document.getElementById("entregadorSelecionado");
    if (!select) return;
    const { data, error } = await supabaseClient
        .from("entregadores")
        .select("id,nome")
        .eq("status_aprovacao", "aprovado")
        .eq("disponivel", true)
        .order("nome");
    select.innerHTML = '<option value="">Sem atribuição (qualquer entregador aprovado pode aceitar)</option>';
    if (error) {
        console.error("Erro ao carregar entregadores aprovados:", error);
        return;
    }
    (data || []).forEach(function(entregador) {
        const option = document.createElement("option");
        option.value = entregador.id;
        option.textContent = entregador.nome;
        select.appendChild(option);
    });
}

async function carregarCadastrosPendentes() {
    const lista = document.getElementById("listaPendentes");
    if (!lista) return;
    lista.textContent = "Carregando cadastros...";
    const { data: sessao } = await supabaseClient.auth.getSession();
    if (!sessao.session) {
        alert("Faça login com a conta de administrador.");
        abrir("loginEntregador");
        return;
    }
    const { data: admin, error: erroAdmin } = await supabaseClient
        .from("administradores")
        .select("usuario_id")
        .eq("usuario_id", sessao.session.user.id)
        .maybeSingle();
    if (erroAdmin || !admin) {
        alert("Esta conta não tem permissão de administrador.");
        abrir("inicio");
        return;
    }

    const { data, error } = await supabaseClient
        .from("entregadores")
        .select("id,nome,email,telefone,veiculo,placa,created_at,status_aprovacao")
        .eq("status_aprovacao", "pendente")
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Erro ao listar cadastros pendentes:", error);
        lista.textContent = "Não foi possível listar os cadastros. Confira a política de leitura de administradores indicada nas instruções.";
        return;
    }

    lista.innerHTML = "";
    if (!data || !data.length) {
        lista.textContent = "Não há cadastros pendentes.";
        return;
    }

    for (const pessoa of data) {
        const cartao = document.createElement("article");
        cartao.className = "servico";
        const titulo = document.createElement("h3");
        titulo.textContent = pessoa.nome;
        cartao.appendChild(titulo);
        [ "E-mail: " + (pessoa.email || "-"),
          "Telefone: " + (pessoa.telefone || "-"),
          "Veículo: " + (pessoa.veiculo || "-"),
          "Placa: " + (pessoa.placa || "-") ].forEach(function(texto) {
            const p = document.createElement("p");
            p.textContent = texto;
            cartao.appendChild(p);
        });

        const verDados = document.createElement("button");
        verDados.type = "button";
        verDados.textContent = "Ver dados privados e documentos";
        verDados.onclick = function() { verDadosPrivadosAdmin(pessoa.id, cartao); };
        cartao.appendChild(verDados);

        const aprovar = document.createElement("button");
        aprovar.type = "button";
        aprovar.textContent = "Aprovar cadastro";
        aprovar.onclick = function() { definirAprovacao(pessoa.id, "aprovado", null); };
        cartao.appendChild(aprovar);

        const rejeitar = document.createElement("button");
        rejeitar.type = "button";
        rejeitar.className = "cinza";
        rejeitar.textContent = "Rejeitar cadastro";
        rejeitar.onclick = function() {
            const motivo = prompt("Informe o motivo da rejeição:");
            if (motivo === null) return;
            definirAprovacao(pessoa.id, "rejeitado", motivo.trim());
        };
        cartao.appendChild(rejeitar);
        lista.appendChild(cartao);
    }
}

// ===== LISTAR ENTREGADORES APROVADOS =====
async function carregarEntregadoresAprovados() {
    const lista = document.getElementById("listaAprovados");
    if (!lista) return;

    lista.textContent = "Carregando entregadores aprovados...";

    const { data: sessao } = await supabaseClient.auth.getSession();

    if (!sessao.session) {
        alert("Faça login com a conta de administrador.");
        abrir("loginEntregador");
        return;
    }

    const { data: admin, error: erroAdmin } = await supabaseClient
        .from("administradores")
        .select("usuario_id")
        .eq("usuario_id", sessao.session.user.id)
        .maybeSingle();

    if (erroAdmin || !admin) {
        alert("Esta conta não tem permissão de administrador.");
        abrir("inicio");
        return;
    }

    const { data, error } = await supabaseClient
        .from("entregadores")
        .select("id,nome,email,telefone,veiculo,placa,created_at,status_aprovacao")
        .eq("status_aprovacao", "aprovado")
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Erro ao listar entregadores aprovados:", error);
        lista.textContent = "Não foi possível listar os entregadores aprovados.";
        return;
    }

    lista.innerHTML = "";

    if (!data || !data.length) {
        lista.textContent = "Não há entregadores aprovados.";
        return;
    }

    for (const pessoa of data) {
        const cartao = document.createElement("article");
        cartao.className = "servico";

        const titulo = document.createElement("h3");
        titulo.textContent = pessoa.nome;
        cartao.appendChild(titulo);

        [
            "E-mail: " + (pessoa.email || "-"),
            "Telefone: " + (pessoa.telefone || "-"),
            "Veículo: " + (pessoa.veiculo || "-"),
            "Placa: " + (pessoa.placa || "-")
        ].forEach(function(texto) {
            const p = document.createElement("p");
            p.textContent = texto;
            cartao.appendChild(p);
        });

        const verDados = document.createElement("button");
        verDados.type = "button";
        verDados.textContent = "Ver dados privados e documentos";
        verDados.onclick = function() {
            verDadosPrivadosAdmin(pessoa.id, cartao);
        };

        cartao.appendChild(verDados);
        lista.appendChild(cartao);
    }
}

// ===== FINANCEIRO: PAGAMENTOS DAS EMPRESAS =====
async function carregarPagamentosPendentes() {
    const lista = document.getElementById("listaPagamentosPendentes");
    if (!lista) return;

    lista.textContent = "Carregando pagamentos pendentes...";

    try {
        const { data: sessao, error: erroSessao } = await supabaseClient.auth.getSession();
        if (erroSessao) throw erroSessao;
        if (!sessao.session) throw new Error("Faça login com a conta de administrador.");

        const { data: admin, error: erroAdmin } = await supabaseClient
            .from("administradores")
            .select("usuario_id")
            .eq("usuario_id", sessao.session.user.id)
            .maybeSingle();

        if (erroAdmin) throw erroAdmin;
        if (!admin) throw new Error("Esta conta não tem permissão de administrador.");

        const { data: pagamentos, error: erroPagamentos } = await supabaseClient
            .from("pagamentos")
            .select("id,servico_id,valor,status,taxa_intermediadora")
            .eq("status", "aguardando")
            .order("id", { ascending: false });

        if (erroPagamentos) throw erroPagamentos;

        lista.innerHTML = "";
        if (!pagamentos || pagamentos.length === 0) {
            lista.textContent = "Não há pagamentos de empresas aguardando confirmação.";
            return;
        }

        const servicoIds = [...new Set(pagamentos.map(p => p.servico_id).filter(Boolean))];
        const { data: servicos, error: erroServicos } = await supabaseClient
            .from("servicos")
            .select("id,numero,empresa_id")
            .in("id", servicoIds);

        if (erroServicos) throw erroServicos;

        const servicosPorId = {};
        (servicos || []).forEach(s => { servicosPorId[s.id] = s; });

        pagamentos.forEach(function(pagamento) {
            const servico = servicosPorId[pagamento.servico_id] || {};
            const cartao = document.createElement("article");
            cartao.className = "servico";

            const titulo = document.createElement("h3");
            titulo.textContent = "Pagamento do serviço #" + (servico.numero || "não identificado");
            cartao.appendChild(titulo);

            const detalhes = document.createElement("p");
            detalhes.textContent = "Valor da cobrança: R$ " + Number(pagamento.valor || 0).toFixed(2).replace(".", ",") +
                " | Status: " + pagamento.status;
            cartao.appendChild(detalhes);

            const empresa = document.createElement("p");
            empresa.textContent = "Empresa (ID): " + (servico.empresa_id || "não identificado");
            cartao.appendChild(empresa);

            const taxaLabel = document.createElement("label");
            taxaLabel.textContent = "Taxa da intermediadora (R$)";
            const taxa = document.createElement("input");
            taxa.type = "number";
            taxa.min = "0";
            taxa.step = "0.01";
            taxa.value = Number(pagamento.taxa_intermediadora || 0).toFixed(2);
            taxaLabel.appendChild(taxa);
            cartao.appendChild(taxaLabel);

            const referenciaLabel = document.createElement("label");
            referenciaLabel.textContent = "Referência PIX (opcional)";
            const referencia = document.createElement("input");
            referencia.type = "text";
            referencia.maxLength = 200;
            referencia.placeholder = "Identificador da transação";
            referenciaLabel.appendChild(referencia);
            cartao.appendChild(referenciaLabel);

            const comprovanteLabel = document.createElement("label");
            comprovanteLabel.textContent = "Caminho do comprovante já enviado (opcional)";
            const comprovante = document.createElement("input");
            comprovante.type = "text";
            comprovante.maxLength = 500;
            comprovante.placeholder = "Caminho no Storage, se houver";
            comprovanteLabel.appendChild(comprovante);
            cartao.appendChild(comprovanteLabel);

            const observacoesLabel = document.createElement("label");
            observacoesLabel.textContent = "Observações";
            const observacoes = document.createElement("textarea");
            observacoes.rows = 2;
            observacoes.maxLength = 1000;
            observacoes.placeholder = "Ex.: TESTE CONTROLADO — sem transferência bancária real";
            observacoesLabel.appendChild(observacoes);
            cartao.appendChild(observacoesLabel);

            const aviso = document.createElement("p");
            aviso.textContent = "A confirmação altera o pagamento para recebido e pode liberar o repasse. Confirme somente após recebimento real ou em teste controlado claramente identificado.";
            cartao.appendChild(aviso);

            const botao = document.createElement("button");
            botao.type = "button";
            botao.textContent = "Confirmar recebimento";
            botao.onclick = async function() {
                const valorTaxa = Number(taxa.value);
                if (!Number.isFinite(valorTaxa) || valorTaxa < 0 || Math.round(valorTaxa * 100) !== valorTaxa * 100) {
                    alert("Informe uma taxa válida, com no máximo duas casas decimais.");
                    return;
                }

                const ehTeste = (observacoes.value || "").toUpperCase().includes("TESTE");
                const mensagem = ehTeste
                    ? "Você está registrando uma confirmação de TESTE, sem transferência bancária real. Isso marcará o pagamento como recebido e poderá liberar o repasse. Deseja continuar?"
                    : "Confirme somente se o PIX da empresa foi efetivamente recebido. Deseja continuar?";
                if (!confirm(mensagem)) return;

                botao.disabled = true;
                botao.textContent = "Confirmando...";
                const { data, error } = await supabaseClient.rpc("confirmar_pagamento_empresa", {
                    p_pagamento_id: pagamento.id,
                    p_taxa_intermediadora: valorTaxa,
                    p_referencia_pix: referencia.value.trim() || null,
                    p_comprovante_path: comprovante.value.trim() || null,
                    p_observacoes: observacoes.value.trim() || null
                });

                if (error) {
                    console.error("Erro ao confirmar pagamento da empresa:", error);
                    alert("Não foi possível confirmar o pagamento: " + error.message);
                    botao.disabled = false;
                    botao.textContent = "Confirmar recebimento";
                    return;
                }

                alert("Pagamento registrado com sucesso. ID retornado: " + (data || pagamento.id));
                await carregarPagamentosPendentes();
            };
            cartao.appendChild(botao);
            lista.appendChild(cartao);
        });
    } catch (erro) {
        console.error("Erro ao carregar pagamentos pendentes:", erro);
        lista.textContent = "Não foi possível carregar os pagamentos: " + (erro.message || erro);
    }
}

async function verDadosPrivadosAdmin(entregadorId, cartao) {
    const { data, error } = await supabaseClient
        .from("dados_privados_entregadores")
        .select("*")
        .eq("entregador_id", entregadorId)
        .maybeSingle();
    if (error || !data) {
        alert("Não foi possível ler os dados privados: " + (error ? error.message : "cadastro privado não encontrado"));
        return;
    }

    console.log("DADOS PRIVADOS RECEBIDOS PELO ADMIN:", data);
    let texto = "CPF: " + (data.cpf || "-") +
        "\nEndereço: " + [data.logradouro, data.numero_endereco, data.complemento, data.bairro, data.cidade, data.uf, data.cep].filter(Boolean).join(", ") +
        "\nBanco: " + (data.banco || "-") +
        "\nAgência: " + (data.agencia || "-") +
        "\nConta: " + (data.conta || "-") +
        "\nTipo de conta: " + (data.tipo_conta || "-") +
        "\nChave Pix: " + (data.chave_pix || "-");
    alert(texto);

    const { data: urlDoc, error: erroDoc } =
    await supabaseClient.storage
        .from("documentos-entregadores")
        .createSignedUrl(data.documento_path, 120);

const { data: urlComp, error: erroComp } =
    await supabaseClient.storage
        .from("documentos-entregadores")
        .createSignedUrl(data.comprovante_residencia_path, 120);

console.log("LINK DOCUMENTO:", urlDoc, erroDoc);
console.log("LINK COMPROVANTE:", urlComp, erroComp);
   const linkDocumento = document.createElement("a");
linkDocumento.href = urlDoc.signedUrl;
linkDocumento.target = "_blank";
linkDocumento.rel = "noopener";
linkDocumento.textContent = "📄 Abrir documento de identificação";
linkDocumento.style.display = "block";
linkDocumento.style.margin = "10px 0";
cartao.appendChild(linkDocumento);

const linkComprovante = document.createElement("a");
linkComprovante.href = urlComp.signedUrl;
linkComprovante.target = "_blank";
linkComprovante.rel = "noopener";
linkComprovante.textContent = "🏠 Abrir comprovante de residência";
linkComprovante.style.display = "block";
linkComprovante.style.margin = "10px 0";
cartao.appendChild(linkComprovante);
}

async function definirAprovacao(entregadorId, status, motivo) {
    const { error } = await supabaseClient.rpc("admin_definir_aprovacao", {
        p_entregador_id: entregadorId,
        p_status: status,
        p_motivo: motivo
    });
    if (error) {
        console.error("Erro ao alterar aprovação:", error);
        alert("Não foi possível atualizar a aprovação: " + error.message);
        return;
    }
    alert(status === "aprovado" ? "Entregador aprovado!" : "Cadastro rejeitado.");
    carregarCadastrosPendentes();
}

async function sairConta() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) console.error("Erro ao sair:", error);
    servicoAtual = null;
    localStorage.removeItem("serviGoServico");
    abrir("inicio");
}

/* Quando o HTML carrega, mantém os botões de serviço ocultos até haver status. */
document.addEventListener("DOMContentLoaded", function() {
    atualizarBotoesServico(null);
    const campoSenhaCadastro = document.getElementById("cadSenha");
    if (campoSenhaCadastro) campoSenhaCadastro.required = false;
});

function alternarSenha(id, botao) {
    const campo = document.getElementById(id);

    if (!campo) return;

    const mostrar = campo.type === "password";

    campo.type = mostrar ? "text" : "password";

    botao.textContent = mostrar ? "🙈" : "👁️";

    botao.setAttribute(
        "aria-label",
        mostrar ? "Ocultar senha" : "Mostrar senha"
    );
}

// Funções de apoio para manter o serviço atual no navegador.
function salvarServico() {
    if (!servicoAtual) return;
    localStorage.setItem("serviGoServico", JSON.stringify(servicoAtual));
}

function carregarServico() {
    const salvo = localStorage.getItem("serviGoServico");
    if (!salvo) return;

    try {
        servicoAtual = JSON.parse(salvo);
    } catch (erro) {
        console.error("Não foi possível recuperar o serviço salvo:", erro);
        localStorage.removeItem("serviGoServico");
        servicoAtual = null;
    }
}
