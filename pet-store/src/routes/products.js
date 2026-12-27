
const express = require('express');
const pool = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Получение категорий товаров
router.get('/categories', async (req, res, next) => {
    try {
        const result = await pool.query(
            'SELECT * FROM product_categories ORDER BY name'
        );

        res.json({ data: result.rows });
    } catch (error) {
        next(error);
    }
});

// Получение всех товаров
router.get('/', async (req, res, next) => {
    try {
        const result = await pool.query(`
            SELECT p.*, c.name AS category_name
            FROM products p
            LEFT JOIN product_categories c ON p.category_id = c.id
            WHERE p.is_active = TRUE
            ORDER BY p.name
        `);

        res.json({ data: result.rows });
    } catch (error) {
        next(error);
    }
});

// Получение товара по ID
router.get('/:id', async (req, res, next) => {
    try {
        const result = await pool.query(
            `SELECT p.*, c.name AS category_name
             FROM products p
             LEFT JOIN product_categories c ON p.category_id = c.id
             WHERE p.id = $1 AND p.is_active = TRUE`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: {
                    code: 'NOT_FOUND',
                    message: 'Товар не найден'
                }
            });
        }

        res.json({ data: result.rows[0] });
    } catch (error) {
        next(error);
    }
});

// Добавление товара (оператор или администратор)
router.post(
    '/',
    authenticate,
    requireRole('OPERATOR', 'ADMIN'),
    async (req, res, next) => {
        try {
            const { sku, name, description, price, stock, category_id } = req.body;

            if (!sku || !name || price === undefined || stock === undefined) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Необходимо указать артикул, название, цену и остаток товара'
                    }
                });
            }

            if (
                !Number.isFinite(Number(price)) ||
                !Number.isInteger(Number(stock)) ||
                Number(price) < 0 ||
                Number(stock) < 0
            ) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Цена должна быть неотрицательным числом, остаток — неотрицательным целым числом'
                    }
                });
            }

            const result = await pool.query(
                `INSERT INTO products (sku, name, description, price, stock, category_id)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING *`,
                [sku, name, description || '', price, stock, category_id || null]
            );

            res.status(201).json({ data: result.rows[0] });
        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: {
                        code: 'DUPLICATE_SKU',
                        message: 'Товар с таким артикулом уже существует'
                    }
                });
            }
            next(error);
        }
    }
);

// Изменение товара (оператор или администратор)
router.patch(
    '/:id',
    authenticate,
    requireRole('OPERATOR', 'ADMIN'),
    async (req, res, next) => {
        try {
            const { sku, name, description, price, stock, category_id } = req.body;

            if (
                (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) < 0)) ||
                (stock !== undefined && (!Number.isInteger(Number(stock)) || Number(stock) < 0))
            ) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Некорректная цена или остаток товара'
                    }
                });
            }

            const result = await pool.query(
                `UPDATE products
                 SET sku = COALESCE($1, sku),
                     name = COALESCE($2, name),
                     description = COALESCE($3, description),
                     price = COALESCE($4, price),
                     stock = COALESCE($5, stock),
                     category_id = COALESCE($6, category_id),
                     updated_at = NOW()
                 WHERE id = $7 AND is_active = TRUE
                 RETURNING *`,
                [sku, name, description, price, stock, category_id, req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Товар не найден'
                    }
                });
            }

            res.json({ data: result.rows[0] });
        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: {
                        code: 'DUPLICATE_SKU',
                        message: 'Товар с таким артикулом уже существует'
                    }
                });
            }
            next(error);
        }
    }
);

// Удаление товара (только администратор)
router.delete(
    '/:id',
    authenticate,
    requireRole('ADMIN'),
    async (req, res, next) => {
        try {
            const result = await pool.query(
                `UPDATE products
                 SET is_active = FALSE, updated_at = NOW()
                 WHERE id = $1 AND is_active = TRUE
                 RETURNING id`,
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Товар не найден'
                    }
                });
            }

            res.json({ data: { message: 'Товар удалён' } });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
