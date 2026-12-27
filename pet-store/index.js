
require('dotenv').config();

const express = require('express');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const fs = require('fs');
const path = require('path');

const pool = require('./src/config/database');
const rateLimit = require('./src/middleware/rateLimit');

const productsRoutes = require('./src/routes/products');
const animalsRoutes = require('./src/routes/animals');
const ordersRoutes = require('./src/routes/orders');
const authRoutes = require('./src/routes/auth');
const accountsRoutes = require('./src/routes/accounts');

const app = express();

app.use(express.json());
app.use(rateLimit);

// Проверка работы сервера и базы данных
app.get('/api/v1/health', async (req, res, next) => {
    try {
        await pool.query('SELECT NOW()');

        res.json({
            data: {
                status: 'OK',
                message: 'Сервер и база данных доступны'
            }
        });
    } catch (error) {
        next(error);
    }
});

// Подключение маршрутов API
app.use('/api/v1/products', productsRoutes);
app.use('/api/v1/animals', animalsRoutes);
app.use('/api/v1/orders', ordersRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', accountsRoutes);

// Подключение документации OpenAPI
const openApiPath = path.join(__dirname, 'openapi.yaml');

if (fs.existsSync(openApiPath)) {
    const openApiDocument = YAML.parse(
        fs.readFileSync(openApiPath, 'utf8')
    );

    app.use(
        '/api-docs',
        swaggerUi.serve,
        swaggerUi.setup(openApiDocument)
    );
}

// Обработка несуществующих маршрутов
app.use((req, res) => {
    res.status(404).json({
        error: {
            code: 'NOT_FOUND',
            message: 'Запрашиваемый маршрут не найден'
        }
    });
});

// Обработка ошибок
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            error: {
                code: 'INVALID_JSON',
                message: 'Некорректный формат JSON'
            }
        });
    }

    console.error(err);

    res.status(500).json({
        error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Внутренняя ошибка сервера'
        }
    });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
    console.log(`Документация API: http://localhost:${PORT}/api-docs`);
});
