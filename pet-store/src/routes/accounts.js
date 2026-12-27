
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Получение личного кабинета
router.get(
    '/account',
    authenticate,
    async (req, res, next) => {
        try {
            const result = await pool.query(
                `SELECT id, email, full_name, role, is_blocked,
                        email_confirmed, created_at
                 FROM accounts
                 WHERE id = $1`,
                [req.user.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Аккаунт не найден'
                    }
                });
            }

            res.json({ data: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }
);

// Получение списка аккаунтов (только администратор)
router.get(
    '/accounts',
    authenticate,
    requireRole('ADMIN'),
    async (req, res, next) => {
        try {
            const result = await pool.query(
                `SELECT id, email, full_name, role, is_blocked,
                        email_confirmed, created_at
                 FROM accounts
                 ORDER BY created_at DESC`
            );

            res.json({ data: result.rows });
        } catch (error) {
            next(error);
        }
    }
);

// Создание аккаунта администратором
router.post(
    '/accounts',
    authenticate,
    requireRole('ADMIN'),
    async (req, res, next) => {
        try {
            const { email, password, full_name, role } = req.body;

            if (!email || !password || !full_name) {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Необходимо указать email, пароль и имя'
                    }
                });
            }

            if (password.length < 6) {
                return res.status(400).json({
                    error: {
                        code: 'WEAK_PASSWORD',
                        message: 'Пароль должен содержать не менее 6 символов'
                    }
                });
            }

            const allowedRoles = ['USER', 'OPERATOR', 'ADMIN'];
            const accountRole = role || 'USER';

            if (!allowedRoles.includes(accountRole)) {
                return res.status(400).json({
                    error: {
                        code: 'INVALID_ROLE',
                        message: 'Указана недопустимая роль'
                    }
                });
            }

            const normalizedEmail = email.trim().toLowerCase();
            const passwordHash = await bcrypt.hash(password, 10);

            const result = await pool.query(
                `INSERT INTO accounts
                 (email, password_hash, full_name, role)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id, email, full_name, role, is_blocked`,
                [
                    normalizedEmail,
                    passwordHash,
                    full_name.trim(),
                    accountRole
                ]
            );

            res.status(201).json({ data: result.rows[0] });
        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: {
                        code: 'EMAIL_ALREADY_EXISTS',
                        message: 'Аккаунт с таким email уже существует'
                    }
                });
            }

            next(error);
        }
    }
);

// Блокировка или разблокировка аккаунта (только администратор)
router.patch(
    '/accounts/:id/block',
    authenticate,
    requireRole('ADMIN'),
    async (req, res, next) => {
        try {
            const { is_blocked } = req.body;

            if (typeof is_blocked !== 'boolean') {
                return res.status(400).json({
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Необходимо указать is_blocked: true или false'
                    }
                });
            }

            if (req.params.id === req.user.id && is_blocked) {
                return res.status(400).json({
                    error: {
                        code: 'INVALID_OPERATION',
                        message: 'Нельзя заблокировать собственный аккаунт'
                    }
                });
            }

            const result = await pool.query(
                `UPDATE accounts
                 SET is_blocked = $1
                 WHERE id = $2
                 RETURNING id, email, full_name, role, is_blocked`,
                [is_blocked, req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Аккаунт не найден'
                    }
                });
            }

            res.json({ data: result.rows[0] });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
