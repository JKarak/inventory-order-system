import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Пользователи

const userSchema = new Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        minlength: 3,
        maxlength: 50
    },
    password_hash: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['ADMIN', 'MANAGER'],
        default: 'MANAGER'
    },
    active: {
        type: Boolean,
        default: true
    }
});

// Товары

const productSchema = new Schema({
    sku: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        maxlength: 50
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 200
    },
    category: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    price: {
        type: Number,
        required: true,
        min: 1,
        max: 999999999999,
        validate: Number.isSafeInteger
    },
    stock: {
        type: Number,
        default: 0,
        min: 0,
        max: 1000000000,
        validate: Number.isInteger
    },
    minimum: {
        type: Number,
        default: 5,
        min: 0,
        max: 1000000,
        validate: Number.isInteger
    }
});

// Позиции заказа

const orderItemSchema = new Schema({
    product_id: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 1,
        max: 10000,
        validate: Number.isInteger
    },
    price: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isSafeInteger
    }
}, { _id: false });

// Заказы

const orderSchema = new Schema({
    customer: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },
    status: {
        type: String,
        enum: ['NEW', 'COMPLETED', 'CANCELLED'],
        default: 'NEW'
    },
    total: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isSafeInteger
    },
    items: {
        type: [orderItemSchema],
        validate: items => items.length >= 1 && items.length <= 50
    },
    created_at: {
        type: Date,
        default: Date.now
    }
});

// Складские операции

const movementSchema = new Schema({
    product_id: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    order_id: {
        type: Schema.Types.ObjectId,
        ref: 'Order',
        default: null
    },
    change: {
        type: Number,
        required: true,
        validate: value => Number.isInteger(value) && value !== 0
    },
    reason: {
        type: String,
        required: true,
        maxlength: 100
    },
    created_at: {
        type: Date,
        default: Date.now
    }
});

export const User = model('User', userSchema);
export const Product = model('Product', productSchema);
export const Order = model('Order', orderSchema);
export const Movement = model('Movement', movementSchema);