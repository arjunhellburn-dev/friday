import path from 'path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { connectDatabase } from './db/connection';
import authRoutes from './routes/auth';
import guildRoutes from './routes/guilds';
import moderationRoutes from './routes/moderation';
import protectionRoutes from './routes/protection';
import communityRoutes from './routes/community';
import economyRoutes from './routes/economy';
import developerRoutes from './routes/developer';

const app = express();

app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'online', service: 'F.R.I.D.A.Y HUD API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/guilds', guildRoutes);
app.use('/api/guilds', moderationRoutes);
app.use('/api/guilds', protectionRoutes);
app.use('/api/guilds', communityRoutes);
app.use('/api/guilds', economyRoutes);
app.use('/api/dev', developerRoutes);

// Serve built frontend static files so http://localhost:4000/ also loads the HUD
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(clientDist, 'index.html'));
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  await connectDatabase();
  app.listen(env.port, () => {
    console.log(`[F.R.I.D.A.Y HUD API] Listening on http://localhost:${env.port}`);
  });
}

start();
