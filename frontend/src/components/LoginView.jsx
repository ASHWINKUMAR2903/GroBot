import React, { useState } from 'react';
import { useGrobot } from '../context/GrobotContext';
import logo from '../assets/grobot-logo.png';
import '../styles/shop.css';

export default function LoginView() {
  const { signInWithMongo } = useGrobot();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await signInWithMongo({ identifier: data.get('identifier').trim(), password: data.get('password') });
    } catch (err) {
      setError(err.status === 401 ? 'Check your ID and password.' :
        err.status === 429 ? 'Too many attempts. Please try again later.' :
        'Sign-in is unavailable. Try again or contact your administrator.');
    } finally { setBusy(false); }
  }
  return (
    <main className="shop-login">
      <form onSubmit={submit}>
        <img src={logo} alt="GroBot" width="178" />
        <h1>Sign in to your shop</h1>
        <p>Use the ID and password from your administrator.</p>
        <label htmlFor="identifier">Shop ID</label>
        <input id="identifier" name="identifier" placeholder="SHOP-002" autoComplete="username" required />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" placeholder="Enter your password" autoComplete="current-password" required />
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="help">Forgot your password? Contact your administrator.</p>
      </form>
    </main>
  );
}
