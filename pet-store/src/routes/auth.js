
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');

const router = express.Router();

// Регистрация пользователя
router.post('/register', async (req, res, next) => {
    try {
        const { email, password, full_name } = req.body;

        if (!email || !password || !full_name) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Необходимо заполнить email, пароль и имя'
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

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await pool.query(
            'SELECT id FROM accounts WHERE email = $1',
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: {
                    code: 'EMAIL_ALREADY_EXISTS',
                    message: 'Пользователь с таким email уже зарегистрирован'
                }
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO accounts (email, password_hash, full_name, role)
             VALUES ($1, $2, $3, 'USER')
             RETURNING id, email, full_name, role, is_blocked`,
            [normalizedEmail, passwordHash, full_name.trim()]
        );

        res.status(201).json({
            data: {
                message: 'Регистрация прошла успешно',
                user: result.rows[0]
            }
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                error: {
                    code: 'EMAIL_ALREADY_EXISTS',
                    message: 'Пользователь с таким email уже зарегистрирован'
                }
            });
        }

        next(error);
    }
});

// Авторизация пользователя
router.post('/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Необходимо указать email и пароль'
                }
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await pool.query(
            `SELECT id, email, password_hash, full_name, role, is_blocked
             FROM accounts
             WHERE email = $1`,
            [normalizedEmail]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Неверный email или пароль'
                }
            });
        }

        const user = result.rows[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Неверный email или пароль'
                }
            });
        }

        if (user.is_blocked) {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Аккаунт заблокирован'
                }
            });
        }

        res.json({
            data: {
                message: 'Авторизация прошла успешно',
                user: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name,
                    role: user.role
                },
                authorization: {
                    header: 'X-User-Id',
                    value: user.id
                }
            }
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
