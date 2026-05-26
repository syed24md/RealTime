# Auth0 Integration Setup Guide

## Overview
This application now supports real-time multi-user chat with Socket.io and is ready for Auth0 authentication integration.

## What's Been Implemented

### ✅ Backend (Server)
- **Socket.io Integration**: Real-time WebSocket communication
- **JWT Authentication**: Token-based authentication middleware
- **Chat Room System**: Users join a "general" chat room where all messages are visible to everyone
- **User Tracking**: Each message includes the sender's email and user ID
- **System Messages**: User join/leave notifications

### ✅ Frontend (Client)
- **Socket.io Client**: Connected to server with JWT token authentication
- **Multi-user Chat Display**: Shows messages from all users in real-time
- **Message Attribution**: Each message shows who sent it and the timestamp
- **Connection Status**: Visual indicator showing connected/disconnected state
- **System Messages**: Welcome and user join/leave notifications

## Auth0 Configuration (Optional for now, works with existing JWT auth)

### Step 1: Create Auth0 Application
1. Go to [Auth0 Dashboard](https://manage.auth0.com)
2. Create a new "Single Page Application"
3. Configure settings:
   - **Name**: Real-time Chat App
   - **Application Type**: Single Page Application
   - **Allowed Callback URLs**: `http://localhost:5174`
   - **Allowed Logout URLs**: `http://localhost:5174`
   - **Allowed Web Origins**: `http://localhost:5174`

### Step 2: Create Auth0 API
1. Go to **Applications > APIs**
2. Create a new API:
   - **Name**: Real-time Chat API
   - **Identifier**: `https://realtime-chat-api`
   - **Signing Algorithm**: RS256

### Step 3: Environment Variables

**Client (.env.local in client folder):**
```
VITE_AUTH0_DOMAIN=your-auth0-domain.auth0.com
VITE_AUTH0_CLIENT_ID=your_client_id
VITE_AUTH0_REDIRECT_URI=http://localhost:5174
VITE_AUTH0_AUDIENCE=https://realtime-chat-api
```

**Server (.env in server folder):**
```
AUTH0_DOMAIN=your-auth0-domain.auth0.com
AUTH0_AUDIENCE=https://realtime-chat-api
```

## Current Architecture

### Chat Flow:
1. User logs in (currently JWT-based, ready for Auth0)
2. Receives JWT token
3. Connects to Socket.io server with token
4. Socket.io middleware validates token
5. User joins "general" chat room
6. All messages broadcast to all users in room
7. System shows user join/leave events
8. Real-time message delivery with timestamps

### Message Structure:
```javascript
{
  id: 1234567890,
  userId: "user_id",
  userEmail: "user@example.com",
  text: "Message content",
  timestamp: "2026-05-22T12:30:00Z",
  isSystemMessage: false  // true for join/leave notifications
}
```

## Testing Multi-User Chat

1. **Open Multiple Browser Windows:**
   - Window 1: `http://localhost:5174` (or 5173 if available)
   - Window 2: `http://localhost:5174`

2. **Login with Different Users:**
   - Create/Login with user1@test.com
   - Create/Login with user2@test.com

3. **Send Messages:**
   - Each user's messages appear immediately in both windows
   - Other users' messages show their email and timestamp
   - Your own messages appear on the right (blue gradient)
   - Other users' messages appear on the left (light gray)

## Running the Application

### Terminal 1 - Backend Server:
```bash
cd d:\real-time\server
npm start
# Server runs on http://localhost:4000
```

### Terminal 2 - Frontend Development Server:
```bash
cd d:\real-time\client
npm run dev
# Client runs on http://localhost:5174 (or next available port)
```

## Socket.io Events

### Client → Server:
- **send-message**: `{ text: "message content" }`

### Server → Client:
- **receive-message**: `{ id, userId, userEmail, text, timestamp }`
- **user-joined**: `{ user, message, timestamp }`
- **user-left**: `{ user, message, timestamp }`
- **connect**: Connection established
- **connect_error**: Connection failed
- **disconnect**: Connection lost

## Future Enhancements

1. **Auth0 Integration**
   - Replace JWT with Auth0 tokens
   - Use Auth0's React SDK for login/logout UI

2. **Private Messaging**
   - Add direct message rooms
   - User-to-user socket rooms

3. **Multiple Chat Rooms**
   - Let users create/join different rooms
   - Display room list and active users

4. **Message Persistence**
   - Store messages in MongoDB
   - Load chat history on connect

5. **User Presence**
   - Show online/offline status
   - List active users in room

6. **Rich Messages**
   - File uploads
   - Emoji reactions
   - Message editing/deletion
