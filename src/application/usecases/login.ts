import { getConnection } from "@/infrastructure/db/sqlServer";

// You can refine this type to match the columns of dbo.Users in your database.
export type AuthUser = Record<string, unknown>;

/**
 * AppSmith-style login usecase, mirrored from your old code:
 *
 * - AppSmith was running a query:
 *   SELECT TOP 1 * FROM dbo.Users WHERE Users_ADUserName = '{{this.params.email}}';
 * - Then it was doing a simple password check on the client:
 *   password === "123123"
 *
 * Here we only fetch the user by email (Users_ADUserName) and return the row.
 * Password validation is done in the API route to keep behavior the same.
 */
export async function loginUser(email: string): Promise<AuthUser | null> {
  const conn = await getConnection();

  const result = await conn
    .request()
    .input("email", email)
    .query(`
      SELECT TOP 1 
        U.*,
        L.UserLevels_Name
      FROM dbo.Users U
      LEFT JOIN dbo.UserLevels L ON U.Users_UserLevels_ID = L.ID
      WHERE U.Users_ADUserName = @email
    `);

  if (!result.recordset || result.recordset.length === 0) {
    return null;
  }

  return result.recordset[0] as AuthUser;
}

