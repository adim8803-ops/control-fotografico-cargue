
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

const BUCKET = 'Fotos-cargue';

const PHOTO_TYPES = [
  { value: 'empty', label: 'Vehículo vacío' },
  { value: 'process', label: 'Durante el cargue' },
  { value: 'loaded', label: 'Vehículo cargado' }
];

export default function Dashboard({ user, profile }) {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [photoUrls, setPhotoUrls] = useState({});
  const [photoType, setPhotoType] = useState('empty');

  const [loading, setLoading] = useState(true);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    order_number: '',
    load_date: new Date().toLocaleDateString('en-CA'),
    plate: '',
    vehicle_empty: 'true',
    observations: ''
  });

  const isAdmin = profile?.role === 'admin';
  const isLocked =
    selectedOrder?.status === 'finalized' && !isAdmin;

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
      load_date: new Date().toLocaleDateString('en-CA'),
      plate: '',
      vehicle_empty: 'true',
      observations: ''
    });

    await loadOrders();
  }

  async function selectOrder(order) {
    setSelectedOrder(order);
    setPhotos([]);
    setPhotoUrls({});
    setPhotoType('empty');
    setMessage('');
    setError('');

    await loadPhotos(order.id);
  }

  async function loadPhotos(orderId) {
    setLoadingPhotos(true);
    setError('');

    const { data, error } = await supabase
      .from('photos')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });

    if (error) {
      setError('No fue posible consultar las fotografías: ' + error.message);
      setLoadingPhotos(false);
      return;
    }

    const photoList = data || [];
    setPhotos(photoList);

    const urls = {};

    for (const photo of photoList) {
      const { data: signedData, error: signedError } =
        await supabase.storage
          .from(BUCKET)
          .createSignedUrl(photo.storage_path, 3600);

      if (!signedError && signedData) {
        urls[photo.id] = signedData.signedUrl;
      }
    }

    setPhotoUrls(urls);
    setLoadingPhotos(false);
  }

  async function uploadPhotos(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!selectedOrder || files.length === 0) return;

    if (isLocked) {
      setError('Esta orden está finalizada y no permite modificaciones.');
      return;
    }

    const validTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    for (const file of files) {
      if (!validTypes.includes(file.type)) {
        setError('Solo se permiten fotografías JPG, PNG o WEBP.');
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        setError('Cada fotografía debe pesar máximo 10 MB.');
        return;
      }
    }

    setUploading(true);
    setMessage('');
    setError('');

    let uploadedCount = 0;

    for (const file of files) {
      const cleanName = file.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]/g, '_');

      const uniqueName =
        `${Date.now()}-${crypto.randomUUID()}-${cleanName}`;

      const storagePath = `${selectedOrder.id}/${uniqueName}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false
        });

      if (uploadError) {
        setError(
          'Error al subir la fotografía: ' + uploadError.message
        );
        break;
      }

      const { error: insertError } = await supabase
        .from('photos')
        .insert({
          order_id: selectedOrder.id,
          photo_type: photoType,
          storage_path: storagePath,
          original_filename: file.name,
          captured_at: new Date().toISOString(),
          uploaded_by: user.id
        });

      if (insertError) {
        await supabase.storage
          .from(BUCKET)
          .remove([storagePath]);

        setError(
          'La fotografía se subió, pero no se pudo registrar: ' +
          insertError.message
        );
        break;
      }

      uploadedCount++;
    }

    setUploading(false);

    if (uploadedCount > 0) {
      setMessage(
        uploadedCount === 1
          ? '¡Fotografía guardada correctamente!'
          : `¡Se guardaron ${uploadedCount} fotografías correctamente!`
      );

      await loadPhotos(selectedOrder.id);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  function countPhotos(type) {
    return photos.filter(photo => photo.photo_type === type).length;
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
        <h2>
          Bienvenido, {profile?.full_name || user.email}
        </h2>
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
            {orders.filter(o => o.status === 'draft').length}
          </strong>
        </article>

        <article className="stat-card">
          <span>Finalizadas</span>
          <strong>
            {orders.filter(o => o.status === 'finalized').length}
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
          <button type="button" onClick={loadOrders}>
            Actualizar
          </button>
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
                  <th>Acción</th>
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
                        Ver fotografías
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
          <h2>
            Fotografías de la orden {selectedOrder.order_number}
          </h2>

          <p>
            <strong>Placa:</strong> {selectedOrder.plate}
          </p>

          <p>
            <strong>Estado:</strong>{' '}
            {selectedOrder.status === 'draft'
              ? 'En borrador'
              : 'Finalizada'}
          </p>

          {isLocked && (
            <p>
              Esta orden está finalizada. Solo el administrador
              puede modificarla.
            </p>
          )}

          <div className="stats-grid">
            {PHOTO_TYPES.map(type => (
              <article className="stat-card" key={type.value}>
                <span>{type.label}</span>
                <strong>{countPhotos(type.value)}</strong>
              </article>
            ))}
          </div>

          {!isLocked && (
            <>
              <h3>Agregar fotografías</h3>

              <label>Selecciona la categoría</label>
              <select
                value={photoType}
                onChange={e => setPhotoType(e.target.value)}
                disabled={uploading}
              >
                {PHOTO_TYPES.map(type => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>

              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                margin: '18px 0'
              }}>
                <label
                  style={{
                    background: '#123047',
                    color: 'white',
                    padding: '13px 18px',
                    borderRadius: '8px',
                    cursor: 'pointer'
                  }}
                >
                  📷 Tomar fotografía
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    multiple
                    onChange={uploadPhotos}
                    disabled={uploading}
                    style={{ display: 'none' }}
                  />
                </label>

                <label
                  style={{
                    background: '#26734d',
                    color: 'white',
                    padding: '13px 18px',
                    borderRadius: '8px',
                    cursor: 'pointer'
                  }}
                >
                  🖼️ Seleccionar de galería
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={uploadPhotos}
                    disabled={uploading}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              {uploading && (
                <p>Subiendo fotografías. Por favor espera...</p>
              )}

              <p>
                Puedes seleccionar una o varias fotografías.
                Se conservará el archivo original, sin compresión.
              </p>
            </>
          )}

          <div className="section-heading">
            <h3>Fotografías registradas</h3>
            <button
              type="button"
              onClick={() => loadPhotos(selectedOrder.id)}
              disabled={loadingPhotos}
            >
              Actualizar fotos
            </button>
          </div>

          {loadingPhotos ? (
            <p>Cargando fotografías...</p>
          ) : photos.length === 0 ? (
            <p>Esta orden todavía no tiene fotografías.</p>
          ) : (
            PHOTO_TYPES.map(type => {
              const categoryPhotos = photos.filter(
                photo => photo.photo_type === type.value
              );

              if (categoryPhotos.length === 0) return null;

              return (
                <div key={type.value} style={{ marginBottom: '25px' }}>
                  <h3>{type.label}</h3>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns:
                      'repeat(auto-fill, minmax(160px, 1fr))',
                    gap: '12px'
                  }}>
                    {categoryPhotos.map(photo => (
                      <article
                        key={photo.id}
                        style={{
                          border: '1px solid #ddd',
                          borderRadius: '10px',
                          padding: '8px',
                          overflow: 'hidden'
                        }}
                      >
                        {photoUrls[photo.id] ? (
                          <a
                            href={photoUrls[photo.id]}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <img
                              src={photoUrls[photo.id]}
                              alt={photo.original_filename || 'Fotografía'}
                              style={{
                                width: '100%',
                                height: '150px',
                                objectFit: 'cover',
                                borderRadius: '6px'
                              }}
                            />
                          </a>
                        ) : (
                          <p>No fue posible mostrar la imagen.</p>
                        )}

                        <p style={{
                          fontSize: '12px',
                          overflowWrap: 'anywhere'
                        }}>
                          {photo.original_filename}
                        </p>

                        <small>
                          {photo.captured_at
                            ? new Date(photo.captured_at).toLocaleString('es-CO')
                            : ''}
                        </small>
                      </article>
                    ))}
                  </div>
                </div>
              );
            })
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setPhotos([]);
              setPhotoUrls({});
              setMessage('');
              setError('');
            }}
          >
            Cerrar fotografías
          </button>
        </section>
      )}

      {message && <p>{message}</p>}
      {error && <p className="error-message">{error}</p>}
    </main>
  );
}
