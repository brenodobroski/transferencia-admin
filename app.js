/* =========================================================
   Painel ADMIN — Transferências Clima Rio · SUPABASE
   ========================================================= */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://dwmijhwfhocfabwmppcc.supabase.co";
const SUPABASE_KEY = "sb_publishable_FqBFg4MmpasHAZ_RNjobYQ_6FqEQyG1";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const LIMITE_ARQUIVO = 500 * 1024;

const DIAS_SEMANA = [
  { n: 1, label: "Segunda-feira" }, { n: 2, label: "Terça-feira" },
  { n: 3, label: "Quarta-feira" },  { n: 4, label: "Quinta-feira" },
  { n: 5, label: "Sexta-feira" },   { n: 6, label: "Sábado" },
  { n: 0, label: "Domingo" }
];

let modalContexto = null;
let filiais = [];
let transferenciasCache = {};
let vendasCache = {};
let usuarioAtual = null;
let regrasCache = [];
let filtroDiaVenda = "";
let filtroTransf = "";
let filtroVenda = "";
let filtroStatusTransf = "";
let filtroStatusVenda = "";
let buscaVenda = "";
let triagemVendaId = null;
let detalheTransfId = null;

/* ---------- Utilitários ---------- */
function $(id) { return document.getElementById(id); }

function mostrarToast(msg) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function nomeLoja(id) {
  const f = filiais.find(x => x.id === id);
  return f ? `${f.id} - ${f.nome}` : id;
}

function diaAtendimentoFilial(filialId) {
  const f = filiais.find(x => x.id === filialId);
  if (!f || f.dia_semana === null || f.dia_semana === undefined) return null;
  const diaObj = DIAS_SEMANA.find(d => d.n === f.dia_semana);
  if (!diaObj) return null;
  const ehHoje = new Date().getDay() === f.dia_semana;
  return { label: diaObj.label, ehHoje };
}

function dataHoraBr(iso) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function lerArquivo(inputFile) {
  return new Promise((resolve, reject) => {
    const arquivo = inputFile.files[0];
    if (!arquivo) { reject(new Error("Selecione um arquivo.")); return; }
    if (arquivo.size > LIMITE_ARQUIVO) { reject(new Error("Arquivo muito grande (máx. 500 KB).")); return; }
    const reader = new FileReader();
    reader.onload = () => resolve({ nome: arquivo.name, conteudo: reader.result });
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo."));
    reader.readAsDataURL(arquivo);
  });
}

function baixarArquivo(nome, conteudoDataUrl) {
  const a = document.createElement("a");
  a.href = conteudoDataUrl;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function copiarTexto(texto) {
  navigator.clipboard.writeText(texto).then(() => {
    mostrarToast(`Pedido ${texto} copiado!`);
  });
}

/* ---------- Status derivado dos Pedidos Avulsos ---------- */
function ehReenviado(v) {
  return v.status === "pendente" && Array.isArray(v.ajustes) && v.ajustes.length > 0;
}

function statusChaveVenda(v) {
  if (ehReenviado(v)) return "reenviado";
  return v.status;
}

/* =========================================================
   DROPDOWNS CUSTOMIZADOS + FECHAR MODAIS COM ESC / BACKDROP
   ========================================================= */
function toggleDropdown(id) {
  document.querySelectorAll(".custom-dropdown").forEach(drop => {
    const outroId = drop.id.replace("dropdown-", "");
    if (outroId !== id) {
      const l = $("lista-" + outroId);
      const s = drop.querySelector(".seta");
      if (l) l.classList.add("hidden");
      if (s) s.classList.remove("girada");
    }
  });
  const lista = $("lista-" + id);
  const seta = $("dropdown-" + id)?.querySelector(".seta");
  if (lista) lista.classList.toggle("hidden");
  if (seta) seta.classList.toggle("girada");
}

document.addEventListener("click", e => {
  document.querySelectorAll(".custom-dropdown").forEach(drop => {
    if (!drop.contains(e.target)) {
      const id = drop.id.replace("dropdown-", "");
      const l = $("lista-" + id);
      const s = drop.querySelector(".seta");
      if (l) l.classList.add("hidden");
      if (s) s.classList.remove("girada");
    }
  });
});

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  document.querySelectorAll('[id^="modal-"]').forEach(modal => {
    if (!modal.classList.contains("hidden")) {
      if (modal.id === "modal-detalhe") fecharModalDetalhe();
      else modal.classList.add("hidden");
    }
  });
});

document.querySelectorAll('[id^="modal-"]').forEach(modal => {
  modal.addEventListener("click", e => {
    if (e.target === modal) {
      if (modal.id === "modal-detalhe") fecharModalDetalhe();
      else modal.classList.add("hidden");
    }
  });
});

function preencherDropdown(id, opcoes, valorAtual, placeholder) {
  const ul = $("opcoes-" + id);
  if (!ul) return;
  ul.innerHTML = "";
  opcoes.forEach(op => {
    const li = document.createElement("li");
    li.innerText = op.texto;
    li.setAttribute("data-value", op.valor);
    const selecionado = String(op.valor) === String(valorAtual ?? "");
    li.className = "px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-slate-50" +
      (selecionado ? " bg-blue-50 text-blue-700" : "");
    li.addEventListener("click", () => {
      $("texto-" + id).innerText = op.texto;
      $("input-" + id).value = op.valor;
      $("lista-" + id).classList.add("hidden");
      $("dropdown-" + id)?.querySelector(".seta")?.classList.remove("girada");
      $("input-" + id).dispatchEvent(new Event("change", { bubbles: true }));
    });
    ul.appendChild(li);
  });
  const atual = opcoes.find(o => String(o.valor) === String(valorAtual ?? ""));
  if (atual) {
    $("texto-" + id).innerText = atual.texto;
    $("input-" + id).value = atual.valor;
  } else {
    $("texto-" + id).innerText = placeholder || "— Selecione —";
    $("input-" + id).value = "";
  }
}

/* =========================================================
   LOGIN / LOGOUT
   ========================================================= */
$("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("login-botao");
  btn.innerText = "Verificando...";
  btn.disabled = true;
  $("login-erro").classList.add("hidden");

  const email = $("login-email").value.trim();
  const senha = $("login-senha").value;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;

    const { data: perfil, error: erroPerfil } = await supabase
      .from("usuarios")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (erroPerfil || !perfil) throw new Error("Usuário sem perfil cadastrado. Contate o suporte.");
    if (perfil.role !== "admin") throw new Error("Este acesso é restrito ao administrador.");

    usuarioAtual = perfil;
    $("perfil-nome").innerText = perfil.nome;
    $("perfil-email").innerText = perfil.email;
    $("perfil-iniciais").innerText = perfil.nome.substring(0, 2).toUpperCase();

    $("tela-login").classList.add("hidden");
    $("app").classList.remove("hidden");
    await atualizarTudo();
    iniciarRealtime();
  } catch (err) {
    await supabase.auth.signOut();
    $("login-erro").innerText = err.message.includes("Invalid login")
      ? "E-mail ou senha incorretos."
      : err.message;
    $("login-erro").classList.remove("hidden");
  } finally {
    btn.innerText = "Entrar";
    btn.disabled = false;
  }
});

async function sairDoSistema() {
  await supabase.auth.signOut();
  if (canalRealtime) {
    supabase.removeChannel(canalRealtime);
    canalRealtime = null;
  }
  $("app").classList.add("hidden");
  $("tela-login").classList.remove("hidden");
  $("login-senha").value = "";
}

(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;
  const { data: perfil } = await supabase.from("usuarios").select("*").eq("id", session.user.id).single();
  if (perfil && perfil.role === "admin") {
    usuarioAtual = perfil;
    $("perfil-nome").innerText = perfil.nome;
    $("perfil-email").innerText = perfil.email;
    $("perfil-iniciais").innerText = perfil.nome.substring(0, 2).toUpperCase();
    $("tela-login").classList.add("hidden");
    $("app").classList.remove("hidden");
    await atualizarTudo();
    iniciarRealtime();
  }
})();

/* =========================================================
   SIDEBAR / ABAS
   ========================================================= */
function toggleSidebarDesktop() {
  const sidebar = $("sidebar");
  const main = $("main-content");
  const icon = $("toggle-icon");
  sidebar.classList.toggle("sidebar-collapsed");
  main.classList.toggle("sidebar-collapsed-margin");
  if (sidebar.classList.contains("sidebar-collapsed")) {
    icon.classList.replace("fa-chevron-left", "fa-chevron-right");
  } else {
    icon.classList.replace("fa-chevron-right", "fa-chevron-left");
  }
}

function toggleMobileMenu() {
  $("sidebar").classList.toggle("-translate-x-full");
  $("sidebar-backdrop").classList.toggle("hidden");
}

function mudarAba(aba) {
  ["inicio", "calendario", "sugestoes", "vendas", "config"].forEach(s => {
    $("secao-" + s).classList.add("hidden");
    const btn = $("btn-aba-" + s);
    btn.classList.remove("border-blue-400", "bg-slate-800", "text-slate-200");
    btn.classList.add("border-transparent", "text-slate-400");
  });
  $("secao-" + aba).classList.remove("hidden");
  const btnAtivo = $("btn-aba-" + aba);
  btnAtivo.classList.remove("border-transparent", "text-slate-400");
  btnAtivo.classList.add("border-blue-400", "bg-slate-800", "text-slate-200");

  const titulos = {
    inicio:    ["Início", "Central de triagem e acompanhamento das transferências."],
    vendas:    ["Pedidos Avulsos", "Analise solicitações das lojas, peça ajustes ou aprove com o número do pedido."],
    calendario:["Calendário", "Controle de datas de atendimento por filial."],
    sugestoes: ["Sugestões de Transferência", "Envie planilhas de sugestão para as filiais e grave os pedidos após o retorno da loja."],
    config:    ["Configurações", "Aprove cadastros, gerencie filiais e regras de bloqueio."]
  };
  $("titulo-pagina").innerText = titulos[aba][0];
  $("subtitulo-pagina").innerText = titulos[aba][1];

  if (aba === "calendario") renderizarCalendario();

  if (window.innerWidth < 768) toggleMobileMenu();
}

async function atualizarTudo(mostrarAviso = false) {
  await carregarFiliais();
  await Promise.all([
    carregarTransferencias(),
    carregarAprovacoes(),
    carregarUsuarios(),
    carregarVendasSupabase(),
    carregarExtras()
  ]);
  renderizarDropdownFilial();
  renderizarFiltros();
  renderizarInicio();
  renderizarTransferencias();
  renderizarVendas();
  renderizarFiliaisConfig();
  renderizarRegras();
  if (mostrarAviso) mostrarToast("Dados atualizados.");
}

/* =========================================================
   DADOS — SUPABASE
   ========================================================= */
async function carregarExtras() {
  const { data: regras } = await supabase
    .from("regras_bloqueio")
    .select("*")
    .order("data_criacao", { ascending: false });
  regrasCache = regras || [];
}

async function carregarFiliais() {
  const { data, error } = await supabase.from("filiais").select("*").order("id");
  if (!error) filiais = data || [];
}

const LS_ATIVAS = "trf_filiais_inativas";
function filiaisInativas() {
  try { return JSON.parse(localStorage.getItem(LS_ATIVAS)) || []; } catch { return []; }
}
function filiaisAtivas() {
  const inativas = filiaisInativas();
  return filiais.filter(f => {
    if (typeof f.ativa === "boolean") return f.ativa;
    return !inativas.includes(f.id);
  });
}
async function toggleFilialAtiva(id, ativa) {
  let inativas = filiaisInativas();
  if (ativa) inativas = inativas.filter(x => x !== id);
  else if (!inativas.includes(id)) inativas.push(id);
  localStorage.setItem(LS_ATIVAS, JSON.stringify(inativas));

  await supabase.from("filiais").update({ ativa }).eq("id", id);

  await carregarFiliais();
  renderizarDropdownFilial();
  renderizarFiltros();
  renderizarInicio();
  renderizarFiliaisConfig();
  mostrarToast(ativa ? "Filial ativada." : "Filial inativada — ficará oculta no calendário e na agenda.");
}

async function carregarTransferencias() {
  const { data } = await supabase
    .from("sugestoes")
    .select("*")
    .order("data_envio", { ascending: false });
  transferenciasCache = {};
  (data || []).forEach(t => { transferenciasCache[t.id] = t; });
  window.transferenciasCache = transferenciasCache;
  return data || [];
}

async function carregarAprovacoes() {
  const { data } = await supabase
    .from("usuarios")
    .select("*")
    .eq("role", "pendente")
    .order("nome");
  renderizarAprovacoes(data || []);
}

async function carregarUsuarios() {
  const { data } = await supabase
    .from("usuarios")
    .select("*")
    .neq("role", "pendente")
    .order("nome");
  renderizarUsuarios(data || []);
}

async function carregarVendasSupabase() {
  const { data: vendas } = await supabase
    .from("vendas_casadas")
    .select("*")
    .order("data_envio", { ascending: false });
  vendasCache = {};
  (vendas || []).forEach(v => { vendasCache[v.id] = v; });
  window.vendasCache = vendasCache;
  return vendas || [];
}

/* ---------- Realtime ---------- */
let canalRealtime = null;

function iniciarRealtime() {
  if (canalRealtime) return;
  canalRealtime = supabase.channel("admin-realtime");
  canalRealtime
    .on("postgres_changes", { event: "*", schema: "public", table: "sugestoes" }, () => {
      carregarTransferencias().then(() => {
        renderizarInicio();
        renderizarTransferencias();
        if (!$("secao-calendario").classList.contains("hidden")) renderizarCalendario();
      });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "filiais" }, () => atualizarTudo())
    .on("postgres_changes", { event: "*", schema: "public", table: "usuarios" }, () => {
      carregarAprovacoes();
      carregarUsuarios();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "vendas_casadas" }, () => {
      carregarVendasSupabase().then(() => {
        renderizarVendas();
        renderizarInicio();
      });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "regras_bloqueio" }, () => {
      carregarExtras().then(() => renderizarRegras());
    })
    .subscribe();
}

