import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './reader-theme.css'
import './mobile.css'
import App from './App.tsx'

// The standalone Vite entry does not receive the server component's account props.
async function currentUser() {
  const key = "vocabulary-active-owner-v2";
  try {
    const response = await fetch("/api/state?profile=1", { cache: "no-store" });
    if (response.status === 401) {
      window.location.replace("/signin-with-chatgpt?return_to=%2F");
      return false;
    }
    if (!response.ok) throw new Error("Account unavailable");
    const user = await response.json();
    if (!user?.userId) return null;
    try { localStorage.setItem(key, user.userId); } catch { /* storage unavailable */ }
    return user;
  } catch {
    try {
      const userId = localStorage.getItem(key);
      return userId ? { userId } : null;
    } catch { return null; }
  }
}

const user = import.meta.env.VITE_STANDALONE === true
  ? { userId: "portable", displayName: "本机用户", email: "", localOnly: true }
  : await currentUser();
if (user !== false) {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App currentUser={user} />
    </StrictMode>,
  )
}
