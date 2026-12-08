import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import { User } from './models.js';

// Хеширование пароля
export async function hashPassword(password) {
    return argon2.hash(password, {
        type: argon2.argon2id
    });
}

// Проверка пароля
export async function verifyPassword(password, hash) {
    return argon2.verify(hash, password);
}

// Создание JWT
export function createToken(user) {
    return jwt.sign(
        { sub: String(user._id) },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: '1h'
        }
    );
}

// Получение текущего пользователя
export async function getCurrentUser(req) {
    const header = req.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
        return null;
    }

    let payload;

    try {
        payload = jwt.verify(
            header.slice(7),
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );
    } catch {
        return null;
    }

    if (!mongoose.isObjectIdOrHexString(payload.sub)) {
        return null;
    }

    const user = await User.findById(payload.sub);

    return user?.active ? user : null;
}

// Проверка аутентификации
export function requireUser(user) {
    if (!user) {
        throw new GraphQLError('Войдите в систему', {
            extensions: { code: 'UNAUTHENTICATED' }
        });
    }

    return user;
}

// Проверка прав администратора
export function requireAdmin(user) {
    requireUser(user);

    if (user.role !== 'ADMIN') {
        throw new GraphQLError(
            'Требуются права администратора',
            {
                extensions: { code: 'FORBIDDEN' }
            }
        );
    }

    return user;
}

// Создание первоначального администратора
export async function createAdmin() {
    const existing = await User.findOne({
        username: 'admin'
    });

    if (existing) {
        return;
    }

    const password = process.env.ADMIN_PASSWORD;

    if (!password || password.length < 15) {
        throw new Error(
            'ADMIN_PASSWORD must have at least 15 characters'
        );
    }

    await User.create({
        username: 'admin',
        password_hash: await hashPassword(password),
        role: 'ADMIN',
        active: true
    });

    console.log('Administrator created');
}