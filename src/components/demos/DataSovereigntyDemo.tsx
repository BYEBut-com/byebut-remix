/**
 * DataSovereigntyDemo - Visual demonstration of LocalFirst architecture
 * 
 * This component shows users WHERE their data lives in ByeBut vs traditional apps.
 * It's educational and serves as proof-of-concept for the privacy promises.
 * 
 * Usage:
 * - Landing page
 * - Onboarding flow
 * - Settings > Privacy section
 */

import React, { useState, useEffect } from 'react';
import './DataSovereigntyDemo.css';

interface DataPacket {
  id: string;
  type: 'activity' | 'browsing' | 'sentiment' | 'location';
  label: string;
  encrypted: boolean;
}

type Architecture = 'localfirst' | 'cloudfirst';

export const DataSovereigntyDemo: React.FC = () => {
  const [architecture, setArchitecture] = useState<Architecture>('localfirst');
  const [animating, setAnimating] = useState(false);
  const [packets, setPackets] = useState<DataPacket[]>([]);

  const samplePackets: DataPacket[] = [
    { id: '1', type: 'activity', label: 'App usage', encrypted: false },
    { id: '2', type: 'browsing', label: 'Web history', encrypted: false },
    { id: '3', type: 'sentiment', label: 'Sentiment analysis', encrypted: false },
    { id: '4', type: 'location', label: 'GPS location', encrypted: false },
  ];

  const triggerAnimation = () => {
    setAnimating(true);
    setPackets(samplePackets);

    setTimeout(() => {
      setAnimating(false);
      setPackets([]);
    }, 3000);
  };

  useEffect(() => {
    // Auto-trigger animation on architecture change
    triggerAnimation();
  }, [architecture]);

  return (
    <div className="data-sovereignty-demo">
      <div className="demo-header">
        <h2>¿Dónde están tus datos?</h2>
        <p>Compará cómo ByeBut (LocalFirst) protege la privacidad de tu familia vs apps tradicionales (Cloud-First)</p>
      </div>

      {/* Architecture Toggle */}
      <div className="architecture-toggle">
        <button
          className={architecture === 'localfirst' ? 'active' : ''}
          onClick={() => setArchitecture('localfirst')}
        >
          🔒 ByeBut (LocalFirst)
        </button>
        <button
          className={architecture === 'cloudfirst' ? 'active' : ''}
          onClick={() => setArchitecture('cloudfirst')}
        >
          ☁️ Apps tradicionales (Cloud-First)
        </button>
      </div>

      {/* Visual Diagram */}
      <div className={`demo-diagram architecture-${architecture}`}>
        {/* Child's Device */}
        <div className="device child-device">
          <div className="device-icon">📱</div>
          <div className="device-label">Dispositivo del menor</div>
          {animating && (
            <div className="data-packets">
              {packets.map((packet) => (
                <div
                  key={packet.id}
                  className={`data-packet packet-${packet.type} ${animating ? 'animate' : ''}`}
                >
                  {packet.label}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Data Flow Arrows */}
        <div className="data-flow">
          {architecture === 'localfirst' ? (
            <>
              <div className="flow-arrow encrypted">
                <span className="arrow-label">🔐 Cifrado E2E</span>
                <div className="arrow">→</div>
              </div>
            </>
          ) : (
            <>
              <div className="flow-arrow plaintext">
                <span className="arrow-label">⚠️ Sin cifrar</span>
                <div className="arrow">→</div>
              </div>
            </>
          )}
        </div>

        {/* Server / Relay */}
        {architecture === 'localfirst' ? (
          <div className="server blind-relay">
            <div className="server-icon">🔒</div>
            <div className="server-label">Relay Ciego</div>
            <div className="server-description">
              Solo conecta, <strong>NO puede leer</strong>
            </div>
            <div className="server-status">
              <span className="status-indicator">✅</span> Privacidad garantizada
            </div>
          </div>
        ) : (
          <div className="server cloud-server">
            <div className="server-icon">☁️</div>
            <div className="server-label">Servidor de la Empresa</div>
            <div className="server-description">
              Almacena y <strong>procesa todo</strong>
            </div>
            <div className="server-status">
              <span className="status-indicator">⚠️</span> Datos accesibles
            </div>
          </div>
        )}

        {/* Data Flow Arrows (Server to Parent) */}
        <div className="data-flow">
          {architecture === 'localfirst' ? (
            <div className="flow-arrow encrypted">
              <span className="arrow-label">🔐 Cifrado E2E</span>
              <div className="arrow">→</div>
            </div>
          ) : (
            <div className="flow-arrow plaintext">
              <span className="arrow-label">📊 Procesado</span>
              <div className="arrow">→</div>
            </div>
          )}
        </div>

        {/* Parent's Device */}
        <div className="device parent-device">
          <div className="device-icon">📲</div>
          <div className="device-label">Dispositivo del padre/madre</div>
        </div>
      </div>

      {/* Explanation */}
      <div className="demo-explanation">
        {architecture === 'localfirst' ? (
          <div className="explanation localfirst">
            <h3>✅ LocalFirst (ByeBut)</h3>
            <ul>
              <li>
                <strong>Datos locales:</strong> La actividad del menor se guarda en sus dispositivos y en los de la familia
              </li>
              <li>
                <strong>E2E encryption:</strong> Si sincronizás entre dispositivos, todo viaja cifrado
              </li>
              <li>
                <strong>Relay ciego:</strong> Nuestro servidor solo conecta, pero NO puede descifrar el contenido
              </li>
              <li>
                <strong>Sin procesamiento centralizado:</strong> ByeBut nunca ve qué apps usa, qué sitios visita o qué busca
              </li>
            </ul>
            <p className="guarantee">
              🔒 <strong>Garantía técnica:</strong> Esta arquitectura es auditable y open source
            </p>
          </div>
        ) : (
          <div className="explanation cloudfirst">
            <h3>⚠️ Cloud-First (Qustodio, Bark, etc.)</h3>
            <ul>
              <li>
                <strong>Datos centralizados:</strong> Toda la actividad del menor se envía a los servidores de la empresa
              </li>
              <li>
                <strong>Procesamiento en la nube:</strong> La empresa analiza, almacena y procesa los datos sensibles
              </li>
              <li>
                <strong>Archivo histórico:</strong> Se crea un perfil permanente de la infancia digital del menor
              </li>
              <li>
                <strong>Riesgos:</strong> Brechas de seguridad, cambios de ownership, pedidos legales, cambios de política
              </li>
            </ul>
            <p className="warning">
              ⚠️ <strong>Problema:</strong> Tus datos están bajo control de un tercero, no tuyo
            </p>
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="demo-cta">
        <button className="cta-button" onClick={triggerAnimation}>
          🔄 Ver animación de nuevo
        </button>
        <a href="/arquitectura-tecnica" className="cta-link">
          📖 Leer especificación técnica completa
        </a>
      </div>
    </div>
  );
};

export default DataSovereigntyDemo;
