import { getConnection } from "@/infrastructure/db/sqlServer";

export type TimeSheetRow = {
  id: number;
  date: string;
  clientId: number | null;
  clientName: string | null;
  matterId: number | null;
  matterName: string | null;
  activityId: number | null;
  activityName: string | null;
  timeDuration: number;
  hours: number;
  cost: number;
  timeSheetStatusId: number | null;
  timeSheetStatus: string | null;
  comments: string | null;
  userId: number | null;
  userName: string | null;
  active: boolean;
  attName: string | null;
  billingStatusId: number | null;
  billingStatus: string | null;
};

export type ActivityOption = {
  value: number;
  label: string;
};

export type TimeSheetStatusOption = {
  value: number;
  label: string;
};

export type BillingStatusOption = {
  value: number;
  label: string;
};

export type CreateTimeSheetInput = {
  date: string;
  clientId: number | null;
  matterId: number | null;
  activityId: number; // Required field - cannot be null
  timeDuration: number;
  hours: number;
  cost: number;
  timeSheetStatusId: number | null;
  comments: string | null;
  userId: number;
  active: boolean;
  attName: string | null;
  billingStatusId: number | null;
};

export type UpdateTimeSheetInput = {
  id: number;
  date: string;
  clientId: number | null;
  matterId: number | null;
  activityId: number; // Required field - cannot be null
  timeDuration: number;
  hours: number;
  cost: number;
  timeSheetStatusId: number | null;
  comments: string | null;
  userId: number;
  active: boolean;
  attName: string | null;
  billingStatusId: number | null;
};

export type TimeSheetFilters = {
  userId?: number | null;
  clientId?: number | null;
  matterId?: number | null;
  timeSheetStatusId?: number | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  fullPeriod?: boolean;
};

export async function getTimeSheets(
  filters: TimeSheetFilters = {},
  page: number = 1,
  pageSize: number = 50,
): Promise<{ timesheets: TimeSheetRow[]; total: number }> {
  const conn = await getConnection();

  let whereClause = "WHERE 1=1";
  const params: any[] = [];

  if (filters.userId) {
    whereClause += ` AND T.TimeSheet_Users_ID = ${filters.userId}`;
  }
  if (filters.clientId) {
    whereClause += ` AND T.TimeSheet_Clients_ID = ${filters.clientId}`;
  }
  if (filters.matterId) {
    whereClause += ` AND T.TimeSheet_Matters_ID = ${filters.matterId}`;
  }
  if (filters.timeSheetStatusId) {
    whereClause += ` AND T.TimeSheet_TimeSheetStatuses_ID = ${filters.timeSheetStatusId}`;
  }
  if (!filters.fullPeriod && filters.dateFrom && filters.dateTo) {
    whereClause += ` AND T.TimeSheet_Date BETWEEN '${filters.dateFrom}' AND '${filters.dateTo}'`;
  }

  const offset = (page - 1) * pageSize;

  const countResult = await conn.request().query(`
    SELECT COUNT(*) AS total
    FROM dbo.TimeSheet T
    ${whereClause}
  `);

  const total = countResult.recordset[0]?.total ?? 0;

  const result = await conn.request().query(`
    SELECT
      T.ID,
      T.TimeSheet_Date,
      T.TimeSheet_Clients_ID,
      C.Clients_ClientName AS ClientName,
      T.TimeSheet_Matters_ID,
      M.Matters_Name AS MatterName,
      T.TimeSheet_Activity_ID,
      A.Activities_Name AS ActivityName,
      T.TimeSheet_TimeDuration,
      T.TimeSheet_Hours,
      T.TimeSheet_Cost,
      T.TimeSheet_TimeSheetStatuses_ID,
      TS.TimeSheetStatuses_Name AS TimeSheetStatus,
      T.TimeSheet_Comments,
      T.TimeSheet_Users_ID,
      U.Users_DisplayName AS UserName,
      T.TimeSheet_Active,
      T.TimeSheet_AttName,
      T.TimeSheet_BillingStatuses_ID,
      B.BillingStatuses_Name AS BillingStatus
    FROM dbo.TimeSheet T
    LEFT JOIN dbo.Clients C ON T.TimeSheet_Clients_ID = C.ID
    LEFT JOIN dbo.Matters M ON T.TimeSheet_Matters_ID = M.ID
    LEFT JOIN dbo.Activities A ON T.TimeSheet_Activity_ID = A.ID
    LEFT JOIN dbo.TimeSheetStatuses TS ON T.TimeSheet_TimeSheetStatuses_ID = TS.ID
    LEFT JOIN dbo.Users U ON T.TimeSheet_Users_ID = U.ID
    LEFT JOIN dbo.BillingStatuses B ON T.TimeSheet_BillingStatuses_ID = B.ID
    ${whereClause}
    ORDER BY T.ID
    OFFSET ${offset} ROWS
    FETCH NEXT ${pageSize} ROWS ONLY
  `);

  const timesheets = result.recordset.map((row: any) => ({
    id: row.ID,
    date: row.TimeSheet_Date
      ? new Date(row.TimeSheet_Date).toISOString().slice(0, 16).replace("T", " ")
      : "",
    clientId: row.TimeSheet_Clients_ID ?? null,
    clientName: row.ClientName ?? null,
    matterId: row.TimeSheet_Matters_ID ?? null,
    matterName: row.MatterName ?? null,
    activityId: row.TimeSheet_Activity_ID ?? null,
    activityName: row.ActivityName ?? null,
    timeDuration: Number(row.TimeSheet_TimeDuration ?? 0),
    hours: Number(row.TimeSheet_Hours ?? 0),
    cost: Number(row.TimeSheet_Cost ?? 0),
    timeSheetStatusId: row.TimeSheet_TimeSheetStatuses_ID ?? null,
    timeSheetStatus: row.TimeSheetStatus ?? null,
    comments: row.TimeSheet_Comments ?? null,
    userId: row.TimeSheet_Users_ID ?? null,
    userName: row.UserName ?? null,
    active: Boolean(row.TimeSheet_Active),
    attName: row.TimeSheet_AttName ?? null,
    billingStatusId: row.TimeSheet_BillingStatuses_ID ?? null,
    billingStatus: row.BillingStatus ?? null,
  }));

  return { timesheets, total };
}

