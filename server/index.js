import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import { PrismaClient as MongoClient } from './generated/mongo/index.js';
import { PrismaClient as PostgresClient } from './generated/postgres/index.js';

dotenv.config();

const prisma = new MongoClient();
let postgres = process.env.POSTGRES_URL ? new PostgresClient() : null;
const app = express();

async function startServer() {
  try {
    await prisma.$connect();
    console.log('MongoDB connected with Prisma for server.');
  } catch (error) {
    console.error('Failed to connect Prisma to MongoDB:', error);
    process.exit(1);
  }

  if (postgres) {
    try {
      await postgres.$connect();
      console.log('PostgreSQL connected with Prisma for server.');
    } catch (error) {
      console.warn('PostgreSQL connection failed:', error.message);
      console.warn('Continuing with MongoDB only.');
      postgres = null;
    }
  } else {
    console.log('POSTGRES_URL not set; PostgreSQL client disabled.');
  }

  app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  const PORT = process.env.PORT || 4000;
  app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
}

startServer();

const ACCESS_SECRET = process.env.JWT_SECRET || 'access_secret';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'refresh_secret';

function generateTokens(user) {
  const accessToken = jwt.sign({ id: user.id, email: user.email }, ACCESS_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign({ id: user.id, email: user.email }, REFRESH_SECRET, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}

app.post('/auth/signup', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ message: 'User exists' });

  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({ data: { email, password: hashed } });
  
  const { accessToken, refreshToken } = generateTokens(user);

  await prisma.refreshToken.create({ data: { token: refreshToken, userId: user.id } });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  // Also return refreshToken in the response body for development clients
  res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email } });
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

  const { accessToken, refreshToken } = generateTokens(user);

  await prisma.refreshToken.create({ data: { token: refreshToken, userId: user.id } });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  // Also return refreshToken in the response body for development clients
  res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email } });
});

app.post('/auth/refresh', async (req, res) => {
  // Accept refresh token either from cookie or request body (dev-friendly)
  const token = req.cookies.refreshToken || req.body?.refreshToken;
  if (!token) return res.status(401).json({ message: 'No refresh token' });

  const savedToken = await prisma.refreshToken.findUnique({ where: { token } });
  if (!savedToken) return res.status(403).json({ message: 'Invalid refresh token' });

  try {
    const payload = jwt.verify(token, REFRESH_SECRET);
    const user = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!user) throw new Error();

    const tokens = generateTokens(user);
    res.json({ accessToken: tokens.accessToken });
  } catch (e) {
    return res.status(403).json({ message: 'Token expired' });
  }
});

app.post('/auth/logout', async (req, res) => {
  const token = req.cookies.refreshToken;
  if (token) {
    await prisma.refreshToken.deleteMany({ where: { token } });
  }
  res.clearCookie('refreshToken');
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

app.get('/pg/users', async (req, res) => {
  if (!postgres) {
    return res.status(503).json({ message: 'PostgreSQL client is not configured or connected.' });
  }

  const users = await postgres.user.findMany();
  res.json(users);
});
