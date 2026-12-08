import express from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';
import { readFileSync } from 'node:fs';

import { connectDB } from './database.js';
import { User, Product, Order, Movement } from './models.js';
import { createAdmin, getCurrentUser } from './security.js';
import { resolvers } from './controllers.js';

async function main() {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is required');
    }

    await connectDB();

    await Promise.all([
        User.init(),
        Product.init(),
        Order.init(),
        Movement.init()
    ]);

    await createAdmin();

    const app = express();

    const typeDefs = readFileSync(
        new URL('./schema.graphql', import.meta.url),
        'utf8'
    );

    const server = new ApolloServer({
        typeDefs,
        resolvers
    });

    await server.start();

    app.use(
        '/graphql',
        express.json(),
        expressMiddleware(server, {
            context: async ({ req }) => ({
                user: await getCurrentUser(req)
            })
        })
    );

    app.listen(8000, '0.0.0.0', () => {
        console.log('GraphQL server started on port 8000');
    });
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});