/* =========================================================
   ABA: INÍCIO (Ordem solicitada + Fila limpa + Atividade completa)
   ========================================================= */
async function renderizarInicio() {
  const transf = await carregarTransferencias();
  const vendas = await carregarVendasSupabase();

  const aguardandoAnalise = vendas.filter(v => v.status === "pendente" && !ehReenviado(v));
  const ajusteSolicitado = vendas.filter(v => v.status === "negado");
  const reenviados = vendas.filter(v => ehReenviado(v));
  const aprovados = vendas.filter(v => v.status === "aprovado");
  const sugestoesRespondidas = transf.filter(t => t.status === "respondido");

  // Atualiza contador de Pedidos Avulsos na sidebar
  const totalPendentes = aguardandoAnalise.length + reenviados.length;
  const badgeMenu = $("badge-menu-vendas");
  if (badgeMenu) {
    badgeMenu.innerText = totalPendentes;
    badgeMenu.classList.toggle("hidden", totalPendentes === 0);
  }

  // Atualiza contador de Sugestões prontas para gravar na sidebar (caso o badge exista no HTML)
  const badgeMenuSug = $("badge-menu-sugestoes");
  if (badgeMenuSug) {
    badgeMenuSug.innerText = sugestoesRespondidas.length;
    badgeMenuSug.classList.toggle("hidden", sugestoesRespondidas.length === 0);
  }

  const card = (numero, rotulo, cor, icone) => `
    <div class="bg-white border border-slate-200 rounded-md p-5 border-t-4 ${cor}">
      <div class="flex items-center justify-between mb-2">
        <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wide">${rotulo}</span>
        <i class="fas ${icone} text-slate-300"></i>
      </div>
      <span class="text-3xl font-extrabold text-slate-900">${numero}</span>
    </div>`;

  // Ordem solicitada: Aguardando análise -> Ajuste solicitado -> Reenviados pela loja -> Aprovados
  $("cards-resumo").innerHTML =
    card(aguardandoAnalise.length, "aguardando análise", "border-t-indigo-500", "fa-inbox") +
    card(ajusteSolicitado.length, "ajuste solicitado", "border-t-amber-400", "fa-exclamation-circle") +
    card(reenviados.length, "reenviados pela loja", "border-t-blue-500", "fa-reply") +
    card(aprovados.length, "aprovados", "border-t-green-500", "fa-check-circle");

  renderizarFilaTriagem([...reenviados, ...aguardandoAnalise], sugestoesRespondidas);
  renderizarAgenda();
  renderizarAtividade(transf, vendas);
  renderizarCalendario();
}

function renderizarFilaTriagem(listaPendentes, sugestoesRespondidas = []) {
  const container = $("fila-triagem");
  if (!container) return;

  if (listaPendentes.length === 0 && sugestoesRespondidas.length === 0) {
    container.innerHTML = `
      <div class="py-10 text-center">
        <p class="text-sm font-semibold text-slate-500">Tudo em dia por aqui</p>
        <p class="text-xs text-slate-400 mt-0.5">Nenhum pedido avulso ou sugestão aguardando análise no momento.</p>
      </div>`;
    return;
  }

  const htmlSugestoes = sugestoesRespondidas.slice(0, 4).map(t => {
    const ehMudanca = t.resposta_tipo === "mudanca" || Boolean(t.resposta_arquivo_nome);
    return `
      <div onclick="abrirModalDetalheTransf('${t.id}')" class="px-5 py-3.5 bg-sky-50/30 hover:bg-sky-50/70 transition-colors cursor-pointer flex items-center justify-between gap-4">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[10px] font-bold uppercase tracking-wide text-sky-700 bg-sky-100 px-2 py-0.5 rounded">Sugestão</span>
            <span class="font-bold text-sm text-slate-900">${nomeLoja(t.filial)}</span>
          </div>
          <p class="text-xs text-slate-500 mt-0.5 truncate">
            ${escapeHtml(t.respondido_por || nomeLoja(t.filial))} · ${dataHoraBr(t.resposta_data || t.data_envio)}
            <span class="text-slate-700 font-medium"> · ${ehMudanca ? `Planilha ajustada: ${escapeHtml(t.resposta_arquivo_nome || "")}` : "Sugestão aceita sem alterações"}</span>
          </p>
        </div>
        <div class="flex items-center gap-3 flex-shrink-0">
          ${badgeTransf(t)}
          <span class="text-xs font-semibold text-blue-700 hidden sm:inline">Gravar pedidos →</span>
        </div>
      </div>`;
  }).join("");

  const htmlVendas = listaPendentes.slice(0, 8).map(v => {
    const diaInfo = diaAtendimentoFilial(v.loja_id);
    const itensResumo = resumirItensInline(v.itens);

    return `
      <div onclick="abrirModalDetalheVenda('${v.id}')" class="px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-between gap-4">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-sm text-slate-900">${nomeLoja(v.filial_saida)} <span class="text-slate-400 font-normal">→</span> ${nomeLoja(v.filial_destino)}</span>
            ${diaInfo?.ehHoje ? `<span class="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">● Dia da filial</span>` : ""}
          </div>
          <p class="text-xs text-slate-500 mt-0.5 truncate">
            ${escapeHtml(v.usuario_nome || nomeLoja(v.loja_id))} · ${dataHoraBr(v.data_envio)}
            ${itensResumo ? `<span class="text-slate-700 font-medium"> · ${itensResumo}</span>` : ""}
          </p>
        </div>
        <div class="flex items-center gap-3 flex-shrink-0">
          ${badgeVenda(v)}
          <span class="text-xs font-semibold text-blue-700 hidden sm:inline">Analisar →</span>
        </div>
      </div>`;
  }).join("");

  container.innerHTML = `<div class="divide-y divide-slate-100">${htmlSugestoes}${htmlVendas}</div>`;
}

/* =========================================================
   ABA: CALENDÁRIO
   ========================================================= */
let calAno = new Date().getFullYear();
let calMes = new Date().getMonth();

const NOMES_MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function mudarMes(delta) {
  calMes += delta;
  if (calMes < 0) { calMes = 11; calAno--; }
  if (calMes > 11) { calMes = 0; calAno++; }
  renderizarCalendario();
}

function dataDevidaFilial(f, date) {
  if (f.dia_semana === null || f.dia_semana === undefined) return false;
  if (date.getDay() !== f.dia_semana) return false;

  if (f.ciclo_inicio) {
    const DIA = 86400000;
    const inicio = new Date(f.ciclo_inicio + "T00:00:00");
    const d = new Date(date); d.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - inicio.getTime()) / DIA);
    if (diff < 0) return false;
    const ciclo = f.periodicidade === "quinzenal" ? 14 : 7;
    return diff % ciclo === 0;
  }

  if (f.periodicidade === "quinzenal") {
    const DIA = 86400000;
    const d = new Date(date); d.setHours(0, 0, 0, 0);
    const dow = (d.getDay() + 6) % 7;
    const monday = new Date(d.getTime() - dow * DIA);
    const semanaDesdeEpoch = Math.floor(monday.getTime() / (7 * DIA));
    return semanaDesdeEpoch % 2 === 0;
  }
  return true;
}

function sugestaoDoCiclo(f, due) {
  const ciclo = f.periodicidade === "quinzenal" ? 14 : 7;
  const DIA = 86400000;
  const inicio = new Date(due.getTime() - (ciclo - 1) * DIA);
  const fim = new Date(due.getTime() + DIA - 1);
  return Object.values(transferenciasCache)
    .filter(t => {
      if (t.filial !== f.id) return false;
      const d = new Date(t.data_envio).getTime();
      return d >= inicio.getTime() && d <= fim.getTime();
    })
    .sort((a, b) => new Date(b.data_envio) - new Date(a.data_envio))[0] || null;
}

async function renderizarCalendario() {
  if (!$("cal-grade")) return;
  await carregarTransferencias();

  const ativas = filiaisAtivas();
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  $("cal-titulo").innerText = `${NOMES_MESES[calMes]} de ${calAno}`;

  const primeiro = new Date(calAno, calMes, 1);
  const offset = (primeiro.getDay() + 6) % 7;
  const diasNoMes = new Date(calAno, calMes + 1, 0).getDate();

  let html = `<div class="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase mb-1">` +
    ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map(d => `<span>${d}</span>`).join("") +
    `</div><div class="grid grid-cols-7 gap-1">`;

  for (let i = 0; i < offset; i++) html += "<div></div>";

  for (let dia = 1; dia <= diasNoMes; dia++) {
    const date = new Date(calAno, calMes, dia);
    const ehHoje = date.getTime() === hoje.getTime();
    const chips = ativas
      .filter(f => dataDevidaFilial(f, date))
      .map(f => {
        const s = sugestaoDoCiclo(f, date);
        let cor, prefixo;
        if (s)                { cor = "bg-green-100 text-green-700 border-green-200"; prefixo = "✓ "; }
        else if (date < hoje) { cor = "bg-red-100 text-red-600 border-red-200";       prefixo = "✗ "; }
        else                  { cor = "bg-blue-50 text-blue-700 border-blue-200";     prefixo = ""; }
        const title = s
          ? `${f.nome} — enviado em ${dataHoraBr(s.data_envio)}`
          : `${f.nome} — dia de atendimento`;
        return `<span title="${escapeHtml(title)}" class="block text-[9px] font-bold px-1 py-0.5 rounded border ${cor}">${prefixo}${escapeHtml(f.id)}</span>`;
      }).join("");

    const mesmoDia = (d1, d2) => d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth() && d1.getDate() === d2.getDate();
    const nSugs = Object.values(transferenciasCache).filter(t => mesmoDia(new Date(t.data_envio), date)).length;
    const nVends = Object.values(vendasCache).filter(v => mesmoDia(new Date(v.data_envio), date)).length;
    const htmlEventos = (nSugs || nVends) ? `
      <div class="flex items-center gap-1.5 mt-0.5 text-[9px] font-bold">
        ${nSugs ? `<span class="text-green-600" title="${nSugs} sugestão(ões)"><i class="fas fa-exchange-alt mr-0.5"></i>${nSugs}</span>` : ""}
        ${nVends ? `<span class="text-indigo-500" title="${nVends} pedido(s) avulso(s)"><i class="fas fa-box-open mr-0.5"></i>${nVends}</span>` : ""}
      </div>` : "";

    html += `
      <div onclick="abrirModalDia(${calAno}, ${calMes}, ${dia})" title="Ver registros deste dia" class="min-h-[64px] border ${ehHoje ? "border-blue-400 bg-blue-50/40" : "border-slate-200"} rounded-md p-1 cursor-pointer hover:border-blue-300 hover:bg-slate-50 transition-colors">
        <span class="text-[10px] font-bold ${ehHoje ? "text-blue-700" : "text-slate-500"}">${dia}</span>
        <div class="flex flex-col gap-0.5 mt-0.5">${chips}</div>
        ${htmlEventos}
      </div>`;
  }
  html += "</div>";
  $("cal-grade").innerHTML = html;
}

function renderizarAgenda() {
  const hoje = new Date().getDay();
  let html = "";

  DIAS_SEMANA.forEach(dia => {
    const filiaisDoDia = filiaisAtivas().filter(f => f.dia_semana === dia.n);
    const ehHoje = dia.n === hoje;

    const itens = filiaisDoDia.map(f => {
      const pendentesLoja = Object.values(vendasCache).filter(v => v.loja_id === f.id && v.status === "pendente").length;
      return `
        <div class="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50 last:border-0">
          <div class="min-w-0">
            <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(nomeLoja(f.id))}</p>
            <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400">${f.periodicidade === "quinzenal" ? "Quinzenal" : "Semanal"}</span>
          </div>
          ${pendentesLoja > 0
            ? `<span class="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded whitespace-nowrap">${pendentesLoja} pendente(s)</span>`
            : `<span class="text-[10px] font-medium text-slate-400 whitespace-nowrap">Em dia</span>`}
        </div>`;
    }).join("");

    html += `
      <div class="border rounded-md overflow-hidden ${ehHoje ? "border-blue-300 bg-blue-50/40" : "border-slate-200 bg-white"}">
        <div class="px-3 py-2 border-b border-slate-100 flex items-center justify-between ${ehHoje ? "bg-blue-100/60" : "bg-slate-50"}">
          <span class="text-[11px] font-extrabold uppercase tracking-wide ${ehHoje ? "text-blue-700" : "text-slate-500"}">${dia.label}</span>
          ${ehHoje ? '<span class="text-[9px] font-bold text-blue-700 bg-white border border-blue-200 px-1.5 py-0.5 rounded uppercase">Hoje</span>' : ""}
        </div>
        <div class="px-3 py-1">
          ${itens || '<p class="text-[11px] text-slate-300 italic py-2">Nenhuma filial</p>'}
        </div>
      </div>`;
  });

  $("agenda-semana").innerHTML = html;
}

