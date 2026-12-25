
import React, { useState } from 'react';

export default function App() {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');

  return (
    <div style={{
      minHeight: '100vh',
      background: '#eef2f6',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'Arial, sans-serif',
      padding: 20
    }}>
      <div style={{
        background: 'white',
        padding: 35,
        borderRadius: 16,
        width: '100%',
        maxWidth: 420,
        boxShadow: '0 8px 30px rgba(0,0,0,0.08)'
      }}>
        <h1 style={{ color: '#123047', textAlign: 'center' }}>
          Control Fotográfico de Cargue
        </h1>

        <p style={{ textAlign: 'center', color: '#64748b' }}>
          Sistema de inspección y registro fotográfico
        </p>

        <form onSubmit={(e) => {
          e.preventDefault();
          alert('La conexión de inicio de sesión se configurará en el siguiente paso.');
        }}>
          <label>Correo electrónico</label>
          <input
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            placeholder="Ingrese su correo"
            required
            style={estiloInput}
          />

          <label>Contraseña</label>
          <input
            type="password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            placeholder="Ingrese su contraseña"
            required
            style={estiloInput}
          />

          <button type="submit" style={estiloBoton}>
            Iniciar sesión
          </button>
        </form>

        <p style={{
          textAlign: 'center',
          fontSize: 12,
          color: '#94a3b8',
          marginTop: 25
        }}>
          Control seguro de órdenes de cargue
        </p>
      </div>
    </div>
  );
}

const estiloInput = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  marginTop: 8,
  marginBottom: 18,
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  fontSize: 15
};

const estiloBoton = {
  width: '100%',
  padding: 14,
  background: '#123047',
  color: 'white',
  border: 'none',
  borderRadius: 8,
  fontSize: 16,
  cursor: 'pointer'
};
