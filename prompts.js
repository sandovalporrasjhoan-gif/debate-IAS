const $ = (id) => document.getElementById(id);
let stopped = false;
let history = [];

const PROMPTS = {
  pro: 'Defiende la postura A FAVOR. Presenta argumentos claros y responde al participante contrario cuando exista historial. Responde en español en un párrafo breve.',
  con: 'Defiende la postura EN CONTRA. Refuta los argumentos anteriores con respeto y presenta razones claras. Responde en español en un párrafo breve.'
};

function addMessage(target, speaker, text) {
  const box = $(target);
  box.classList.remove('empty');

  const item = document.createElement('div');
  item.className = 'message';
  item.innerHTML = `<strong></strong><div></div>`;
  item.querySelector('strong').textContent = speaker;
  item.querySelector('div').textContent = text;

  box.appendChild(item);
}

async function askGemini(role, topic) {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: PROMPTS[role], role, topic, transcript: history })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo obtener respuesta de Gemini.');
  return data.text;
}

async function playTurn(role, label, round, totalRounds, topic) {
  if (stopped) return;
  $('status').textContent = `Ronda ${round} de ${totalRounds}: ${label} está respondiendo…`;

  const reply = await askGemini(role, topic);
  if (stopped) return;

  history.push({ speaker: label, text: reply });
  addMessage(role, `Ronda ${round}`, reply);
}

function resetUI(clearTopic = false) {
  stopped = clearTopic;
  history = [];
  if (clearTopic) $('topic').value = '';

  $('pro').textContent = clearTopic ? 'Aquí aparecerán los argumentos a favor.' : '';
  $('con').textContent = clearTopic ? 'Aquí aparecerán los argumentos en contra.' : '';
  $('pro').className = clearTopic ? 'empty' : '';
  $('con').className = clearTopic ? 'empty' : '';
}

$('start').addEventListener('click', async () => {
  const topic = $('topic').value.trim();
  const rounds = Number($('rounds').value);

  if (topic.length < 3) {
    $('status').textContent = 'Escribe un tema de al menos 3 caracteres.';
    return;
  }

  resetUI(false);
  $('start').disabled = true;
  $('stop').disabled = false;

  try {
    for (let round = 1; round <= rounds && !stopped; round++) {
      await playTurn('pro', 'A favor', round, rounds, topic);
      await playTurn('con', 'En contra', round, rounds, topic);
    }

    $('status').textContent = stopped ? 'Debate detenido.' : 'Debate finalizado.';
  } catch (error) {
    $('status').textContent = `Error: ${error.message}`;
  } finally {
    $('start').disabled = false;
    $('stop').disabled = true;
  }
});

$('stop').addEventListener('click', () => {
  stopped = true;
  $('stop').disabled = true;
  $('status').textContent = 'Deteniendo debate…';
});

$('clear').addEventListener('click', () => {
  resetUI(true);
  $('status').textContent = 'Listo para comenzar.';
});