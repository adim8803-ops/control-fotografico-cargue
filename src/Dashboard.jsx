
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function Dashboard({ user, profile }) {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    order_number: '',
    load_date: new Date().toISOString().slice(0, 10),
    plate: '',
    vehicle_empty: 'true',
    observations: ''
  });

  const [productName, setProductName] = useState('');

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

  async function loadProducts(orderId) {
    setLoadingProducts(true);
    setError('');

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });

    if (error) {
      setError('No fue posible cargar los productos: ' + error.message);
      setProducts([]);
    } else {
      setProducts(data || []);
    }

    setLoadingProducts(false);
  }

  function selectOrder(order) {
    setSelectedOrder(order);
    setProducts([]);
    setProductName('');
    setMessage('');
    setError('');
    loadProducts(order.id);
  }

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

    const { error } = await supabase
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
      });

    setSaving(false);

    if (error) {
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

  async function createProduct(e) {
    e.preventDefault();

    if (!selectedOrder) {
      setError('Primero selecciona una orden de cargue.');
      return;
    }

    if (!productName.trim()) {
      setError('Escribe el nombre del producto.');
      return;
    }

    setSavingProduct(true);
    setMessage('');
    setError('');

    const { error } = await supabase
      .from('products')
      .insert({
        order_id: selectedOrder.id,
        product_name: productName.trim()
      });

    setSavingProduct(false);

    if (error) {
      setError('No fue posible guardar el producto: ' + error.message);
      return;
    }

    setMessage('¡Producto agregado correctamente!');
    setProductName('');

    await loadProducts(selectedOrder.id);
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
                  <th>Productos</th>
                </tr>
              </thead>

              <tbody>
                {orders.map(order => (
                  <tr key={order.id}>
                    <td>{order.order_number}</td>
                    <td>{order.load_date}</td>
                    <td>{order.plate}</td>
                    <td>
                      {order.status === 'draft'
                        ? 'Borrador'
                        : 'Finalizada'}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => selectOrder(order)}
                      >
                        Seleccionar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedOrder && (
        <section className="orders-section">
          <h2>Productos de la orden {selectedOrder.order_number}</h2>

          <form onSubmit={createProduct} className="order-form">
            <label>Nombre del producto</label>

            <input
              value={productName}
              onChange={e => setProductName(e.target.value)}
              placeholder="Ejemplo: Fertilizante KCL"
              required
            />

            <button type="submit" disabled={savingProduct}>
              {savingProduct ? 'Guardando...' : 'Agregar producto'}
            </button>
          </form>

          <h3>Productos registrados</h3>

          {loadingProducts ? (
            <p>Cargando productos...</p>
          ) : products.length === 0 ? (
            <p>Esta orden todavía no tiene productos.</p>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Fecha de registro</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map(product => (
                    <tr key={product.id}>
                      <td>{product.product_name}</td>
                      <td>
                        {product.created_at
                          ? new Date(product.created_at).toLocaleString('es-CO')
                          : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setProducts([]);
              setError('');
              setMessage('');
            }}
          >
            Cerrar productos
          </button>
        </section>
      )}

      {message && <p>{message}</p>}
      {error && <p className="error-message">{error}</p>}
    </main>
  );
}
