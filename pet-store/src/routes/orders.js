
const express = require('express');
const pool = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Получение заказов
router.get('/', authenticate, async (req, res, next) => {
    try {
        let result;

        if (req.user.role === 'USER') {
            result = await pool.query(
                `SELECT * FROM orders
                 WHERE account_id = $1
                 ORDER BY created_at DESC`,
                [req.user.id]
            );
        } else {
            result = await pool.query(
                'SELECT * FROM orders ORDER BY created_at DESC'
            );
        }

        res.json({ data: result.rows });
    } catch (error) {
        next(error);
    }
});

// Получение заказа по ID
router.get('/:id', authenticate, async (req, res, next) => {
    try {
        const orderResult = await pool.query(
            `SELECT * FROM orders WHERE id = $1`,
            [req.params.id]
        );

        if (orderResult.rows.length === 0) {
            return res.status(404).json({
                error: {
                    code: 'NOT_FOUND',
                    message: 'Заказ не найден'
                }
            });
        }

        const order = orderResult.rows[0];

        if (
            req.user.role === 'USER' &&
            order.account_id !== req.user.id
        ) {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Нет доступа к этому заказу'
                }
            });
        }

        const itemsResult = await pool.query(
            `SELECT oi.*, p.name AS product_name
             FROM order_items oi
             JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id = $1`,
            [req.params.id]
        );

        res.json({
            data: {
                ...order,
                items: itemsResult.rows
            }
        });
    } catch (error) {
        next(error);
    }
});

// Создание заказа
router.post(
    '/',
    authenticate,
    requireRole('USER'),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            const { items } = req.body;

            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Необходимо добавить товары в заказ'
                    }
                });
            }

            // Проверяем количество товаров
            const quantities = new Map();

            for (const item of items) {
                if (
                    !item.product_id ||
                    !Number.isInteger(Number(item.quantity)) ||
                    Number(item.quantity) <= 0
                ) {
                    return res.status(400).json({
                        error: {
                            code: 'VALIDATION_ERROR',
                            message: 'Некорректные данные товара'
                        }
                    });
                }

                quantities.set(
                    item.product_id,
                    (quantities.get(item.product_id) || 0) +
                    Number(item.quantity)
                );
            }

            await client.query('BEGIN');

            const productIds = [...quantities.keys()].sort();

            const productsResult = await client.query(
                `SELECT id, name, price, stock, is_active
                 FROM products
                 WHERE id = ANY($1::uuid[])
                 ORDER BY id
                 FOR UPDATE`,
                [productIds]
            );

            if (productsResult.rows.length !== productIds.length) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: {
                        code: 'PRODUCT_NOT_FOUND',
                        message: 'Один или несколько товаров не найдены'
                    }
                });
            }

            let totalAmount = 0;

            for (const product of productsResult.rows) {
                const quantity = quantities.get(product.id);

                if (!product.is_active) {
                    await client.query('ROLLBACK');

                    return res.status(409).json({
                        error: {
                            code: 'PRODUCT_UNAVAILABLE',
                            message: `Товар ${product.name} недоступен`
                        }
                    });
                }

                if (product.stock < quantity) {
                    await client.query('ROLLBACK');

                    return res.status(409).json({
                        error: {
                            code: 'OUT_OF_STOCK',
                            message: `Недостаточно товара: ${product.name}`
                        }
                    });
                }

                totalAmount += Number(product.price) * quantity;
            }

            const orderResult = await client.query(
                `INSERT INTO orders (account_id, status, total_amount)
                 VALUES ($1, 'ASSEMBLING', $2)
                 RETURNING *`,
                [req.user.id, totalAmount]
            );

            const order = orderResult.rows[0];

            for (const product of productsResult.rows) {
                const quantity = quantities.get(product.id);

                // Резервируем товары на складе
                await client.query(
                    `UPDATE products
                     SET stock = stock - $1,
                         updated_at = NOW()
                     WHERE id = $2`,
                    [quantity, product.id]
                );

                // Сохраняем цену товара на момент покупки
                await client.query(
                    `INSERT INTO order_items
                     (order_id, product_id, quantity, unit_price)
                     VALUES ($1, $2, $3, $4)`,
                    [order.id, product.id, quantity, product.price]
                );
            }

            await client.query('COMMIT');

            res.status(201).json({
                data: {
                    ...order,
                    items: productsResult.rows.map(product => ({
                        product_id: product.id,
                        product_name: product.name,
                        quantity: quantities.get(product.id),
                        unit_price: product.price
                    }))
                }
            });
        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);
        } finally {
            client.release();
        }
    }
);

