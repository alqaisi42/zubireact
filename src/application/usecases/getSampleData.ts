import { getConnection } from "@/infrastructure/db/sqlServer";

export type SampleRow = {
  id: number;
  name: string;
};

export async function getSampleData(): Promise<SampleRow[]> {
  const conn = await getConnection();

  // TODO: Replace with your real table and columns, e.g. TimeEntries
  const result = await conn.request().query("SELECT 1 AS id, 'Hello from SQL Server' AS name");

  return result.recordset as SampleRow[];
}

