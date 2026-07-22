require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const app = require('./app');
const { testConnection } = require('./config/db');
const { initSocket } = require('./socket');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    credentials: true
  }
});

initSocket(io);

async function start() {
  await testConnection();
  server.listen(PORT, () => {
    console.log(`[Server] Insurance Operations Portal API running on port ${PORT}`);
    console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

start();

process.on('unhandledRejection', (err) => {
  console.error('[UnhandledRejection]', err);
});
