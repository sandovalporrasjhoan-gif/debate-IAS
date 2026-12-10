const http = require('http');
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const PUBLIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' }
};

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error('La solicitud es demasiado grande.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        reject(new Error('El formato de la solicitud no es válido.'));
      }
    });
    req.on('error', reject);
  });
}

async function generate({ prompt, role, topic, transcript }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Falta GEMINI_API_KEY. Configúrala en el archivo .env.');
  if (typeof topic !== 'string' || topic.trim().length < 3) throw new Error('Escribe un tema válido.');

  const context = Array.isArray(transcript)
    ? transcript.slice(-10).map(x => `${String(x.speaker || 'Participante')}: ${String(x.text || '').slice(0, 2500)}`).join('\n\n')
    : '';

  const system = `Eres parte de un debate académico. Tema: ${topic}. Rol: ${role}. Escribe siempre en español, con respeto, claridad y argumentos razonados. No inventes datos ni fuentes.`;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: `${context ? `Historial:\n${context}\n\n` : ''}${prompt}` }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 600 }
    }),
    signal: AbortSignal.timeout(60000)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error?.message || `HTTP ${response.status}`;
    if (response.status === 429) throw new Error('Se alcanzó el límite de uso de Gemini. Espera un momento e inténtalo de nuevo.');
    if (response.status === 401 || response.status === 403) throw new Error('La clave API no es válida o no tiene acceso. Revísala en Google AI Studio.');
    throw new Error(`Gemini respondió con un error: ${detail}`);
  }

  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
  if (!text) throw new Error('Gemini no devolvió texto.');
  return text;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/generate') {
    try {
      const body = await readBody(req);
      const text = await generate(body);
      return send(res, 200, { text });
    } catch (error) {
      return send(res, 400, { error: error.message || 'Error inesperado.' });
    }
  }

  if (req.method === 'GET') {
    const route = req.url.split('?')[0];
    const asset = PUBLIC_FILES[route];
    if (!asset) return send(res, 404, 'No se encontró el archivo.', 'text/plain; charset=utf-8');

    fs.readFile(path.join(__dirname, asset.file), (error, content) => {
      if (error) return send(res, 404, 'No se encontró el archivo.', 'text/plain; charset=utf-8');
      send(res, 200, content, asset.type);
    });
    return;
  }

  send(res, 404, { error: 'Ruta no encontrada.' });
});

server.listen(PORT, () => {
  console.log(`Debate IA activo en http://localhost:${PORT}`);
  console.log(`Clave Gemini: ${process.env.GEMINI_API_KEY ? 'configurada' : 'FALTA CONFIGURAR'}`);
});