export async function getActivities(): Promise<ActivityOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT ID AS value, Activities_Name AS label
    FROM dbo.Activities
    ORDER BY Activities_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export async function getTimeSheetStatuses(): Promise<TimeSheetStatusOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT TOP 10 *
    FROM dbo.TimeSheetStatuses
    ORDER BY TimeSheetStatuses_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.ID,
    label: row.TimeSheetStatuses_Name ?? "",
  }));
}

export async function getBillingStatuses(): Promise<BillingStatusOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT ID AS value, BillingStatuses_Name AS label
    FROM dbo.BillingStatuses
    ORDER BY BillingStatuses_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export async function getUserCostById(userId: number): Promise<number> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT Users_CostPerTimeUnit AS ResolvedCost
    FROM dbo.Users
    WHERE ID = ${userId}
  `);

  return Number(result.recordset[0]?.ResolvedCost ?? 0);
}

export async function getTimeSheetById(id: number): Promise<TimeSheetRow> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT
      T.ID,
      T.TimeSheet_Date,
      T.TimeSheet_Clients_ID,
      C.Clients_ClientName AS ClientName,
      T.TimeSheet_Matters_ID,
      M.Matters_Name AS MatterName,
      T.TimeSheet_Activity_ID,
      A.Activities_Name AS ActivityName,
      T.TimeSheet_TimeDuration,
      T.TimeSheet_Hours,
      T.TimeSheet_Cost,
      T.TimeSheet_TimeSheetStatuses_ID,
      TS.TimeSheetStatuses_Name AS TimeSheetStatus,
      T.TimeSheet_Comments,
      T.TimeSheet_Users_ID,
      U.Users_DisplayName AS UserName,
      T.TimeSheet_Active,
      T.TimeSheet_AttName,
      T.TimeSheet_BillingStatuses_ID,
      B.BillingStatuses_Name AS BillingStatus
    FROM dbo.TimeSheet T
    LEFT JOIN dbo.Clients C ON T.TimeSheet_Clients_ID = C.ID
    LEFT JOIN dbo.Matters M ON T.TimeSheet_Matters_ID = M.ID
    LEFT JOIN dbo.Activities A ON T.TimeSheet_Activity_ID = A.ID
    LEFT JOIN dbo.TimeSheetStatuses TS ON T.TimeSheet_TimeSheetStatuses_ID = TS.ID
    LEFT JOIN dbo.Users U ON T.TimeSheet_Users_ID = U.ID
    LEFT JOIN dbo.BillingStatuses B ON T.TimeSheet_BillingStatuses_ID = B.ID
    WHERE T.ID = ${id}
  `);

  const row = result.recordset[0];
  if (!row) {
    throw new Error("TimeSheet not found");
  }

  return {
    id: row.ID,
    date: row.TimeSheet_Date
      ? new Date(row.TimeSheet_Date).toISOString().slice(0, 16).replace("T", " ")
      : "",
    clientId: row.TimeSheet_Clients_ID ?? null,
    clientName: row.ClientName ?? null,
    matterId: row.TimeSheet_Matters_ID ?? null,
    matterName: row.MatterName ?? null,
    activityId: row.TimeSheet_Activity_ID ?? null,
    activityName: row.ActivityName ?? null,
    timeDuration: Number(row.TimeSheet_TimeDuration ?? 0),
    hours: Number(row.TimeSheet_Hours ?? 0),
    cost: Number(row.TimeSheet_Cost ?? 0),
    timeSheetStatusId: row.TimeSheet_TimeSheetStatuses_ID ?? null,
    timeSheetStatus: row.TimeSheetStatus ?? null,
    comments: row.TimeSheet_Comments ?? null,
    userId: row.TimeSheet_Users_ID ?? null,
    userName: row.UserName ?? null,
    active: Boolean(row.TimeSheet_Active),
    attName: row.TimeSheet_AttName ?? null,
    billingStatusId: row.TimeSheet_BillingStatuses_ID ?? null,
    billingStatus: row.BillingStatus ?? null,
  };
}

