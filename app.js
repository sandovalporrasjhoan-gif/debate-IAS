const $ = (id) => document.getElementById(id);

let stopped = false;
let history = [];

function addMessage(target, speaker, text) {
  const box = $(target);

  if (box.classList.contains('empty')) {
    box.classList.remove('empty');
  }

  const item = document.createElement('div');
  item.className = 'message';

  const title = document.createElement('strong');
  title.textContent = speaker;

  const body = document.createElement('div');
  body.textContent = text;

  item.append(title, body);
  box.appendChild(item);
}

async function askGemini(prompt, role, topic, transcript) {
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      prompt,
      role,
      topic,
      transcript
    })
  });

  const result = await response.text();

  let data;

  try {
    data = JSON.parse(result);
  } catch {
    throw new Error('El servidor no devolvió una respuesta JSON válida.');
  }

  if (!response.ok) {
    throw new Error(data.error || 'No se pudo obtener respuesta de Gemini.');
  }

  if (!data.text) {
    throw new Error('El servidor no devolvió el texto de la respuesta.');
  }

  return data.text;
}

// BOTÓN INICIAR
$('start').addEventListener('click', async () => {
  const topic = $('topic').value.trim();
  const rounds = Number($('rounds').value);

  if (topic.length < 3) {
    $('status').textContent = 'Escribe un tema de al menos 3 caracteres.';
    return;
  }

  if (!Number.isInteger(rounds) || rounds < 1) {
    $('status').textContent = 'Selecciona una cantidad válida de rondas.';
    return;
  }

  stopped = false;
  history = [];

  $('pro').textContent = '';
  $('con').textContent = '';

  $('pro').className = '';
  $('con').className = '';

  $('start').disabled = true;
  $('stop').disabled = false;

  try {
    for (let round = 1; round <= rounds && !stopped; round++) {

      // PARTICIPANTE A FAVOR
      $('status').textContent =
        `Ronda ${round} de ${rounds}: participante 1 está respondiendo…`;

      const pro = await askGemini(
        'Defiende la postura A FAVOR. Presenta argumentos claros y responde al participante contrario cuando exista historial. Responde en español en un párrafo breve.',
        'pro',
        topic,
        history
      );

      if (stopped) break;

      history.push({
        speaker: 'A favor',
        text: pro
      });

      addMessage('pro', `Ronda ${round}`, pro);

      // PARTICIPANTE EN CONTRA
      $('status').textContent =
        `Ronda ${round} de ${rounds}: participante 2 está respondiendo…`;

      const con = await askGemini(
        'Defiende la postura EN CONTRA. Refuta los argumentos anteriores con respeto y presenta razones claras. Responde en español en un párrafo breve.',
        'con',
        topic,
        history
      );

      if (stopped) break;

      history.push({
        speaker: 'En contra',
        text: con
      });

      addMessage('con', `Ronda ${round}`, con);
    }

    if (!stopped) {
      $('status').textContent = 'Debate finalizado.';
    }

  } catch (error) {
    if (!stopped) {
      $('status').textContent = 'Error: ' + error.message;
    }

  } finally {
    $('start').disabled = false;
    $('stop').disabled = true;
  }
});

// BOTÓN DETENER
$('stop').addEventListener('click', () => {
  stopped = true;
  $('stop').disabled = true;
  $('status').textContent = 'Deteniendo debate…';
});

// BOTÓN LIMPIAR
$('clear').addEventListener('click', () => {
  stopped = true;
  history = [];

  $('topic').value = '';

  $('pro').textContent = 'Aquí aparecerán los argumentos a favor.';
  $('con').textContent = 'Aquí aparecerán los argumentos en contra.';

  $('pro').className = 'empty';
  $('con').className = 'empty';

  $('stop').disabled = true;
  $('status').textContent = 'Listo para comenzar.';
});