/* ---------- Atividade Recente (inclui respostas da equipe e ajustes da loja) ---------- */
function renderizarAtividade(transf, vendas) {
  const eventos = [];

  // Eventos de Sugestões
  transf.forEach(t => {
    eventos.push({
      data: t.data_envio,
      autor: t.enviado_por || "Admin",
      acao: "enviou sugestão para",
      alvo: nomeLoja(t.filial),
      badge: "Sugestão",
      corBadge: "text-slate-600 bg-slate-100",
      onclick: `abrirModalDetalheTransf('${t.id}')`
    });
    if (t.resposta_data) {
      const ehMudanca = t.resposta_tipo === "mudanca" || Boolean(t.resposta_arquivo_nome);
      eventos.push({
        data: t.resposta_data,
        autor: t.respondido_por || nomeLoja(t.filial),
        acao: ehMudanca ? "sugeriu mudança na planilha de" : "aceitou a sugestão de",
        alvo: nomeLoja(t.filial),
        badge: ehMudanca ? "Mudança sugerida" : "Aceita",
        corBadge: ehMudanca ? "text-amber-700 bg-amber-50" : "text-blue-700 bg-blue-50",
        onclick: `abrirModalDetalheTransf('${t.id}')`
      });
    }
    if (t.data_pedido) {
      eventos.push({
        data: t.data_pedido,
        autor: t.pedido_por || "Equipe Transferência",
        acao: "gravou pedido da sugestão de",
        alvo: nomeLoja(t.filial),
        badge: "Gravado",
        corBadge: "text-green-700 bg-green-50",
        onclick: `abrirModalDetalheTransf('${t.id}')`
      });
    }
  });

  // Eventos de Pedidos Avulsos (abertura + respostas da equipe + reenvios da loja)
  vendas.forEach(v => {
    const rota = `${nomeLoja(v.filial_saida)} → ${nomeLoja(v.filial_destino)}`;
    eventos.push({
      data: v.data_envio,
      autor: v.usuario_nome || nomeLoja(v.loja_id),
      acao: "abriu pedido avulso",
      alvo: rota,
      badge: "Novo pedido",
      corBadge: "text-indigo-700 bg-indigo-50",
      onclick: `abrirModalDetalheVenda('${v.id}')`
    });

    const hist = Array.isArray(v.historico_respostas) ? v.historico_respostas : [];
    if (hist.length > 0) {
      hist.forEach(h => {
        const mapaResp = {
          aprovado:          { acao: "aprovou o pedido",         badge: "Aprovado",          cor: "text-green-700 bg-green-50" },
          negado:            { acao: "solicitou ajuste em",      badge: "Ajuste solicitado", cor: "text-amber-700 bg-amber-50" },
          negado_permanente: { acao: "recusou o pedido",         badge: "Recusado",          cor: "text-red-700 bg-red-50" }
        };
        const info = mapaResp[h.tipo] || mapaResp.negado;
        eventos.push({
          data: h.data,
          autor: h.por || "Equipe Transferência",
          acao: info.acao,
          alvo: rota,
          badge: info.badge,
          corBadge: info.cor,
          onclick: `abrirModalDetalheVenda('${v.id}')`
        });
      });
    } else if (v.data_resposta && v.status !== "pendente") {
      // Fallback para registros antigos sem historico_respostas
      const isAprov = v.status === "aprovado";
      const isRecus = v.status === "negado_permanente";
      eventos.push({
        data: v.data_resposta,
        autor: v.respondido_por || "Equipe Transferência",
        acao: isAprov ? "aprovou o pedido" : isRecus ? "recusou o pedido" : "solicitou ajuste em",
        alvo: rota,
        badge: isAprov ? "Aprovado" : isRecus ? "Recusado" : "Ajuste solicitado",
        corBadge: isAprov ? "text-green-700 bg-green-50" : isRecus ? "text-red-700 bg-red-50" : "text-amber-700 bg-amber-50",
        onclick: `abrirModalDetalheVenda('${v.id}')`
      });
    }

    const ajustes = Array.isArray(v.ajustes) ? v.ajustes : [];
    ajustes.forEach(a => {
      eventos.push({
        data: a.data,
        autor: a.por || v.usuario_nome || nomeLoja(v.loja_id),
        acao: "reenviou ajuste em",
        alvo: rota,
        badge: "Reenviado",
        corBadge: "text-blue-700 bg-blue-50",
        onclick: `abrirModalDetalheVenda('${v.id}')`
      });
    });
  });

  const recentes = eventos
    .filter(e => e.data)
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .slice(0, 8);

  if (recentes.length === 0) {
    $("atividade-recente").innerHTML =
      '<p class="py-8 text-center text-slate-400 italic text-sm">Nenhuma atividade registrada ainda.</p>';
    return;
  }

  $("atividade-recente").innerHTML = `<div class="divide-y divide-slate-100">` + recentes.map(ev => `
    <div onclick="${ev.onclick}" class="flex justify-between items-center gap-3 py-3 hover:bg-slate-50 px-2 -mx-2 rounded-md cursor-pointer transition-colors">
      <div class="min-w-0 text-xs text-slate-600 truncate">
        <strong class="text-slate-900 font-bold">${escapeHtml(ev.autor)}</strong>
        <span class="text-slate-500"> ${ev.acao} </span>
        <strong class="text-slate-800 font-semibold">${escapeHtml(ev.alvo)}</strong>
        <span class="text-slate-400 ml-1.5">· ${dataHoraBr(ev.data)}</span>
      </div>
      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0 ${ev.corBadge}">
        ${ev.badge}
      </span>
    </div>`).join("") + `</div>`;
}

/* =========================================================
   ABA: SUGESTÕES — ENVIO PARA A FILIAL (SEM FILIAL DE SAÍDA)
   ========================================================= */
function renderizarDropdownFilial() {
  preencherDropdown(
    "sugestao-filial",
    filiaisAtivas().map(f => ({ valor: f.id, texto: nomeLoja(f.id) })),
    $("input-sugestao-filial")?.value,
    "— Selecione a filial —"
  );
}

function abrirModalSugestao() {
  $("form-sugestao").reset();
  $("input-sugestao-filial").value = "";
  renderizarDropdownFilial();
  $("modal-sugestao").classList.remove("hidden");
}

function fecharModalSugestao() {
  $("modal-sugestao").classList.add("hidden");
}

$("form-sugestao").addEventListener("submit", async e => {
  e.preventDefault();
  const filial = $("input-sugestao-filial").value;
  if (!filial) { mostrarToast("Selecione a filial destino."); return; }

  const btn = $("btn-enviar-sugestao");
  btn.disabled = true;
  btn.innerText = "Enviando...";

  try {
    const arquivo = await lerArquivo($("sugestao-arquivo"));
    const { error } = await supabase.from("sugestoes").insert([{
      filial: filial,
      arquivo_nome: arquivo.nome,
      arquivo_conteudo: arquivo.conteudo,
      obs_sugestao: $("sugestao-obs").value.trim() || null,
      enviado_por: usuarioAtual.nome,
      status: "sugerido",
      baixado_pela_loja: false
    }]);
    if (error) throw error;

    $("form-sugestao").reset();
    $("input-sugestao-filial").value = "";
    fecharModalSugestao();
    await carregarTransferencias();
    renderizarDropdownFilial();
    renderizarInicio();
    renderizarTransferencias();
    mostrarToast(`Sugestão enviada para ${nomeLoja(filial)}.`);
  } catch (err) {
    mostrarToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i> Enviar sugestão';
  }
});

/* =========================================================
   FILTROS E BADGES LIMPOS
   ========================================================= */
function renderizarFiltros() {
  const ops = [{ valor: "", texto: "Todas as filiais" },
    ...filiaisAtivas().map(f => ({ valor: f.id, texto: nomeLoja(f.id) }))];
  preencherDropdown("filtro-transf", ops, filtroTransf);
  preencherDropdown("filtro-vendas", ops, filtroVenda);
  preencherDropdown("filtro-status", [
    { valor: "", texto: "Todas as situações" },
    { valor: "sugerido", texto: "Aguardando loja (pendente de retorno)" },
    { valor: "respondido", texto: "Retornada pela loja (gravar pedidos)" },
    { valor: "pedido", texto: "Pedidos gravados" }
  ], filtroStatusTransf);
  preencherDropdown("filtro-status-venda", [
    { valor: "", texto: "Todas as situações" },
    { valor: "pendente", texto: "Aguardando análise" },
    { valor: "negado", texto: "Ajuste solicitado" },
    { valor: "reenviado", texto: "Reenviado pela loja" },
    { valor: "aprovado", texto: "Aprovado" },
    { valor: "negado_permanente", texto: "Recusado" }
  ], filtroStatusVenda);
  preencherDropdown("filtro-dia", [
    { valor: "", texto: "Todos os dias" },
    ...DIAS_SEMANA.map(d => ({ valor: d.n, texto: d.label }))
  ], filtroDiaVenda);
  preencherDropdownsRegra();
}

function preencherDropdownsRegra() {
  const ops = filiais.map(f => ({ valor: f.id, texto: nomeLoja(f.id) }));
  preencherDropdown("regra-saida", ops, $("input-regra-saida")?.value, "— Selecione —");
  preencherDropdown("regra-destino", ops, $("input-regra-destino")?.value, "— Selecione —");
}

