
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import Login from './Login';
import Dashboard from './Dashboard';
import './dashboard.css';

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (!user) {
        setProfile(null);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', user.id)
        .single();

      if (!error) setProfile(data);
    }

    loadProfile();
  }, [user]);

  if (loading) return <p>Cargando aplicación...</p>;

  if (!user) return <Login onLogin={setUser} />;

  if (!profile) return <p>Cargando perfil...</p>;

  return <Dashboard user={user} profile={profile} />;
}
