import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { toast, Toaster } from 'react-hot-toast'
import './App.css'
import Chat from './Chat'

const api = axios.create({ 
  baseURL: '/api',
  withCredentials: true 
})

// Add token to requests if it exists in storage
const token = localStorage.getItem('token');
if (token) {
  api.defaults.headers.common.authorization = `Bearer ${token}`;
}

// Interceptor to handle token expiration
api.interceptors.response.use(
  (response) => response
);

function AuthForm({ onAuth }) {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function submit(e) {
    e.preventDefault()
    try {
      const url = isLogin ? '/auth/login' : '/auth/signup'
      const res = await api.post(url, { email, password })
      const { accessToken, user } = res.data
      localStorage.setItem('token', accessToken)
      api.defaults.headers.common.authorization = `Bearer ${accessToken}`
      onAuth(user);
      toast.success(isLogin ? 'Welcome back!' : 'Account created!');
    } catch (err) {
      console.error('Auth Request failed:', err.response?.data || err.message);
      toast.error(err.response?.data?.message || 'Authentication failed')
    }
  }

  return (
    <div className="card auth-card shadow-sm">
      <div className="card-body">
        <h2 className="card-title text-center mb-4">{isLogin ? 'Login' : 'Create Account'}</h2>
        <form onSubmit={submit}>
          <div className="mb-3">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-control"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="mb-3">
            <label className="form-label">Password</label>
            <div className="input-group">
              <input
                type={showPassword ? 'text' : 'password'}
                className="form-control"
                placeholder="Enter password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
              <button
                className="btn btn-outline-secondary"
                type="button"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <button type="submit" className="btn btn-primary w-100">
            {isLogin ? 'Login' : 'Sign Up'}
          </button>
        </form>
        <div className="text-center mt-3">
          <button type="button" className="btn btn-link" onClick={() => setIsLogin(v => !v)}>
            {isLogin ? 'Need an account? Sign up' : 'Already have an account? Login'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Todos({ user, onLogout }) {
  const [todos, setTodos] = useState([])
  const [title, setTitle] = useState('')

  async function load() {
    try {
      const res = await api.get('/todos')
      setTodos(res.data)
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function add(e) {
    e.preventDefault()
    if (!title.trim()) return
    const res = await api.post('/todos', { title: title.trim() })
    setTodos(t => [res.data, ...t])
    setTitle('')
  }

  async function toggle(todo) {
    const res = await api.put(`/todos/${todo.id}`, { completed: !todo.completed })
    setTodos(ts => ts.map(x => (x.id === todo.id ? res.data : x)))
  }

  async function remove(todo) {
    await api.delete(`/todos/${todo.id}`)
    setTodos(ts => ts.filter(x => x.id !== todo.id))
  }

  return (
    <div className="card todos-card shadow-sm">
      <div className="card-header d-flex justify-content-between align-items-center">
        <div>
          <h3 className="mb-0">Your Todos</h3>
          <small className="text-muted">Logged in as {user.email}</small>
        </div>
        <button className="btn btn-outline-secondary btn-sm" onClick={onLogout}>
          Logout
        </button>
      </div>
      <div className="card-body">
        <form onSubmit={add} className="row g-2 mb-4">
          <div className="col-sm-9">
            <input
              className="form-control"
              placeholder="Add a new todo"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>
          <div className="col-sm-3 d-grid">
            <button className="btn btn-success" type="submit">
              Add Todo
            </button>
          </div>
        </form>
        <ul className="list-group">
          {todos.length === 0 && <li className="list-group-item text-center text-muted">No todos yet.</li>}
          {todos.map(todo => (
            <li key={todo.id} className="list-group-item d-flex justify-content-between align-items-center">
              <div className="d-flex align-items-center gap-3">
                <input
                  className="form-check-input mt-0"
                  type="checkbox"
                  checked={todo.completed}
                  onChange={() => toggle(todo)}
                />
                <span className={todo.completed ? 'todo-completed' : ''}>{todo.title}</span>
              </div>
              <button className="btn btn-outline-danger btn-sm" onClick={() => remove(todo)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('home') // 'home' | 'chat'

  useEffect(() => {
    const initAuth = async () => {
      const savedToken = localStorage.getItem('token');
      if (!savedToken) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        setUser(res.data.user);
      } catch (err) {
        localStorage.removeItem('token');
        delete api.defaults.headers.common.authorization;
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, [])

  async function handleLogout() {
    localStorage.removeItem('token')
    delete api.defaults.headers.common.authorization
    setUser(null)
    toast('Logged out');
  }

  if (loading) {
    return null
  }

  return (
    <div className="app-container py-5 bg-light min-vh-100">
      <Toaster position="top-right" />
      <div className="container">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h1 className="display-6 mb-0">💬 Real-time Chat App</h1>
            <p className="text-secondary mb-0">Multi-user chat with real-time messaging and Socket.io</p>
          </div>
          <div>
            <button className="btn btn-outline-primary me-2" onClick={() => setView('home')}>
              Home
            </button>
            <button className="btn btn-primary" onClick={() => setView('chat')}>💬 Chat</button>
          </div>
        </div>
        <div className="row justify-content-center">
          <div className="col-xl-8 col-lg-9 col-md-11">
            {view === 'chat' ? (
              <Chat user={user} onBack={() => setView('home')} />
            ) : (
              <div className="row justify-content-center">
                <div className="col-xl-6 col-lg-7 col-md-9">
                  {user ? <Todos user={user} onLogout={handleLogout} /> : <AuthForm onAuth={u => setUser(u)} />}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