function badgeTransf(t) {
  if (t.status === "pedido")
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-green-600"></span>Pedidos gravados</span>`;
  if (t.status === "respondido") {
    const ehMudanca = t.resposta_tipo === "mudanca" || Boolean(t.resposta_arquivo_nome);
    if (ehMudanca) {
      return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Mudança sugerida</span>`;
    }
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>Aceita pela loja</span>`;
  }
  if (t.baixado_pela_loja) {
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>Baixada pela loja</span>`;
  }
  return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-slate-500"></span>Aguardando loja</span>`;
}

function badgeVenda(v) {
  if (v.status === "aprovado")
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-green-600"></span>Aprovado</span>`;
  if (v.status === "negado_permanente")
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-red-600"></span>Recusado</span>`;
  if (v.status === "negado")
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Ajuste solicitado</span>`;
  if (ehReenviado(v))
    return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>Reenviado pela loja</span>`;
  return `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>Aguardando análise</span>`;
}

function resumirItensInline(itens) {
  if (!Array.isArray(itens) || itens.length === 0) return "";
  const primeiro = itens[0];
  const base = `SKU ${escapeHtml(primeiro.sku)} (${escapeHtml(primeiro.qtd)} un.)${primeiro.pv ? ` · PV ${escapeHtml(primeiro.pv)}` : ""}`;
  return itens.length > 1 ? `${base} +${itens.length - 1}` : base;
}

/* =========================================================
   CARD UNIFICADO DE CONVERSA + PAINEL DE TRIAGEM (X corrigido)
   ========================================================= */
function fecharModalDetalhe() {
  $("modal-detalhe").classList.add("hidden");
  triagemVendaId = null;
  detalheTransfId = null;
}

function renderizarTabelaItens(itens) {
  if (!Array.isArray(itens) || itens.length === 0) return "";
  return `
    <div class="mb-5 border border-slate-200 rounded-md overflow-hidden">
      <div class="bg-slate-50 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between">
        <span class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
          <i class="fas fa-barcode mr-1 text-slate-400"></i> Itens solicitados (${itens.length})
        </span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400 bg-white">
              <th class="py-1.5 px-3">SKU / Produto</th>
              <th class="py-1.5 px-3 w-20">Qtd</th>
              <th class="py-1.5 px-3 w-32">PV da Venda</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 bg-white">
            ${itens.map(it => `
              <tr>
                <td class="py-2 px-3 font-mono font-bold text-slate-800">${escapeHtml(it.sku || "—")}</td>
                <td class="py-2 px-3 font-bold text-slate-700">${escapeHtml(it.qtd || "—")}</td>
                <td class="py-2 px-3 font-mono text-slate-600">${it.pv ? escapeHtml(it.pv) : '<span class="text-slate-300 font-sans italic">Não informado</span>'}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderizarTimelineConversa(v) {
  const evidenciasIniciais = (Array.isArray(v.evidencias) && v.evidencias.length)
    ? v.evidencias
    : (v.arquivo_nome ? [{ nome: v.arquivo_nome, conteudo: v.arquivo_conteudo }] : []);

  const historico = Array.isArray(v.historico_respostas) ? v.historico_respostas : [];
  const ajustesLista = Array.isArray(v.ajustes) ? v.ajustes : [];

  let respostasNormalizadas = [...historico];
  if (respostasNormalizadas.length === 0) {
    if (v.status === "aprovado") {
      respostasNormalizadas.push({
        tipo: "aprovado",
        pedidos: Array.isArray(v.pedidos) ? v.pedidos : [],
        data: v.data_resposta || v.data_envio,
        por: v.respondido_por || "Equipe Transferência"
      });
    } else if (v.status === "negado" || v.status === "negado_permanente") {
      respostasNormalizadas.push({
        tipo: v.status,
        motivo: v.motivo_negacao || "",
        data: v.data_resposta || v.data_envio,
        por: v.respondido_por || "Equipe Transferência"
      });
    }
  }

  const eventos = [
    {
      data: v.data_envio,
      autor: v.usuario_nome || nomeLoja(v.loja_id),
      badge: "Pedido enviado",
      corPonto: "bg-slate-700",
      corBadge: "bg-slate-100 text-slate-700 border-slate-300",
      texto: v.obs,
      evidencias: evidenciasIniciais,
      tipoEvidencia: "inicial"
    },
    ...respostasNormalizadas.map(h => ({
      data: h.data,
      autor: h.por || "Equipe Transferência",
      badge: h.tipo === "aprovado" ? "Aprovado" : h.tipo === "negado_permanente" ? "Recusado" : "Ajuste solicitado",
      corPonto: h.tipo === "aprovado" ? "bg-green-600" : h.tipo === "negado_permanente" ? "bg-red-600" : "bg-amber-500",
      corBadge: h.tipo === "aprovado"
        ? "bg-green-50 text-green-700 border-green-200"
        : h.tipo === "negado_permanente"
          ? "bg-red-50 text-red-700 border-red-200"
          : "bg-amber-50 text-amber-700 border-amber-200",
      texto: h.motivo || null,
      pedidos: h.pedidos || []
    })),
    ...ajustesLista.map(a => ({
      data: a.data,
      autor: a.por || v.usuario_nome || "Loja",
      badge: "Ajuste enviado",
      corPonto: "bg-blue-600",
      corBadge: "bg-blue-50 text-blue-700 border-blue-200",
      texto: a.obs || null,
      evidencias: a.evidencias || [],
      tipoEvidencia: "ajuste",
      dataAjuste: a.data
    }))
  ].sort((a, b) => new Date(a.data) - new Date(b.data));

  const timelineHtml = eventos.map((ev, idx) => {
    const ultimo = idx === eventos.length - 1;

    const anexosHtml = (ev.evidencias || []).length ? `
      <div class="flex flex-wrap gap-1.5 mt-2">
        ${ev.evidencias.map((arq, i) => {
          const fnDownload = ev.tipoEvidencia === "inicial"
            ? `baixarEvidencia('${v.id}', ${i})`
            : `baixarEvidenciaAdmin('${v.id}', ${JSON.stringify(ev.dataAjuste)}, ${i})`;
          return `
            <a href="#" onclick='event.preventDefault(); ${fnDownload}'
               class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-semibold text-slate-700 hover:text-blue-700 transition-colors">
              <i class="fas fa-paperclip text-slate-400"></i>
              <span class="truncate max-w-[220px]">${escapeHtml(arq.nome)}</span>
            </a>`;
        }).join("")}
      </div>` : "";

    const pedidosHtml = (ev.pedidos || []).length ? `
      <div class="mt-2 space-y-1.5">
        ${ev.pedidos.map(p => `
          <div class="flex items-center justify-between gap-2 bg-green-50/70 border border-green-200 rounded-md px-2.5 py-1.5">
            <div class="text-xs text-green-900 truncate">
              <span class="font-mono font-bold">${escapeHtml(p.numero)}</span>
              ${p.obs ? `<span class="text-green-700 ml-1.5">— ${escapeHtml(p.obs)}</span>` : ""}
            </div>
            <button type="button" onclick="copiarTexto('${escapeHtml(p.numero)}')"
                    class="text-[10px] font-bold uppercase tracking-wide text-green-700 hover:text-green-900 bg-white border border-green-200 px-2 py-0.5 rounded flex-shrink-0">
              <i class="fas fa-copy mr-1"></i>Copiar
            </button>
          </div>`).join("")}
      </div>` : "";

    return `
      <div class="relative pl-6 ${ultimo ? "" : "pb-5"}">
        ${ultimo ? "" : `<span class="absolute left-[5px] top-3 bottom-0 w-[2px] bg-slate-200"></span>`}
        <span class="absolute left-0 top-1.5 w-3 h-3 rounded-full ${ev.corPonto} ring-4 ring-white"></span>

        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${ev.corBadge}">
            ${ev.badge}
          </span>
          <span class="text-xs font-bold text-slate-900">${escapeHtml(ev.autor)}</span>
          <span class="text-[11px] text-slate-400">· ${dataHoraBr(ev.data)}</span>
        </div>

        ${ev.texto ? `<p class="text-xs text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">${escapeHtml(ev.texto)}</p>` : ""}
        ${anexosHtml}
        ${pedidosHtml}
      </div>`;
  }).join("");

  return `
    ${renderizarTabelaItens(v.itens)}
    <div class="py-1">${timelineHtml}</div>
  `;
}

function abrirModalDetalheVenda(id) {
  const v = vendasCache[id];
  if (!v) return;
  triagemVendaId = id;
  detalheTransfId = null;

  const box = $("modal-detalhe-box");
  const podeAnalisar = v.status === "pendente";
  const diaInfo = diaAtendimentoFilial(v.loja_id);

  // Cabeçalho full-width com botão X isolado no canto superior direito (sem sobreposição)
  const headerModal = `
    <div class="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
      <div class="min-w-0">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
            ${nomeLoja(v.filial_saida)} <span class="text-slate-400 mx-1">→</span> ${nomeLoja(v.filial_destino)}
          </h2>
          ${badgeVenda(v)}
        </div>
        <p class="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
          <span>Solicitado por <strong class="text-slate-700">${escapeHtml(v.usuario_nome || nomeLoja(v.loja_id))}</strong></span>
          <span>· Origem: <strong class="text-slate-700">${nomeLoja(v.loja_id)}</strong></span>
          ${diaInfo ? `<span>· Atendimento: <strong class="${diaInfo.ehHoje ? "text-emerald-700" : "text-slate-700"}">${diaInfo.label}${diaInfo.ehHoje ? " (Hoje)" : ""}</strong></span>` : ""}
        </p>
      </div>
      <button type="button" onclick="fecharModalDetalhe()" title="Fechar (ESC)"
              class="z-20 w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors text-xl font-medium leading-none flex-shrink-0 outline-none">
        &times;
      </button>
    </div>`;

  if (podeAnalisar) {
    box.classList.remove("max-w-2xl");
    box.classList.add("max-w-4xl");

    $("modal-detalhe-conteudo").innerHTML = `
      ${headerModal}
      <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6 items-start">
        <!-- Coluna Esquerda: Conversa Unificada -->
        <div class="min-w-0">
          ${renderizarTimelineConversa(v)}
        </div>

        <!-- Coluna Direita: Painel de Decisão em Tela Única -->
        <div class="bg-slate-50 border border-slate-200 rounded-md p-4 lg:sticky lg:top-0">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">Ação da equipe de transferência</p>

          <!-- Abas segmentadas -->
          <div class="grid grid-cols-3 gap-1 bg-slate-200/70 p-1 rounded-md mb-4">
            <button type="button" onclick="selecionarAbaTriagem('aprovar')" id="tab-triagem-aprovar"
                    class="py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wide bg-white text-green-700 shadow-sm transition-all">
              Aprovar
            </button>
            <button type="button" onclick="selecionarAbaTriagem('ajuste')" id="tab-triagem-ajuste"
                    class="py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wide text-slate-600 hover:text-slate-900 transition-all">
              Solicitar ajuste
            </button>
            <button type="button" onclick="selecionarAbaTriagem('recusar')" id="tab-triagem-recusar"
                    class="py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wide text-slate-600 hover:text-slate-900 transition-all">
              Recusar
            </button>
          </div>

          <!-- PAINEL 1: APROVAR E REGISTRAR PEDIDOS -->
          <div id="painel-triagem-aprovar" class="space-y-3">
            <p class="text-xs text-slate-500">Informe o(s) número(s) de pedido gerado(s) para aprovar.</p>
            <div id="triagem-pedidos-linhas" class="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-0.5"></div>
            <button type="button" onclick="adicionarLinhaPedidoTriagem()"
                    class="w-full border border-dashed border-slate-300 bg-white hover:border-blue-400 hover:text-blue-700 text-slate-500 text-xs font-bold py-2 rounded-md transition-colors">
              <i class="fas fa-plus mr-1"></i> Adicionar outro pedido
            </button>
            <p id="msg-triagem-aprovar" class="text-xs text-red-600 font-medium hidden"></p>
            <button type="button" onclick="confirmarAprovacaoTriagem()" id="btn-triagem-aprovar"
                    class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 rounded-md uppercase text-xs tracking-wider transition-colors">
              <i class="fas fa-check-circle mr-1"></i> Aprovar e registrar pedido(s)
            </button>
          </div>

          <!-- PAINEL 2: SOLICITAR AJUSTE (LOJA PODE RESPONDER) -->
          <div id="painel-triagem-ajuste" class="hidden space-y-3">
            <p class="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              <i class="fas fa-info-circle mr-1"></i> A loja receberá sua mensagem e poderá <strong>ajustar e reenviar</strong> este pedido.
            </p>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">O que precisa ser ajustado? <span class="text-red-500">*</span></label>
              <textarea id="input-triagem-ajuste" rows="4" placeholder="Escreva claramente o que a loja deve corrigir ou anexar..."
                        class="w-full bg-white border border-slate-300 rounded-md p-2.5 text-sm outline-none focus:border-amber-500"></textarea>
            </div>
            <p id="msg-triagem-ajuste" class="text-xs text-red-600 font-medium hidden"></p>
            <button type="button" onclick="confirmarSolicitacaoAjuste()" id="btn-triagem-ajuste"
                    class="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 rounded-md uppercase text-xs tracking-wider transition-colors">
              <i class="fas fa-reply mr-1"></i> Solicitar ajuste
            </button>
          </div>

          <!-- PAINEL 3: RECUSAR DEFINITIVAMENTE -->
          <div id="painel-triagem-recusar" class="hidden space-y-3">
            <div id="etapa-motivo-recusa" class="space-y-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Motivo da recusa <span class="text-red-500">*</span></label>
                <textarea id="input-triagem-recusa" rows="4" placeholder="Escreva o motivo pelo qual este pedido está sendo recusado..."
                          class="w-full bg-white border border-slate-300 rounded-md p-2.5 text-sm outline-none focus:border-red-500"></textarea>
              </div>
              <p id="msg-triagem-recusa" class="text-xs text-red-600 font-medium hidden"></p>
              <button type="button" onclick="mostrarConfirmacaoRecusa()"
                      class="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-md uppercase text-xs tracking-wider transition-colors">
                <i class="fas fa-ban mr-1"></i> Recusar pedido
              </button>
            </div>

            <div id="etapa-confirmar-recusa" class="hidden space-y-3 bg-white border border-red-200 rounded-md p-3.5 text-center">
              <div class="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <i class="fas fa-exclamation-triangle"></i>
              </div>
              <p class="text-xs font-bold text-slate-800">Confirmar recusa definitiva?</p>
              <p class="text-[11px] text-slate-500 leading-relaxed">A loja <strong>não poderá</strong> responder ou reenviar este pedido. Essa ação não pode ser desfeita.</p>
              <div class="flex gap-2 pt-1">
                <button type="button" onclick="voltarMotivoRecusa()"
                        class="flex-1 border border-slate-300 text-slate-600 hover:bg-slate-100 font-bold py-2 rounded-md uppercase text-[11px] transition-colors">
                  Voltar
                </button>
                <button type="button" onclick="confirmarRecusaDefinitiva()" id="btn-triagem-recusar"
                        class="flex-1 bg-red-700 hover:bg-red-800 text-white font-bold py-2 rounded-md uppercase text-[11px] transition-colors">
                  Sim, recusar
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    adicionarLinhaPedidoTriagem();
  } else {
    box.classList.remove("max-w-4xl");
    box.classList.add("max-w-2xl");

    const avisoAguardandoLoja = v.status === "negado"
      ? `<div class="mt-4 bg-amber-50 border border-amber-200 rounded-md px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
           <i class="fas fa-hourglass-half"></i>
           <span>Ajuste solicitado. Aguardando a loja corrigir e reenviar este pedido.</span>
         </div>`
      : "";

    $("modal-detalhe-conteudo").innerHTML = `
      ${headerModal}
      ${renderizarTimelineConversa(v)}
      ${avisoAguardandoLoja}
    `;
  }

  $("modal-detalhe").classList.remove("hidden");
}

function selecionarAbaTriagem(aba) {
  ["aprovar", "ajuste", "recusar"].forEach(nome => {
    $("painel-triagem-" + nome).classList.toggle("hidden", nome !== aba);
    const tab = $("tab-triagem-" + nome);
    if (nome === aba) {
      const corAtiva = nome === "aprovar" ? "text-green-700" : nome === "ajuste" ? "text-amber-700" : "text-red-700";
      tab.className = `py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wide bg-white ${corAtiva} shadow-sm transition-all`;
    } else {
      tab.className = "py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wide text-slate-600 hover:text-slate-900 transition-all";
    }
  });
}

function adicionarLinhaPedidoTriagem(numero = "", obs = "") {
  const container = $("triagem-pedidos-linhas");
  if (!container) return;
  const linha = document.createElement("div");
  linha.className = "grid grid-cols-[1fr_1.3fr_auto] gap-1.5 items-center";
  linha.innerHTML = `
    <input type="text" placeholder="Nº pedido *" value="${escapeHtml(numero)}"
           class="triagem-pedido-numero bg-white border border-slate-300 rounded-md p-2 text-xs outline-none focus:border-blue-500 font-mono font-bold">
    <input type="text" placeholder="Obs. (opcional)" value="${escapeHtml(obs)}"
           class="triagem-pedido-obs bg-white border border-slate-300 rounded-md p-2 text-xs outline-none focus:border-blue-500">
    <button type="button" onclick="this.closest('div').remove()" title="Remover"
            class="text-slate-400 hover:text-red-500 text-base leading-none px-1 transition-colors">&times;</button>`;
  container.appendChild(linha);
}

async function confirmarAprovacaoTriagem() {
  if (!triagemVendaId) return;
  const linhas = [...document.querySelectorAll("#triagem-pedidos-linhas > div")];
  const pedidos = linhas.map(l => ({
    numero: l.querySelector(".triagem-pedido-numero").value.trim(),
    obs: l.querySelector(".triagem-pedido-obs").value.trim()
  })).filter(p => p.numero);

  const msg = $("msg-triagem-aprovar");
  if (pedidos.length === 0) {
    msg.innerText = "Informe ao menos um número de pedido.";
    msg.classList.remove("hidden");
    return;
  }

  const btn = $("btn-triagem-aprovar");
  btn.disabled = true;
  btn.innerText = "Registrando...";

  const agora = new Date().toISOString();
  const payload = pedidos.map(p => ({ ...p, data: agora }));
  const v = vendasCache[triagemVendaId];
  const historico = [
    ...(Array.isArray(v?.historico_respostas) ? v.historico_respostas : []),
    { tipo: "aprovado", pedidos: payload, data: agora, por: usuarioAtual.nome }
  ];

  try {
    const { error } = await supabase.from("vendas_casadas")
      .update({
        status: "aprovado",
        pedidos: payload,
        data_resposta: agora,
        respondido_por: usuarioAtual.nome,
        historico_respostas: historico
      })
      .eq("id", triagemVendaId);
    if (error) throw error;

    fecharModalDetalhe();
    await carregarVendasSupabase();
    renderizarVendas();
    renderizarInicio();
    mostrarToast(`Pedido aprovado (${pedidos.length} nº registrado).`);
  } catch (err) {
    msg.innerText = "Erro: " + err.message;
    msg.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Aprovar e registrar pedido(s)';
  }
}

async function confirmarSolicitacaoAjuste() {
  if (!triagemVendaId) return;
  const motivo = $("input-triagem-ajuste").value.trim();
  const msg = $("msg-triagem-ajuste");
  if (!motivo) {
    msg.innerText = "Escreva o que a loja precisa ajustar.";
    msg.classList.remove("hidden");
    return;
  }

  const btn = $("btn-triagem-ajuste");
  btn.disabled = true;
  btn.innerText = "Enviando...";

  const agora = new Date().toISOString();
  const v = vendasCache[triagemVendaId];
  const historico = [
    ...(Array.isArray(v?.historico_respostas) ? v.historico_respostas : []),
    { tipo: "negado", motivo, data: agora, por: usuarioAtual.nome }
  ];

  try {
    const { error } = await supabase.from("vendas_casadas")
      .update({
        status: "negado",
        motivo_negacao: motivo,
        data_resposta: agora,
        respondido_por: usuarioAtual.nome,
        historico_respostas: historico
      })
      .eq("id", triagemVendaId);
    if (error) throw error;

    fecharModalDetalhe();
    await carregarVendasSupabase();
    renderizarVendas();
    renderizarInicio();
    mostrarToast("Ajuste solicitado — a loja foi notificada para corrigir.");
  } catch (err) {
    msg.innerText = "Erro: " + err.message;
    msg.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-reply mr-1"></i> Solicitar ajuste';
  }
}

function mostrarConfirmacaoRecusa() {
  const motivo = $("input-triagem-recusa").value.trim();
  const msg = $("msg-triagem-recusa");
  if (!motivo) {
    msg.innerText = "Escreva o motivo da recusa.";
    msg.classList.remove("hidden");
    return;
  }
  msg.classList.add("hidden");
  $("etapa-motivo-recusa").classList.add("hidden");
  $("etapa-confirmar-recusa").classList.remove("hidden");
}

function voltarMotivoRecusa() {
  $("etapa-confirmar-recusa").classList.add("hidden");
  $("etapa-motivo-recusa").classList.remove("hidden");
}

async function confirmarRecusaDefinitiva() {
  if (!triagemVendaId) return;
  const motivo = $("input-triagem-recusa").value.trim();
  if (!motivo) {
    voltarMotivoRecusa();
    return;
  }

  const btn = $("btn-triagem-recusar");
  btn.disabled = true;
  btn.innerText = "Recusando...";

  const agora = new Date().toISOString();
  const v = vendasCache[triagemVendaId];
  const historico = [
    ...(Array.isArray(v?.historico_respostas) ? v.historico_respostas : []),
    { tipo: "negado_permanente", motivo, data: agora, por: usuarioAtual.nome }
  ];

  try {
    const { error } = await supabase.from("vendas_casadas")
      .update({
        status: "negado_permanente",
        motivo_negacao: motivo,
        data_resposta: agora,
        respondido_por: usuarioAtual.nome,
        historico_respostas: historico
      })
      .eq("id", triagemVendaId);
    if (error) throw error;

    fecharModalDetalhe();
    await carregarVendasSupabase();
    renderizarVendas();
    renderizarInicio();
    mostrarToast("Pedido recusado definitivamente.");
  } catch (err) {
    mostrarToast("Erro: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerText = "Sim, recusar";
  }
}

/* Downloads de evidências */
function baixarEvidencia(vendaId, i) {
  const v = vendasCache[vendaId];
  if (!v) return;
  const lista = (Array.isArray(v.evidencias) && v.evidencias.length)
    ? v.evidencias
    : (v.arquivo_nome ? [{ nome: v.arquivo_nome, conteudo: v.arquivo_conteudo }] : []);
  if (lista[i]) baixarArquivo(lista[i].nome, lista[i].conteudo);
}

function baixarEvidenciaAdmin(vendaId, dataAjuste, i) {
  const v = vendasCache[vendaId];
  if (!v || !Array.isArray(v.ajustes)) return;
  const ajuste = v.ajustes.find(a => a.data === dataAjuste);
  if (ajuste?.evidencias?.[i]) {
    baixarArquivo(ajuste.evidencias[i].nome, ajuste.evidencias[i].conteudo);
  }
}

/* =========================================================
   ABA: PEDIDOS AVULSOS — REDESIGN LIMPO E ESCANEÁVEL
   ========================================================= */
function filtrarBuscaVendas(texto) {
  buscaVenda = texto.trim().toLowerCase();
  renderizarVendas();
}

function renderizarVendas() {
  let lista = Object.values(vendasCache)
    .sort((a, b) => new Date(b.data_envio) - new Date(a.data_envio));

  if (filtroVenda) {
    lista = lista.filter(v =>
      v.filial_saida === filtroVenda || v.filial_destino === filtroVenda || v.loja_id === filtroVenda
    );
  }

  if (filtroStatusVenda) {
    lista = lista.filter(v => statusChaveVenda(v) === filtroStatusVenda);
  }

  if (filtroDiaVenda !== "") {
    lista = lista.filter(v => {
      const f = filiais.find(x => x.id === v.loja_id);
      return f && String(f.dia_semana) === String(filtroDiaVenda);
    });
  }

  if (buscaVenda) {
    lista = lista.filter(v => {
      const textoItens = Array.isArray(v.itens)
        ? v.itens.map(it => `${it.sku || ""} ${it.pv || ""}`).join(" ")
        : "";
      const textoPedidos = Array.isArray(v.pedidos)
        ? v.pedidos.map(p => `${p.numero || ""} ${p.obs || ""}`).join(" ")
        : "";
      const alvo = [
        v.usuario_nome,
        nomeLoja(v.loja_id),
        nomeLoja(v.filial_saida),
        nomeLoja(v.filial_destino),
        v.obs,
        textoItens,
        textoPedidos
      ].join(" ").toLowerCase();
      return alvo.includes(buscaVenda);
    });
  }

  const contador = $("contador-vendas");
  if (contador) contador.innerText = lista.length;

  const container = $("lista-vendas");
  if (!container) return;

  if (lista.length === 0) {
    const temFiltro = filtroVenda || filtroDiaVenda !== "" || filtroStatusVenda || buscaVenda;
    container.innerHTML = `<p class="py-12 text-center text-slate-400 italic text-sm">${temFiltro ? "Nenhum pedido avulso encontrado para este filtro." : "Nenhum pedido avulso recebido."}</p>`;
    return;
  }

  container.innerHTML = lista.map(v => {
    const ch = statusChaveVenda(v);
    const diaInfo = diaAtendimentoFilial(v.loja_id);
    const itensResumo = resumirItensInline(v.itens);
    const pedidos = Array.isArray(v.pedidos) ? v.pedidos : [];

    // Informação secundária única e discreta (sem caixas gritantes)
    let detalheSecundario = "";
    if (ch === "aprovado" && pedidos.length) {
      detalheSecundario = `
        <span class="inline-flex items-center gap-1.5 flex-wrap">
          ${pedidos.map(p => `
            <button type="button" onclick="event.stopPropagation(); copiarTexto('${escapeHtml(p.numero)}')" title="Copiar nº do pedido"
                    class="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 hover:bg-green-50 hover:text-green-700 px-2 py-0.5 rounded transition-colors">
              #${escapeHtml(p.numero)} <i class="fas fa-copy text-[9px] opacity-60"></i>
            </button>`).join("")}
        </span>`;
    } else if ((ch === "negado" || ch === "negado_permanente") && v.motivo_negacao) {
      detalheSecundario = `<span class="text-slate-400 truncate">· Motivo: <span class="text-slate-600">${escapeHtml(v.motivo_negacao)}</span></span>`;
    }

    return `
      <div onclick="abrirModalDetalheVenda('${v.id}')"
           class="px-5 py-3.5 hover:bg-slate-50/90 transition-colors cursor-pointer flex items-center justify-between gap-4">
        <div class="min-w-0 flex-1">
          <!-- Linha 1: Rota + indicador sutil apenas se hoje for o dia da filial -->
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-sm text-slate-900">${nomeLoja(v.filial_saida)} <span class="text-slate-400 font-normal">→</span> ${nomeLoja(v.filial_destino)}</span>
            ${diaInfo?.ehHoje ? `<span class="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">● Dia da filial</span>` : ""}
          </div>

          <!-- Linha 2: Quem + Data + SKU/Pedido/Motivo -->
          <div class="flex items-center gap-2 flex-wrap text-xs text-slate-500 mt-1">
            <span>${escapeHtml(v.usuario_nome || nomeLoja(v.loja_id))} · ${dataHoraBr(v.data_envio)}</span>
            ${itensResumo ? `<span class="text-slate-700 font-medium">· ${itensResumo}</span>` : ""}
            ${detalheSecundario}
          </div>
        </div>

        <!-- Direita: Status + Ação única -->
        <div class="flex items-center gap-3 flex-shrink-0">
          ${badgeVenda(v)}
          ${v.status === "pendente"
            ? `<span class="bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors">Analisar</span>`
            : `<i class="fas fa-chevron-right text-slate-300 text-xs"></i>`}
        </div>
      </div>`;
  }).join("");
}

/* =========================================================
   SUGESTÕES — MODAL UNIFICADO (TIMELINE + GRAVAR PEDIDOS + OBS GERAL)
   ========================================================= */
function blocoPedidos(pedidos) {
  return `<div class="rounded-md border border-green-200 bg-green-50 px-2.5 py-2 flex flex-col gap-0.5">
    ${pedidos.map(p => `<p class="text-[11px] text-green-800"><strong class="font-mono">${escapeHtml(p.numero)}</strong>${p.obs ? ` <span class="text-green-700">— ${escapeHtml(p.obs)}</span>` : ""}</p>`).join("")}
  </div>`;
}

function blocoFase(titulo, linhas) {
  const conteudo = linhas.filter(Boolean).join("");
  if (!conteudo) return "";
  return `<div>
    <span class="text-slate-400 font-bold uppercase text-[9px] tracking-wide block mb-1">${titulo}</span>
    <div class="border border-slate-200 bg-slate-50/60 rounded-md px-3 py-2 flex flex-col gap-1">${conteudo}</div>
  </div>`;
}

function renderizarTimelineSugestao(t) {
  const pedidosT = Array.isArray(t.pedidos) ? t.pedidos : [];
  const obsGeralSalva = t.obs_geral || pedidosT.find(p => p.obs_geral)?.obs_geral || "";
  const ehMudanca = t.resposta_tipo === "mudanca" || Boolean(t.resposta_arquivo_nome);

  const eventos = [
    {
      data: t.data_envio,
      autor: t.enviado_por || "Admin",
      badge: "Sugestão enviada",
      corPonto: "bg-slate-700",
      corBadge: "bg-slate-100 text-slate-700 border-slate-300",
      texto: t.obs_sugestao || null,
      arquivo: t.arquivo_nome ? { nome: t.arquivo_nome, tipo: "sugestao" } : null,
      statusDownload: t.status === "sugerido"
        ? (t.baixado_pela_loja ? "Planilha já baixada pela loja" : "Aguardando a loja baixar a planilha")
        : null
    }
  ];

  if (t.status === "respondido" || t.status === "pedido" || t.resposta_data) {
    eventos.push({
      data: t.resposta_data || t.data_envio,
      autor: t.respondido_por || nomeLoja(t.filial),
      badge: ehMudanca ? "Mudança sugerida pela loja" : "Sugestão aceita pela loja",
      corPonto: ehMudanca ? "bg-amber-500" : "bg-blue-600",
      corBadge: ehMudanca
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-blue-50 text-blue-700 border-blue-200",
      texto: t.resposta_obs || (ehMudanca ? "Planilha ajustada enviada pela loja." : "A loja aceitou a sugestão integralmente."),
      arquivo: t.resposta_arquivo_nome ? { nome: t.resposta_arquivo_nome, tipo: "resposta" } : null
    });
  }

  if (t.status === "pedido") {
    eventos.push({
      data: t.data_pedido || t.data_envio,
      autor: t.pedido_por || "Equipe Transferência",
      badge: "Pedidos gravados",
      corPonto: "bg-green-600",
      corBadge: "bg-green-50 text-green-700 border-green-200",
      obsGeral: obsGeralSalva || null,
      pedidos: pedidosT
    });
  }

  return `<div class="py-1">` + eventos.map((ev, idx) => {
    const ultimo = idx === eventos.length - 1;

    const anexoHtml = ev.arquivo ? `
      <div class="flex flex-wrap gap-1.5 mt-2">
        <a href="#" onclick="event.preventDefault(); baixarTransfPorId('${t.id}', '${ev.arquivo.tipo}')"
           class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-semibold text-slate-700 hover:text-blue-700 transition-colors">
          <i class="fas fa-file-excel text-emerald-600"></i>
          <span class="truncate max-w-[240px]">${escapeHtml(ev.arquivo.nome)}</span>
          <i class="fas fa-download text-[10px] text-slate-400"></i>
        </a>
      </div>` : "";

    const downloadTagHtml = ev.statusDownload ? `
      <p class="text-[11px] font-medium mt-1.5 ${t.baixado_pela_loja ? "text-sky-700" : "text-amber-700"}">
        <i class="fas ${t.baixado_pela_loja ? "fa-check-circle" : "fa-hourglass-half"} mr-1"></i>${ev.statusDownload}
      </p>` : "";

    const obsGeralHtml = ev.obsGeral ? `
      <div class="mt-2 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
        <span class="text-[9px] font-extrabold uppercase tracking-wide text-slate-400 block mb-0.5">Observação geral do Admin</span>
        <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(ev.obsGeral)}</p>
      </div>` : "";

    const pedidosHtml = (ev.pedidos || []).length ? `
      <div class="mt-2 space-y-1.5">
        ${ev.pedidos.map(p => `
          <div class="flex items-center justify-between gap-2 bg-green-50/70 border border-green-200 rounded-md px-2.5 py-1.5">
            <div class="text-xs text-green-900 truncate">
              <span class="font-mono font-bold">${escapeHtml(p.numero)}</span>
              ${p.obs ? `<span class="text-green-700 ml-1.5">— ${escapeHtml(p.obs)}</span>` : ""}
            </div>
            <button type="button" onclick="copiarTexto('${escapeHtml(p.numero)}')"
                    class="text-[10px] font-bold uppercase tracking-wide text-green-700 hover:text-green-900 bg-white border border-green-200 px-2 py-0.5 rounded flex-shrink-0">
              <i class="fas fa-copy mr-1"></i>Copiar
            </button>
          </div>`).join("")}
      </div>` : "";

    return `
      <div class="relative pl-6 ${ultimo ? "" : "pb-5"}">
        ${ultimo ? "" : `<span class="absolute left-[5px] top-3 bottom-0 w-[2px] bg-slate-200"></span>`}
        <span class="absolute left-0 top-1.5 w-3 h-3 rounded-full ${ev.corPonto} ring-4 ring-white"></span>

        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${ev.corBadge}">
            ${ev.badge}
          </span>
          <span class="text-xs font-bold text-slate-900">${escapeHtml(ev.autor)}</span>
          <span class="text-[11px] text-slate-400">· ${dataHoraBr(ev.data)}</span>
        </div>

        ${ev.texto ? `<p class="text-xs text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">${escapeHtml(ev.texto)}</p>` : ""}
        ${anexoHtml}
        ${downloadTagHtml}
        ${obsGeralHtml}
        ${pedidosHtml}
      </div>`;
  }).join("") + `</div>`;
}

function abrirModalDetalheTransf(id) {
  const t = transferenciasCache[id];
  if (!t) return;
  detalheTransfId = id;
  triagemVendaId = null;

  const box = $("modal-detalhe-box");
  const diaInfo = diaAtendimentoFilial(t.filial);
  const prontaParaGravar = t.status === "respondido";
  const aguardandoLoja = t.status === "sugerido";

  const headerModal = `
    <div class="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
      <div class="min-w-0">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
            Sugestão de transferência · ${nomeLoja(t.filial)}
          </h2>
          ${badgeTransf(t)}
        </div>
        <p class="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
          <span>Enviada por <strong class="text-slate-700">${escapeHtml(t.enviado_por || "Admin")}</strong> em ${dataHoraBr(t.data_envio)}</span>
          ${diaInfo ? `<span>· Atendimento: <strong class="${diaInfo.ehHoje ? "text-emerald-700" : "text-slate-700"}">${diaInfo.label}${diaInfo.ehHoje ? " (Hoje)" : ""}</strong></span>` : ""}
        </p>
      </div>
      <button type="button" onclick="fecharModalDetalhe()" title="Fechar (ESC)"
              class="z-20 w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors text-xl font-medium leading-none flex-shrink-0 outline-none">
        &times;
      </button>
    </div>`;

  if (prontaParaGravar) {
    box.classList.remove("max-w-2xl");
    box.classList.add("max-w-4xl");

    $("modal-detalhe-conteudo").innerHTML = `
      ${headerModal}
      <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6 items-start">
        <!-- Coluna Esquerda: Histórico da Sugestão + Planilhas para Download -->
        <div class="min-w-0">
          ${renderizarTimelineSugestao(t)}
        </div>

        <!-- Coluna Direita: Gravar Pedidos + Obs individual + Obs Geral -->
        <div class="bg-slate-50 border border-slate-200 rounded-md p-4 lg:sticky lg:top-0 space-y-3">
          <div class="flex items-center gap-2">
            <i class="fas fa-clipboard-check text-green-600"></i>
            <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Gravar pedidos da sugestão</p>
          </div>
          <p class="text-xs text-slate-500 leading-relaxed">
            Informe o(s) pedido(s) gravado(s), a observação de cada pedido e uma observação geral sobre o atendimento.
          </p>

          <div>
            <label class="block text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">Pedidos gravados <span class="text-red-500">*</span></label>
            <div id="sugestao-pedidos-linhas" class="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-0.5"></div>
            <button type="button" onclick="adicionarLinhaPedidoSugestao()"
                    class="mt-2 w-full border border-dashed border-slate-300 bg-white hover:border-blue-400 hover:text-blue-700 text-slate-500 text-xs font-bold py-2 rounded-md transition-colors">
              <i class="fas fa-plus mr-1"></i> Adicionar outro pedido
            </button>
          </div>

          <div>
            <label class="block text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">Observação geral (opcional)</label>
            <textarea id="input-sugestao-obs-geral" rows="3"
                      placeholder="Ex.: Sugestão aceita integralmente / Item XYZ não foi incluído por falta de saldo..."
                      class="w-full bg-white border border-slate-300 rounded-md p-2.5 text-xs outline-none focus:border-blue-500"></textarea>
          </div>

          <p id="msg-gravar-sugestao" class="text-xs text-red-600 font-medium hidden"></p>

          <button type="button" onclick="confirmarGravacaoSugestao()" id="btn-gravar-sugestao"
                  class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 rounded-md uppercase text-xs tracking-wider transition-colors">
            <i class="fas fa-check-circle mr-1"></i> Gravar pedido(s)
          </button>
        </div>
      </div>`;

    adicionarLinhaPedidoSugestao();
  } else if (aguardandoLoja) {
    box.classList.remove("max-w-2xl");
    box.classList.add("max-w-4xl");

    $("modal-detalhe-conteudo").innerHTML = `
      ${headerModal}
      <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6 items-start">
        <div class="min-w-0">
          ${renderizarTimelineSugestao(t)}
        </div>

        <div class="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Andamento do fluxo</p>
          <div class="space-y-2.5 text-xs">
            <div class="flex items-start gap-2.5">
              <span class="w-5 h-5 rounded-full bg-green-100 text-green-700 flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5"><i class="fas fa-check"></i></span>
              <div>
                <p class="font-bold text-slate-800">1. Planilha enviada pelo Admin</p>
                <p class="text-slate-500 text-[11px]">${escapeHtml(t.arquivo_nome)}</p>
              </div>
            </div>
            <div class="flex items-start gap-2.5">
              <span class="w-5 h-5 rounded-full ${t.baixado_pela_loja ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"} flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">
                <i class="fas ${t.baixado_pela_loja ? "fa-check" : "fa-download"}"></i>
              </span>
              <div>
                <p class="font-bold text-slate-800">2. Download obrigatório pela loja</p>
                <p class="text-slate-500 text-[11px]">${t.baixado_pela_loja ? "Concluído — a loja já baixou a planilha." : "Pendente — a loja precisa baixar antes de responder."}</p>
              </div>
            </div>
            <div class="flex items-start gap-2.5">
              <span class="w-5 h-5 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">3</span>
              <div>
                <p class="font-bold text-slate-700">3. Retorno da loja</p>
                <p class="text-slate-500 text-[11px]">A loja irá <strong>Aceitar a sugestão</strong> ou <strong>Sugerir mudança</strong> anexando a planilha ajustada.</p>
              </div>
            </div>
            <div class="flex items-start gap-2.5">
              <span class="w-5 h-5 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">4</span>
              <div>
                <p class="font-bold text-slate-700">4. Gravação dos pedidos pelo Admin</p>
                <p class="text-slate-500 text-[11px]">Assim que a loja responder, o formulário para gravar os pedidos aparecerá aqui.</p>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  } else {
    box.classList.remove("max-w-4xl");
    box.classList.add("max-w-2xl");

    $("modal-detalhe-conteudo").innerHTML = `
      ${headerModal}
      ${renderizarTimelineSugestao(t)}
    `;
  }

  $("modal-detalhe").classList.remove("hidden");
}

function adicionarLinhaPedidoSugestao(numero = "", obs = "") {
  const container = $("sugestao-pedidos-linhas");
  if (!container) return;
  const linha = document.createElement("div");
  linha.className = "grid grid-cols-[1fr_1.3fr_auto] gap-1.5 items-center";
  linha.innerHTML = `
    <input type="text" placeholder="Nº pedido *" value="${escapeHtml(numero)}"
           class="sugestao-pedido-numero bg-white border border-slate-300 rounded-md p-2 text-xs outline-none focus:border-blue-500 font-mono font-bold">
    <input type="text" placeholder="Obs. do pedido" value="${escapeHtml(obs)}"
           class="sugestao-pedido-obs bg-white border border-slate-300 rounded-md p-2 text-xs outline-none focus:border-blue-500">
    <button type="button" onclick="this.closest('div').remove()" title="Remover"
            class="text-slate-400 hover:text-red-500 text-base leading-none px-1 transition-colors">&times;</button>`;
  container.appendChild(linha);
}

async function confirmarGravacaoSugestao() {
  if (!detalheTransfId) return;
  const linhas = [...document.querySelectorAll("#sugestao-pedidos-linhas > div")];
  const pedidos = linhas.map(l => ({
    numero: l.querySelector(".sugestao-pedido-numero").value.trim(),
    obs: l.querySelector(".sugestao-pedido-obs").value.trim()
  })).filter(p => p.numero);

  const msg = $("msg-gravar-sugestao");
  msg.classList.add("hidden");

  if (pedidos.length === 0) {
    msg.innerText = "Informe ao menos um número de pedido gravado.";
    msg.classList.remove("hidden");
    return;
  }

  const obsGeral = $("input-sugestao-obs-geral").value.trim();
  const btn = $("btn-gravar-sugestao");
  btn.disabled = true;
  btn.innerText = "Gravando...";

  const agora = new Date().toISOString();
  const payload = pedidos.map((p, idx) => ({
    ...p,
    data: agora,
    ...(idx === 0 && obsGeral ? { obs_geral: obsGeral } : {})
  }));

  try {
    let { error } = await supabase.from("sugestoes")
      .update({
        status: "pedido",
        pedidos: payload,
        obs_geral: obsGeral || null,
        data_pedido: agora,
        pedido_por: usuarioAtual.nome
      })
      .eq("id", detalheTransfId);

    // Fallback automático caso a coluna obs_geral ainda não tenha sido criada na tabela sugestoes
    if (error && String(error.message || "").includes("obs_geral")) {
      const retry = await supabase.from("sugestoes")
        .update({
          status: "pedido",
          pedidos: payload,
          data_pedido: agora,
          pedido_por: usuarioAtual.nome
        })
        .eq("id", detalheTransfId);
      error = retry.error;
    }

    if (error) throw error;

    fecharModalDetalhe();
    await carregarTransferencias();
    renderizarTransferencias();
    renderizarInicio();
    mostrarToast(`${pedidos.length} pedido(s) gravado(s) com sucesso.`);
  } catch (err) {
    msg.innerText = "Erro: " + err.message;
    msg.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Gravar pedido(s)';
  }
}

function abrirModalDia(ano, mes, dia) {
  const inicio = new Date(ano, mes, dia, 0, 0, 0, 0);
  const fim = new Date(ano, mes, dia, 23, 59, 59, 999);
  const noDia = d => { const x = new Date(d); return x >= inicio && x <= fim; };

  const sugs = Object.values(transferenciasCache)
    .filter(t => noDia(t.data_envio))
    .sort((a, b) => new Date(a.data_envio) - new Date(b.data_envio));
  const vends = Object.values(vendasCache)
    .filter(v => noDia(v.data_envio))
    .sort((a, b) => new Date(a.data_envio) - new Date(b.data_envio));

  const box = $("modal-detalhe-box");
  box.classList.remove("max-w-4xl");
  box.classList.add("max-w-2xl");

  $("modal-detalhe-conteudo").innerHTML = `
    <div class="flex items-start justify-between gap-4 border-b border-slate-200 pb-3.5 mb-4">
      <div>
        <h2 class="text-lg font-bold text-slate-800">${inicio.toLocaleDateString("pt-BR")}</h2>
        <p class="text-xs text-slate-500 mt-0.5">${sugs.length} sugestão(ões) · ${vends.length} pedido(s) avulso(s)</p>
      </div>
      <button type="button" onclick="fecharModalDetalhe()"
              class="z-20 w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors text-xl font-medium leading-none flex-shrink-0 outline-none">
        &times;
      </button>
    </div>

    ${sugs.length ? `
      <p class="text-[10px] font-extrabold uppercase tracking-wide text-slate-400 mb-1.5 flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full bg-green-500"></span> Sugestões
      </p>
      <div class="flex flex-col gap-2 mb-4">
        ${sugs.map(t => `
          <div onclick="fecharModalDetalhe(); abrirModalDetalheTransf('${t.id}')" class="border border-slate-200 rounded-md p-3 flex justify-between items-center gap-2 flex-wrap hover:bg-slate-50 cursor-pointer transition-colors">
            <div class="flex items-baseline gap-2 flex-wrap min-w-0">
              <span class="text-sm font-bold text-slate-800">${nomeLoja(t.filial)}</span>
              <span class="text-[11px] text-slate-400">${new Date(t.data_envio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              ${badgeTransf(t)}
              <i class="fas fa-chevron-right text-slate-300 text-xs"></i>
            </div>
          </div>`).join("")}
      </div>` : ""}

    ${vends.length ? `
      <p class="text-[10px] font-extrabold uppercase tracking-wide text-slate-400 mb-1.5 flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full bg-indigo-400"></span> Pedidos Avulsos
      </p>
      <div class="flex flex-col gap-2">
        ${vends.map(v => `
          <div onclick="fecharModalDetalhe(); abrirModalDetalheVenda('${v.id}')" class="border border-slate-200 rounded-md p-3 flex justify-between items-center gap-2 flex-wrap hover:bg-slate-50 cursor-pointer transition-colors">
            <div class="flex items-baseline gap-2 flex-wrap min-w-0">
              <span class="text-sm font-bold text-slate-800">${nomeLoja(v.filial_saida)} → ${nomeLoja(v.filial_destino)}</span>
              <span class="text-[11px] text-slate-500">(${escapeHtml(v.usuario_nome || nomeLoja(v.loja_id))})</span>
              <span class="text-[11px] text-slate-400">${new Date(v.data_envio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              ${badgeVenda(v)}
              <i class="fas fa-chevron-right text-slate-300 text-xs"></i>
            </div>
          </div>`).join("")}
      </div>` : ""}

    ${!sugs.length && !vends.length ? '<p class="text-xs text-slate-400 italic py-4 text-center">Nada enviado neste dia.</p>' : ""}`;
  $("modal-detalhe").classList.remove("hidden");
}

function renderizarTransferencias() {
  let lista = Object.values(transferenciasCache)
    .sort((a, b) => new Date(b.data_envio) - new Date(a.data_envio));
  if (filtroTransf) lista = lista.filter(t => t.filial === filtroTransf);
  if (filtroStatusTransf) lista = lista.filter(t => t.status === filtroStatusTransf);
  const container = $("lista-transferencias");
  if (!container) return;

  if (lista.length === 0) {
    container.innerHTML = `<p class="py-8 text-center text-slate-400 italic text-sm">${filtroTransf ? "Nenhuma transferência para esta filial." : "Nenhuma transferência enviada ainda."}</p>`;
    return;
  }

  container.innerHTML = lista.map(t => {
    const pedidos = Array.isArray(t.pedidos) ? t.pedidos : [];
    const ehMudanca = t.resposta_tipo === "mudanca" || Boolean(t.resposta_arquivo_nome);

    let detalheSecundario = "";
    if (t.status === "pedido" && pedidos.length) {
      detalheSecundario = `
        <span class="inline-flex items-center gap-1.5 flex-wrap">
          ${pedidos.map(p => `
            <button type="button" onclick="event.stopPropagation(); copiarTexto('${escapeHtml(p.numero)}')" title="Copiar nº do pedido"
                    class="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 hover:bg-green-50 hover:text-green-700 px-2 py-0.5 rounded transition-colors">
              #${escapeHtml(p.numero)} <i class="fas fa-copy text-[9px] opacity-60"></i>
            </button>`).join("")}
        </span>`;
    } else if (t.status === "respondido") {
      detalheSecundario = ehMudanca
        ? `<span class="text-amber-700 font-medium truncate">· Planilha ajustada: ${escapeHtml(t.resposta_arquivo_nome || "")}</span>`
        : `<span class="text-blue-700 font-medium truncate">· Sugestão aceita pela loja</span>`;
    } else if (t.baixado_pela_loja) {
      detalheSecundario = `<span class="text-sky-700 truncate">· Planilha baixada pela loja</span>`;
    }

    return `
      <div onclick="abrirModalDetalheTransf('${t.id}')"
           class="bg-white border border-slate-200 rounded-md p-3.5 transition-colors ${t.status === "respondido" ? "border-l-4 border-l-blue-600 hover:bg-blue-50/30" : "hover:bg-slate-50"} cursor-pointer">
        <div class="flex justify-between items-center gap-3 flex-wrap">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-sm text-slate-900">${nomeLoja(t.filial)}</span>
              ${t.arquivo_nome ? `<span class="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-medium"><i class="fas fa-file-excel text-emerald-600 mr-1"></i>${escapeHtml(t.arquivo_nome)}</span>` : ""}
            </div>
            <div class="flex items-center gap-2 flex-wrap text-xs text-slate-500 mt-1">
              <span>Enviada em ${dataHoraBr(t.data_envio)} por ${escapeHtml(t.enviado_por || "Admin")}</span>
              ${t.resposta_data ? `<span>· Retorno ${dataHoraBr(t.resposta_data)}</span>` : ""}
              ${detalheSecundario}
            </div>
          </div>
          <div class="flex items-center gap-2.5 flex-shrink-0">
            ${badgeTransf(t)}
            ${t.status === "respondido"
              ? `<span class="bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors">Gravar pedidos</span>`
              : `<i class="fas fa-chevron-right text-slate-300 text-xs"></i>`}
          </div>
        </div>
      </div>`;
  }).join("");
}

function baixarTransfPorId(id, tipo) {
  const t = transferenciasCache[id];
  if (!t) return;
  if (tipo === "sugestao" && t.arquivo_conteudo) baixarArquivo(t.arquivo_nome, t.arquivo_conteudo);
  if (tipo === "resposta" && t.resposta_arquivo_conteudo) baixarArquivo(t.resposta_arquivo_nome, t.resposta_arquivo_conteudo);
}

function adicionarLinhaPedido(numero = "", obs = "") {
  const container = $("pedidos-linhas");
  if (!container) return;
  const linha = document.createElement("div");
  linha.className = "grid grid-cols-[1fr_1.4fr_auto] gap-2 items-start";
  linha.innerHTML = `
    <input type="text" placeholder="Nº do pedido *" value="${escapeHtml(numero)}"
           class="pedido-numero border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-blue-500 font-mono">
    <input type="text" placeholder="Observação (conteúdo do pedido)" value="${escapeHtml(obs)}"
           class="pedido-obs border border-slate-300 rounded-md p-2 text-sm outline-none focus:border-blue-500">
    <button type="button" onclick="this.closest('div').remove()" title="Remover"
            class="text-slate-300 hover:text-red-500 text-lg leading-none px-1 transition-colors">&times;</button>`;
  container.appendChild(linha);
}

function abrirModalPedido(tipo, id) {
  if (tipo !== "transferencia") return;
  abrirModalDetalheTransf(id);
}

function fecharModalPedido() {
  if ($("modal-pedido")) $("modal-pedido").classList.add("hidden");
  modalContexto = null;
}

async function confirmarPedido() {
  const linhas = [...document.querySelectorAll("#pedidos-linhas > div")];
  const pedidos = linhas.map(l => ({
    numero: l.querySelector(".pedido-numero").value.trim(),
    obs: l.querySelector(".pedido-obs").value.trim()
  })).filter(p => p.numero);

  if (pedidos.length === 0) {
    $("msg-modal-pedido").innerText = "Informe ao menos um número de pedido.";
    $("msg-modal-pedido").classList.remove("hidden");
    return;
  }

  const btn = $("btn-confirmar-pedido");
  btn.disabled = true;
  btn.innerText = "Registrando...";

  const agora = new Date().toISOString();
  const payload = pedidos.map(p => ({ ...p, data: agora }));

  try {
    const { error } = await supabase.from("sugestoes")
      .update({ status: "pedido", pedidos: payload, data_pedido: agora, pedido_por: usuarioAtual.nome })
      .eq("id", modalContexto.id);
    if (error) throw error;
    await carregarTransferencias();
    renderizarTransferencias();
    renderizarInicio();
    fecharModalPedido();
    mostrarToast(`${pedidos.length} pedido(s) registrado(s) com sucesso.`);
  } catch (err) {
    $("msg-modal-pedido").innerText = "Erro: " + err.message;
    $("msg-modal-pedido").classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerText = "Registrar pedido(s)";
  }
}

/* =========================================================
   ACORDEÃO DAS CONFIGURAÇÕES
   ========================================================= */
function toggleAccordion(id) {
  const corpo = $(id);
  const seta = $("seta-" + id);
  if (!corpo) return;
  corpo.classList.toggle("hidden");
  seta?.classList.toggle("rotate-180", !corpo.classList.contains("hidden"));
}

/* =========================================================
   ABA: CONFIGURAÇÕES — aprovações, filiais e regras
   ========================================================= */
const ROLES_APROVACAO = ["gestor", "supervisor", "vendedor", "administrativo"];

function renderizarAprovacoes(lista) {
  const container = $("lista-aprovacoes");
  const badge = $("badge-aprovacoes");
  const badgeMenu = $("badge-menu-config");

  if (lista.length === 0) {
    badge.classList.add("hidden");
    badgeMenu?.classList.add("hidden");
    container.innerHTML = '<p class="py-6 text-center text-slate-400 italic text-sm">Nenhum cadastro aguardando aprovação.</p>';
    return;
  }

  badge.classList.remove("hidden");
  badge.innerText = lista.length;
  if (badgeMenu) {
    badgeMenu.classList.remove("hidden");
    badgeMenu.innerText = lista.length;
  }

  $("cfg-aprov")?.classList.remove("hidden");
  $("seta-cfg-aprov")?.classList.add("rotate-180");

  container.innerHTML = lista.map(u => `
    <div class="py-4 border-b border-slate-100 last:border-0">
      <div class="flex flex-col lg:flex-row lg:items-center gap-3">
        <div class="lg:w-72 min-w-0">
          <p class="text-sm font-bold text-slate-800 truncate">${escapeHtml(u.nome)}</p>
          <p class="text-[11px] text-slate-400 truncate">${escapeHtml(u.email)} · filial: ${escapeHtml(nomeLoja(u.filial))}</p>
        </div>
        <div class="flex items-center gap-2 lg:ml-auto flex-wrap">
          <div class="relative custom-dropdown w-52" id="dropdown-aprovar-${u.id}">
            <button type="button" onclick="toggleDropdown('aprovar-${u.id}')"
                    class="w-full bg-blue-700 hover:bg-blue-800 text-white rounded-md py-2 px-3 text-xs font-bold uppercase tracking-wide flex justify-between items-center transition-colors outline-none">
              <span id="texto-aprovar-${u.id}" class="truncate pr-2 text-left">Aprovar como…</span>
              <svg class="seta w-3.5 h-3.5 flex-shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
              </svg>
            </button>
            <div id="lista-aprovar-${u.id}" class="hidden absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto custom-scrollbar">
              <ul id="opcoes-aprovar-${u.id}" class="py-1 text-xs text-slate-700 font-bold"></ul>
            </div>
            <input type="hidden" id="input-aprovar-${u.id}" value="">
          </div>
          <button onclick="reprovarUsuario('${u.id}')" title="Recusar cadastro"
                  class="border border-slate-200 text-red-600 hover:bg-red-50 px-3 py-2 rounded-md text-xs font-bold transition-colors whitespace-nowrap">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>
    </div>`).join("");

  lista.forEach(u => {
    preencherDropdown(
      "aprovar-" + u.id,
      ROLES_APROVACAO.map(r => ({ valor: r, texto: r.charAt(0).toUpperCase() + r.slice(1) })),
      "",
      "Aprovar como…"
    );
  });
}

async function aprovarUsuario(id, role) {
  const { error } = await supabase.from("usuarios").update({ role }).eq("id", id);
  if (error) { mostrarToast("Erro: " + error.message); return; }
  mostrarToast(`Usuário aprovado como ${role.toUpperCase()}.`);
  await carregarAprovacoes();
  await carregarUsuarios();
}

async function reprovarUsuario(id) {
  if (!confirm("Recusar este cadastro?")) return;
  await supabase.from("usuarios").delete().eq("id", id);
  mostrarToast("Cadastro recusado.");
  await carregarAprovacoes();
}

function renderizarUsuarios(lista) {
  const container = $("lista-usuarios");
  if (lista.length === 0) {
    container.innerHTML = '<p class="py-6 text-center text-slate-400 italic text-sm">Nenhum usuário aprovado ainda.</p>';
    return;
  }
  container.innerHTML = lista.map(u => `
    <div class="flex justify-between items-center gap-3 py-3 border-b border-slate-100 last:border-0 flex-wrap">
      <div>
        <span class="text-sm font-bold text-slate-800">${escapeHtml(u.nome)}</span>
        <span class="text-xs text-slate-400 ml-2">${escapeHtml(u.email)}</span>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[10px] font-bold uppercase px-2 py-1 rounded ${u.role === "admin" ? "bg-purple-50 text-purple-700 border border-purple-200" : "bg-slate-100 text-slate-600 border border-slate-200"}">${u.role}</span>
        <span class="text-[11px] text-slate-400">${escapeHtml(nomeLoja(u.filial))}</span>
      </div>
    </div>`).join("");
}

/* ----- Filiais ----- */
$("form-filial").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("msg-nova-filial");
  const id = $("filial-id").value.trim().toLowerCase().replace(/\s+/g, "");
  const nome = $("filial-nome").value.trim();

  if (filiais.some(f => f.id === id)) {
    msg.innerText = "Já existe uma filial com esse código.";
    msg.classList.remove("hidden");
    return;
  }

  const { error } = await supabase.from("filiais")
    .insert([{ id, nome, periodicidade: "semanal", dia_semana: null }]);
  if (error) { msg.innerText = "Erro: " + error.message; msg.classList.remove("hidden"); return; }

  $("form-filial").reset();
  msg.classList.add("hidden");
  await carregarFiliais();
  renderizarDropdownFilial();
  renderizarInicio();
  renderizarFiliaisConfig();
  mostrarToast(`Filial "${nome}" adicionada. Defina o dia de atendimento abaixo.`);
});

