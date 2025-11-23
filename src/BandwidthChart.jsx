import React, { useEffect, useRef, useState } from "react";
import {
  Chart,
  LineController,
  LineElement,
  LinearScale,
  TimeScale,
  Tooltip,
  Legend,
  CategoryScale,
  PointElement
} from "chart.js";

import "chartjs-adapter-date-fns";

Chart.register(
  LineController,
  LineElement,
  LinearScale,
  TimeScale,
  Tooltip,
  Legend,
  CategoryScale,
  PointElement
);

export default function BandwidthChart({ wsUrl = "ws://localhost:8080", maxPoints = 120 }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);

  const [status, setStatus] = useState("desconectado");

  useEffect(() => {
    const ctx = canvasRef.current.getContext("2d");

    chartRef.current = new Chart(ctx, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            label: "TX (Mbps)",
            data: [],
            borderColor: "red",
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
            tension: 0,          // Linha reta
            cubicInterpolationMode: "monotone",
          },
          {
            label: "RX (Mbps)",
            data: [],
            borderColor: "blue",
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
            tension: 0,
            cubicInterpolationMode: "monotone",
          },
        ],
      },
      options: {
        animation: false,          // 🔥 Atualização igual Mikrotik (rápida)
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: true },
        },
        scales: {
          x: {
            type: "time",
            time: { unit: "second", stepSize: 1 },
            grid: { display: true, color: "rgba(0,0,0,0.05)" }, // linhas verticais
          },
          y: {
            title: { display: true, text: "Mbps" },                   // margem superior (igual ao Mikrotik)
            ticks: {
              callback: (value) => value.toFixed(0),    // sem decimais no eixo
            },
            grid: { color: "rgba(0,0,0,0.13)" },
          },

        },
      },
    });

    return () => chartRef.current?.destroy();
  }, []);

  useEffect(() => {
    function connectWebSocket() {
      if (wsRef.current) wsRef.current.close();

      const socket = new WebSocket(wsUrl.trim().replace(/\/+$/, ""));
      wsRef.current = socket;
      setStatus("conectando");

      socket.onopen = () => {
        setStatus("conectado");
        if (reconnectTimer.current) {
          clearTimeout(reconnectTimer.current);
          reconnectTimer.current = null;
        }
      };

      socket.onclose = () => {
        setStatus("desconectado");
        if (!reconnectTimer.current) {
          reconnectTimer.current = setTimeout(connectWebSocket, 2000);
        }
      };

      socket.onmessage = (event) => {
        try {
          const { tx, rx } = JSON.parse(event.data);

          const now = new Date();
          const txMbps = Number(tx) / 1_000_000;
          const rxMbps = Number(rx) / 1_000_000;

          const chart = chartRef.current;
          if (!chart) return;

          chart.data.labels.push(now);
          chart.data.datasets[0].data.push(txMbps);
          chart.data.datasets[1].data.push(rxMbps);

          if (chart.data.labels.length > maxPoints) {
            chart.data.labels.shift();
            chart.data.datasets.forEach((ds) => ds.data.shift());
          }

          chart.update("none");
        } catch (err) {
          console.error("Erro ao analisar mensagem WS:", err);
        }
      };
    }

    connectWebSocket();
    return () => wsRef.current?.close();
  }, [wsUrl]);

  return (
    <div>
      <p>Status: <strong>{status}</strong></p>
      <canvas ref={canvasRef} height="120" />
    </div>
  );
}
