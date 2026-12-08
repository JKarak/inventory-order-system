
import {
    describe,
    it,
    expect,
    beforeAll,
    beforeEach,
    afterAll
} from 'vitest';

import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';

import { Product, Order, Movement } from './models.js';

import {
    hashPassword,
    verifyPassword,
    createToken,
    requireAdmin
} from './security.js';

import {
    updateStock,
    createOrder,
    updateOrder
} from './services.js';

beforeAll(async () => {
    const uri = process.env.MONGO_URI;

    if (!uri || !/\/shop_test(?:\?|$)/.test(uri)) {
        throw new Error('Tests require the shop_test database');
    }

    await mongoose.connect(uri);

    await Promise.all([
        Product.init(),
        Order.init(),
        Movement.init()
    ]);
});

beforeEach(async () => {
    await Movement.deleteMany({});
    await Order.deleteMany({});
    await Product.deleteMany({});
});

afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
        if (mongoose.connection.name === 'shop_test') {
            await mongoose.connection.dropDatabase();
        }

        await mongoose.disconnect();
    }
});

async function createProduct(stock = 10, sku = 'TEST-001') {
    return Product.create({
        sku,
        name: 'Тестовый товар',
        category: 'Электроника',
        price: 150000,
        stock,
        minimum: 5
    });
}

async function makeOrder(product, quantity = 3) {
    return createOrder({
        customer: 'Тестовый покупатель',
        items: [
            {
                product_id: String(product._id),
                quantity
            }
        ]
    });
}

describe('Безопасность', () => {
    it('Хеширование и проверка пароля', async () => {
        const password = 'TestPassword12345';
        const hash = await hashPassword(password);

        expect(hash).not.toBe(password);
        expect(hash.startsWith('$argon2id$')).toBe(true);
        expect(await verifyPassword(password, hash)).toBe(true);
    });

    it('Отклонение неправильного пароля', async () => {
        const hash = await hashPassword('TestPassword12345');

        expect(
            await verifyPassword('WrongPassword', hash)
        ).toBe(false);
    });

    it('Создание JWT', () => {
        const user = {
            _id: new mongoose.Types.ObjectId()
        };

        const token = createToken(user);

        const payload = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );

        expect(payload.sub).toBe(String(user._id));
        expect(payload.exp).toBeGreaterThan(payload.iat);
    });

    it('Проверка прав доступа', () => {
        expect(() => requireAdmin(null)).toThrow();

        expect(() =>
            requireAdmin({ role: 'MANAGER' })
        ).toThrow();

        const admin = { role: 'ADMIN' };

        expect(requireAdmin(admin)).toBe(admin);
    });
});

describe('Управление остатками', () => {
    it('Поступление товара', async () => {
        const product = await createProduct();

        await updateStock(String(product._id), 5);

        const updated = await Product.findById(product._id);

        expect(updated.stock).toBe(15);
        expect(await Movement.countDocuments()).toBe(1);
    });

    it('Списание товара', async () => {
        const product = await createProduct();

        await updateStock(String(product._id), -3);

        const updated = await Product.findById(product._id);

        expect(updated.stock).toBe(7);
        expect(await Movement.countDocuments()).toBe(1);
    });

    it('Запрет отрицательного остатка', async () => {
        const product = await createProduct();

        await expect(
            updateStock(String(product._id), -11)
        ).rejects.toThrow();

        const updated = await Product.findById(product._id);

        expect(updated.stock).toBe(10);
        expect(await Movement.countDocuments()).toBe(0);
    });
});

describe('Управление заказами', () => {
    it('Создание заказа и списание товара', async () => {
        const product = await createProduct();
        const order = await makeOrder(product);

        const updated = await Product.findById(product._id);

        expect(order.status).toBe('NEW');
        expect(order.total).toBe(450000);
        expect(order.items.length).toBe(1);
        expect(updated.stock).toBe(7);
        expect(await Order.countDocuments()).toBe(1);
        expect(await Movement.countDocuments()).toBe(1);
    });

    it('Отмена заказа и возврат товара', async () => {
        const product = await createProduct();
        const order = await makeOrder(product);

        const cancelled = await updateOrder(
            String(order._id),
            'CANCELLED'
        );

        const updated = await Product.findById(product._id);

        expect(cancelled.status).toBe('CANCELLED');
        expect(updated.stock).toBe(10);
        expect(await Movement.countDocuments()).toBe(2);
    });

    it('Завершение заказа', async () => {
        const product = await createProduct();
        const order = await makeOrder(product);

        const completed = await updateOrder(
            String(order._id),
            'COMPLETED'
        );

        const updated = await Product.findById(product._id);

        expect(completed.status).toBe('COMPLETED');
        expect(updated.stock).toBe(7);
        expect(await Movement.countDocuments()).toBe(1);
    });

    it('Запрет повторного закрытия заказа', async () => {
        const product = await createProduct();
        const order = await makeOrder(product);

        await updateOrder(String(order._id), 'COMPLETED');

        await expect(
            updateOrder(String(order._id), 'CANCELLED')
        ).rejects.toThrow();

        const updated = await Product.findById(product._id);

        expect(updated.stock).toBe(7);
        expect(await Movement.countDocuments()).toBe(1);
    });

    it('Откат транзакции при недостатке товара', async () => {
        const first = await createProduct(10, 'TEST-001');
        const second = await createProduct(1, 'TEST-002');

        await expect(
            createOrder({
                customer: 'Тестовый покупатель',
                items: [
                    {
                        product_id: String(first._id),
                        quantity: 3
                    },
                    {
                        product_id: String(second._id),
                        quantity: 5
                    }
                ]
            })
        ).rejects.toThrow();

        const updatedFirst = await Product.findById(first._id);
        const updatedSecond = await Product.findById(second._id);

        expect(updatedFirst.stock).toBe(10);
        expect(updatedSecond.stock).toBe(1);

        expect(await Order.countDocuments()).toBe(0);
        expect(await Movement.countDocuments()).toBe(0);
    });
});
