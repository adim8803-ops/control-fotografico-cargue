
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function Dashboard({ user, profile }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    order_number: '',
    load_date: new Date().toISOString().slice(0, 10),
    plate: '',
    vehicle_empty: 'true',
    observations: ''
  });

  async function loadOrders() {
    setLoading(true);
    setError('');

    const { data, error } = await supabase
      .from('load_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setError('No fue posible cargar las órdenes: ' + error.message);
    } else {
      setOrders(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadOrders();
  }, []);

  function updateForm(e) {
    const { name, value } = e.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  async function createOrder(e) {
    e.preventDefault();

    setSaving(true);
    setMessage('');
    setError('');

    const { data, error } = await supabase
      .from('load_orders')
      .insert({
        order_number: form.order_number.trim(),
        load_date: form.load_date,
        plate: form.plate.trim().toUpperCase(),
        vehicle_empty: form.vehicle_empty === 'true',
        inspector_id: user.id,
        observations: form.observations.trim(),
        status: 'draft',
        created_by: user.id
      })
      .select()
      .single();

    setSaving(false);

    if (error) {
      console.error('Error creando orden:', error);
      setError('No fue posible guardar la orden: ' + error.message);
      return;
    }

    setMessage('¡Orden de cargue creada correctamente!');

    setForm({
      order_number: '',
      load_date: new Date().toISOString().slice(0, 10),
      plate: '',
      vehicle_empty: 'true',
      observations: ''
    });

    await loadOrders();
  }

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
          <span>En borrador</span>
          <strong>
            {orders.filter(order => order.status === 'draft').length}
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
        <h2>Nueva orden de cargue</h2>

        <form onSubmit={createOrder} className="order-form">
          <label>Número de orden de cargue</label>
          <input
            name="order_number"
            value={form.order_number}
            onChange={updateForm}
            required
            placeholder="Ejemplo: OC-001"
          />

          <label>Fecha de cargue</label>
          <input
            type="date"
            name="load_date"
            value={form.load_date}
            onChange={updateForm}
            required
          />

          <label>Placa del vehículo</label>
          <input
            name="plate"
            value={form.plate}
            onChange={updateForm}
            required
            placeholder="Ejemplo: ABC123"
          />

          <label>¿El vehículo está vacío?</label>
          <select
            name="vehicle_empty"
            value={form.vehicle_empty}
            onChange={updateForm}
          >
            <option value="true">Sí</option>
            <option value="false">No</option>
          </select>

          <label>Observaciones</label>
          <textarea
            name="observations"
            value={form.observations}
            onChange={updateForm}
            rows="3"
            placeholder="Observaciones de la operación"
          />

          <button type="submit" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar orden de cargue'}
          </button>
        </form>

        {message && <p>{message}</p>}
        {error && <p className="error-message">{error}</p>}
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
                  <th>Vehículo vacío</th>
                  <th>Estado</th>
                </tr>
              </thead>

              <tbody>
                {orders.map(order => (
                  <tr key={order.id}>
                    <td>{order.order_number}</td>
                    <td>{order.load_date}</td>
                    <td>{order.plate}</td>
                    <td>{order.vehicle_empty ? 'Sí' : 'No'}</td>
                    <td>
                      {order.status === 'draft'
                        ? 'Borrador'
                        : 'Finalizada'}
                    </td>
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
