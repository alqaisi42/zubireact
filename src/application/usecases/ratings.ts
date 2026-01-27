import { getConnection } from "@/infrastructure/db/sqlServer";

export type RatingRow = {
  userId: number;
  matterId: number;
  hourlyRating: number;
  userName: string;
};

export type AttorneyOption = {
  name: string;
  code: number;
};

export type ClientOption = {
  name: string;
  code: number;
};

export type MatterOption = {
  name: string;
  code: number;
};

export async function getAttorneys(): Promise<AttorneyOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT ID, Users_DisplayName
    FROM dbo.Users
    ORDER BY Users_DisplayName
  `);

  return result.recordset.map((row: any) => ({
    name: row.Users_DisplayName ?? "",
    code: row.ID,
  }));
}

export async function getClientsForRating(): Promise<ClientOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT ID, Clients_ClientName
    FROM dbo.Clients
    ORDER BY Clients_ClientName
  `);

  return result.recordset.map((row: any) => ({
    name: row.Clients_ClientName ?? "",
    code: row.ID,
  }));
}

export async function getMattersForRating(
  clientId?: number | null,
): Promise<MatterOption[]> {
  const conn = await getConnection();

  let query = `
    SELECT ID, Matters_Name
    FROM dbo.Matters
  `;

  if (clientId) {
    query += ` WHERE Matters_Clients_ID = ${clientId}`;
  }

  query += ` ORDER BY Matters_Name`;

  const result = await conn.request().query(query);

  return result.recordset.map((row: any) => ({
    name: row.Matters_Name ?? "",
    code: row.ID,
  }));
}

export async function getMatterRatings(
  matterId: number | null,
  userId?: number | null,
): Promise<RatingRow[]> {
  const conn = await getConnection();

  if (!matterId) {
    return [];
  }

  const request = conn.request();
  request.input("MatterID", matterId);
  if (userId) {
    request.input("UserID", userId);
  } else {
    request.input("UserID", null);
  }

  const result = await request.query(`
    SELECT 
      U.ID AS UserID,
      @MatterID AS MatterID,
      ISNULL(MR.MatterRatings_HourlyRating, U.Users_CostPerTimeUnit) AS HourlyRating,
      U.Users_DisplayName AS UserName
    FROM dbo.Users U
    LEFT JOIN dbo.MatterRatings MR 
      ON MR.MatterRatings_Users_ID = U.ID 
      AND MR.MatterRatings_Matters_ID = @MatterID
    WHERE 
      @UserID IS NULL OR U.ID = @UserID
    ORDER BY 
      U.Users_DisplayName
  `);

  return result.recordset.map((row: any) => ({
    userId: row.UserID,
    matterId: row.MatterID,
    hourlyRating: Number(row.HourlyRating ?? 0),
    userName: row.UserName ?? "",
  }));
}

export async function upsertMatterRating(
  userId: number,
  matterId: number,
  hourlyRating: number,
): Promise<void> {
  const conn = await getConnection();

  console.log(`[upsertMatterRating] Starting upsert: userId=${userId}, matterId=${matterId}, hourlyRating=${hourlyRating}`);

  try {
    await conn
      .request()
      .input("UserID", userId)
      .input("MatterID", matterId)
      .input("HourlyRating", hourlyRating)
      .query(`
        IF EXISTS (
          SELECT 1 FROM dbo.MatterRatings
          WHERE MatterRatings_Users_ID = @UserID
            AND MatterRatings_Matters_ID = @MatterID
        )
        BEGIN
          UPDATE dbo.MatterRatings 
          SET MatterRatings_HourlyRating = @HourlyRating
          WHERE MatterRatings_Users_ID = @UserID 
            AND MatterRatings_Matters_ID = @MatterID;
        END
        ELSE
        BEGIN
          INSERT INTO dbo.MatterRatings (MatterRatings_Users_ID, MatterRatings_Matters_ID, MatterRatings_HourlyRating)
          VALUES (@UserID, @MatterID, @HourlyRating);
        END
      `);
    console.log(`[upsertMatterRating] Successfully completed upsert`);
  } catch (error: any) {
    console.error(`[upsertMatterRating] Error:`, error);
    throw error;
  }
}

export async function deleteMatterRating(
  userId: number,
  matterId: number,
): Promise<void> {
  const conn = await getConnection();

  await conn
    .request()
    .input("UserID", userId)
    .input("MatterID", matterId)
    .query(`
      DELETE FROM dbo.MatterRatings
      WHERE MatterRatings_Users_ID = @UserID
        AND MatterRatings_Matters_ID = @MatterID
    `);
}
