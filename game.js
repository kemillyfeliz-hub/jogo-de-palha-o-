// Configurações gerais do jogo
const TOTAL_RODADAS = 10;
const VIDAS_INICIAIS = 3;
const TOTAL_COLUNAS = 3;

// Estado atual da partida
let rodadaAtual = 1;
let pontos = 0;
let vidas = VIDAS_INICIAIS;
let jogoAtivo = false;
let tempoInicioPartida = 0;

// Estado das colunas (torres) da rodada atual
let alvosColunas = [10, 12, 15];
let somasColunas = [0, 0, 0];
let colunasConcluidas = [false, false, false];

// Estado do bloco que desliza no trilho superior
let valorBlocoAtual = 2;
let posicaoX = 0; // porcentagem de 0 a 100
let direcaoX = 1; // 1 = direita, -1 = esquerda
let velocidadeBloco = 0.45;
let idAnimacao = null;

// Preferência de movimento reduzido do sistema
const prefereMenosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Referências dos elementos da tela
const elRodada = document.getElementById("texto-rodada");
const elPontos = document.getElementById("texto-pontos");
const elVidas = document.getElementById("texto-vidas");
const elFeedback = document.getElementById("caixa-feedback");
const elBlocoMovel = document.getElementById("bloco-movel");
const elValorBlocoMovel = document.getElementById("valor-bloco-movel");
const elTrilho = document.getElementById("trilho-superior");

const telaInicial = document.getElementById("tela-inicial");
const telaFinal = document.getElementById("tela-final");
const btnIniciar = document.getElementById("btn-iniciar");
const btnReiniciar = document.getElementById("btn-reiniciar");
const btnTema = document.getElementById("btn-tema");
const btnSoltarPrincipal = document.getElementById("btn-soltar-principal");
const botoesSoltarColuna = document.querySelectorAll(".btn-soltar");
const wrappersColuna = document.querySelectorAll(".coluna-wrapper");

// ==========================================================
// INTEGRAÇÃO COM O PORTAL (CONTRATO VRGAME)
// ==========================================================

// Avisa o portal que o jogo carregou e calcula a altura inicial
window.addEventListener("load", () => {
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  enviarAlturaParaPortal();
});

// Envia a altura atual do documento sempre que a janela mudar de tamanho
function enviarAlturaParaPortal() {
  const altura = document.documentElement.scrollHeight;
  window.parent.postMessage({ type: "vrgame:resize", height: altura }, "*");
}

window.addEventListener("resize", enviarAlturaParaPortal);

// Escuta mensagens enviadas pelo portal (tema e tela cheia)
window.addEventListener("message", (evento) => {
  const dados = evento.data;
  if (!dados || typeof dados !== "object") return;

  if (dados.type === "vrgame:theme") {
    const temaRecebido = dados.theme === "dark" ? "dark" : "light";
    aplicarTema(temaRecebido);
  }

  if (dados.type === "vrgame:fullscreen") {
    enviarAlturaParaPortal();
  }
});

