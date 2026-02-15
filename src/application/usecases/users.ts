import { getConnection } from "@/infrastructure/db/sqlServer";

export type UserRow = {
  id: number;
  displayName: string;
  username: string;
  costPerTimeUnit: number;
  email: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  userLevelId: number | null;
  userLevelName: string | null;
};

export type CreateUserInput = {
  displayName: string;
  username: string;
  costPerTimeUnit: number;
  email: string;
  isSuperAdmin: boolean;
  password: string;
};

export type UpdateUserInput = {
  id: number;
  displayName: string;
  username: string;
  costPerTimeUnit: number;
  email: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  userLevelId?: number | null;
  /** If provided, user's password is updated. Leave undefined to keep current. */
  password?: string;
};

export type UserLevelOption = {
  value: number;
  label: string;
};

export type UpdateUserRoleInput = {
  id: number;
  userLevelId: number | null;
  isSuperAdmin: boolean;
};

export async function getUsers(): Promise<UserRow[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT
      U.ID,
      U.Users_DisplayName,
      U.Users_ADUserName,
      U.Users_CostPerTimeUnit,
      U.Users_Email,
      U.Users_IsSuperAdmin,
      U.Users_Useractive,
      U.Users_UserLevels_ID,
      L.UserLevels_Name AS UserLevelName
    FROM dbo.Users AS U
    LEFT JOIN dbo.UserLevels AS L ON U.Users_UserLevels_ID = L.ID
    ORDER BY U.ID
  `);

  return result.recordset.map((row: any) => ({
    id: row.ID,
    displayName: row.Users_DisplayName,
    username: row.Users_ADUserName,
    costPerTimeUnit: Number(row.Users_CostPerTimeUnit ?? 0),
    email: row.Users_Email,
    isSuperAdmin: Boolean(row.Users_IsSuperAdmin),
    isActive: Boolean(row.Users_Useractive),
    userLevelId: row.Users_UserLevels_ID ?? null,
    userLevelName: row.UserLevelName ?? null,
  }));
}

export async function createUser(input: CreateUserInput): Promise<UserRow> {
  const conn = await getConnection();

  const result = await conn
    .request()
    .input("displayName", input.displayName)
    .input("username", input.username)
    .input("costPerTimeUnit", input.costPerTimeUnit)
    .input("email", input.email)
    .input("isSuperAdmin", input.isSuperAdmin ? 1 : 0)
    .input("password", input.password)
    .query(`
      INSERT INTO dbo.Users (
        Users_DisplayName,
        Users_ADUserName,
        Users_CostPerTimeUnit,
        Users_Email,
        Users_IsSuperAdmin,
        Users_UserLevels_ID,
        Password
      )
      OUTPUT
        INSERTED.ID,
        INSERTED.Users_DisplayName,
        INSERTED.Users_ADUserName,
        INSERTED.Users_CostPerTimeUnit,
        INSERTED.Users_Email,
        INSERTED.Users_IsSuperAdmin,
        INSERTED.Users_Useractive,
        INSERTED.Users_UserLevels_ID
      VALUES (
        @displayName,
        @username,
        @costPerTimeUnit,
        @email,
        @isSuperAdmin,
        1,
        @password
      )
    `);

  const row = result.recordset[0];

  return {
    id: row.ID,
    displayName: row.Users_DisplayName,
    username: row.Users_ADUserName,
    costPerTimeUnit: Number(row.Users_CostPerTimeUnit ?? 0),
    email: row.Users_Email,
    isSuperAdmin: Boolean(row.Users_IsSuperAdmin),
    isActive: Boolean(row.Users_Useractive),
    userLevelId: row.Users_UserLevels_ID ?? null,
    userLevelName: null,
  };
}

export async function deleteUserById(id: number): Promise<void> {
  const conn = await getConnection();

  await conn.request().input("id", id).query(`
    DELETE FROM dbo.Users WHERE ID = @id
  `);
}

export async function updateUser(input: UpdateUserInput): Promise<UserRow> {
  const conn = await getConnection();
  const updatePassword =
    input.password != null && String(input.password).trim() !== "";
  const request = conn
    .request()
    .input("id", input.id)
    .input("displayName", input.displayName)
    .input("username", input.username)
    .input("costPerTimeUnit", input.costPerTimeUnit)
    .input("email", input.email)
    .input("isSuperAdmin", input.isSuperAdmin ? 1 : 0)
    .input("isActive", input.isActive ? 1 : 0)
    .input("userLevelId", input.userLevelId ?? null);

  if (updatePassword) {
    request.input("password", input.password);
  }

  const setPasswordClause = updatePassword ? ",\n        Password = @password" : "";
  const result = await request.query(`
      UPDATE dbo.Users
      SET
        Users_DisplayName = @displayName,
        Users_ADUserName = @username,
        Users_CostPerTimeUnit = @costPerTimeUnit,
        Users_Email = @email,
        Users_IsSuperAdmin = @isSuperAdmin,
        Users_Useractive = @isActive,
        Users_UserLevels_ID = @userLevelId${setPasswordClause}
      OUTPUT
        INSERTED.ID,
        INSERTED.Users_DisplayName,
        INSERTED.Users_ADUserName,
        INSERTED.Users_CostPerTimeUnit,
        INSERTED.Users_Email,
        INSERTED.Users_IsSuperAdmin,
        INSERTED.Users_Useractive,
        INSERTED.Users_UserLevels_ID
      WHERE ID = @id
    `);

  const row = result.recordset[0];

  return {
    id: row.ID,
    displayName: row.Users_DisplayName,
    username: row.Users_ADUserName,
    costPerTimeUnit: Number(row.Users_CostPerTimeUnit ?? 0),
    email: row.Users_Email,
    isSuperAdmin: Boolean(row.Users_IsSuperAdmin),
    isActive: Boolean(row.Users_Useractive),
    userLevelId: row.Users_UserLevels_ID ?? null,
    userLevelName: null,
  };
}

export async function getUserLevels(): Promise<UserLevelOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT ID, UserLevels_Name
    FROM dbo.UserLevels
    ORDER BY UserLevels_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.ID,
    label: row.UserLevels_Name ?? "",
  }));
}

export async function updateUserRole(input: UpdateUserRoleInput): Promise<UserRow> {
  const conn = await getConnection();

  const result = await conn
    .request()
    .input("id", input.id)
    .input("userLevelId", input.userLevelId ?? null)
    .input("isSuperAdmin", input.isSuperAdmin ? 1 : 0)
    .query(`
      UPDATE dbo.Users
      SET
        Users_UserLevels_ID = @userLevelId,
        Users_IsSuperAdmin = @isSuperAdmin
      OUTPUT
        INSERTED.ID,
        INSERTED.Users_DisplayName,
        INSERTED.Users_ADUserName,
        INSERTED.Users_CostPerTimeUnit,
        INSERTED.Users_Email,
        INSERTED.Users_IsSuperAdmin,
        INSERTED.Users_Useractive,
        INSERTED.Users_UserLevels_ID
      WHERE ID = @id
    `);

  const row = result.recordset[0];

  // Get user level name
  let userLevelName = null;
  if (input.userLevelId) {
    const levelResult = await conn.request()
      .input("userLevelId", input.userLevelId)
      .query(`
        SELECT UserLevels_Name
        FROM dbo.UserLevels
        WHERE ID = @userLevelId
      `);
    userLevelName = levelResult.recordset[0]?.UserLevels_Name ?? null;
  }

  return {
    id: row.ID,
    displayName: row.Users_DisplayName,
    username: row.Users_ADUserName,
    costPerTimeUnit: Number(row.Users_CostPerTimeUnit ?? 0),
    email: row.Users_Email,
    isSuperAdmin: Boolean(row.Users_IsSuperAdmin),
    isActive: Boolean(row.Users_Useractive),
    userLevelId: row.Users_UserLevels_ID ?? null,
    userLevelName: userLevelName,
  };
}
