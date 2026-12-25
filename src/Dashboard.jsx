
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function Dashboard({ user, profile }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadOrders() {
    setLoading(true);

    const { data, error } = await supabase
      .from('load_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      alert('No fue posible cargar las órdenes: ' + error.message);
    } else {
      setOrders(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadOrders();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
  }

  return (
    <main className="dashboard">
      <header className="topbar">
        <div>
          <h1>Control Fotográfico de Cargue</h1>
          <p>Panel de control de operaciones</p>
        </div>

        <button className="logout-button" onClick={logout}>
          Cerrar sesión
        </button>
      </header>

      <section className="welcome-card">
        <h2>Bienvenido, {profile?.full_name || user.email}</h2>
        <p>Rol: {profile?.role || 'Usuario'}</p>
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <span>Órdenes registradas</span>
          <strong>{orders.length}</strong>
        </article>

        <article className="stat-card">
          <span>Abiertas</span>
          <strong>
            {orders.filter(order => order.status === 'open').length}
          </strong>
        </article>

        <article className="stat-card">
          <span>Finalizadas</span>
          <strong>
            {orders.filter(order => order.status === 'finalized').length}
          </strong>
        </article>
      </section>

      <section className="orders-section">
        <div className="section-heading">
          <h2>Órdenes de cargue</h2>
          <button onClick={loadOrders}>Actualizar</button>
        </div>

        {loading ? (
          <p>Cargando órdenes...</p>
        ) : orders.length === 0 ? (
          <p>Aún no hay órdenes registradas.</p>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Fecha</th>
                  <th>Placa</th>
                  <th>Estado</th>
                </tr>
              </thead>

              <tbody>
                {orders.map(order => (
                  <tr key={order.id}>
                    <td>{order.order_number}</td>
                    <td>{order.load_date}</td>
                    <td>{order.plate}</td>
                    <td>{order.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
