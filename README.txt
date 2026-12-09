DEBATE IA - VERSIÓN SENCILLA

ARCHIVOS
- index.html: interfaz y estilos incluidos en el mismo archivo.
- app.js: funcionamiento de la interfaz.
- server.js: servidor y conexión protegida con Gemini.
- .env.example: plantilla de configuración.
- package.json y package-lock.json: dependencias del proyecto.

INSTALACIÓN EN WINDOWS
1. Instala Node.js 18 o superior.
2. Abre esta carpeta en la terminal.
3. Ejecuta: npm install
4. Copia .env.example y cambia el nombre de la copia a .env
5. Abre .env y reemplaza el texto de GEMINI_API_KEY por tu clave de Google AI Studio.
6. Ejecuta: npm start
7. Abre http://localhost:3000 en el navegador.

NOTA SOBRE NODE_MODULES
La carpeta node_modules se crea automáticamente al ejecutar npm install. No se incluye en el ZIP porque contiene dependencias descargables y ocupa espacio innecesario.
No compartas tu archivo .env ni publiques tu clave API.
