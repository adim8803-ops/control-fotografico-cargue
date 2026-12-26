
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
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [form, setForm] = useState({
    order_number: '',
    load_date: new Date().toISOString().slice(0, 10),
    plate: '',
    vehicle_empty: true,
    observations: ''
  });

  const isAdmin = profile?.role === 'admin';
  const isLocked =
    selectedOrder?.status === 'finalized' && !isAdmin;

  const filteredOrders = orders.filter((order) => {
    const search = searchTerm.trim().toLowerCase();

    const matchesSearch =
      !search ||
      order.order_number?.toLowerCase().includes(search) ||
      order.plate?.toLowerCase().includes(search);

    const matchesDate =
      !dateFilter || order.load_date === dateFilter;

    const matchesStatus =
      statusFilter === 'all' || order.status === statusFilter;

    return matchesSearch && matchesDate && matchesStatus;
  });

  async function loadOrders() {
    const { data, error } = await supabase
      .from('load_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setError('No fue posible cargar las órdenes: ' + error.message);
      return;
    }

    setOrders(data || []);
  }

  async function loadPhotos(orderId) {
    const { data, error } = await supabase
      .from('photos')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });

    if (error) {
      setError('No fue posible cargar las fotografías: ' + error.message);
      return;
    }

    const photosWithUrls = await Promise.all(
      (data || []).map(async (photo) => {
        const { data: signedData } = await supabase.storage
          .from(BUCKET)
          .createSignedUrl(photo.storage_path, 3600);

        return {
          ...photo,
          imageUrl: signedData?.signedUrl || ''
        };
      })
    );

    setPhotos(photosWithUrls);
  }

  useEffect(() => {
    async function initialize() {
      await loadOrders();
      setLoading(false);
    }

    initialize();
  }, []);

  async function createOrder(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!form.order_number.trim() || !form.plate.trim()) {
      setError('Completa el número de orden y la placa.');
      return;
    }

    const { data, error } = await supabase
      .from('load_orders')
      .insert({
        order_number: form.order_number.trim(),
        load_date: form.load_date,
        plate: form.plate.trim().toUpperCase(),
        vehicle_empty: form.vehicle_empty,
        inspector_id: user.id,
        observations: form.observations,
        status: 'draft',
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      setError('No fue posible crear la orden: ' + error.message);
      return;
    }

    setForm({
      order_number: '',
      load_date: new Date().toISOString().slice(0, 10),
      plate: '',
      vehicle_empty: true,
      observations: ''
    });

    setMessage('¡Orden de cargue creada correctamente!');
    await loadOrders();
    setSelectedOrder(data);
    setPhotos([]);
  }

  async function selectOrder(order) {
    setSelectedOrder(order);
    setPhotos([]);
    setError('');
    setMessage('');
    await loadPhotos(order.id);
  }

  async function uploadPhotos(event, photoType) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length || !selectedOrder) return;

    if (isLocked) {
      setError('Esta orden está finalizada y no se puede modificar.');
      return;
    }

    setUploading(true);
    setError('');
    setMessage('');

    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Solo se permiten fotografías JPG, PNG o WEBP.');
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        setError('La fotografía ' + file.name + ' supera el límite de 10 MB.');
        continue;
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const uniqueName =
        Date.now() + '_' + crypto.randomUUID() + '_' + safeName;
      const storagePath = `${selectedOrder.id}/${uniqueName}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false
        });

      if (uploadError) {
        setError('Error al subir la fotografía: ' + uploadError.message);
        continue;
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
        await supabase.storage.from(BUCKET).remove([storagePath]);
        setError('Error al guardar los datos de la fotografía: ' + insertError.message);
        continue;
      }

      setMessage('¡Fotografía guardada correctamente!');
    }

    await loadPhotos(selectedOrder.id);
    setUploading(false);
  }

  async function finalizeOrder() {
    if (!selectedOrder) return;

    const missing = PHOTO_TYPES.filter(
      (type) => !photos.some((photo) => photo.photo_type === type.value)
    );

    if (missing.length > 0) {
      setError(
        'No puedes finalizar la inspección. Faltan fotografías en: ' +
        missing.map((item) => item.label).join(', ')
      );
      setMessage('');
      return;
    }

    const confirmed = window.confirm(
      '¿Deseas finalizar esta inspección? Después de finalizar, el inspector no podrá modificarla.'
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    const { data, error } = await supabase
      .from('load_orders')
      .update({
        status: 'finalized',
        finalized_at: new Date().toISOString()
      })
      .eq('id', selectedOrder.id)
      .select()
      .single();

    if (error) {
      setError('No fue posible finalizar la orden: ' + error.message);
      return;
    }

    setSelectedOrder(data);
    await loadOrders();
    setMessage('¡Inspección finalizada correctamente!');
  }

  async function reopenOrder() {
    if (!selectedOrder || !isAdmin) return;

    const confirmed = window.confirm(
      '¿Deseas reabrir esta orden? El inspector podrá volver a modificarla.'
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    const { data, error } = await supabase
      .from('load_orders')
      .update({
        status: 'draft',
        finalized_at: null
      })
      .eq('id', selectedOrder.id)
      .select()
      .single();

    if (error) {
      setError('No fue posible reabrir la orden: ' + error.message);
      return;
    }

    setSelectedOrder(data);
    await loadOrders();
    await loadPhotos(data.id);
    setMessage('La orden fue reabierta correctamente.');
  }

  // Generar informe listo para imprimir o guardar como PDF
  function generatePDF() {
    if (!selectedOrder) return;

    const printWindow = window.open('', '_blank');

    if (!printWindow) {
      setError('El navegador bloqueó la ventana. Permite las ventanas emergentes para esta página.');
      return;
    }

    const escapeHTML = (value) =>
      String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);

    const status =
      selectedOrder.status === 'finalized' ? 'FINALIZADA' : 'ABIERTA';

    const photoSections = PHOTO_TYPES.map((type) => {
      const categoryPhotos = photos.filter(
        (photo) => photo.photo_type === type.value
      );

      const photoHTML = categoryPhotos.length
        ? categoryPhotos.map((photo) => `
            <div class="photo">
              ${
                photo.imageUrl
                  ? `<img src="${escapeHTML(photo.imageUrl)}" alt="${escapeHTML(type.label)}">`
                  : '<p>Imagen no disponible</p>'
              }
              <p>${escapeHTML(photo.original_filename || 'Fotografía')}</p>
            </div>
          `).join('')
        : '<p class="empty">No hay fotografías en esta categoría.</p>';

      return `
        <section class="category">
          <h2>${escapeHTML(type.label)}</h2>
          <div class="photos">${photoHTML}</div>
        </section>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Informe de cargue ${escapeHTML(selectedOrder.order_number)}</title>
        <style>
          @page {
            size: A4;
            margin: 15mm;
          }

          body {
            font-family: Arial, sans-serif;
            color: #222;
            margin: 0;
            font-size: 12px;
          }

          header {
            background: #123047;
            color: white;
            padding: 20px;
            margin-bottom: 20px;
          }

          header h1 {
            margin: 0 0 8px;
            font-size: 22px;
          }

          h2 {
            color: #123047;
            border-bottom: 2px solid #123047;
            padding-bottom: 7px;
            margin-top: 24px;
          }

          .details {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            margin: 18px 0;
          }

          .detail {
            border: 1px solid #ddd;
            padding: 10px;
            border-radius: 4px;
          }

          .detail strong {
            display: block;
            margin-bottom: 5px;
            color: #555;
          }

          .category {
            page-break-inside: auto;
          }

          .photos {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
          }

          .photo {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: center;
            page-break-inside: avoid;
          }

          .photo img {
            max-width: 100%;
            max-height: 330px;
            object-fit: contain;
          }

          .photo p {
            overflow-wrap: anywhere;
            font-size: 10px;
          }

          .empty {
            color: #777;
          }

          footer {
            margin-top: 30px;
            border-top: 1px solid #ddd;
            padding-top: 10px;
            font-size: 10px;
            color: #666;
          }

          @media print {
            header {
              print-color-adjust: exact;
              -webkit-print-color-adjust: exact;
            }
          }
        </style>
      </head>

      <body>
        <header>
          <h1>CONTROL FOTOGRÁFICO DE CARGUE</h1>
          <div>Informe de inspección</div>
        </header>

        <h2>Datos de la orden</h2>

        <div class="details">
          <div class="detail">
            <strong>Número de orden</strong>
            ${escapeHTML(selectedOrder.order_number)}
          </div>

          <div class="detail">
            <strong>Fecha de cargue</strong>
            ${escapeHTML(selectedOrder.load_date)}
          </div>

          <div class="detail">
            <strong>Placa del vehículo</strong>
            ${escapeHTML(selectedOrder.plate)}
          </div>

          <div class="detail">
            <strong>Vehículo vacío</strong>
            ${selectedOrder.vehicle_empty ? 'Sí' : 'No'}
          </div>

          <div class="detail">
            <strong>Inspector</strong>
            ${escapeHTML(profile?.full_name || user.email)}
          </div>

          <div class="detail">
            <strong>Estado de la inspección</strong>
            ${status}
          </div>

          <div class="detail">
            <strong>Fecha y hora de finalización</strong>
            ${
              selectedOrder.finalized_at
                ? escapeHTML(new Date(selectedOrder.finalized_at).toLocaleString('es-CO'))
                : 'Pendiente'
            }
          </div>
        </div>

        <h2>Observaciones</h2>
        <p>${escapeHTML(selectedOrder.observations || 'Sin observaciones')}</p>

        <h2>Registro fotográfico</h2>
        ${photoSections}

        <footer>
          Control Fotográfico de Cargue - Informe generado el
          ${escapeHTML(new Date().toLocaleString('es-CO'))}
        </footer>

        <script>
          window.onload = async function() {
            const images = Array.from(document.images);

            await Promise.all(images.map((img) => {
              if (img.complete) return Promise.resolve();

              return new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
                setTimeout(resolve, 10000);
              });
            }));

            setTimeout(() => window.print(), 500);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  const pendingCategories = PHOTO_TYPES.filter(
    (type) => !photos.some((photo) => photo.photo_type === type.value)
  );

  if (loading) {
    return <div className="dashboard"><p>Cargando aplicación...</p></div>;
  }

  return (
    <main className="dashboard">
      <header className="topbar">
        <div>
          <h1>Control Fotográfico de Cargue</h1>
          <p>{profile?.full_name || user.email}</p>
          <small>{isAdmin ? 'Administrador' : 'Inspector'}</small>
        </div>
        <button className="logout-button" onClick={logout}>
          Cerrar sesión
        </button>
      </header>

      {error && <div className="error-message">{error}</div>}
      {message && <div className="success-message">{message}</div>}

      <section className="stats-grid">
        <article className="stat-card">
          <h3>Total de órdenes</h3>
          <strong>{orders.length}</strong>
        </article>
        <article className="stat-card">
          <h3>Abiertas</h3>
          <strong>{orders.filter((o) => o.status === 'draft').length}</strong>
        </article>
        <article className="stat-card">
          <h3>Finalizadas</h3>
          <strong>{orders.filter((o) => o.status === 'finalized').length}</strong>
        </article>
      </section>

      <section className="orders-section">
        <h2>Crear orden de cargue</h2>

        <form className="order-form" onSubmit={createOrder}>
          <label>
            Número de orden
            <input
              value={form.order_number}
              onChange={(e) => setForm({ ...form, order_number: e.target.value })}
              required
            />
          </label>

          <label>
            Fecha de cargue
            <input
              type="date"
              value={form.load_date}
              onChange={(e) => setForm({ ...form, load_date: e.target.value })}
              required
            />
          </label>

          <label>
            Placa del vehículo
            <input
              value={form.plate}
              onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })}
              required
            />
          </label>

          <label>
            ¿Vehículo vacío?
            <select
              value={String(form.vehicle_empty)}
              onChange={(e) => setForm({ ...form, vehicle_empty: e.target.value === 'true' })}
            >
              <option value="true">Sí</option>
              <option value="false">No</option>
            </select>
          </label>

          <label>
            Observaciones
            <textarea
              value={form.observations}
              onChange={(e) => setForm({ ...form, observations: e.target.value })}
            />
          </label>

          <button type="submit">Crear orden</button>
        </form>
      </section>

      <section className="orders-section">
        <h2>Historial de órdenes</h2>
        <p>Busca y consulta las inspecciones registradas.</p>

        <div className="history-filters">
          <label>
            Buscar por orden o placa
            <input
              type="search"
              placeholder="Ejemplo: 12345 o ABC123"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </label>

          <label>
            Filtrar por fecha
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </label>

          <label>
            Estado de la orden
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todas las órdenes</option>
              <option value="draft">Abiertas</option>
              <option value="finalized">Finalizadas</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setDateFilter('');
              setStatusFilter('all');
            }}
          >
            Limpiar filtros
          </button>
        </div>

        <p>
          Órdenes encontradas: <strong>{filteredOrders.length}</strong>
        </p>

        {filteredOrders.length === 0 ? (
          <p>No se encontraron órdenes con esos filtros.</p>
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
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.order_number}</td>
                    <td>{order.load_date}</td>
                    <td>{order.plate}</td>
                    <td>
                      {order.status === 'finalized' ? 'Finalizada' : 'Abierta'}
                    </td>
                    <td>
                      <button type="button" onClick={() => selectOrder(order)}>
                        Ver orden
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
          <h2>Orden {selectedOrder.order_number}</h2>

          <p><strong>Placa:</strong> {selectedOrder.plate}</p>
          <p><strong>Fecha:</strong> {selectedOrder.load_date}</p>
          <p>
            <strong>Estado:</strong>{' '}
            {selectedOrder.status === 'finalized' ? 'Finalizada' : 'Abierta'}
          </p>

          {selectedOrder.status === 'finalized' && selectedOrder.finalized_at && (
            <p>
              <strong>Fecha y hora de finalización:</strong>{' '}
              {new Date(selectedOrder.finalized_at).toLocaleString('es-CO')}
            </p>
          )}

          {isLocked && (
            <div className="success-message">
              Esta orden está finalizada y bloqueada para el inspector.
            </div>
          )}

          <h3>Registro fotográfico</h3>

          {PHOTO_TYPES.map((type) => {
            const categoryPhotos = photos.filter(
              (photo) => photo.photo_type === type.value
            );

            return (
              <div key={type.value} className="photo-category">
                <h3>
                  {type.label} ({categoryPhotos.length})
                </h3>

                {!isLocked && (
                  <label className="photo-upload">
                    Tomar fotografía o seleccionar de galería
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      multiple
                      disabled={uploading}
                      onChange={(e) => uploadPhotos(e, type.value)}
                    />
                  </label>
                )}

                {categoryPhotos.length === 0 ? (
                  <p>No hay fotografías en esta categoría.</p>
                ) : (
                  <div className="photo-grid">
                    {categoryPhotos.map((photo) => (
                      <figure key={photo.id}>
                        {photo.imageUrl ? (
                          <a href={photo.imageUrl} target="_blank" rel="noreferrer">
                            <img src={photo.imageUrl} alt={type.label} />
                          </a>
                        ) : (
                          <p>No fue posible mostrar esta fotografía.</p>
                        )}
                        <figcaption>{photo.original_filename}</figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {uploading && <p>Subiendo fotografías...</p>}

          <button type="button" onClick={generatePDF}>
            Generar informe PDF
          </button>

          {selectedOrder.status === 'draft' && (
            <div className="finalize-section">
              <h3>Requisitos para finalizar</h3>

              {pendingCategories.length === 0 ? (
                <p>Las tres categorías tienen fotografías. Puedes finalizar.</p>
              ) : (
                <>
                  <p>Faltan fotografías en estas categorías:</p>
                  <ul>
                    {pendingCategories.map((item) => (
                      <li key={item.value}>{item.label}</li>
                    ))}
                  </ul>
                </>
              )}

              <button
                type="button"
                onClick={finalizeOrder}
                disabled={uploading}
              >
                Finalizar inspección
              </button>
            </div>
          )}

          {isAdmin && selectedOrder.status === 'finalized' && (
            <button type="button" onClick={reopenOrder}>
              Reabrir orden
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedOrder(null);
              setPhotos([]);
              setError('');
              setMessage('');
            }}
          >
            Cerrar orden
          </button>
        </section>
      )}
    </main>
  );
}