function renderizarFiliaisConfig() {
  const container = $("lista-filiais");

  if (filiais.length === 0) {
    container.innerHTML = '<p class="py-6 text-center text-slate-400 italic text-sm">Nenhuma filial cadastrada.</p>';
    return;
  }

  container.innerHTML = filiais.map(f => {
    const estaAtiva = typeof f.ativa === "boolean" ? f.ativa : !filiaisInativas().includes(f.id);
    return `
    <div class="py-4 border-b border-slate-100 last:border-0">
      <div class="flex flex-col lg:flex-row lg:items-end gap-3">
        <div class="lg:w-64 min-w-0">
          <p class="text-sm font-bold text-slate-800 truncate">${escapeHtml(f.id)}</p>
          <p class="text-[11px] text-slate-500 truncate">${escapeHtml(f.nome)}</p>
          <label class="inline-flex items-center gap-2 mt-1.5 cursor-pointer select-none" title="Filial inativa fica oculta no calendário e na agenda">
            <input type="checkbox" class="peer sr-only" ${estaAtiva ? "checked" : ""} onchange="toggleFilialAtiva('${escapeHtml(f.id)}', this.checked)">
            <span class="w-8 h-4 rounded-full bg-slate-300 peer-checked:bg-green-500 relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-3 after:h-3 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-4"></span>
            <span class="text-[10px] font-bold uppercase text-slate-400 peer-checked:text-green-600">Ativa</span>
          </label>
        </div>
        <div class="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-1">Periodicidade</label>
            <div class="relative custom-dropdown" id="dropdown-periodicidade-${escapeHtml(f.id)}">
              <button type="button" onclick="toggleDropdown('periodicidade-${escapeHtml(f.id)}')"
                      class="w-full bg-white border border-slate-300 rounded-md py-2 px-3 text-xs font-bold text-slate-700 flex justify-between items-center hover:border-blue-400 transition-all outline-none">
                <span id="texto-periodicidade-${escapeHtml(f.id)}" class="truncate pr-2 text-left"></span>
                <svg class="seta w-3.5 h-3.5 text-slate-500 flex-shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
              </button>
              <div id="lista-periodicidade-${escapeHtml(f.id)}" class="hidden absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto custom-scrollbar">
                <ul id="opcoes-periodicidade-${escapeHtml(f.id)}" class="py-1 text-xs text-slate-700 font-bold"></ul>
              </div>
              <input type="hidden" id="input-periodicidade-${escapeHtml(f.id)}" value="">
            </div>
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-1">Dia de atendimento</label>
            <div class="relative custom-dropdown" id="dropdown-diadasemana-${escapeHtml(f.id)}">
              <button type="button" onclick="toggleDropdown('diadasemana-${escapeHtml(f.id)}')"
                      class="w-full bg-white border border-slate-300 rounded-md py-2 px-3 text-xs font-bold text-slate-700 flex justify-between items-center hover:border-blue-400 transition-all outline-none">
                <span id="texto-diadasemana-${escapeHtml(f.id)}" class="truncate pr-2 text-left"></span>
                <svg class="seta w-3.5 h-3.5 text-slate-500 flex-shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
              </button>
              <div id="lista-diadasemana-${escapeHtml(f.id)}" class="hidden absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto custom-scrollbar">
                <ul id="opcoes-diadasemana-${escapeHtml(f.id)}" class="py-1 text-xs text-slate-700 font-bold"></ul>
              </div>
              <input type="hidden" id="input-diadasemana-${escapeHtml(f.id)}" value="">
            </div>
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-1">Início do ciclo</label>
            <input type="date" id="ciclo-inicio-${escapeHtml(f.id)}" value="${f.ciclo_inicio || ""}"
                   class="w-full bg-white border border-slate-300 rounded-md py-2 px-3 text-xs font-bold text-slate-700 outline-none hover:border-blue-400 focus:border-blue-500 transition-all">
          </div>
        </div>
        <div class="flex gap-2">
          <button onclick="abrirModalEditarFilial('${escapeHtml(f.id)}')"
                  class="border border-slate-300 text-slate-600 hover:bg-slate-100 px-3 py-2 rounded-md text-xs font-bold transition-colors whitespace-nowrap">
            <i class="fas fa-pen mr-1"></i> Editar
          </button>
          <button onclick="excluirFilial('${escapeHtml(f.id)}')"
                  class="border border-slate-200 text-red-600 hover:bg-red-50 px-3 py-2 rounded-md text-xs font-bold transition-colors whitespace-nowrap">
            <i class="fas fa-trash mr-1"></i> Excluir
          </button>
        </div>
      </div>
    </div>`;
  }).join("");

  filiais.forEach(f => {
    preencherDropdown(
      "periodicidade-" + f.id,
      [{ valor: "semanal", texto: "Semanal" }, { valor: "quinzenal", texto: "Quinzenal" }],
      f.periodicidade
    );
    preencherDropdown(
      "diadasemana-" + f.id,
      DIAS_SEMANA.map(d => ({ valor: d.n, texto: d.label })),
      f.dia_semana,
      "— Dia da semana —"
    );
  });
}