// Alterna entre tema claro (azul bebê) e tema escuro
function aplicarTema(tema) {
  if (tema === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

btnTema.addEventListener("click", () => {
  const estaEscuro = document.documentElement.getAttribute("data-theme") === "dark";
  aplicarTema(estaEscuro ? "light" : "dark");
});

// ==========================================================
// LÓGICA PRINCIPAL DO JOGO
// ==========================================================

function iniciarPartida() {
  rodadaAtual = 1;
  pontos = 0;
  vidas = VIDAS_INICIAIS;
  jogoAtivo = true;
  tempoInicioPartida = Date.now();

  telaInicial.classList.add("oculto");
  telaFinal.classList.add("oculto");

  prepararRodada(rodadaAtual);
  iniciarMovimentoBloco();
  enviarAlturaParaPortal();
}

// Gera os alvos de acordo com a rodada (dificuldade progressiva)
function prepararRodada(numeroRodada) {
  somasColunas = [0, 0, 0];
  colunasConcluidas = [false, false, false];

  // Aumenta o tamanho dos números alvo conforme a rodada avança
  const baseMinima = 6 + numeroRodada * 2;
  const variacao = 5 + numeroRodada;

  for (let i = 0; i < TOTAL_COLUNAS; i++) {
    const alvoGerado = baseMinima + Math.floor(Math.random() * variacao);
    alvosColunas[i] = alvoGerado;

    document.getElementById(`alvo-${i}`).textContent = alvoGerado;
    document.getElementById(`soma-${i}`).textContent = "0";
    document.getElementById(`torre-${i}`).innerHTML = "";

    const wrapper = wrappersColuna[i];
    wrapper.classList.remove("concluida", "ativa");

    const botao = document.querySelector(`.btn-soltar[data-coluna="${i}"]`);
    botao.disabled = false;
  }

  // Aumenta levemente a velocidade do bloco a cada rodada
  velocidadeBloco = prefereMenosAnimacao ? 0.25 : 0.4 + numeroRodada * 0.045;

  sortearProximoBloco();
  atualizarPainelStatus();
  mostrarFeedback(
    `Rodada ${numeroRodada}: some os blocos até fechar os 3 alvos!`,
    "neutro"
  );
}

// Escolhe um número inteligente que ajude o jogador a fechar pelo menos uma coluna
function sortearProximoBloco() {
  const faltantes = [];

  for (let i = 0; i < TOTAL_COLUNAS; i++) {
    if (!colunasConcluidas[i]) {
      const falta = alvosColunas[i] - somasColunas[i];
      if (falta > 0) {
        faltantes.push(falta);
      }
    }
  }

  if (faltantes.length === 0) return;

  // Escolhe uma coluna aberta e gera um número que cabe nela
  const faltaEscolhida = faltantes[Math.floor(Math.random() * faltantes.length)];

  if (faltaEscolhida <= 5) {
    valorBlocoAtual = faltaEscolhida;
  } else {
    // Gera um número entre 1 e metade do que falta (ou até 9)
    const maximo = Math.min(9, Math.max(2, Math.floor(faltaEscolhida * 0.65)));
    valorBlocoAtual = 1 + Math.floor(Math.random() * maximo);
  }

  elValorBlocoMovel.textContent = `+${valorBlocoAtual}`;
}

// Loop de movimento horizontal do bloco no topo
function iniciarMovimentoBloco() {
  if (idAnimacao) cancelAnimationFrame(idAnimacao);

  function atualizarQuadro() {
    if (!jogoAtivo) return;

    const larguraTrilho = elTrilho.clientWidth;
    const larguraBloco = elBlocoMovel.offsetWidth;
    const limiteMaximoPx = Math.max(10, larguraTrilho - larguraBloco);

    posicaoX += direcaoX * velocidadeBloco;

    if (posicaoX >= 100) {
      posicaoX = 100;
      direcaoX = -1;
    } else if (posicaoX <= 0) {
      posicaoX = 0;
      direcaoX = 1;
    }

    const posPx = (posicaoX / 100) * limiteMaximoPx;
    elBlocoMovel.style.transform = `translateX(${posPx}px)`;

    destacarColunaAbaixoDoBloco();
    idAnimacao = requestAnimationFrame(atualizarQuadro);
  }

  idAnimacao = requestAnimationFrame(atualizarQuadro);
}

// Descobre qual coluna (0, 1 ou 2) está exatamente abaixo do bloco no topo
function obterColunaAtualDoBloco() {
  if (posicaoX < 33.3) return 0;
  if (posicaoX < 66.6) return 1;
  return 2;
}

function destacarColunaAbaixoDoBloco() {
  const indice = obterColunaAtualDoBloco();
  wrappersColuna.forEach((col, i) => {
    if (i === indice && !colunasConcluidas[i]) {
      col.classList.add("ativa");
    } else {
      col.classList.remove("ativa");
    }
  });
}

// Solta o bloco na coluna escolhida (seja pelo botão principal ou clicando na coluna)
function soltarBlocoNaColuna(indiceColuna) {
  if (!jogoAtivo) return;

  if (colunasConcluidas[indiceColuna]) {
    mostrarFeedback(
      `A coluna ${indiceColuna + 1} já atingiu o alvo! Escolha outra coluna.`,
      "neutro"
    );
    return;
  }

  const somaAnterior = somasColunas[indiceColuna];
  const alvo = alvosColunas[indiceColuna];
  const novaSoma = somaAnterior + valorBlocoAtual;

  // Caso 1: A soma ultrapassou o alvo (Erro!)
  if (novaSoma > alvo) {
    vidas -= 1;
    atualizarPainelStatus();

    mostrarFeedback(
      `Passou do alvo! ${somaAnterior} + ${valorBlocoAtual} = ${novaSoma}, que é maior que ${alvo}. A torre reiniciou!`,
      "erro"
    );

    // Reinicia apenas a torre que estourou
    somasColunas[indiceColuna] = 0;
    document.getElementById(`soma-${indiceColuna}`).textContent = "0";
    document.getElementById(`torre-${indiceColuna}`).innerHTML = "";

    if (vidas <= 0) {
      encerrarPartida(false);
      return;
    }

    sortearProximoBloco();
    return;
  }

  // Caso 2: Soma válida — empilha o novo bloco azul brilhante na torre
  somasColunas[indiceColuna] = novaSoma;
  document.getElementById(`soma-${indiceColuna}`).textContent = novaSoma;

  const torre = document.getElementById(`torre-${indiceColuna}`);
  const novoBloco = document.createElement("div");
  novoBloco.className = "bloco-empilhado";
  novoBloco.textContent = `+${valorBlocoAtual}`;
  torre.appendChild(novoBloco);

  // Verifica se atingiu o alvo exato daquela coluna
  if (novaSoma === alvo) {
    colunasConcluidas[indiceColuna] = true;
    wrappersColuna[indiceColuna].classList.add("concluida");
    wrappersColuna[indiceColuna].classList.remove("ativa");
    document.querySelector(`.btn-soltar[data-coluna="${indiceColuna}"]`).disabled = true;

    const pontosGanhos = 100 + rodadaAtual * 10;
    pontos += pontosGanhos;
    atualizarPainelStatus();

    mostrarFeedback(
      `Exato! ${somaAnterior} + ${valorBlocoAtual} = ${alvo}. Você ganhou +${pontosGanhos} pontos!`,
      "sucesso"
    );
  } else {
    const falta = alvo - novaSoma;
    pontos += 10;
    atualizarPainelStatus();

    mostrarFeedback(
      `Boa soma: ${somaAnterior} + ${valorBlocoAtual} = ${novaSoma}. Agora faltam ${falta} para ${alvo}!`,
      "neutro"
    );
  }

  // Verifica se todas as 3 colunas da rodada foram concluídas
  const todasConcluidas = colunasConcluidas.every((status) => status === true);
  if (todasConcluidas) {
    if (rodadaAtual >= TOTAL_RODADAS) {
      encerrarPartida(true);
    } else {
      rodadaAtual += 1;
      setTimeout(() => {
        if (jogoAtivo) prepararRodada(rodadaAtual);
      }, 900);
    }
  } else {
    sortearProximoBloco();
  }
}

function atualizarPainelStatus() {
  elRodada.textContent = `${rodadaAtual} / ${TOTAL_RODADAS}`;
  elPontos.textContent = pontos;

  const coracoes = "❤️".repeat(Math.max(0, vidas)) + "🤍".repeat(Math.max(0, VIDAS_INICIAIS - vidas));
  elVidas.textContent = coracoes;
  elVidas.setAttribute("aria-label", `${vidas} vidas restantes`);
}

function mostrarFeedback(texto, tipo) {
  elFeedback.textContent = texto;
  elFeedback.className = `feedback ${tipo}`;
}

function encerrarPartida(venceu) {
  jogoAtivo = false;
  if (idAnimacao) cancelAnimationFrame(idAnimacao);

  const tempoTotalMs = Date.now() - tempoInicioPartida;
  const maximoPontos = 1500;

  document.getElementById("titulo-final").textContent = venceu
    ? "🎉 Parabéns! Você zerou!"
    : "Fim de Jogo!";

  document.getElementById("mensagem-final").textContent = venceu
    ? "Você completou todas as 10 rodadas e dominou as somas!"
    : "Suas vidas acabaram, mas cada soma treina seu raciocínio. Tente novamente!";

  document.getElementById("pontos-finais").textContent = pontos;
  document.getElementById("rodadas-finais").textContent = `${venceu ? TOTAL_RODADAS : rodadaAtual - 1} / ${TOTAL_RODADAS}`;

  telaFinal.classList.remove("oculto");
  enviarAlturaParaPortal();

  // Envia o resultado final para o portal da escola
  window.parent.postMessage(
    {
      type: "vrgame:finish",
      score: pontos,
      maxScore: maximoPontos,
      timeMs: tempoTotalMs,
      detail: { jogo: "desafio-dos-blocos" }
    },
    "*"
  );
}

// ==========================================================
// EVENTOS DE CLIQUE E TECLADO (CELULAR E COMPUTADOR)
// ==========================================================

btnIniciar.addEventListener("click", iniciarPartida);
btnReiniciar.addEventListener("click", iniciarPartida);

// Botão grande solta na coluna onde o bloco está passando agora
btnSoltarPrincipal.addEventListener("click", () => {
  const colunaAtual = obterColunaAtualDoBloco();
  soltarBlocoNaColuna(colunaAtual);
});

// Clicar direto no botão da coluna solta nela imediatamente
botoesSoltarColuna.forEach((botao) => {
  botao.addEventListener("click", () => {
    const col = Number(botao.getAttribute("data-coluna"));
    soltarBlocoNaColuna(col);
  });
});

// Suporte a teclado no computador (Espaço/Enter solta no lugar atual, 1/2/3 escolhe a coluna)
window.addEventListener("keydown", (evento) => {
  if (!jogoAtivo) return;

  if (evento.code === "Space" || evento.code === "Enter") {
    evento.preventDefault();
    soltarBlocoNaColuna(obterColunaAtualDoBloco());
  } else if (evento.key === "1") {
    soltarBlocoNaColuna(0);
  } else if (evento.key === "2") {
    soltarBlocoNaColuna(1);
  } else if (evento.key === "3") {
    soltarBlocoNaColuna(2);
  }
});