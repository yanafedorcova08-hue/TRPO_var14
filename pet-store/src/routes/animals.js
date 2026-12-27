
const express = require('express');
const pool = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Получение списка животных
router.get('/', async (req, res, next) => {
    try {
        const result = await pool.query(
            `SELECT * FROM animals
             WHERE is_active = TRUE
             ORDER BY name`
        );

        res.json({ data: result.rows });
    } catch (error) {
        next(error);
    }
});

// Получение животного по ID
router.get('/:id', async (req, res, next) => {
    try {
        const result = await pool.query(
            `SELECT * FROM animals
             WHERE id = $1 AND is_active = TRUE`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: {
                    code: 'NOT_FOUND',
                    message: 'Животное не найдено'
                }
            });
        }

        res.json({ data: result.rows[0] });
    } catch (error) {
        next(error);
    }
});

// Добавление животного (оператор или администратор)
router.post(
    '/',
    authenticate,
    requireRole('OPERATOR', 'ADMIN'),
    async (req, res, next) => {
        try {
            const { name, species, breed, age, description } = req.body;

            if (!name || !species) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Необходимо указать имя и вид животного'
                    }
                });
            }

            if (
                age !== undefined &&
                age !== null &&
                (!Number.isInteger(Number(age)) || Number(age) < 0)
            ) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Возраст должен быть неотрицательным целым числом'
                    }
                });
            }

            const result = await pool.query(
                `INSERT INTO animals (name, species, breed, age, description)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING *`,
                [name, species, breed || null, age ?? null, description || null]
            );

            res.status(201).json({ data: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }
);

// Изменение животного (оператор или администратор)
router.patch(
    '/:id',
    authenticate,
    requireRole('OPERATOR', 'ADMIN'),
    async (req, res, next) => {
        try {
            const { name, species, breed, age, description } = req.body;

            if (
                age !== undefined &&
                age !== null &&
                (!Number.isInteger(Number(age)) || Number(age) < 0)
            ) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Возраст должен быть неотрицательным целым числом'
                    }
                });
            }

            const result = await pool.query(
                `UPDATE animals
                 SET name = COALESCE($1, name),
                     species = COALESCE($2, species),
                     breed = COALESCE($3, breed),
                     age = COALESCE($4, age),
                     description = COALESCE($5, description)
                 WHERE id = $6 AND is_active = TRUE
                 RETURNING *`,
                [name, species, breed, age, description, req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Животное не найдено'
                    }
                });
            }

            res.json({ data: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }
);

// Удаление животного (только администратор)
router.delete(
    '/:id',
    authenticate,
    requireRole('ADMIN'),
    async (req, res, next) => {
        try {
            const result = await pool.query(
                `UPDATE animals
                 SET is_active = FALSE
                 WHERE id = $1 AND is_active = TRUE
                 RETURNING id`,
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Животное не найдено'
                    }
                });
            }

            res.json({ data: { message: 'Животное удалено' } });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