export async function createTimeSheet(input: CreateTimeSheetInput): Promise<TimeSheetRow> {
  const conn = await getConnection();

  const result = await conn
    .request()
    .input("date", input.date)
    .input("clientId", input.clientId)
    .input("matterId", input.matterId)
    .input("activityId", input.activityId)
    .input("timeDuration", input.timeDuration)
    .input("hours", input.hours)
    .input("cost", input.cost)
    .input("timeSheetStatusId", input.timeSheetStatusId)
    .input("comments", input.comments || "")
    .input("userId", input.userId)
    .input("active", input.active ? 1 : 0)
    .input("attName", input.attName || "")
    .input("billingStatusId", input.billingStatusId)
    .query(`
      INSERT INTO dbo.TimeSheet (
        TimeSheet_Date,
        TimeSheet_Clients_ID,
        TimeSheet_Matters_ID,
        TimeSheet_Activity_ID,
        TimeSheet_TimeDuration,
        TimeSheet_Hours,
        TimeSheet_Cost,
        TimeSheet_TimeSheetStatuses_ID,
        TimeSheet_Comments,
        TimeSheet_Users_ID,
        TimeSheet_Active,
        TimeSheet_AttName,
        TimeSheet_BillingStatuses_ID
      )
      OUTPUT
        INSERTED.ID,
        INSERTED.TimeSheet_Date,
        INSERTED.TimeSheet_Clients_ID,
        INSERTED.TimeSheet_Matters_ID,
        INSERTED.TimeSheet_Activity_ID,
        INSERTED.TimeSheet_TimeDuration,
        INSERTED.TimeSheet_Hours,
        INSERTED.TimeSheet_Cost,
        INSERTED.TimeSheet_TimeSheetStatuses_ID,
        INSERTED.TimeSheet_Comments,
        INSERTED.TimeSheet_Users_ID,
        INSERTED.TimeSheet_Active,
        INSERTED.TimeSheet_AttName,
        INSERTED.TimeSheet_BillingStatuses_ID
      VALUES (
        @date,
        @clientId,
        @matterId,
        @activityId,
        @timeDuration,
        @hours,
        @cost,
        @timeSheetStatusId,
        @comments,
        @userId,
        @active,
        @attName,
        @billingStatusId
      )
    `);

  const row = result.recordset[0];
  return {
    id: row.ID,
    date: row.TimeSheet_Date
      ? new Date(row.TimeSheet_Date).toISOString().slice(0, 16).replace("T", " ")
      : "",
    clientId: row.TimeSheet_Clients_ID ?? null,
    clientName: null,
    matterId: row.TimeSheet_Matters_ID ?? null,
    matterName: null,
    activityId: row.TimeSheet_Activity_ID ?? null,
    activityName: null,
    timeDuration: Number(row.TimeSheet_TimeDuration ?? 0),
    hours: Number(row.TimeSheet_Hours ?? 0),
    cost: Number(row.TimeSheet_Cost ?? 0),
    timeSheetStatusId: row.TimeSheet_TimeSheetStatuses_ID ?? null,
    timeSheetStatus: null,
    comments: row.TimeSheet_Comments ?? null,
    userId: row.TimeSheet_Users_ID ?? null,
    userName: null,
    active: Boolean(row.TimeSheet_Active),
    attName: row.TimeSheet_AttName ?? null,
    billingStatusId: row.TimeSheet_BillingStatuses_ID ?? null,
    billingStatus: null,
  };
}

