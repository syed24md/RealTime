import React, { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import './Chat.css'

export default function Chat({ user, onBack }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [onlineUsers, setOnlineUsers] = useState([])
  const [connected, setConnected] = useState(false)
  const listRef = useRef(null)
  const socketRef = useRef(null)

  // Initialize Socket.io connection
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token || !user) return

    // Connect to Socket.io server with authentication
    socketRef.current = io('http://localhost:4000', {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    })

    // Handle connection success
    socketRef.current.on('connect', () => {
      console.log('Connected to chat server')
      setConnected(true)
    })

    // Handle incoming messages
    socketRef.current.on('receive-message', (message) => {
      setMessages(m => [...m, message])
    })

    // Handle user joined
    socketRef.current.on('user-joined', (data) => {
      setMessages(m => [...m, {
        id: Date.now(),
        userId: 'system',
        userEmail: 'system',
        text: data.message,
        timestamp: data.timestamp,
        isSystemMessage: true,
      }])
    })

    // Handle user left
    socketRef.current.on('user-left', (data) => {
      setMessages(m => [...m, {
        id: Date.now(),
        userId: 'system',
        userEmail: 'system',
        text: data.message,
        timestamp: data.timestamp,
        isSystemMessage: true,
      }])
    })

    // Handle connection errors
    socketRef.current.on('connect_error', (error) => {
      console.error('Connection error:', error.message)
      setConnected(false)
    })

    // Handle disconnect
    socketRef.current.on('disconnect', () => {
      console.log('Disconnected from chat server')
      setConnected(false)
    })

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect()
      }
    }
  }, [user])

  // Auto-scroll to latest message
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages])

  function sendMessage(e) {
    e?.preventDefault()
    if (!text.trim() || !socketRef.current || !connected) return
    
    const content = text.trim()
    setText('')
    setSending(true)

    // Emit message to server
    socketRef.current.emit('send-message', { text: content })
    setSending(false)
  }

  return (
    <div className="chat-card card shadow-sm">
      <div className="card-header d-flex align-items-center justify-content-between">
        <div className="d-flex align-items-center gap-3">
          <button className="btn btn-link p-0" onClick={onBack}>⬅ Back</button>
          <div>
            <strong>💬 Live Chat Room</strong>
            <div className="text-muted small">{user ? user.email : 'Guest'}</div>
          </div>
        </div>
        <div className="chat-status">
          <span className={`badge ${connected ? 'bg-success' : 'bg-danger'}`}>
            {connected ? '🟢 Connected' : '🔴 Disconnected'}
          </span>
        </div>
      </div>
      <div className="card-body chat-body" ref={listRef}>
        {messages.length === 0 && (
          <div className="text-center text-muted py-4">
            <p>No messages yet. Start the conversation!</p>
          </div>
        )}
        {messages.map(m => (
          <div 
            key={m.id} 
            className={`chat-message ${
              m.isSystemMessage ? 'system' : (m.userEmail === user?.email ? 'user' : 'other')
            }`}
          >
            {!m.isSystemMessage && (
              <div className="message-sender small text-muted mb-1">
                {m.userEmail}
              </div>
            )}
            <div className="bubble">
              {m.text}
            </div>
            <div className="message-time small text-muted mt-1">
              {new Date(m.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </div>
      <form className="card-footer chat-footer d-flex gap-2" onSubmit={sendMessage}>
        <input
          className="form-control chat-input"
          placeholder={connected ? "Type a message..." : "Connecting..."}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) sendMessage(e) }}
          disabled={!connected}
        />
        <button 
          className="btn btn-primary" 
          type="submit" 
          disabled={!text.trim() || sending || !connected}
        >
          Send
        </button>
      </form>
    </div>
  )
}
