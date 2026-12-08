import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';

import {
    User,
    Product,
    Order,
    Movement
} from './models.js';

import {
    hashPassword,
    verifyPassword,
    createToken,
    requireUser,
    requireAdmin
} from './security.js';

import {
    updateStock,
    createOrder,
    updateOrder
} from './services.js';

// Получение документа по идентификатору
async function findById(Model, id, message) {
    if (!mongoose.isObjectIdOrHexString(id)) {
        throw new GraphQLError('Некорректный идентификатор');
    }

    const document = await Model.findById(id);

    if (!document) {
        throw new GraphQLError(message);
    }

    return document;
}

// Проверка данных товара
function productData(data) {
    const price = Math.round(data.price * 100);

    if (
        !Number.isSafeInteger(price) ||
        price < 1 ||
        price > 999999999999 ||
        Math.abs(data.price * 100 - price) > 0.0001
    ) {
        throw new GraphQLError('Некорректная цена товара');
    }

    return {
        ...data,
        price
    };
}

// Обработка ошибок базы данных
async function saveDocument(action) {
    try {
        return await action();
    } catch (error) {
        if (error.code === 11000) {
            throw new GraphQLError(
                'Такой логин или артикул уже существует'
            );
        }

        if (error.name === 'ValidationError') {
            throw new GraphQLError(
                'Проверьте введенные данные'
            );
        }

        throw error;
    }
}

export const resolvers = {
    Query: {
        // Получение списка сотрудников
        users: async (_, args, { user }) => {
            requireAdmin(user);

            return User.find().sort({ username: 1 });
        },

        // Получение списка товаров
        products: async (_, args, { user }) => {
            requireUser(user);

            return Product.find().sort({ name: 1 });
        },

        // Получение истории складских операций
        movements: async (_, args, { user }) => {
            requireUser(user);

            return Movement.find().sort({
                created_at: -1
            });
        },

        // Получение списка заказов
        orders: async (_, args, { user }) => {
            requireUser(user);

            return Order.find().sort({
                created_at: -1
            });
        },

        // Получение конкретного заказа
        order: async (_, { id }, { user }) => {
            requireUser(user);

            return findById(
                Order,
                id,
                'Заказ не найден'
            );
        }
    },

    Mutation: {
        // Вход в систему
        login: async (_, { username, password }) => {
            const user = await User.findOne({
                username
            });

            if (
                !user ||
                !user.active ||
                !(await verifyPassword(
                    password,
                    user.password_hash
                ))
            ) {
                throw new GraphQLError(
                    'Неверный логин или пароль',
                    {
                        extensions: {
                            code: 'UNAUTHENTICATED'
                        }
                    }
                );
            }

            return {
                token: createToken(user),
                role: user.role,
                username: user.username
            };
        },

        // Создание менеджера
        createUser: async (
            _,
            { username, password },
            { user }
        ) => {
            requireAdmin(user);

            username = username.trim();

            if (
                username.length < 3 ||
                username.length > 50
            ) {
                throw new GraphQLError(
                    'Логин должен содержать от 3 до 50 символов'
                );
            }

            if (
                password.length < 15 ||
                password.length > 128
            ) {
                throw new GraphQLError(
                    'Пароль должен содержать от 15 до 128 символов'
                );
            }

            const password_hash = await hashPassword(
                password
            );

            return saveDocument(() => User.create({
                username,
                password_hash,
                role: 'MANAGER',
                active: true
            }));
        },

        // Блокировка или разблокировка менеджера
        toggleUser: async (_, { id }, { user }) => {
            requireAdmin(user);

            const employee = await findById(
                User,
                id,
                'Пользователь не найден'
            );

            if (employee.role === 'ADMIN') {
                throw new GraphQLError(
                    'Нельзя заблокировать администратора'
                );
            }

            employee.active = !employee.active;

            return employee.save();
        },

        // Создание товара
        createProduct: async (_, { data }, { user }) => {
            requireUser(user);

            return saveDocument(() => Product.create({
                ...productData(data),
                stock: 0
            }));
        },

        // Редактирование товара
        updateProduct: async (
            _,
            { id, data },
            { user }
        ) => {
            requireUser(user);

            const product = await findById(
                Product,
                id,
                'Товар не найден'
            );

            Object.assign(product, productData(data));

            return saveDocument(() => product.save());
        },

        // Изменение складского остатка
        updateStock: async (
            _,
            { id, change },
            { user }
        ) => {
            requireUser(user);

            return updateStock(id, change);
        },

        // Создание заказа
        createOrder: async (_, { data }, { user }) => {
            requireUser(user);

            return createOrder(data);
        },

        // Изменение статуса заказа
        updateOrder: async (
            _,
            { id, status },
            { user }
        ) => {
            requireUser(user);

            return updateOrder(id, status);
        }
    },

    // Преобразование данных товара
    Product: {
        price: product => product.price / 100
    },

    // Преобразование данных заказа
    Order: {
        total: order => order.total / 100,

        created_at: order =>
            order.created_at.toISOString()
    },

    // Преобразование позиции заказа
    OrderItem: {
        product_id: item =>
            String(item.product_id),

        price: item => item.price / 100,

        product_name: async item => {
            const product = await Product.findById(
                item.product_id
            );

            return product?.name ?? 'Товар не найден';
        }
    },

    // Преобразование складской операции
    Movement: {
        product_id: movement =>
            String(movement.product_id),

        order_id: movement =>
            movement.order_id
                ? String(movement.order_id)
                : null,

        created_at: movement =>
            movement.created_at.toISOString(),

        product_name: async movement => {
            const product = await Product.findById(
                movement.product_id
            );

            return product?.name ?? 'Товар не найден';
        }
    }
};