export async function updateTimeSheet(input: UpdateTimeSheetInput): Promise<void> {
  const conn = await getConnection();

  try {
    await conn
      .request()
      .input("id", input.id)
      .input("date", input.date)
      .input("clientId", input.clientId)
      .input("matterId", input.matterId)
      .input("activityId", input.activityId)
      .input("timeDuration", input.timeDuration)
      .input("hours", input.hours)
      .input("cost", input.cost)
      .input("timeSheetStatusId", input.timeSheetStatusId)
      .input("comments", input.comments || "")
      .input("userId", input.userId)
      .input("active", input.active ? 1 : 0)
      .input("attName", input.attName || "")
      .input("billingStatusId", input.billingStatusId)
      .query(`
        UPDATE dbo.TimeSheet
        SET
          TimeSheet_Date = @date,
          TimeSheet_Clients_ID = @clientId,
          TimeSheet_Matters_ID = @matterId,
          TimeSheet_Activity_ID = @activityId,
          TimeSheet_TimeDuration = @timeDuration,
          TimeSheet_Hours = @hours,
          TimeSheet_Cost = @cost,
          TimeSheet_TimeSheetStatuses_ID = @timeSheetStatusId,
          TimeSheet_Comments = @comments,
          TimeSheet_Users_ID = @userId,
          TimeSheet_Active = @active,
          TimeSheet_AttName = @attName,
          TimeSheet_BillingStatuses_ID = @billingStatusId
        WHERE ID = @id
      `);
  } catch (error: any) {
    console.error("[updateTimeSheet] Error details:", {
      error: error?.message,
      code: error?.code,
      number: error?.number,
      input: {
        id: input.id,
        date: input.date,
        userId: input.userId,
      },
    });
    throw error;
  }
}

export async function deleteTimeSheetById(id: number): Promise<void> {
  const conn = await getConnection();

  await conn.request().input("id", id).query(`
    DELETE FROM dbo.TimeSheet WHERE ID = @id
  `);
}

export async function approveTimeSheets(ids: number[]): Promise<void> {
  if (ids.length === 0) return;

  const conn = await getConnection();
  const idsStr = ids.join(",");

  await conn.request().query(`
    UPDATE dbo.TimeSheet
    SET TimeSheet_TimeSheetStatuses_ID = 3
    WHERE ID IN (${idsStr})
  `);
}