// Изменение статуса заказа оператором или администратором
router.patch(
    '/:id',
    authenticate,
    requireRole('OPERATOR', 'ADMIN'),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            const { status } = req.body;

            const allowedStatuses = ['READY', 'SHIPPED', 'CANCELLED'];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Недопустимый статус заказа'
                    }
                });
            }

            await client.query('BEGIN');

            const orderResult = await client.query(
                `SELECT * FROM orders
                 WHERE id = $1
                 FOR UPDATE`,
                [req.params.id]
            );

            if (orderResult.rows.length === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Заказ не найден'
                    }
                });
            }

            const order = orderResult.rows[0];

            const validTransition =
                (order.status === 'ASSEMBLING' && status === 'READY') ||
                (order.status === 'READY' && status === 'SHIPPED') ||
                (['ASSEMBLING', 'READY'].includes(order.status) &&
                    status === 'CANCELLED');

            if (!validTransition) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: {
                        code: 'INVALID_STATUS_TRANSITION',
                        message: 'Невозможно изменить статус заказа'
                    }
                });
            }

            // При отмене возвращаем товары на склад
            if (status === 'CANCELLED') {
                const itemsResult = await client.query(
                    `SELECT product_id, quantity
                     FROM order_items
                     WHERE order_id = $1`,
                    [order.id]
                );

                for (const item of itemsResult.rows) {
                    await client.query(
                        `UPDATE products
                         SET stock = stock + $1,
                             updated_at = NOW()
                         WHERE id = $2`,
                        [item.quantity, item.product_id]
                    );
                }
            }

            const updatedResult = await client.query(
                `UPDATE orders
                 SET status = $1, updated_at = NOW()
                 WHERE id = $2
                 RETURNING *`,
                [status, order.id]
            );

            await client.query('COMMIT');

            res.json({ data: updatedResult.rows[0] });
        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);
        } finally {
            client.release();
        }
    }
);

// Отмена собственного заказа пользователем
router.post(
    '/:id/cancel',
    authenticate,
    requireRole('USER'),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const orderResult = await client.query(
                `SELECT * FROM orders
                 WHERE id = $1 AND account_id = $2
                 FOR UPDATE`,
                [req.params.id, req.user.id]
            );

            if (orderResult.rows.length === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Заказ не найден'
                    }
                });
            }

            const order = orderResult.rows[0];

            if (order.status !== 'ASSEMBLING') {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: {
                        code: 'INVALID_ORDER_STATUS',
                        message: 'Можно отменить только собираемый заказ'
                    }
                });
            }

            const itemsResult = await client.query(
                `SELECT product_id, quantity
                 FROM order_items
                 WHERE order_id = $1`,
                [order.id]
            );

            // Возвращаем зарезервированные товары
            for (const item of itemsResult.rows) {
                await client.query(
                    `UPDATE products
                     SET stock = stock + $1,
                         updated_at = NOW()
                     WHERE id = $2`,
                    [item.quantity, item.product_id]
                );
            }

            const updatedResult = await client.query(
                `UPDATE orders
                 SET status = 'CANCELLED', updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [order.id]
            );

            await client.query('COMMIT');

            res.json({ data: updatedResult.rows[0] });
        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);
        } finally {
            client.release();
        }
    }
);

module.exports = router;
