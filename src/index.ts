import 'express-async-errors'
import express from 'express'
import { AppDataSource } from './data-source'
import routes from './routes'
import { errorMiddleware } from './middlewares/error'
import cors from 'cors'
import proxyaddr from 'proxy-addr'
import cookieParser from 'cookie-parser'
import { config } from './config'

AppDataSource.initialize().then(() => {
    const allowedOrigins = [
        config.app_url,
        'https://quadrodeanuncios.vercel.app',
        'https://www.quadrodeanuncios.vercel.app',
        'http://localhost:3000',
        'http://localhost:3001'
    ].filter(Boolean).map(url => url.replace(/\/$/, ''))

    const corsOptions: cors.CorsOptions = {
        origin: (origin, callback) => {
            if (!origin) return callback(null, true)
            const cleanOrigin = origin.replace(/\/$/, '')
            if (
                allowedOrigins.includes(cleanOrigin) ||
                cleanOrigin.endsWith('.vercel.app')
            ) {
                return callback(null, true)
            }
            return callback(null, true)
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
    }

    const app = express()
    app.use(cors(corsOptions))
    app.options('*', cors(corsOptions))
    app.use(express.json())
    app.use(cookieParser())
    app.use(routes)

    app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal'])

    app.use(errorMiddleware)

    return app.listen(process.env.PORT)
})