document.addEventListener("change", async e => {
  const alvo = e.target;
  if (!alvo.id) return;

  let filialId = null, campo = null;
  if (alvo.id.startsWith("input-periodicidade-")) {
    filialId = alvo.id.replace("input-periodicidade-", "");
    campo = "periodicidade";
  } else if (alvo.id.startsWith("input-diadasemana-")) {
    filialId = alvo.id.replace("input-diadasemana-", "");
    campo = "dia_semana";
  } else if (alvo.id.startsWith("ciclo-inicio-")) {
    filialId = alvo.id.replace("ciclo-inicio-", "");
    campo = "ciclo_inicio";
  } else if (alvo.id.startsWith("input-aprovar-")) {
    const userId = alvo.id.replace("input-aprovar-", "");
    if (alvo.value) aprovarUsuario(userId, alvo.value);
    return;
  } else if (alvo.id === "input-filtro-transf") {
    filtroTransf = alvo.value;
    renderizarTransferencias();
    return;
  } else if (alvo.id === "input-filtro-status") {
    filtroStatusTransf = alvo.value;
    renderizarTransferencias();
    return;
  } else if (alvo.id === "input-filtro-vendas") {
    filtroVenda = alvo.value;
    renderizarVendas();
    return;
  } else if (alvo.id === "input-filtro-status-venda") {
    filtroStatusVenda = alvo.value;
    renderizarVendas();
    return;
  } else if (alvo.id === "input-filtro-dia") {
    filtroDiaVenda = alvo.value;
    renderizarVendas();
    return;
  }
  if (!filialId || !campo) return;

  const valor = campo === "dia_semana"
    ? (alvo.value === "" ? null : parseInt(alvo.value))
    : campo === "ciclo_inicio"
      ? (alvo.value || null)
      : alvo.value;

  const { error } = await supabase.from("filiais").update({ [campo]: valor }).eq("id", filialId);
  if (error) { mostrarToast("Erro ao salvar: " + error.message); return; }
  await carregarFiliais();
  renderizarInicio();
  renderizarVendas();
  mostrarToast("Agenda da filial atualizada.");
});

