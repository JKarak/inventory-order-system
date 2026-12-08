import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import { Product, Order, Movement } from './models.js';

// Получение товара
async function getProduct(id, session) {
    if (!mongoose.isObjectIdOrHexString(id)) {
        throw new GraphQLError('Некорректный идентификатор товара');
    }

    const product = await Product.findById(id).session(session);

    if (!product) {
        throw new GraphQLError('Товар не найден');
    }

    return product;
}

// Изменение остатка и запись складской операции
async function changeStock(product, change, reason, session, orderId = null) {
    const stock = product.stock + change;

    if (
        !Number.isInteger(change) ||
        change === 0 ||
        stock < 0 ||
        stock > 1000000000
    ) {
        throw new GraphQLError('Недопустимое изменение остатка');
    }

    product.stock = stock;

    await product.save({ session });

    await Movement.create([{
        product_id: product._id,
        order_id: orderId,
        change,
        reason
    }], { session });
}

// Ручное изменение остатка
export async function updateStock(id, change) {
    if (!Number.isInteger(change) || Math.abs(change) > 1000000) {
        throw new GraphQLError('Недопустимое количество товара');
    }

    return mongoose.connection.transaction(async session => {
        const product = await getProduct(id, session);

        await changeStock(
            product,
            change,
            change > 0 ? 'Поступление' : 'Списание',
            session
        );

        return product;
    });
}

// Создание заказа
export async function createOrder(data) {
    const customer = data.customer.trim();

    if (!customer || customer.length > 150) {
        throw new GraphQLError('Некорректное имя покупателя');
    }

    if (data.items.length < 1 || data.items.length > 50) {
        throw new GraphQLError('Недопустимое количество позиций');
    }

    const ids = data.items.map(item => item.product_id.toLowerCase());

    if (new Set(ids).size !== ids.length) {
        throw new GraphQLError('Товары не должны повторяться');
    }

    return mongoose.connection.transaction(async session => {
        const order = new Order({
            customer,
            status: 'NEW',
            total: 0,
            items: []
        });

        const items = [...data.items].sort(
            (a, b) => a.product_id.localeCompare(b.product_id)
        );

        for (const item of items) {
            if (
                !Number.isInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 10000
            ) {
                throw new GraphQLError('Недопустимое количество товара');
            }

            const product = await getProduct(item.product_id, session);

            order.items.push({
                product_id: product._id,
                quantity: item.quantity,
                price: product.price
            });

            order.total += product.price * item.quantity;

            if (!Number.isSafeInteger(order.total)) {
                throw new GraphQLError('Превышена допустимая сумма заказа');
            }

            await changeStock(
                product,
                -item.quantity,
                'Продажа',
                session,
                order._id
            );
        }

        await order.save({ session });

        return order;
    });
}

// Изменение статуса заказа
export async function updateOrder(id, status) {
    if (!mongoose.isObjectIdOrHexString(id)) {
        throw new GraphQLError('Некорректный идентификатор заказа');
    }

    if (!['COMPLETED', 'CANCELLED'].includes(status)) {
        throw new GraphQLError('Недопустимый статус заказа');
    }

    return mongoose.connection.transaction(async session => {
        const order = await Order.findById(id).session(session);

        if (!order) {
            throw new GraphQLError('Заказ не найден');
        }

        if (order.status !== 'NEW') {
            throw new GraphQLError('Заказ уже закрыт');
        }

        if (status === 'CANCELLED') {
            for (const item of order.items) {
                const product = await getProduct(
                    item.product_id,
                    session
                );

                await changeStock(
                    product,
                    item.quantity,
                    'Отмена',
                    session,
                    order._id
                );
            }
        }

        order.status = status;

        await order.save({ session });

        return order;
    });
}