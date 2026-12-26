
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import Login from './Login';
import Dashboard from './Dashboard';
import './dashboard.css';

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;

      if (error) {
        setProfileError(error.message);
        setLoading(false);
        return;
      }

      setUser(data.session?.user ?? null);
      setLoading(false);
    }

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        setUser(session?.user ?? null);
        setProfile(null);
        setProfileError('');
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!user) {
        setProfile(null);
        return;
      }

      setProfile(null);
      setProfileError('');

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error('Error cargando perfil:', error);
        setProfileError(error.message);
        return;
      }

      if (!data) {
        setProfileError('No se encontró el perfil de este usuario.');
        return;
      }

      setProfile(data);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [user]);

  if (loading) return <p>Cargando aplicación...</p>;

  if (!user) return <Login />;

  if (profileError) {
    return (
      <main style={{ padding: '30px', fontFamily: 'Arial' }}>
        <h2>No fue posible cargar el perfil</h2>
        <p>{profileError}</p>
        <button onClick={() => window.location.reload()}>
          Reintentar
        </button>
        <button onClick={() => supabase.auth.signOut()}>
          Cerrar sesión
        </button>
      </main>
    );
  }

  if (!profile) return <p>Cargando perfil...</p>;

  return <Dashboard user={user} profile={profile} />;
}
