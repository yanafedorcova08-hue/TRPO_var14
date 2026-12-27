
require('dotenv').config();

const bcrypt = require('bcryptjs');
const pool = require('../src/config/database');

async function createAdmin() {
    try {
        const email = process.env.ADMIN_EMAIL;
        const password = process.env.ADMIN_PASSWORD;
        const fullName = process.env.ADMIN_NAME || 'Администратор';

        if (!email || !password) {
            throw new Error('Не указаны данные администратора в .env');
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO accounts
                (email, password_hash, full_name, role)
             VALUES ($1, $2, $3, 'ADMIN')
             ON CONFLICT (email)
             DO UPDATE SET
                password_hash = EXCLUDED.password_hash,
                full_name = EXCLUDED.full_name,
                role = 'ADMIN'
             RETURNING id, email, full_name, role`,
            [email.trim().toLowerCase(), passwordHash, fullName]
        );

        console.log('Данные администратора обновлены:');
        console.log(result.rows[0]);
    } catch (error) {
        console.error('Ошибка:', error.message);
    } finally {
        await pool.end();
    }
}

createAdmin();
