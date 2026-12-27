
-- ============================================
-- Лабораторная работа №4
-- Информационная система зоомагазина
-- "Верные друзья"
-- ============================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================
-- 1. Категории товаров
-- ============================================

CREATE TABLE IF NOT EXISTS product_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 2. Товары
-- ============================================

CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID REFERENCES product_categories(id),
    sku VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 3. Животные
-- ============================================

CREATE TABLE IF NOT EXISTS animals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    species VARCHAR(100) NOT NULL,
    breed VARCHAR(150),
    age INTEGER CHECK (age >= 0),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 4. Аккаунты пользователей
-- ============================================

CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(200) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'USER'
        CHECK (role IN ('USER', 'OPERATOR', 'ADMIN')),
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    email_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 5. Заказы
-- ============================================

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id),
    status VARCHAR(30) NOT NULL DEFAULT 'ASSEMBLING'
        CHECK (status IN (
            'ASSEMBLING',
            'READY',
            'SHIPPED',
            'CANCELLED'
        )),
    total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0
        CHECK (total_amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 6. Состав заказов
-- ============================================

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0)
);

-- ============================================
-- 7. Индексы для ускорения поиска
-- ============================================

CREATE INDEX IF NOT EXISTS idx_products_category
    ON products(category_id);

CREATE INDEX IF NOT EXISTS idx_products_name
    ON products(name);

CREATE INDEX IF NOT EXISTS idx_animals_name
    ON animals(name);

CREATE INDEX IF NOT EXISTS idx_accounts_email
    ON accounts(email);

CREATE INDEX IF NOT EXISTS idx_orders_account
    ON orders(account_id);

CREATE INDEX IF NOT EXISTS idx_orders_status
    ON orders(status);

CREATE INDEX IF NOT EXISTS idx_order_items_order
    ON order_items(order_id);

-- ============================================
-- 8. Тестовые категории товаров
-- ============================================

INSERT INTO product_categories (code, name, description)
VALUES
    ('FOOD', 'Корма', 'Корма для домашних животных'),
    ('TOYS', 'Игрушки', 'Игрушки для домашних животных'),
    ('MEDICINES', 'Лекарства', 'Средства для ухода и лечения')
ON CONFLICT (code) DO NOTHING;

-- ============================================
-- 9. Тестовые товары
-- ============================================

INSERT INTO products
    (category_id, sku, name, description, price, stock)
VALUES
    (
        (SELECT id FROM product_categories WHERE code = 'FOOD'),
        'FOOD-001',
        'Royal Canin',
        'Сухой корм для кошек',
        2500.00,
        20
    ),
    (
        (SELECT id FROM product_categories WHERE code = 'FOOD'),
        'FOOD-002',
        'Pedigree',
        'Корм для собак',
        1200.00,
        30
    ),
    (
        (SELECT id FROM product_categories WHERE code = 'TOYS'),
        'TOY-001',
        'Мячик',
        'Игрушка для домашних животных',
        350.00,
        15
    ),
    (
        (SELECT id FROM product_categories WHERE code = 'MEDICINES'),
        'MED-001',
        'Капли от блох',
        'Средство от блох и клещей',
        600.00,
        10
    )
ON CONFLICT (sku) DO NOTHING;

-- ============================================
-- 10. Тестовые животные
-- ============================================

INSERT INTO animals (name, species, breed, age, description)
VALUES
    (
        'Мурзик',
        'Кошка',
        'Домашняя короткошёрстная',
        2,
        'Дружелюбный кот'
    ),
    (
        'Рекс',
        'Собака',
        'Овчарка',
        3,
        'Активная и добрая собака'
    );

-- ============================================
-- Конец скрипта
-- ============================================