let filialEditando = null;

function abrirModalEditarFilial(id) {
  const f = filiais.find(x => x.id === id);
  if (!f) return;
  filialEditando = id;
  $("modal-editar-filial-info").innerText = `Código: ${f.id}`;
  $("edit-filial-nome").value = f.nome;
  $("msg-editar-filial").classList.add("hidden");
  $("modal-editar-filial").classList.remove("hidden");
  $("edit-filial-nome").focus();
}

function fecharModalEditarFilial() {
  $("modal-editar-filial").classList.add("hidden");
  filialEditando = null;
}

async function confirmarEdicaoFilial() {
  const nome = $("edit-filial-nome").value.trim();
  if (!nome) {
    $("msg-editar-filial").innerText = "O nome da filial não pode ficar vazio.";
    $("msg-editar-filial").classList.remove("hidden");
    return;
  }
  const { error } = await supabase.from("filiais")
    .update({ nome })
    .eq("id", filialEditando);
  if (error) { mostrarToast("Erro: " + error.message); return; }
  fecharModalEditarFilial();
  await carregarFiliais();
  renderizarDropdownFilial();
  renderizarFiltros();
  renderizarInicio();
  renderizarFiliaisConfig();
  mostrarToast("Filial renomeada com sucesso.");
}

async function excluirFilial(id) {
  const f = filiais.find(x => x.id === id);
  if (!f) return;
  if (!confirm(`Excluir a filial "${f.nome}"?`)) return;
  const { error } = await supabase.from("filiais").delete().eq("id", id);
  if (error) { mostrarToast("Erro: " + error.message); return; }
  await carregarFiliais();
  renderizarDropdownFilial();
  renderizarInicio();
  renderizarFiliaisConfig();
  mostrarToast(`Filial "${f.nome}" excluída.`);
}

