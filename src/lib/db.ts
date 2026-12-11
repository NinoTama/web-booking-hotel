import mysql, { type Pool } from "mysql2/promise";

type MySQLGlobal = typeof globalThis & {
  mysqlPool?: Pool;
};

const globalForMySQL = globalThis as MySQLGlobal;

function createPool(): Pool {
  const requiredVariables = ["DB_HOST", "DB_USER", "DB_NAME"] as const;
  const missingVariables = requiredVariables.filter(
    (name) => !process.env[name],
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database environment variables: ${missingVariables.join(", ")}`,
    );
  }

  const port = Number(process.env.DB_PORT ?? "3306");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DB_PORT must be an integer between 1 and 65535.");
  }

  return mysql.createPool({
    host: process.env.DB_HOST,
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: "utf8mb4",
    enableKeepAlive: true,
  });
}

export const pool = globalForMySQL.mysqlPool ?? createPool();

globalForMySQL.mysqlPool = pool;
