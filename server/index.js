import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import pkg from './generated/postgres/index.js';
import { createServer } from 'http';
import { Server } from 'socket.io';

dotenv.config();

const prisma = new pkg.PrismaClient({
  log: ['warn', 'error'], // Enable 'query' here for heavy debugging
});

const app = express();

const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
  credentials: true,
};
app.set('trust proxy', 1);
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// Handle process-level crashes to prevent ECONNRESET proxy errors
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

async function startServer() {
  try {
    console.log('Attempting to connect to Postgres...');
    await prisma.$connect();
    console.log('✅ Postgres connected successfully via Prisma.');
  } catch (error) {
    console.error('❌ Failed to connect Prisma to Postgres. Ensure Postgres is running.');
    console.error('Error Details:', error.message);
    process.exit(1);
  }

  const PORT = process.env.PORT || 4000;
  const httpServer = createServer(app);
  
  // Initialize Socket.io with CORS support
  const io = new Server(httpServer, {
    cors: {
      origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
      credentials: true,
    },
  });

  // Socket.io authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = jwt.verify(token, ACCESS_SECRET);
      socket.user = payload;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  // Socket.io connection and chat events
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.email} (${socket.id})`);

    // Join default chat room
    const chatRoom = 'general';
    socket.join(chatRoom);
    io.to(chatRoom).emit('user-joined', {
      user: socket.user.email,
      message: `${socket.user.email} joined the chat`,
      timestamp: new Date(),
    });

    // Handle incoming messages
    socket.on('send-message', async (data) => {
      const message = {
        id: Date.now(),
        userId: socket.user.id,
        userEmail: socket.user.email,
        text: data.text,
        timestamp: new Date(),
      };

      // Broadcast message to all users in the room
      io.to(chatRoom).emit('receive-message', message);
    });

    // Handle user disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.email}`);
      io.to(chatRoom).emit('user-left', {
        user: socket.user.email,
        message: `${socket.user.email} left the chat`,
        timestamp: new Date(),
      });
    });
  });

  httpServer.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
}

startServer();

const ACCESS_SECRET = process.env.JWT_SECRET || 'access_secret';

function generateTokens(user) {
  const accessToken = jwt.sign({ id: user.id, email: user.email }, ACCESS_SECRET, { expiresIn: '24h' });
  return { accessToken };
}

app.get('/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      // Return fields needed for the UI
      select: { id: true, email: true }
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching user profile' });
  }
});

app.post('/auth/signup', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ message: 'User exists' });

    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({ data: { email, password: hashed } });
    
    const { accessToken } = generateTokens(user);

    res.json({ accessToken, user: { id: user.id, email: user.email } });
  } catch (error) {
    console.error('Signup Error:', error);

    // Handle specific Prisma error for missing Replica Set
    if (error.code === 'P2031') {
      return res.status(500).json({ 
        message: 'Database configuration error: Postgres must be running as a replica set to perform transactions.' 
      });
    }

    // Return more specific error information
    res.status(500).json({ 
      message: 'Database error during signup', 
      error: error.message,
      code: error.code // Prisma error codes (e.g., P2002)
    });
  }
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

    const { accessToken } = generateTokens(user);

    res.json({ accessToken, user: { id: user.id, email: user.email } });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Database error during login' });
  }
});

app.post('/auth/logout', async (req, res) => {
  res.json({ message: 'Logged out' });
});

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ message: 'Missing authorization' });
  const parts = auth.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return res.status(401).json({ message: 'Invalid authorization format' });

  try {
    const payload = jwt.verify(parts[1], ACCESS_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ message: 'Invalid token' });
  }
}

app.get('/todos', authMiddleware, async (req, res) => {
  const todos = await prisma.todo.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
  res.json(todos);
});

app.post('/todos', authMiddleware, async (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ message: 'Title required' });

  const todo = await prisma.todo.create({ data: { title, completed: false, userId: req.user.id } });
  res.status(201).json(todo);
});

app.put('/todos/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { title, completed } = req.body;

  const existing = await prisma.todo.findFirst({ where: { id, userId: req.user.id } });
  if (!existing) return res.status(404).json({ message: 'Todo not found' });

  const todo = await prisma.todo.update({
    where: { id },
    data: {
      completed: typeof completed === 'boolean' ? completed : existing.completed,
      title: typeof title === 'string' && title.trim() ? title.trim() : existing.title,
    },
  });

  res.json(todo);
});

app.delete('/todos/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.todo.findFirst({ where: { id, userId: req.user.id } });
  if (!existing) return res.status(404).json({ message: 'Todo not found' });

  const deleted = await prisma.todo.delete({ where: { id } });
  res.json(deleted);
});

app.get('/realtime', async (req, res) => {
  try {
    // Executes a ping command to verify connectivity with the Postgres instance
    await prisma.$runCommandRaw({ ping: 1 });
    res.json({ status: 'success', message: 'Prisma is successfully connected to Postgres.' });
  } catch (error) {
    console.error('Database connection test failed:', error);
    res.status(500).json({ status: 'error', message: 'Could not connect to the database.', error: error.message });
  }
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: err.message || 'Internal Server Error' });
});
