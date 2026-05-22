import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { toast, Toaster } from 'react-hot-toast'
import './App.css'

const api = axios.create({ 
  baseURL: 'http://localhost:4000',
  withCredentials: true 
})

// Interceptor to handle token expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const res = await api.post('/auth/refresh');
        const { accessToken } = res.data;
        api.defaults.headers.common.authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (err) {
        window.location.reload(); // Logout user if refresh fails
      }
    }
    return Promise.reject(error);
  }
);

function AuthForm({ onAuth }) {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  async function submit(e) {
    e.preventDefault()
    try {
      const url = isLogin ? '/auth/login' : '/auth/signup'
      const res = await api.post(url, { email, password })
      const { accessToken, refreshToken, user } = res.data
      api.defaults.headers.common.authorization = `Bearer ${accessToken}`
      // store refresh token in localStorage for refresh fallback
      if (refreshToken) localStorage.setItem('refreshToken', refreshToken)
      onAuth(user);
      toast.success(isLogin ? 'Welcome back!' : 'Account created!');
    } catch (err) {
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
            <input
              type="password"
              className="form-control"
              placeholder="Enter password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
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

  useEffect(() => {
    // Try to refresh token on mount to see if user is already logged in via cookie
    const storedRefresh = localStorage.getItem('refreshToken')
    const body = storedRefresh ? { refreshToken: storedRefresh } : {}
    api.post('/auth/refresh', body)
      .then(res => {
        const { accessToken } = res.data;
        api.defaults.headers.common.authorization = `Bearer ${accessToken}`;
        const payload = JSON.parse(atob(accessToken.split('.')[1]));
        setUser({ id: payload.id, email: payload.email });
      })
      .catch(() => setUser(null));
  }, [])

  async function handleLogout() {
    await api.post('/auth/logout')
    delete api.defaults.headers.common.authorization
    localStorage.removeItem('refreshToken')
    setUser(null)
    toast('Logged out');
  }

  return (
    <div className="app-container py-5 bg-light min-vh-100">
      <Toaster position="top-right" />
      <div className="container">
        <div className="text-center mb-4">
          <h1 className="display-6">Realtime Todo App</h1>
          <p className="text-secondary">Login, sign up, and manage your todos with JWT authentication.</p>
        </div>
        <div className="row justify-content-center">
          <div className="col-xl-6 col-lg-7 col-md-9">
            {user ? <Todos user={user} onLogout={handleLogout} /> : <AuthForm onAuth={u => setUser(u)} />}
          </div>
        </div>
      </div>
    </div>
  )
}
