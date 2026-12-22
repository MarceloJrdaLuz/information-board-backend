import 'dotenv/config';
import { join } from 'path';
import 'reflect-metadata';
import { DataSource } from "typeorm";
import { config } from './config';


// Decodifique a variável de ambiente com o certificado .pem
const sslCert = process.env.SSL_CERTIFICATE ? Buffer.from(process.env.SSL_CERTIFICATE, 'base64').toString() : undefined;

const port = process.env.DB_PORT as number | undefined

const environment = process.env.ENVIRONMENT

// Mantemos o mesmo nome AppDataSource, mas com inicialização única
let _AppDataSource: DataSource | null = null;

export const AppDataSource = new DataSource({
    type: "postgres",
    host: process.env.DB_HOST,
    port: port,
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    ssl: sslCert
      ? {
          rejectUnauthorized: true,
          ca: sslCert,
      }
      : undefined,
    entities: environment === "local"
        ? [`${__dirname}/**/entities/*.{ts,js}`]
        : [join(__dirname, '../dist/**/entities/*.{ts,js}')],
    migrations: environment === "local"
        ? [`${__dirname}/**/migrations/*.{ts,js}`]
        : [join(__dirname, '../dist/**/migrations/*.{ts,js}')],
    extra: {
        max: environment === "local" ? 5 : 2, // limite enxuto por instância serverless para não esgotar memória/conexões no PostgreSQL
        min: 0, // não mantém conexões ociosas presas quando a função serverless congela
        idleTimeoutMillis: 10000, // fecha conexões ociosas após 10s
        connectionTimeoutMillis: 10000, // timeout de 10s para adquirir conexão
        ...(environment !== "local" ? { options: "-c idle_session_timeout=60000" } : {}), // força o Postgres a encerrar sessões ociosas após 60s mesmo se a função serverless congelar
    },
});

// Função para inicializar o DataSource uma única vez
export const initializeAppDataSource = async () => {
    if (!_AppDataSource) {
        _AppDataSource = await AppDataSource.initialize();
        console.log("✅ AppDataSource initialized");
    }
    return _AppDataSource;
};