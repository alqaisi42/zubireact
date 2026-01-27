import sql from "mssql";

const config: sql.config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  server: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 1433,
  options: {
    encrypt: false, // set true if required by your SQL Server setup
    trustServerCertificate: true,
  },
};

let pool: sql.ConnectionPool | null = null;

export async function getConnection(): Promise<sql.ConnectionPool> {
  if (pool) {
    return pool;
  }

  try {
    // Log minimal config to help debug env loading (no password)
    console.log("[SQL] Connecting with config:", {
      user: process.env.DB_USER,
      database: process.env.DB_NAME,
      server: process.env.DB_HOST,
      port: process.env.DB_PORT,
    });
    pool = await sql.connect(config);
    return pool;
  } catch (error) {
    pool = null;
    throw error;
  }
}

export async function testConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    const conn = await getConnection();
    // simple query to validate connection
    await conn.request().query("SELECT 1 AS result");
    return { ok: true, message: "Connected to SQL Server successfully." };
  } catch (error: any) {
    return {
      ok: false,
      message: error?.message || "Failed to connect to SQL Server.",
    };
  }
}