/* =========================================================
   REGRAS DE BLOQUEIO
   ========================================================= */
function renderizarRegras() {
  const container = $("lista-regras");
  if (!container) return;
  if (!regrasCache.length) {
    container.innerHTML = '<p class="py-4 text-center text-slate-400 italic text-xs">Nenhuma regra criada.</p>';
    return;
  }
  container.innerHTML = regrasCache.map(r => `
    <div class="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-0 flex-wrap">
      <div class="flex items-center gap-2 flex-wrap text-xs font-bold text-slate-700">
        <span class="bg-slate-100 border border-slate-200 px-2 py-1 rounded">${nomeLoja(r.filial_saida)}</span>
        <i class="fas fa-arrow-right text-slate-300"></i>
        <span class="bg-slate-100 border border-slate-200 px-2 py-1 rounded">${nomeLoja(r.filial_destino)}</span>
        ${r.motivo ? `<span class="font-normal text-slate-400">· ${escapeHtml(r.motivo)}</span>` : ""}
      </div>
      <div class="flex gap-2">
        <button onclick="editarRegra('${r.id}')" class="border border-slate-300 text-slate-600 hover:bg-slate-100 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap">
          <i class="fas fa-pen mr-1"></i> Editar
        </button>
        <button onclick="excluirRegra('${r.id}')" class="border border-slate-200 text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap">
          <i class="fas fa-trash mr-1"></i> Excluir
        </button>
      </div>
    </div>`).join("");
}

let regraEditando = null;

$("form-regra").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("msg-regra");
  const saida = $("input-regra-saida").value;
  const destino = $("input-regra-destino").value;
  const motivo = $("regra-motivo").value.trim() || null;

  if (!saida || !destino) { msg.innerText = "Selecione as duas filiais."; msg.classList.remove("hidden"); return; }
  if (saida === destino) { msg.innerText = "Saída e destino não podem ser iguais."; msg.classList.remove("hidden"); return; }

  let error;
  if (regraEditando) {
    ({ error } = await supabase.from("regras_bloqueio")
      .update({ filial_saida: saida, filial_destino: destino, motivo })
      .eq("id", regraEditando));
  } else {
    ({ error } = await supabase.from("regras_bloqueio")
      .insert([{ filial_saida: saida, filial_destino: destino, motivo }]));
  }
  if (error) { msg.innerText = "Erro: " + error.message; msg.classList.remove("hidden"); return; }

  regraEditando = null;
  $("btn-regra").innerHTML = '<i class="fas fa-plus mr-2"></i> Criar regra';
  $("form-regra").reset();
  $("input-regra-saida").value = "";
  $("input-regra-destino").value = "";
  preencherDropdownsRegra();
  msg.classList.add("hidden");
  await carregarExtras();
  renderizarRegras();
  mostrarToast("Regra salva.");
});

function editarRegra(id) {
  const r = regrasCache.find(x => x.id === id);
  if (!r) return;
  regraEditando = id;
  $("regra-motivo").value = r.motivo || "";
  $("btn-regra").innerHTML = '<i class="fas fa-save mr-2"></i> Salvar alteração';
  const ops = filiais.map(f => ({ valor: f.id, texto: nomeLoja(f.id) }));
  preencherDropdown("regra-saida", ops, r.filial_saida, "— Selecione —");
  preencherDropdown("regra-destino", ops, r.filial_destino, "— Selecione —");
}

async function excluirRegra(id) {
  if (!confirm("Excluir esta regra de bloqueio?")) return;
  await supabase.from("regras_bloqueio").delete().eq("id", id);
  await carregarExtras();
  renderizarRegras();
  mostrarToast("Regra excluída.");
}

/* ---------- Expõe funções usadas nos onclick inline ---------- */
Object.assign(window, {
  toggleDropdown, toggleSidebarDesktop, toggleMobileMenu, mudarAba,
  atualizarTudo, sairDoSistema, abrirModalPedido, fecharModalPedido,
  confirmarPedido, adicionarLinhaPedido, baixarTransfPorId,
  baixarEvidencia, baixarEvidenciaAdmin, copiarTexto, filtrarBuscaVendas,
  aprovarUsuario, reprovarUsuario, excluirFilial,
  selecionarAbaTriagem, adicionarLinhaPedidoTriagem,
  confirmarAprovacaoTriagem, confirmarSolicitacaoAjuste,
  mostrarConfirmacaoRecusa, voltarMotivoRecusa, confirmarRecusaDefinitiva,
  adicionarLinhaPedidoSugestao, confirmarGravacaoSugestao,
  mudarMes,
  fecharModalDetalhe, abrirModalDetalheTransf, abrirModalDetalheVenda, abrirModalDia,
  abrirModalSugestao, fecharModalSugestao,
  abrirModalEditarFilial, fecharModalEditarFilial, confirmarEdicaoFilial,
  toggleFilialAtiva,
  editarRegra, excluirRegra,
  toggleAccordion
});