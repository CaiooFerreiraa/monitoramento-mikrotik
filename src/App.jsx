import React, { useState } from "react";
import BandwidthChart from "./BandwidthChart";

export default function App() {
  const [wsUrl, setWsUrl] = useState("ws://localhost:8080");

  const handleOffMonitor = async () => {
    await fetch("http://localhost:3000/stop");
  }

  const handleOnMonitor = async () => {
    await fetch("http://localhost:3000/play");
  }

  return (
    <div style={{ fontFamily: "system-ui", padding: 20 }}>
      <h1>Mikrotik Bandwidth Monitor</h1>

      <label>
        WebSocket URL:
        <input
          value={wsUrl}
          onChange={(e) => setWsUrl(e.target.value)}
          style={{ width: 360, marginLeft: 8 }}
        />
      </label>
      <button className="monitoramento" onClick={handleOffMonitor}>Desligar Monitoramento</button>
      <button className="monitoramento" onClick={handleOnMonitor}>Ligar Monitoramento</button>

      <BandwidthChart wsUrl={wsUrl} maxPoints={60} />

      <p style={{ marginTop: 12, color: "#666" }}>
        Visualização em tempo real (tx = transmit, rx = receive).
      </p>
    </div>
  );
}
