
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

// Cargar .env
const envFile = path.join(ROOT, '.env');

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

// Enviar respuestas
function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}

// Leer datos recibidos
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';

    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > 1000000) {
        reject(new Error('Solicitud demasiado grande.'));
      }
    });

    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        reject(new Error('Datos inválidos.'));
      }
    });

    req.on('error', reject);
  });
}

// Generar respuestas con Gemini
async function generate({ prompt, role, topic, transcript }) {
  const key = process.env.GEMINI_API_KEY;

  if (!key) throw new Error('Falta GEMINI_API_KEY.');
  if (!topic || topic.trim().length < 3) throw new Error('Tema inválido.');
  if (!prompt || !['pro', 'con'].includes(role)) throw new Error('Datos inválidos.');

  const context = Array.isArray(transcript)
    ? transcript.slice(-10)
        .map(x => `${x.speaker}: ${x.text}`).join('\n\n')
    : '';

  const system = `Eres parte de un debate académico. Tema: ${topic}.
  Rol: ${role === 'pro' ? 'A FAVOR' : 'EN CONTRA'}.
  Responde en español, con respeto y argumentos claros.
  Refuta los argumentos anteriores y no inventes datos.`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{
          role: 'user',
          parts: [{ text: `${context ? `Historial:\n${context}\n\n` : ''}${prompt}` }]
        }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 600 }
      }),
      signal: AbortSignal.timeout(60000)
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error?.message || `Error de Gemini: ${response.status}`);
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '').join('').trim();

  if (!text) throw new Error('Gemini no devolvió texto.');

  return text;
}

// Crear servidor
const server = http.createServer(async (req, res) => {

  // Generar argumentos
  if (req.method === 'POST' && req.url === '/api/generate') {
    try {
      const body = await readBody(req);
      const text = await generate(body);
      return send(res, 200, { text });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  // Mostrar archivos de la página
  if (req.method === 'GET') {
    try {
      const requested = req.url === '/'
        ? '/index.html'
        : decodeURIComponent(req.url.split('?')[0]);

      const file = path.resolve(ROOT, '.' + requested);
      const relative = path.relative(ROOT, file);

      if (
        relative.startsWith('..') ||
        path.isAbsolute(relative) ||
        relative.split(path.sep).some(x => x.startsWith('.')) ||
        relative.split(path.sep).includes('node_modules') ||
        path.basename(file) === 'server.js'
      ) {
        return send(res, 403, { error: 'Acceso denegado.' });
      }

      const types = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml'
      };

      const type = types[path.extname(file).toLowerCase()];

      if (!type) return send(res, 404, { error: 'Archivo no permitido.' });

      fs.readFile(file, (error, content) => {
        if (error) {
          return send(res, 404, { error: 'Archivo no encontrado.' });
        }

        send(res, 200, content, type);
      });

      return;

    } catch {
      return send(res, 400, { error: 'Dirección inválida.' });
    }
  }

  send(res, 404, { error: 'Ruta no encontrada.' });
});

// Iniciar servidor
server.listen(PORT, () => {
  console.log(`Debate IA activo en http://localhost:${PORT}`);
  console.log(`Gemini: ${process.env.GEMINI_API_KEY ? 'Configurado' : 'Falta API KEY'}`);
});