export async function getTimeSheetsForApproval(
  filters: TimeSheetFilters = {},
): Promise<TimeSheetRow[]> {
  const conn = await getConnection();

  // First, find the status ID for "Waiting for Approval" by name
  // Try multiple patterns to find the correct status
  const statusCheckResult = await conn.request().query(`
    SELECT TOP 1 ID, TimeSheetStatuses_Name FROM dbo.TimeSheetStatuses 
    WHERE 
      TimeSheetStatuses_Name LIKE '%Waiting%Approval%' OR
      TimeSheetStatuses_Name LIKE '%Waiting for Approval%' OR
      TimeSheetStatuses_Name LIKE '%Approval%' OR
      TimeSheetStatuses_Name LIKE '%Waiting%' OR
      ID = 2
    ORDER BY 
      CASE 
        WHEN TimeSheetStatuses_Name LIKE '%Waiting%Approval%' THEN 0
        WHEN TimeSheetStatuses_Name LIKE '%Waiting for Approval%' THEN 1
        WHEN TimeSheetStatuses_Name LIKE '%Approval%' THEN 2
        WHEN TimeSheetStatuses_Name LIKE '%Waiting%' THEN 3
        WHEN ID = 2 THEN 4
        ELSE 5
      END
  `);
  
  const waitingStatusId = statusCheckResult.recordset[0]?.ID ?? 2;
  const waitingStatusName = statusCheckResult.recordset[0]?.TimeSheetStatuses_Name ?? "";
  
  console.log(`[getTimeSheetsForApproval] Using Status ID: ${waitingStatusId}, Name: "${waitingStatusName}"`);
  
  if (!waitingStatusId) {
    throw new Error("Could not find 'Waiting for Approval' status in database");
  }

  // Build WHERE clause with parameterized queries for security
  // For approval query, only filter by Matter and Attorney (not Client)
  const request = conn.request();
  request.input("waitingStatusId", waitingStatusId);
  
  let whereConditions: string[] = ["T.TimeSheet_TimeSheetStatuses_ID = @waitingStatusId"];

  // Only use Matter and Attorney filters for approval
  if (filters.userId) {
    whereConditions.push("T.TimeSheet_Users_ID = @userId");
    request.input("userId", filters.userId);
  }
  // Note: Client filter is intentionally NOT used for approval query
  if (filters.matterId) {
    whereConditions.push("T.TimeSheet_Matters_ID = @matterId");
    request.input("matterId", filters.matterId);
  }
  
  // Add date filters for approval
  if (!filters.fullPeriod) {
    if (filters.dateFrom) {
      whereConditions.push("T.TimeSheet_Date >= @dateFrom");
      request.input("dateFrom", filters.dateFrom);
    }
    if (filters.dateTo) {
      whereConditions.push("T.TimeSheet_Date <= @dateTo");
      request.input("dateTo", filters.dateTo);
    }
  }

  const whereClause = `WHERE ${whereConditions.join(" AND ")}`;

  const result = await request.query(`
    SELECT
      T.ID,
      T.TimeSheet_Date,
      T.TimeSheet_Clients_ID,
      C.Clients_ClientName AS ClientName,
      T.TimeSheet_Matters_ID,
      M.Matters_Name AS MatterName,
      T.TimeSheet_Activity_ID,
      A.Activities_Name AS ActivityName,
      T.TimeSheet_TimeDuration,
      T.TimeSheet_Hours,
      T.TimeSheet_Cost,
      T.TimeSheet_TimeSheetStatuses_ID,
      TS.TimeSheetStatuses_Name AS TimeSheetStatus,
      T.TimeSheet_Comments,
      T.TimeSheet_Users_ID,
      U.Users_DisplayName AS UserName,
      T.TimeSheet_Active,
      T.TimeSheet_AttName,
      T.TimeSheet_BillingStatuses_ID,
      B.BillingStatuses_Name AS BillingStatus
    FROM dbo.TimeSheet T
    LEFT JOIN dbo.Clients C ON T.TimeSheet_Clients_ID = C.ID
    LEFT JOIN dbo.Matters M ON T.TimeSheet_Matters_ID = M.ID
    LEFT JOIN dbo.Activities A ON T.TimeSheet_Activity_ID = A.ID
    LEFT JOIN dbo.TimeSheetStatuses TS ON T.TimeSheet_TimeSheetStatuses_ID = TS.ID
    LEFT JOIN dbo.Users U ON T.TimeSheet_Users_ID = U.ID
    LEFT JOIN dbo.BillingStatuses B ON T.TimeSheet_BillingStatuses_ID = B.ID
    ${whereClause}
    ORDER BY T.ID
  `);

  return result.recordset.map((row: any) => ({
    id: row.ID,
    date: row.TimeSheet_Date
      ? new Date(row.TimeSheet_Date).toISOString().slice(0, 16).replace("T", " ")
      : "",
    clientId: row.TimeSheet_Clients_ID ?? null,
    clientName: row.ClientName ?? null,
    matterId: row.TimeSheet_Matters_ID ?? null,
    matterName: row.MatterName ?? null,
    activityId: row.TimeSheet_Activity_ID ?? null,
    activityName: row.ActivityName ?? null,
    timeDuration: Number(row.TimeSheet_TimeDuration ?? 0),
    hours: Number(row.TimeSheet_Hours ?? 0),
    cost: Number(row.TimeSheet_Cost ?? 0),
    timeSheetStatusId: row.TimeSheet_TimeSheetStatuses_ID ?? null,
    timeSheetStatus: row.TimeSheetStatus ?? null,
    comments: row.TimeSheet_Comments ?? null,
    userId: row.TimeSheet_Users_ID ?? null,
    userName: row.UserName ?? null,
    active: Boolean(row.TimeSheet_Active),
    attName: row.TimeSheet_AttName ?? null,
    billingStatusId: row.TimeSheet_BillingStatuses_ID ?? null,
    billingStatus: row.BillingStatus ?? null,
  }));
}
