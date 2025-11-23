// index.js (ESM)
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import { Routeros } from "routeros-node";
import events from "events";
events.defaultMaxListeners = 20;

const app = express();
app.use(cors());

const HTTP_PORT = 3000;
const WS_PORT = 8080;
const MK_HOST = "192.168.1.50"; // ajuste se necessário
const MK_PORT = 8728;
const MK_USER = "admin";
const MK_PASS = "caiosantos";
const INTERFACE_NAME = "ether2"; // ajuste para a sua interface

// WebSocket server
const wss = new WebSocketServer({ port: WS_PORT });
console.log(`WS rodando na porta ${WS_PORT}`);

// Estado da conexão
let conn = null; // instancia Routeros
let api = null;  // objeto retornado por conn.connect()

// Tenta conectar ao Mikrotik e inicia monitoramento
async function connectMikrotik() {
  console.log('Cheguei aqui connectMikrotik')
  try {
    console.log("🔌 Tentando conectar ao Mikrotik...");

    conn = new Routeros({
      host: MK_HOST,
      port: MK_PORT,
      user: MK_USER,
      password: MK_PASS,
      timeout: 5000,
    });

    api = await conn.connect(); // retorna objeto com .write()
    console.log("🎉 Conectado ao Mikrotik!");

    // Caso a conexão caia no futuro, capture erros emitidos pelo conn/api se houver
    // (routeros-node pode expor eventos; veja doc da sua versão)
    startMonitorTraffic();

  } catch (err) {
    console.error("❌ Erro ao conectar:", err && err.message ? err.message : err);
    cleanupAndReconnect();
  }
}

// Limpa objetos e agenda nova tentativa
function cleanupAndReconnect() {
  console.log('Cheguei aqui cleanupAndReconnect')
  try {
    if (conn && typeof conn.destroy === "function") {
      conn.destroy();
    }
  // eslint-disable-next-line no-unused-vars
  } catch (e) { /* empty */ }

  // limpar intervalos
  if (monitorInterval) {
    clearInterval(monitorInterval);
    monitorInterval = null;
  }

  api = null;
  conn = null;

  console.log("🔄 Tentando novamente em 3s...");
  setTimeout(connectMikrotik, 3000);
}


// Monitoramento a cada 1s (one-shot)
let monitorInterval = null;
function startMonitorTraffic() {
  if (monitorInterval) clearInterval(monitorInterval);

  monitorInterval = setInterval(async () => {
    try {
      // Forma de enviar com routeros-node: comando como array.
      // Teste 1 (recomendado):
      const cmd = [
        "/interface/monitor-traffic",
        `=interface=${INTERFACE_NAME}`,
        "=once="
      ];

      const res = await api.write(cmd);
      console.log(cmd);

      // Se retornar array, pega o primeiro
      const item = Array.isArray(res) && res.length ? res[0] : res;

      if (!item) return;

      // PARSER UNIVERSAL PARA QUALQUER FORMATO DO ROUTEROS
      function parseMikrotikValue(obj, key) {
        console.log('Cheguei aqui startMonitorTraffic')

        if (!obj) return 0;

        // 1. Caso padrão: "tx-bits-per-second": "1234"
        if (obj[key]) return Number(obj[key]) || 0;

        // 2. Caso com dois pontos: "tx-bits-per-second:": "1234"
        if (obj[key + ":"]) return Number(obj[key + ":"]) || 0;

        // 3. Caso concatenado: "tx-bits-per-second=1234"
        const found = Object.keys(obj).find(k => k.startsWith(key + "="));
        if (found) return Number(found.split("=")[1]) || 0;

        return 0;
      }

      // Agora leitura sempre funciona
      const tx = parseMikrotikValue(item, "tx-bits-per-second");
      const rx = parseMikrotikValue(item, "rx-bits-per-second");

      console.log("Monitor:", { tx, rx });

      const payload = JSON.stringify({ tx, rx, time: Date.now() });

      // Envia para todos clientes WS
      wss.clients.forEach(client => {
        if (client.readyState === 1) client.send(payload);
      });


      // Broadcast para todos clientes WS
      wss.clients.forEach(client => {
        if (client.readyState === 1) client.send(payload);
      });

    } catch (err) {
      // Se der erro de comando/sintaxe no RouterOS ou conexão caiu, reconectar
      console.error("⚠️ Erro ao monitorar:", err && err.message ? err.message : err);
      cleanupAndReconnect();
    }
  }, 1000);
}

function stopMonitor() {
  clearInterval(monitorInterval);
  monitorInterval = null;
}

// HTTP simples
app.get("/", (req, res) => res.json({ status: "API Mikrotik rodando com routeros-node!" }));

// Rota para parar monitoramento
app.get("/stop", (req, res) => {
  stopMonitor();
  res.send("Monitoramento parado");
});

app.get("/play", (req, res) => {
  startMonitorTraffic();
  res.send("Monitoramento inciado");
});


app.listen(HTTP_PORT, () => {
  console.log(`HTTP rodando na porta ${HTTP_PORT}`);
});

// Inicia tudo
connectMikrotik();
