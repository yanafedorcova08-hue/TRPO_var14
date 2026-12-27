
const pool = require('../config/database');

// Проверка авторизации пользователя
async function authenticate(req, res, next) {
    try {
        const userId = req.headers['x-user-id'];

        if (!userId) {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Необходимо авторизоваться'
                }
            });
        }

        const result = await pool.query(
            `SELECT id, email, full_name, role, is_blocked
             FROM accounts
             WHERE id = $1`,
            [userId]
        );

        if (result.rows.length === 0 || result.rows[0].is_blocked) {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Доступ запрещён'
                }
            });
        }

        req.user = result.rows[0];
        next();
    } catch (error) {
        next(error);
    }
}

// Проверка роли пользователя
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Недостаточно прав для выполнения операции'
                }
            });
        }

        next();
    };
}

module.exports = { authenticate, requireRole };
