const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const authRoutes = require('./routes/auth.routes');
const errorHandler = require('./middlewares/error.middleware');
const trackRoutes = require('./routes/track.routes');
const uploadRoutes = require('./routes/upload.routes');
const { createFrontendOriginPolicy } = require('./config/frontend-origins');

const app = express();
const frontendOrigins = createFrontendOriginPolicy();

const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);

if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
}

app.set('trust proxy', trustProxyHops);

app.use(
  cors({
    origin: frontendOrigins.origins,
    exposedHeaders: ['Idempotency-Replayed', 'Idempotency-Key-Expires-At', 'Retry-After'],
  })
);

app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api', require('./routes/community.routes'));
app.use('/api/users', require('./routes/profile.routes'));
app.use('/api/tracks', trackRoutes);
app.use('/api/insights', require('./routes/insights.routes'));
app.use('/api/mixes', require('./routes/mix.routes'));
app.use('/api/uploads', uploadRoutes);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @openapi
 * /api/health:
 *   get:
 *     tags:
 *       - Health
 *     summary: Check whether the API is running
 *     description: Returns the service status. Does not actively check external services.
 *     responses:
 *       '200':
 *         description: The API is running.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - status
 *                 - service
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 service:
 *                   type: string
 *                   example: stemforge-server
 */
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'stemforge-server',
  });
});

app.use((req, res) => {
  res.status(404).json({
    message: 'Route not found',
  });
});

app.use(errorHandler);

module.exports = app;
